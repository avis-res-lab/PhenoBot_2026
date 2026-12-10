"""Convert the SolidWorks external-reference STEP ZIP to the website mesh format."""
import argparse
import json
from pathlib import Path
import re
import tempfile
import zipfile

import numpy as np
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_Reader
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('zip', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
parts = json.loads((root / 'config/cad-components.json').read_text())
by_source = {p['source']: k for k, p in parts.items()}
model = {'meshes': {}, 'instances': [], 'coordinateSystem': 'X forward, Y left, Z up', 'units': 'mm'}
binary = bytearray()
entities = {}


def placement(data, ref):
    refs = [int(n) for n in re.findall(r'#(\d+)', data[ref])]
    vectors = []
    for n in refs:
        vectors.append(np.array([float(v) for v in re.search(r'\(\s*([^()]+)\)\s*\)', data[n])[1].split(',')]))
    origin, z, x = vectors
    z /= np.linalg.norm(z)
    x -= z * np.dot(x, z)
    x /= np.linalg.norm(x)
    result = np.eye(4)
    result[:3, :3] = np.column_stack((x, np.cross(z, x), z))
    result[:3, 3] = origin
    return result


def visit(name, transform, path, wheel=None, rotating=False, ancestors=()):
    if name in ancestors:
        raise ValueError(f'Cyclic STEP reference: {name}')
    if name not in entities:
        text = archive.read(name).decode('latin-1')
        entities[name] = {int(k): v.strip() for k, v in re.findall(r'#(\d+)\s*=\s*(.*?);', text, re.S)}
    data = entities[name]
    docs = {k: re.search(r"DOCUMENT_FILE\s*\(\s*'([^']+)'", v)[1] for k, v in data.items() if v.startswith('DOCUMENT_FILE')}
    sources = {}
    for value in data.values():
        match = re.match(r'APPLIED_DOCUMENT_REFERENCE\s*\(\s*#(\d+).*?\(\s*#(\d+)', value, re.S)
        if match:
            sources[int(match[2])] = docs[int(match[1])]
    occurrences = {k: v for k, v in data.items() if v.startswith('NEXT_ASSEMBLY_USAGE_OCCURRENCE')}
    if occurrences:
        if name.startswith('wheel_assembly_'):
            wheel = path
        rotating = rotating or name == 'wheel_v5.2.STEP'
        for index, (occurrence, value) in enumerate(occurrences.items()):
            child = sources[int(re.findall(r'#(\d+)', value)[1])]
            shape = next(k for k, v in data.items() if v.startswith('PRODUCT_DEFINITION_SHAPE') and re.findall(r'#(\d+)', v) == [str(occurrence)])
            context = next(v for v in data.values() if v.startswith('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION') and re.findall(r'#(\d+)', v)[1] == str(shape))
            relation = data[int(re.findall(r'#(\d+)', context)[0])]
            item = int(re.search(r'REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION\s*\(\s*#(\d+)', relation)[1])
            a, b = map(int, re.findall(r'#(\d+)', data[item]))
            local = placement(data, a) @ np.linalg.inv(placement(data, b))
            visit(child, transform @ local, f'{path}/{index}', wheel, rotating, ancestors + (name,))
    else:
        key = by_source[name]
        model['instances'].append({'component': key, 'matrix': transform.T.ravel().tolist(), 'assembly': wheel or path, 'rotating': rotating or key in ('wheel_hub', 'bevel_gear', 'wheel_shaft')})


with zipfile.ZipFile(args.zip) as archive, tempfile.TemporaryDirectory() as temporary:
    # CAD (X,Y,Z) maps to website (Z,X,Y); mesh vertices stay in part coordinates.
    axes = np.eye(4)[[2, 0, 1, 3]]
    visit('PhenoBot_v5.2.STEP', axes, 'robot')
    used = {i['component'] for i in model['instances']}
    for key, part in parts.items():
        if key not in used:
            continue
        source = Path(temporary) / 'part.STEP'
        source.write_bytes(archive.read(part['source']))
        reader = STEPControl_Reader()
        if reader.ReadFile(str(source)) != IFSelect_RetDone or not reader.TransferRoots():
            raise ValueError(f'Cannot read {part["source"]}')
        shape = reader.OneShape()
        mesher = BRepMesh_IncrementalMesh(shape, 0.25, False, 0.35, False)
        if not mesher.IsDone():
            raise ValueError(f'Cannot mesh {part["source"]}')
        positions, indices = [], []
        faces = TopExp_Explorer(shape, TopAbs_FACE)
        while faces.More():
            face = TopoDS.Face(faces.Current())
            location = TopLoc_Location()
            mesh = BRep_Tool.Triangulation_s(face, location)
            if mesh is None:
                area = GProp_GProps()
                BRepGProp.SurfaceProperties_s(face, area)
                if abs(area.Mass()) > 0.01:
                    raise ValueError(f'Unmeshed face in {part["source"]}: {area.Mass()} mm?')
                print(f'Warning: skipped tiny face in {part["source"]}: {area.Mass():.6f} mm?')
                faces.Next()
                continue
            base = len(positions) // 3
            for n in range(1, mesh.NbNodes() + 1):
                point = mesh.Node(n).Transformed(location.Transformation())
                positions.extend((point.X(), point.Y(), point.Z()))
            for n in range(1, mesh.NbTriangles() + 1):
                triangle = list(mesh.Triangle(n).Get())
                if face.Orientation() == TopAbs_REVERSED:
                    triangle.reverse()
                indices.extend(base + v - 1 for v in triangle)
            faces.Next()
        if not indices:
            raise ValueError(f'Empty mesh: {part["source"]}')
        definition = dict(part)
        for field, values, dtype in [('positions', positions, '<f4'), ('indices', indices, '<u4')]:
            definition[field] = {'offset': len(binary), 'count': len(values)}
            binary.extend(np.asarray(values, dtype=dtype).tobytes())
        model['meshes'][key] = definition

(root / 'assets/robot.bin').write_bytes(binary)
(root / 'assets/robot.json').write_text(json.dumps(model, indent=2) + '\n')
print(f'{len(model["meshes"])} mesh types, {len(model["instances"])} instances, {len(binary):,} bytes')

