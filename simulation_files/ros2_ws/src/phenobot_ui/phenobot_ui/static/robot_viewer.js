import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const container = document.getElementById('robot3d');
const loadingEl = document.getElementById('modelLoading');
const resetViewButton = document.getElementById('resetViewButton');

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 20);
camera.up.set(0, 0, 1); // ROS convention: Z is up

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
container.appendChild(renderer.domElement);

// Lighting is deliberately simple so this remains light on the Raspberry Pi 5.
scene.add(new THREE.HemisphereLight(0xcbd9e7, 0x12171d, 2.3));

const keyLight = new THREE.DirectionalLight(0xffffff, 3.0);
keyLight.position.set(2.0, -1.6, 3.0);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x8fb7d7, 1.1);
fillLight.position.set(-1.5, 1.5, 1.2);
scene.add(fillLight);

const robotGroup = new THREE.Group();
scene.add(robotGroup);

const baseMaterial = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0.79216, 0.81961, 0.93333),
  roughness: 0.62,
  metalness: 0.16,
});

const wheelMaterialTemplate = new THREE.MeshStandardMaterial({
  color: new THREE.Color(0.18, 0.20, 0.22),
  roughness: 0.82,
  metalness: 0.04,
});

let baseMesh = null;
const wheelMeshes = [null, null, null, null]; // LF, RF, LB, RB

const loader = new STLLoader();

function loadStl(url, material, position = [0, 0, 0]) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (geometry) => {
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position[0], position[1], position[2]);
        robotGroup.add(mesh);
        resolve(mesh);
      },
      undefined,
      reject,
    );
  });
}

// Exact visual origins from the supplied PhenoBot v4 Xacro.
const MODEL_PARTS = [
  {
    name: 'base',
    url: '/static/models/base_link_ui.STL',
    position: [0, 0, 0],
  },
  {
    name: 'LF',
    index: 0,
    url: '/static/models/left_front_wheel.STL',
    position: [0.42174, 0.22719, -0.32294],
  },
  {
    name: 'RF',
    index: 1,
    url: '/static/models/right_front_wheel.STL',
    position: [0.42111, -0.22719, -0.32294],
  },
  {
    name: 'LB',
    index: 2,
    url: '/static/models/left_back_wheel.STL',
    position: [-0.42095, 0.22723, -0.32294],
  },
  {
    name: 'RB',
    index: 3,
    url: '/static/models/right_back_wheel.STL',
    position: [-0.42174, -0.22719, -0.32294],
  },
];

// A cheap fake contact shadow: one transparent textured plane, no realtime shadows.
function addGroundShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  gradient.addColorStop(0, 'rgba(0,0,0,0.50)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.20)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // PlaneGeometry is created in XY, which is exactly what we want with Z-up.
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.25), material);
  shadow.position.z = -0.454;
  scene.add(shadow);
}

addGroundShadow();

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 0.85;
controls.maxDistance = 3.2;
controls.minPolarAngle = 0.28;
controls.maxPolarAngle = Math.PI * 0.48;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.45;

function resetCamera() {
  camera.position.set(1.62, -1.48, 0.88);
  controls.target.set(0, 0, -0.08);
  controls.update();
}

resetCamera();
resetViewButton.addEventListener('click', resetCamera);

function resizeRenderer() {
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

const resizeObserver = new ResizeObserver(resizeRenderer);
resizeObserver.observe(container);
resizeRenderer();

function motorVisual(mesh, state) {
  if (!mesh || !state) return;

  const status = String(state.status || 'UNKNOWN').toUpperCase();
  const enabled = Boolean(state.enabled);

  if (status !== 'OK') {
    mesh.material.emissive.setHex(0x4b0808);
    mesh.material.emissiveIntensity = 0.85;
  } else if (enabled) {
    mesh.material.emissive.setHex(0x063d25);
    mesh.material.emissiveIntensity = 0.52;
  } else {
    mesh.material.emissive.setHex(0x000000);
    mesh.material.emissiveIntensity = 0;
  }
}

window.phenobotViewer = {
  setMotorStates(states) {
    for (let i = 0; i < wheelMeshes.length; i++) {
      motorVisual(wheelMeshes[i], states?.[i]);
    }
  },

  setEmergencyStop(active) {
    if (!baseMesh) return;
    if (active) {
      baseMesh.material.emissive.setHex(0x4d0909);
      baseMesh.material.emissiveIntensity = 0.55;
    } else {
      baseMesh.material.emissive.setHex(0x000000);
      baseMesh.material.emissiveIntensity = 0;
    }
  },

  resetView: resetCamera,
};

async function loadRobot() {
  try {
    baseMesh = await loadStl(
      MODEL_PARTS[0].url,
      baseMaterial,
      MODEL_PARTS[0].position,
    );

    await Promise.all(
      MODEL_PARTS.slice(1).map(async (part) => {
        // Clone material so each wheel can indicate its own motor state.
        const material = wheelMaterialTemplate.clone();
        const mesh = await loadStl(part.url, material, part.position);
        wheelMeshes[part.index] = mesh;
      }),
    );

    loadingEl.classList.add('hidden');
  } catch (error) {
    console.error('Failed to load PhenoBot 3D model:', error);
    loadingEl.textContent = '3D model failed to load';
    loadingEl.classList.add('error');
  }
}

loadRobot();

let animationFrame = null;
function animate() {
  controls.update();
  renderer.render(scene, camera);
  animationFrame = requestAnimationFrame(animate);
}
animate();

window.addEventListener('pagehide', () => {
  if (animationFrame !== null) cancelAnimationFrame(animationFrame);
  resizeObserver.disconnect();
  renderer.dispose();
});
