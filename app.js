const $ = (s) => document.querySelector(s);

const groups = { frame: 'Chassis & adjusters', suspension: 'Suspension & guides', carriers: 'Wheel carriers', drivetrain: 'Drive components', wheels: 'Tires & rims', fasteners: 'Fasteners' };

const chapters = {

  suspension: ['Suspension system', 'A closer look at the guided suspension, revolute tie-rod joints, sliding support links and 30 mm shock stroke. Detailed motion studies will be added here.'],

  calculations: ['Load calculations', 'Structural loads, drive requirements and suspension calculations will be presented here as the engineering analysis develops.'],

  sensors: ['Sensing capabilities', 'Depth camera, LiDAR and other sensing modules will be introduced as the sensor hardware and mounts are integrated.'],

  autonomy: ['ROS 2 & SLAM', 'The software architecture for mapping, navigation and autonomous or semi-autonomous operation will be documented here.']

};

let site, viewerReady = false, viewerStarting = false, viewerState, heroStarted = false;

async function loadConfig() {

  try {

    const response = await fetch('./config/site.json'); if (!response.ok) throw new Error('Site settings unavailable'); site = await response.json();

    document.title = `${site.name} — Design in motion`;
    if (!['design', ...Object.keys(chapters)].includes(location.hash.slice(1))) initHero();

    $('#institution').textContent = `${site.lab}, ${site.department}, ${site.institution}`;

    for (const person of site.team) {
      const card = document.createElement('article'); card.className = 'team-member';

      const portrait = document.createElement('img'); portrait.className = 'team-portrait'; portrait.src = person.photo; portrait.alt = person.name; portrait.loading = 'lazy'; portrait.width = 280; portrait.height = 280;
      const name = document.createElement('h3'); name.textContent = person.name; const role = document.createElement('p'); role.textContent = person.role; card.append(portrait, name, role); if (person.profileUrl) { const link = document.createElement('a'); link.href = person.profileUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'View profile'; link.className = 'profile-link'; link.setAttribute('aria-label', `View ${person.name}’s profile`); card.append(link); } $('#team-list').append(card);

    }

    if (site.proposalUrl) { const url = new URL(site.proposalUrl, location.href); if (['http:', 'https:'].includes(url.protocol)) { const a = document.createElement('a'); a.className = 'button proposal-link'; a.href = url.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Project proposal'; $('#proposal-slot').replaceChildren(a); } }

  } catch (error) { console.error(error); $('#institution').textContent = 'University of Dhaka'; }

}

function initHero() {
  if (heroStarted || !site) return; heroStarted = true;
  if (site.heroMedia?.videoUrl) { const stage = document.querySelector('#motion-stage'), video = document.createElement('video'); video.autoplay = true; video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'metadata'; video.poster = './assets/robot-hero.png'; video.src = site.heroMedia.videoUrl; video.setAttribute('aria-label', 'PhenoBot field motion'); stage.replaceChildren(video); }
  else import('./hero-main.js').catch(error => console.error('Hero animation unavailable:', error));
}
function route() {

  const hash = location.hash.slice(1) || 'home'; const design = hash === 'design'; const chapter = chapters[hash];

  $('#overview').classList.toggle('hidden', design || !!chapter); $('#design-page').classList.toggle('hidden', !design); $('#coming-page').classList.toggle('hidden', !chapter);

  document.querySelectorAll('[data-route]').forEach(a => { const current = a.dataset.route === hash || (a.dataset.route === 'home' && hash === 'team'); a.classList.toggle('active', current); if (current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });

  if (chapter) { $('#coming-eyebrow').textContent = chapter[0].toUpperCase(); $('#coming-title').textContent = 'Coming soon.'; $('#coming-description').textContent = chapter[1]; }

  if (design) { initViewer(); requestAnimationFrame(() => viewerState?.resize()); }
  else if (!chapter) initHero();

  if (['research', 'team', 'architecture', 'contact'].includes(hash)) { requestAnimationFrame(() => $(hash === 'research' ? '#research-section' : `#${hash}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })); } else window.scrollTo({ top: 0, behavior: 'instant' });

}

window.addEventListener('hashchange', route);

loadConfig(); route();



function describe(key, group) {

  if (key === 'tire') return 'All-terrain tire geometry. Four repeated wheel units support the skid-steer platform.';

  if (key === 'bevel_gear') return '54-tooth output bevel gear. Paired with an 18-tooth pinion for a nominal 3:1 reduction.';

  if (key === 'bevel_pinion') return '18-tooth input bevel pinion, paired with the 54-tooth wheel-drive gear.';

  if (key.includes('width_bar')) return '800 mm transverse profile in the current CAD. Specified bar-length range: 750–1,200 mm in 25 mm increments.';

  if (key.includes('width_adjustor')) return 'Screw-clamped width adjuster with 5.5 mm clearance holes for M5 screws.';

  if (key.includes('length_bar')) return '740 mm longitudinal frame profile with a 20 × 40 mm cross-section.';

  if (key.includes('tie_rod')) return 'Passive guide rod. Cylindrical joint axes at both rod ends define revolute joints; the rod body is 167 mm long.';

  if (key.includes('phs')) return 'Rod-end joint component used by the passive tie rods. Revolute motion follows the cylindrical axis at the end.';

  if (key === 'support_link') return 'Sliding support link. Its prismatic motion follows the longitudinal rail direction.';

  if (key.includes('motor_mount')) return 'Mounting component for the four-motor wheel-drive architecture.';

  if (key === 'motor') return 'Drive motor mounted at each wheel module, connected to the bevel drive through a hex coupler.';

  if (key === 'hex_coupler') return 'Hex coupler at the motor-side drive connection.';

  if (key.includes('bearing')) return '6205-named bearing component supporting the wheel shaft; its modeled outer envelope is approximately Ø52 × 15 mm.';

  if (key === 'wheel_shaft') return 'Wheel shaft within the corner drive assembly.';

  if (key.includes('skeleton')) return 'Profile piece in the structural wheel carrier. These repeated pieces are joined by the printed connectors.';

  if (key.includes('connector') || key.includes('bracket') || key.includes('mount')) return 'Designed mounting or connecting component, intended for PLA 3D printing.';

  if (['main_body', 'second_body', 'adjust_nut', 'component8', 'component9', 'bolt', 'cap', 'nut'].includes(key)) return 'Component of the shock assembly. The shock axis is fixed against rotation and permits 30 mm of translational stroke.';

  return { frame: 'Part of the modular frame assembly.', suspension: 'Part of the guided suspension assembly.', carriers: 'Part of the structural carrier surrounding each wheel.', drivetrain: 'Part of the wheel-drive assembly.', wheels: 'Part of the multi-piece wheel and rim assembly.' }[group] || '';

}

async function initViewer() {

  if (viewerReady || viewerStarting) return; viewerStarting = true;

  try {

    const [THREE, { OrbitControls }, modelResponse, bufferResponse, colorResponse] = await Promise.all([import('three'), import('./vendor/OrbitControls.js'), fetch('./assets/robot.json'), fetch('./assets/robot.bin'), fetch('./config/component-colors.json')]);

    if (!modelResponse.ok || !bufferResponse.ok || !colorResponse.ok) throw new Error('Model assets could not be loaded.');

    const [model, buffer, colors] = await Promise.all([modelResponse.json(), bufferResponse.arrayBuffer(), colorResponse.json()]);

    const container = $('#viewer'), scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(36, 1, 1, 18000); camera.up.set(0, 0, 1);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35; container.append(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = .09; controls.minDistance = 550; controls.maxDistance = 5500; controls.maxPolarAngle = Math.PI * .89; controls.target.set(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xf6fff2, 0x68746c, 3)); const light = new THREE.DirectionalLight(0xffffff, 3.6); light.position.set(700, 300, 1600); light.castShadow = true; light.shadow.mapSize.set(2048, 2048); Object.assign(light.shadow.camera, { left: -1000, right: 1000, top: 1000, bottom: -1000, near: 1, far: 3500 }); light.shadow.bias = -.0004; scene.add(light); const fill = new THREE.DirectionalLight(0xd4e3ff, 2); fill.position.set(-800, -900, 450); scene.add(fill);

    const gizmoScene = new THREE.Scene(), gizmoCamera = new THREE.PerspectiveCamera(36, 1, .1, 20); gizmoCamera.up.set(0, 0, 1);

    const cubeMaterials = [0xd0766c, 0xd0766c, 0x74a46b, 0x74a46b, 0x729cc5, 0x729cc5].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .75 }));

    const cube = new THREE.Mesh(new THREE.BoxGeometry(.65, .65, .65), cubeMaterials); gizmoScene.add(cube);

    gizmoScene.add(new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), new THREE.LineBasicMaterial({ color: 0x53675c })));

    for (const [direction, color] of [[new THREE.Vector3(1, 0, 0), 0xcb584f], [new THREE.Vector3(0, 1, 0), 0x559449], [new THREE.Vector3(0, 0, 1), 0x4c83b9]]) gizmoScene.add(new THREE.ArrowHelper(direction, new THREE.Vector3(), 1.1, color, .24, .13));

    renderer.autoClear = false;

    const geometryCache = {}, materialCache = {}, meshes = [], counts = {};

    for (const [key, part] of Object.entries(model.meshes)) {

      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, part.positions.offset, part.positions.count), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, part.indices.offset, part.indices.count), 1)); g.computeVertexNormals(); g.computeBoundingSphere(); geometryCache[key] = g;

      materialCache[key] = new THREE.MeshStandardMaterial({ color: colors[key] || '#b4bdb4', roughness: part.group === 'wheels' ? .86 : .55, metalness: ['frame', 'drivetrain'].includes(part.group) ? .27 : .04, side: THREE.DoubleSide });

    }

    const robot = new THREE.Group(); scene.add(robot);

    for (const instance of model.instances) { const key = instance.component; const mesh = new THREE.Mesh(geometryCache[key], materialCache[key]); mesh.applyMatrix4(new THREE.Matrix4().fromArray(instance.matrix)); mesh.userData = { key, group: model.meshes[key].group }; mesh.castShadow = true; mesh.receiveShadow = true; robot.add(mesh); meshes.push(mesh); counts[key] = (counts[key] || 0) + 1; }

    const bounds = new THREE.Box3().setFromObject(robot); const center = bounds.getCenter(new THREE.Vector3()); for (const mesh of meshes) { mesh.position.sub(center); mesh.updateMatrix(); mesh.userData.base = mesh.position.clone(); const c = mesh.geometry.boundingSphere.center.clone().applyMatrix4(mesh.matrix); mesh.userData.explode = c.normalize().multiplyScalar(300); }

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.ShadowMaterial({ opacity: .13 })); ground.position.z = bounds.min.z - center.z - 2; ground.receiveShadow = true; scene.add(ground);

    let selected = null, isolated = null; const enabled = new Set(Object.keys(groups));

    const fitRadius = bounds.getBoundingSphere(new THREE.Sphere()).radius;
    let fittingDistance = 0;
    function resize() {
      const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      const vertical = THREE.MathUtils.degToRad(camera.fov / 2), horizontal = Math.atan(Math.tan(vertical) * camera.aspect), previous = fittingDistance;
      fittingDistance = fitRadius / Math.sin(Math.min(vertical, horizontal)) * 1.08;
      if (previous) camera.position.sub(controls.target).multiplyScalar(fittingDistance / previous).add(controls.target);
      controls.minDistance = fittingDistance * .18; controls.maxDistance = fittingDistance * 2.5; controls.update();
    }

    function view(preset = 'perspective') { const poses = { perspective: [1700, 1850, 1250], front: [2400, 0, 150], side: [0, 2400, 150], top: [.1, 0, 2500] }; camera.position.set(...poses[preset]).normalize().multiplyScalar(fittingDistance || 2800); controls.target.set(0, 0, 0); controls.update(); }

    function visibility() { let visible = 0; for (const m of meshes) { m.visible = enabled.has(m.userData.group) && (!isolated || m.userData.key === isolated); if (m.visible) visible++; } $('#visible-count').textContent = `${visible} / ${meshes.length} parts`; }

    function select(key) { selected = key; for (const [k, mat] of Object.entries(materialCache)) { mat.emissive.set(k === key ? 0x416d22 : 0x000000); mat.emissiveIntensity = k === key ? .28 : 0; } $('#isolate').disabled = !key; $('#clear-selection').hidden = !key; if (key) { const p = model.meshes[key]; $('#part-name').textContent = p.label; $('#part-description').textContent = describe(key, p.group); $('#part-instances').textContent = `${counts[key]} ${counts[key] === 1 ? 'instance' : 'instances'} in the assembly`; } else { $('#part-name').textContent = 'Explore a component'; $('#part-description').textContent = 'Click any part of the robot to see its role in the assembly.'; $('#part-instances').textContent = ''; } }

    for (const [key, label] of Object.entries(groups)) { const row = document.createElement('label'); row.className = 'system-toggle'; const input = document.createElement('input'); input.type = 'checkbox'; input.checked = true; input.dataset.system = key; input.addEventListener('change', () => { input.checked ? enabled.add(key) : enabled.delete(key); visibility(); }); row.append(input, document.createTextNode(label)); $('#system-controls').append(row); }

    $('#explode').addEventListener('input', e => { const value = Number(e.target.value); $('#explode-value').textContent = `${value}%`; for (const mesh of meshes) mesh.position.copy(mesh.userData.base).addScaledVector(mesh.userData.explode, value / 100); });

    $('#view-preset').addEventListener('change', e => view(e.target.value)); $('#reset-view').addEventListener('click', () => { view(); $('#view-preset').value = 'perspective'; });

    $('#isolate').addEventListener('click', () => { isolated = selected; visibility(); }); $('#show-all').addEventListener('click', () => { isolated = null; for (const key of Object.keys(groups)) enabled.add(key); document.querySelectorAll('[data-system]').forEach(e => e.checked = true); visibility(); }); $('#clear-selection').addEventListener('click', () => select(null));

    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(); let down;

    renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }); renderer.domElement.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const rect = renderer.domElement.getBoundingClientRect(); pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(meshes.filter(m => m.visible), false)[0]; select(hit?.object.userData.key || null); });

    new ResizeObserver(resize).observe(container); resize(); view(); visibility(); $('#loading').hidden = true; viewerReady = true; viewerState = { resize };

    function frame() {
      requestAnimationFrame(frame); if (!$('#design-page').classList.contains('hidden')) {
        controls.update(); renderer.setScissorTest(false); renderer.setViewport(0, 0, container.clientWidth, container.clientHeight); renderer.clear(); renderer.render(scene, camera);

        gizmoCamera.position.copy(camera.position).sub(controls.target).normalize().multiplyScalar(5); gizmoCamera.lookAt(0, 0, 0); renderer.clearDepth(); renderer.setViewport(16, 58, 84, 84); renderer.setScissor(16, 58, 84, 84); renderer.setScissorTest(true); renderer.render(gizmoScene, gizmoCamera); renderer.setScissorTest(false);
      }
    } frame();

  } catch (error) { console.error(error); $('#loading').textContent = 'The 3D view could not start. Please use a browser with WebGL enabled and reload.'; viewerStarting = false; }

}

