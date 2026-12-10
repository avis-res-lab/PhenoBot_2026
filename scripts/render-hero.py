"""Render the unchanged website CAD meshes with studio materials and lighting."""
import json
from pathlib import Path

import numpy as np
import vtk
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray

root = Path(__file__).resolve().parents[1]
model = json.loads((root / 'assets/robot.json').read_text())
colors = json.loads((root / 'config/component-colors.json').read_text())
buffer = (root / 'assets/robot.bin').read_bytes()
renderer = vtk.vtkRenderer()
renderer.SetBackground(0.96, 0.96, 0.95)
renderer.SetUseImageBasedLighting(True)
renderer.UseFXAAOn()

# A soft studio environment provides broad reflections without changing geometry.
y, x = np.mgrid[0:256, 0:512]
environment = np.full((256, 512, 3), 0.55, dtype=np.float32)
environment += (2.5 * np.exp(-((x - 160) / 70) ** 2 - ((y - 65) / 45) ** 2))[..., None]
environment += (1.3 * np.exp(-((x - 390) / 55) ** 2 - ((y - 95) / 65) ** 2))[..., None]
image = vtk.vtkImageData()
image.SetDimensions(512, 256, 1)
image.GetPointData().SetScalars(numpy_to_vtk(environment.reshape(-1, 3), deep=True))
texture = vtk.vtkTexture()
texture.SetInputData(image)
texture.InterpolateOn()
texture.MipmapOn()
texture.SetColorModeToDirectScalars()
renderer.SetEnvironmentTexture(texture)

mappers = {}
for key, part in model['meshes'].items():
    vertices = np.frombuffer(buffer, '<f4', part['positions']['count'], part['positions']['offset']).reshape(-1, 3)
    triangles = np.frombuffer(buffer, '<u4', part['indices']['count'], part['indices']['offset']).reshape(-1, 3)
    points = vtk.vtkPoints()
    points.SetData(numpy_to_vtk(vertices, deep=True))
    cells = vtk.vtkCellArray()
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0, triangles.size + 1, 3, dtype=np.int64), deep=True), numpy_to_vtkIdTypeArray(triangles.astype(np.int64).ravel(), deep=True))
    poly = vtk.vtkPolyData()
    poly.SetPoints(points)
    poly.SetPolys(cells)
    normals = vtk.vtkPolyDataNormals()
    normals.SetInputData(poly)
    normals.SetFeatureAngle(45)
    normals.Update()
    mapper = vtk.vtkPolyDataMapper()
    mapper.SetInputData(normals.GetOutput())
    mappers[key] = mapper

for instance in model['instances']:
    key = instance['component']
    actor = vtk.vtkActor()
    actor.SetMapper(mappers[key])
    matrix = vtk.vtkMatrix4x4()
    matrix.DeepCopy(np.array(instance['matrix']).reshape(4, 4).T.ravel())
    actor.SetUserMatrix(matrix)
    material = actor.GetProperty()
    material.SetInterpolationToPBR()
    color = colors[key].lstrip('#')
    material.SetColor(*(int(color[n:n + 2], 16) / 255 for n in (0, 2, 4)))
    metal = model['meshes'][key]['group'] in ('frame', 'drivetrain', 'fasteners') or key.startswith('rim') or key in ('component8', 'component9', 'phs_6_body', 'phs_6_ball', 'tie_rod_167mm')
    material.SetMetallic(0.72 if metal else 0.0)
    material.SetRoughness(0.32 if metal else 0.7)
    if key == 'tire':
        material.SetColor(0.075, 0.075, 0.072)
        material.SetRoughness(0.88)
    renderer.AddActor(actor)

bounds = renderer.ComputeVisiblePropBounds()
center = np.array([(bounds[n] + bounds[n + 1]) / 2 for n in (0, 2, 4)])
for position, intensity in [((900, 300, 1600), 1.0), ((-700, -900, 900), 0.65), ((200, 1100, 1000), 0.7)]:
    light = vtk.vtkLight()
    light.SetPosition(*position)
    light.SetFocalPoint(*center)
    light.SetIntensity(intensity)
    renderer.AddLight(light)

camera = renderer.GetActiveCamera()
camera.SetViewUp(0, 0, 1)
camera.SetFocalPoint(*center)
camera.SetPosition(*(center + np.array([1700, 1850, 1450])))
camera.ParallelProjectionOn()
renderer.ResetCamera()
camera.Zoom(1.15)


window = vtk.vtkRenderWindow()
window.SetOffScreenRendering(1)
window.SetSize(1640, 1160)
window.SetMultiSamples(8)
window.AddRenderer(renderer)
# Screen-space ambient occlusion emphasizes real joints and contact details.
steps = vtk.vtkRenderStepsPass()
occlusion = vtk.vtkSSAOPass()
occlusion.SetDelegatePass(steps)
occlusion.SetRadius(30)
occlusion.SetBias(0.5)
occlusion.SetKernelSize(128)
occlusion.BlurOn()
renderer.SetPass(occlusion)
window.Render()
capture = vtk.vtkWindowToImageFilter()
capture.SetInput(window)
capture.ReadFrontBufferOff()
capture.Update()
writer = vtk.vtkPNGWriter()
writer.SetFileName(str(root / 'assets/robot-hero.png'))
writer.SetInputConnection(capture.GetOutputPort())
writer.Write()
window.Finalize()
print('Rendered assets/robot-hero.png from unchanged CAD meshes.')
