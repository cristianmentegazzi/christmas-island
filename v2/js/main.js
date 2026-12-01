
import * as THREE from 'three';

const game = document.getElementById('game');
const loading = document.getElementById('loading');

// SCENA
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071323);
scene.fog = new THREE.FogExp2(0x071323, 0.0028);

// TELECAMERA
const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 3, 12);

// RENDERER
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

game.appendChild(renderer.domElement);

// ILLUMINAZIONE
scene.add(new THREE.AmbientLight(0x9aafd0, 1.25));

const moonLight = new THREE.DirectionalLight(0xd0e0ff, 1.8);
moonLight.position.set(-50, 90, 40);
scene.add(moonLight);

// PALETTE DEL TERRENO
const lowSnow = new THREE.Color(0x829bb5);
const middleSnow = new THREE.Color(0xc5d5e5);
const highSnow = new THREE.Color(0xf1f5fa);

// MONTAGNE
const peaks = [
  [-175, -190, 75, 55],
  [-105, -225, 95, 48],
  [-25, -205, 70, 50],
  [75, -225, 105, 55],
  [165, -185, 85, 55],
  [215, -75, 75, 50],
  [210, 65, 95, 55],
  [150, 190, 80, 55],
  [45, 220, 100, 55],
  [-70, 210, 85, 50],
  [-175, 160, 95, 55],
  [-220, 30, 75, 50],
  [-210, -85, 90, 55]
];

// ALTEZZA DEL TERRENO
function terrainHeight(x, z) {
  let height = -1.5;

  // Piccole ondulazioni della vallata
  height += Math.sin(x * 0.035) * 1.2;
  height += Math.cos(z * 0.028) * 1.5;
  height += Math.sin((x + z) * 0.018) * 1.3;

  // Formazione delle montagne
  let mountainHeight = 0;

  for (const peak of peaks) {
    const dx = x - peak[0];
    const dz = z - peak[1];
    const distance = Math.sqrt(dx * dx + dz * dz);

    const influence = Math.exp(
      -(distance * distance) / (2 * peak[3] * peak[3])
    );

    mountainHeight = Math.max(
      mountainHeight,
      peak[2] * influence
    );
  }

  return height + mountainHeight;
}

// CREAZIONE DEL TERRENO
const terrainGeometry = new THREE.PlaneGeometry(
  600,
  600,
  220,
  220
);

const terrainPositions = terrainGeometry.attributes.position;
const terrainColors = [];

for (let i = 0; i < terrainPositions.count; i++) {
  const x = terrainPositions.getX(i);
  const z = -terrainPositions.getY(i);

  const height = terrainHeight(x, z);

  terrainPositions.setZ(i, height);

  const color = new THREE.Color();

  if (height < 5) {
    color.copy(lowSnow).lerp(
      middleSnow,
      THREE.MathUtils.clamp((height + 2) / 7, 0, 1)
    );
  } else {
    color.copy(middleSnow).lerp(
      highSnow,
      THREE.MathUtils.clamp((height - 5) / 55, 0, 1)
    );
  }

  terrainColors.push(color.r, color.g, color.b);
}

terrainGeometry.setAttribute(
  'color',
  new THREE.Float32BufferAttribute(terrainColors, 3)
);

terrainGeometry.rotateX(-Math.PI / 2);
terrainGeometry.computeVertexNormals();

const terrainMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.96,
  metalness: 0
});

const terrain = new THREE.Mesh(
  terrainGeometry,
  terrainMaterial
);

scene.add(terrain);

// LUNA
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(7, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xfff0ce })
);

moon.position.set(-55, 75, -130);
scene.add(moon);

// STELLE
const starPositions = [];

for (let i = 0; i < 700; i++) {
  starPositions.push(
    (Math.random() - 0.5) * 400,
    Math.random() * 130 + 20,
    (Math.random() - 0.5) * 400
  );
}

const starGeometry = new THREE.BufferGeometry();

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

// NEVE CHE CADE
const snowCount = 1400;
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

// ANIMAZIONE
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

// ADATTAMENTO ALLO SCHERMO
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// FINE CARICAMENTO
loading.style.display = 'none';
