import * as THREE from 'three';
import { HDRLoader } from './vendor/HDRLoader.js';

const stage = document.querySelector('#motion-stage');
const loading = document.querySelector('#motion-loading');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let paused = reduceMotion, elapsed = 0, last = 0, sideView = false, inView = true;
new IntersectionObserver(entries => { inView = entries[0].isIntersecting; }).observe(stage);
const pause = document.querySelector('#motion-pause');
function updatePause() { if (!pause) return; pause.textContent = paused ? 'Play' : 'Pause'; pause.setAttribute('aria-pressed', String(paused)); }
pause?.addEventListener('click', () => { paused = !paused; updatePause(); }); updatePause();

async function start() {
    const responses = await Promise.all(['./assets/robot.json', './assets/robot.bin', './config/component-colors.json'].map(url => fetch(url)));
    if (responses.some(r => !r.ok)) throw new Error('Model assets unavailable');
    const [model, buffer, colors] = await Promise.all([responses[0].json(), responses[1].arrayBuffer(), responses[2].json()]);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace; stage.prepend(renderer.domElement);
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#c4c8c0', 9, 28);
    const camera = new THREE.PerspectiveCamera(35, 1, .02, 150); camera.up.set(0, 0, 1); const target = new THREE.Vector3(.03, 0, .31);
    const textureLoader = new THREE.TextureLoader();
    const [daylight, soilColor, soilNormal, soilRoughness] = await Promise.all([new HDRLoader().loadAsync('./assets/field/daylight.hdr'), textureLoader.loadAsync('./assets/field/soil-color.jpg'), textureLoader.loadAsync('./assets/field/soil-normal.jpg'), textureLoader.loadAsync('./assets/field/soil-roughness.jpg')]);
    daylight.mapping = THREE.EquirectangularReflectionMapping; scene.environment = daylight; scene.background = daylight; scene.backgroundBlurriness = .06; scene.environmentIntensity = .85; scene.backgroundIntensity = .8; scene.environmentRotation.x = Math.PI / 2; scene.backgroundRotation.x = Math.PI / 2;
    for (const t of [soilColor, soilNormal, soilRoughness]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6 / 1.3, 8 / 1.3); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); } soilColor.colorSpace = THREE.SRGBColorSpace;
    const earthMaterial = new THREE.MeshStandardMaterial({ map: soilColor, normalMap: soilNormal, normalScale: new THREE.Vector2(.25, .25), roughnessMap: soilRoughness, roughness: 1, color: '#a7a59f' });
    const floorMaps = [soilColor, soilNormal, soilRoughness].map(t => { const copy = t.clone(); copy.repeat.set(80 / 1.3, 80 / 1.3); copy.offset.set((3 - 40) / 1.3, (4 - 40) / 1.3); return copy; }); const floorMap = floorMaps[0];
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: floorMap, normalMap: floorMaps[1], normalScale: new THREE.Vector2(.25, .25), roughnessMap: floorMaps[2], roughness: 1, color: '#a7a59f' })); floor.position.z = -.025; floor.receiveShadow = true; scene.add(floor);
    scene.add(new THREE.HemisphereLight('#e7edf2', '#74705c', .45)); const sun = new THREE.DirectionalLight('#fff3df', 1.45); sun.position.set(-3, -4, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: .1, far: 16 }); sun.shadow.normalBias = .002; sun.shadow.bias = -.00015; sun.shadow.radius = 4; scene.add(sun);
    const geometries = {}, materials = {};
    for (const [key, p] of Object.entries(model.meshes)) { const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, p.positions.offset, p.positions.count), 3)); geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, p.indices.offset, p.indices.count), 1)); geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometries[key] = geometry; materials[key] = new THREE.MeshStandardMaterial({ color: colors[key], roughness: p.group === 'wheels' ? .92 : .48, metalness: ['frame', 'drivetrain'].includes(p.group) ? .72 : .02, side: THREE.DoubleSide }); }
    const robot = new THREE.Group(); scene.add(robot); const raw = [];
    for (const instance of model.instances) { const mesh = new THREE.Mesh(geometries[instance.component], materials[instance.component]); mesh.applyMatrix4(new THREE.Matrix4().fromArray(instance.matrix)); mesh.position.multiplyScalar(.001); mesh.scale.multiplyScalar(.001); mesh.userData = { key: instance.component, assembly: instance.assembly, rotating: instance.rotating }; mesh.castShadow = true; mesh.receiveShadow = true; robot.add(mesh); raw.push(mesh); }
    const bounds = new THREE.Box3().setFromObject(robot), mid = bounds.getCenter(new THREE.Vector3());
    // Measure the transformed tire vertices, not transformed local bounding boxes:
    // a rotated circular tire's box overestimates its radius and would lift the robot.
    let groundDatum = Infinity; const sample = new THREE.Vector3();
    for (const mesh of raw.filter(m => m.userData.key === 'tire')) { const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) { sample.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix); groundDatum = Math.min(groundDatum, sample.z); } }
    for (const mesh of raw) { mesh.position.x -= mid.x; mesh.position.y -= mid.y; mesh.position.z -= groundDatum; mesh.updateMatrix(); }
    const corners = [];
    for (const tire of raw.filter(m => m.userData.key === 'tire')) {
        const center = geometries.tire.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(tire.matrix); const group = new THREE.Group(); robot.add(group); const spin = new THREE.Group(); spin.position.copy(center); group.add(spin); const corner = { id: tire.userData.assembly, center, group, spin }; corners.push(corner);
        for (const mesh of raw.filter(m => m.userData.assembly === corner.id)) { robot.remove(mesh); if (mesh.userData.rotating) { mesh.position.sub(center); spin.add(mesh); } else group.add(mesh); }
    }
    // The shock axis remains fixed. Its inner body translates along that axis;
    // spring pieces compress along their own cylindrical axis for the visual loop.
    const springs = [], shockBodies = [], guided = [];
    for (const mesh of raw.filter(m => m.parent === robot)) {
        const center = mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrix);
        const corner = corners.reduce((a, b) => Math.hypot(center.x - a.center.x, center.y - a.center.y) < Math.hypot(center.x - b.center.x, center.y - b.center.y) ? a : b);
        const k = mesh.userData.key;
        if (['component8', 'component9'].includes(k)) springs.push({ mesh, baseScale: mesh.scale.clone(), base: mesh.position.clone(), corner });
        else if (k === 'second_body') shockBodies.push({ mesh, base: mesh.position.clone(), axis: new THREE.Vector3(1, 0, 0).applyQuaternion(mesh.quaternion), corner });
        else if (['support_link', 'lower_suspension_mount', 'supporting_link_lower_mount', 'tie_rod_167mm', 'phs_6_ball', 'phs_6_body'].includes(k)) guided.push({ mesh, base: mesh.position.clone(), weight: THREE.MathUtils.clamp((.66 - center.z) / .22, 0, 1), corner });
    }
    const length = 6, width = 8;
    const bumps = [{ x: .75, y: .393, height: .060, width: .17 }, { x: 2.75, y: -.393, height: .045, width: .19 }, { x: 4.75, y: .393, height: .055, width: .17 }];
    const bumpDistance = (x, center) => THREE.MathUtils.euclideanModulo(x - center + 3, 6) - 3;
    const height = (x, y) => .003 * Math.sin(x * Math.PI * 2 / 3) + bumps.reduce((sum, b) => sum + b.height * Math.exp(-Math.pow(bumpDistance(x, b.x) / b.width, 2)) * Math.exp(-Math.pow((y - b.y) / .28, 4)), 0);
    const earthGeometry = new THREE.PlaneGeometry(length, width, 110, 90), earthPositions = earthGeometry.attributes.position;
    const soil = new THREE.Mesh(earthGeometry, earthMaterial); soil.receiveShadow = true; scene.add(soil);
    let seed = 82; const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const cropMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .83, side: THREE.DoubleSide });
    const cropMeshes = [], cropPlants = [], dummy = new THREE.Object3D(), cropColor = new THREE.Color();
    for (let variant = 0; variant < 5; variant++) {
        const positions = [], colors = [], indices = [];
        for (let tiller = 0; tiller < (variant === 4 ? 3 : 6); tiller++) {
            const phase = random() * Math.PI * 2, h = .27 + random() * .16, bx = (random() - .5) * .055, by = (random() - .5) * .055;
            const lean = .025 + random() * .04;
            // Small tapered stems; all leaves join the same curved stem.
            for (let ring = 0; ring < 2; ring++) for (let side = 0; side < 6; side++) {
                const angle = side / 6 * Math.PI * 2, radius = ring ? .00075 : .0015;
                positions.push(bx + Math.cos(phase) * lean * ring + Math.cos(angle) * radius, by + Math.sin(phase) * lean * ring + Math.sin(angle) * radius, h * ring);
                cropColor.setHSL(.22, .4, .24); colors.push(cropColor.r, cropColor.g, cropColor.b);
            }
            const stemBase = positions.length / 3 - 12;
            for (let side = 0; side < 6; side++) { const next = (side + 1) % 6; indices.push(stemBase + side, stemBase + next, stemBase + side + 6, stemBase + next, stemBase + next + 6, stemBase + side + 6); }
            for (let leaf = 0; leaf < (variant === 4 ? 4 : 6); leaf++) {
                const segments = variant === 4 ? 5 : 10;
                const base = positions.length / 3, azimuth = phase + leaf * 2.399 + (random() - .5) * .5;
                const attachment = .08 + leaf * .12, length = .12 + random() * .13, width = .009 + random() * .008;
                const elevation = .75 + random() * .65, droop = .55 + random() * .45;
                const hue = .235 + random() * .025, lightness = .12 + random() * .055;
                for (let step = 0; step <= segments; step++) {
                    const t = step / segments, reach = length * (Math.sin(t * 1.4) * .7 + .15 * t);
                    const z = h * attachment + length * (elevation * t - droop * t * t);
                    const breadth = width * Math.pow(Math.sin(Math.PI * t), .75) * (1 - .35 * t);
                    const twist = Math.sin(t * 2.4 + phase) * .35;
                    for (let side = -1; side <= 1; side++) {
                        const edge = side * breadth * .5;
                        positions.push(bx + Math.cos(phase) * lean * attachment + Math.cos(azimuth) * reach - Math.sin(azimuth) * edge,
                            by + Math.sin(phase) * lean * attachment + Math.sin(azimuth) * reach + Math.cos(azimuth) * edge,
                            z + (side === 0 ? .0012 * Math.sin(Math.PI * t) : edge * twist));
                        cropColor.setHSL(hue, .62, lightness + (side === 0 ? .045 : .0) + t * .025);
                        colors.push(cropColor.r, cropColor.g, cropColor.b);
                    }
                }
                for (let step = 0; step < segments; step++) for (let side = 0; side < 2; side++) { const a = base + step * 3 + side; indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
            }
        }
        const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
        const mesh = new THREE.InstancedMesh(geometry, cropMaterial, variant === 4 ? 5000 : 500); mesh.count = 0; mesh.castShadow = variant !== 4; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); cropMeshes.push(mesh);
    }
    // Paired planted rows form 0.8 m beds; open aisles align with the wheel centers.
    const rows = [];
    for (let bed = -3; bed <= 3; bed++) for (const offset of [-.045, .045]) rows.push(bed * .8 + offset);
    for (const row of rows) for (let i = 0; i < 60; i++) {
        const mesh = cropMeshes[Math.floor(random() * 4)], index = mesh.count++;
        const plant = { mesh, index, x: -3 + i * .1 + (random() - .5) * .045, y: row + (random() - .5) * .02,
            scale: (Math.abs(row) < .2 ? .64 : .82) + random() * .22, angle: random() * Math.PI * 2, phase: random() * Math.PI * 2, span: 6 };
        cropPlants.push(plant); mesh.setColorAt(index, cropColor.setHSL(.22, .10, .75 + random() * .18));
    }
    // Continue the same planted beds and soil aisles into the distance.
    for (let bed = -15; bed <= 15; bed++) for (const offset of [-.045, .045]) for (let i = 0; i < 80; i++) {
        const x = -12 + i * .3, y = bed * .8 + offset;
        if (Math.abs(x) < 3.2 && Math.abs(y) < 2.9) continue;
        const mesh = cropMeshes[4], index = mesh.count++;
        cropPlants.push({ mesh, index, x: x + (random() - .5) * .08, y: y + (random() - .5) * .02, scale: .82 + random() * .22, angle: random() * Math.PI * 2, phase: random() * Math.PI * 2, span: 24 });
        mesh.setColorAt(index, cropColor.setHSL(.23, .1, .8 + random() * .12));
    }
    function field(distance, time) {
        for (let i = 0; i < earthPositions.count; i++) { const x = earthPositions.getX(i), y = earthPositions.getY(i); earthPositions.setZ(i, height(x + distance, y)); } earthPositions.needsUpdate = true; earthGeometry.computeVertexNormals(); soilColor.offset.x = distance / 1.3; soilNormal.offset.x = distance / 1.3; soilRoughness.offset.x = distance / 1.3; for (const t of floorMaps) t.offset.x = (3 - 40 + distance) / 1.3;
        for (const p of cropPlants) {
            const x = THREE.MathUtils.euclideanModulo(p.x - distance + p.span / 2, p.span) - p.span / 2;
            dummy.position.set(x, p.y, height(x + distance, p.y)); dummy.rotation.set(Math.sin(time * .8 + p.phase) * .018, Math.sin(time * .7 + p.phase) * .025, p.angle); dummy.scale.set(p.scale * .8, p.scale * .8, p.scale); dummy.updateMatrix(); p.mesh.setMatrixAt(p.index, dummy.matrix);
        }
        for (const mesh of cropMeshes) mesh.instanceMatrix.needsUpdate = true;
    }
    function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); positionCamera(); }
    function positionCamera() { const ratio = Math.max(1, .95 / camera.aspect); camera.position.set(...(sideView ? [.1, 2.8, 1.0] : [1.55, 2.3, 1.13])).multiplyScalar(ratio); camera.lookAt(target); }
    document.querySelector('#motion-angle')?.addEventListener('click', () => { sideView = !sideView; document.querySelector('#motion-angle').textContent = sideView ? 'Perspective' : 'Side view'; positionCamera(); });
    const detailStage = document.querySelector('#suspension-detail');
    const detailRenderer = detailStage ? new THREE.WebGLRenderer({ antialias: true }) : null;
    const detailCamera = new THREE.PerspectiveCamera(35, 1, .01, 40); detailCamera.up.set(0, 0, 1); detailCamera.position.set(.77, .93, .76); detailCamera.lookAt(.43, .393, .54);
    if (detailRenderer) { detailRenderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); detailRenderer.outputColorSpace = THREE.SRGBColorSpace; detailRenderer.toneMapping = THREE.ACESFilmicToneMapping; detailRenderer.toneMappingExposure = 1.05; detailRenderer.shadowMap.enabled = true; detailRenderer.shadowMap.type = THREE.PCFSoftShadowMap; detailStage.append(detailRenderer.domElement); new ResizeObserver(() => { detailRenderer.setSize(detailStage.clientWidth, detailStage.clientHeight); detailCamera.aspect = detailStage.clientWidth / detailStage.clientHeight; detailCamera.updateProjectionMatrix(); }).observe(detailStage); }
    new ResizeObserver(resize).observe(stage); resize(); loading.hidden = true; loading.style.display = 'none';
    function frame(ms) {
        requestAnimationFrame(frame); if (!inView || document.visibilityState !== 'visible') { last = ms; return; } const dt = last ? Math.min((ms - last) / 1000, .05) : 0; last = ms;
        const oldDistance = elapsed * .14; const nearBump = Math.min(...corners.flatMap(c => bumps.filter(b => Math.abs(b.y - c.center.y) < .3).map(b => Math.abs(bumpDistance(c.center.x + oldDistance, b.x)))));
        if (!paused && document.visibilityState === 'visible') elapsed += dt * (nearBump < .27 ? .60 : 1);
        const distance = elapsed * .14; field(distance, elapsed);
        const samples = corners.map(c => height(c.center.x + distance, c.center.y)); const average = samples.reduce((a, b) => a + b, 0) / 4;
        // Fit the chassis plane to four wheel contact heights. Remaining wheel travel
        // is bounded to +/-15 mm around the nominal pose (30 mm visual range).
        const slopeX = corners.reduce((a, c, i) => a + c.center.x * (samples[i] - average), 0) / corners.reduce((a, c) => a + c.center.x * c.center.x, 0);
        const slopeY = corners.reduce((a, c, i) => a + c.center.y * (samples[i] - average), 0) / corners.reduce((a, c) => a + c.center.y * c.center.y, 0);
        robot.position.z = average; robot.rotation.y = -Math.atan(slopeX); robot.rotation.x = Math.atan(slopeY);
        corners.forEach((c, i) => { c.travel = THREE.MathUtils.clamp(samples[i] - average - slopeX * c.center.x - slopeY * c.center.y, -.015, .015); c.compression = c.travel / .015; c.group.position.z = c.travel; c.spin.rotation.y = distance / .2072; });
        springs.forEach(s => { const factor = 1 - s.corner.compression * .20; s.mesh.scale.copy(s.baseScale); s.mesh.scale.z *= factor; const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(s.mesh.quaternion); s.mesh.position.copy(s.base).addScaledVector(axis, s.mesh.geometry.boundingBox.max.z * s.baseScale.z * (1 - factor)); });
        shockBodies.forEach(s => s.mesh.position.copy(s.base).addScaledVector(s.axis, s.corner.travel));
        guided.forEach(s => { s.mesh.position.copy(s.base); if (s.mesh.userData.key === 'support_link') { s.mesh.position.x += s.corner.travel * .35 * Math.sign(s.corner.center.x); } else { s.mesh.position.z += s.corner.travel * s.weight; } });
        renderer.render(scene, camera); if (detailRenderer) detailRenderer.render(scene, detailCamera);
    } requestAnimationFrame(frame);
}
start().catch(error => { console.error(error); loading.textContent = 'The animation could not start. Enable WebGL and reload this preview.'; });
