
import * as THREE from 'three';

const game = document.getElementById('game');
const loading = document.getElementById('loading');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071323);
scene.fog = new THREE.FogExp2(0x071323, 0.008);

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 3, 12);

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

game.appendChild(renderer.domElement);

// Illuminazione
scene.add(new THREE.AmbientLight(0x8da9d1, 1.1));

const moonLight = new THREE.DirectionalLight(0xc5d9ff, 1.5);
moonLight.position.set(-30, 60, 20);
scene.add(moonLight);

// Terreno innevato
const groundGeometry = new THREE.PlaneGeometry(500, 500, 40, 40);
const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0xe4edf5,
  roughness: 0.95
});

const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.5;
scene.add(ground);

// Luna
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(7, 24, 24),
  new THREE.MeshBasicMaterial({ color: 0xfff0ce })
);

moon.position.set(-55, 75, -130);
scene.add(moon);

// Stelle
const starGeometry = new THREE.BufferGeometry();
const starPositions = [];

for (let i = 0; i < 700; i++) {
  starPositions.push(
    (Math.random() - 0.5) * 400,
    Math.random() * 130 + 20,
    (Math.random() - 0.5) * 400
  );
}

starGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(starPositions, 3)
);

const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.8
  })
);

scene.add(stars);

// Neve
const snowCount = 1800;
const snowPositions = [];

for (let i = 0; i < snowCount; i++) {
  snowPositions.push(
    (Math.random() - 0.5) * 180,
    Math.random() * 90,
    (Math.random() - 0.5) * 180
  );
}

const snowGeometry = new THREE.BufferGeometry();

snowGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(snowPositions, 3)
);

const snow = new THREE.Points(
  snowGeometry,
  new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.35,
    transparent: true,
    opacity: 0.85
  })
);

scene.add(snow);

// Animazione
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const positions = snow.geometry.attributes.position;

  for (let i = 0; i < snowCount; i++) {
    positions.array[i * 3 + 1] -= delta * 3;

    if (positions.array[i * 3 + 1] < 0) {
      positions.array[i * 3 + 1] = 90;
    }
  }

  positions.needsUpdate = true;

  renderer.render(scene, camera);
}

animate();

// Adattamento allo schermo
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Fine caricamento
loading.style.display = 'none';
