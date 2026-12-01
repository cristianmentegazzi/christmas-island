
import * as THREE from 'three';

const game = document.getElementById('game');
const loading = document.getElementById('loading');

// =====================================
// SCENA E TELECAMERA
// =====================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030916);
scene.fog = new THREE.FogExp2(0x071323, 0.0012);

 // CIELO NOTTURNO CON GRADIENTE
const skyGeometry = new THREE.SphereGeometry(900, 32, 24);

const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,

  vertexShader: `
    varying vec3 vPosition;

    void main() {
      vPosition = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: `
    varying vec3 vPosition;

    void main() {
      float height = normalize(vPosition).y;

      vec3 horizon = vec3(0.12, 0.19, 0.32);
      vec3 middle = vec3(0.025, 0.055, 0.12);
      vec3 zenith = vec3(0.004, 0.009, 0.025);

      vec3 color = mix(
        middle,
        horizon,
        smoothstep(-0.15, 0.25, height)
      );

      color = mix(
        color,
        zenith,
        smoothstep(0.25, 0.85, height)
      );

      gl_FragColor = vec4(color, 1.0);
    }
  `
});

const sky = new THREE.Mesh(skyGeometry, skyMaterial);
scene.add(sky);

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 3, 12);

// =====================================
// RENDERER OTTIMIZZATO
// =====================================

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

game.appendChild(renderer.domElement);

// =====================================
// ILLUMINAZIONE NOTTURNA
// =====================================

scene.add(new THREE.AmbientLight(0x9aafd0, 1.25));

const moonLight = new THREE.DirectionalLight(0xd0e0ff, 1.8);
moonLight.position.set(-50, 90, 40);
scene.add(moonLight);

// =====================================
// MONTAGNE ALPINE
// =====================================

const peaks = [
  [-175, -190, 110, 65, 1],
  [-105, -225, 135, 58, 2],
  [-25, -205, 100, 58, 3],
  [75, -225, 145, 65, 4],
  [165, -185, 115, 60, 5],
  [215, -75, 110, 55, 6],
  [210, 65, 135, 65, 7],
  [150, 190, 115, 60, 8],
  [45, 220, 145, 65, 9],
  [-70, 210, 115, 58, 10],
  [-175, 160, 130, 65, 11],
  [-220, 30, 105, 55, 12],
  [-210, -85, 125, 60, 13]
];

function terrainHeight(x, z) {
  let height = -1.5;

  // Ondulazioni naturali della vallata
  height += Math.sin(x * 0.035) * 1.2;
  height += Math.cos(z * 0.028) * 1.5;
  height += Math.sin((x + z) * 0.018) * 1.3;
  height += Math.sin(x * 0.11 + z * 0.08) * 0.35;

  let mountainHeight = 0;

  for (const peak of peaks) {
    const dx = x - peak[0];
    const dz = z - peak[1];

    const distance = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dz, dx);

    // Profili irregolari delle montagne
    const irregularity =
      1
      + Math.sin(angle * 5 + peak[4]) * 0.12
      + Math.sin(angle * 9 + peak[4] * 2) * 0.06
      + Math.sin(angle * 13 + peak[4]) * 0.025;

    const radius = peak[3] * irregularity;

    const normalizedDistance = distance / radius;

    if (normalizedDistance < 3.2) {
      const influence = Math.exp(
        -Math.pow(normalizedDistance, 1.55)
      );

      const ridgeNoise =
        1
        + Math.sin(x * 0.09 + peak[4]) * 0.025
        + Math.cos(z * 0.12 + peak[4]) * 0.025;

      const mountain =
        peak[2] * influence * ridgeNoise;

      mountainHeight = Math.max(
        mountainHeight,
        mountain
      );
    }
  }

  return height + mountainHeight;
}

// =====================================
// TERRENO INNEVATO
// =====================================

const terrainGeometry = new THREE.PlaneGeometry(
  600,
  600,
  220,
  220
);

const terrainPositions = terrainGeometry.attributes.position;
const terrainColors = [];

const lowSnow = new THREE.Color(0x8199b3);
const middleSnow = new THREE.Color(0xc5d5e5);
const highSnow = new THREE.Color(0xf1f5fa);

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
      THREE.MathUtils.clamp((height - 5) / 65, 0, 1)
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

const terrain = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96
  })
);

scene.add(terrain);

// =====================================
// FORESTA DI ABETI
// =====================================

const treeCount = 650;

const trunkGeometry = new THREE.CylinderGeometry(
  0.13,
  0.2,
  1,
  5
);

const trunkMaterial = new THREE.MeshStandardMaterial({
  color: 0x493326,
  roughness: 1
});

const trunkMesh = new THREE.InstancedMesh(
  trunkGeometry,
  trunkMaterial,
  treeCount
);

const pineGeometry = new THREE.ConeGeometry(1, 2, 7);

const pineMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x183e32, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x20503d, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x294e43, roughness: 1 })
];

const snowMaterials = [
  new THREE.MeshStandardMaterial({ color: 0xdce9f2, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0xc9d9e8, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0xe9f1f7, roughness: 1 })
];

const pineMeshes = pineMaterials.map(material =>
  new THREE.InstancedMesh(pineGeometry, material, treeCount * 3)
);

const snowMeshes = snowMaterials.map(material =>
  new THREE.InstancedMesh(pineGeometry, material, treeCount * 3)
);

const dummy = new THREE.Object3D();

// Generatore casuale ripetibile
let seed = 123456;

function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

let placedTrees = 0;

for (let i = 0; i < treeCount; i++) {
  const x = (random() - 0.5) * 260;
  const z = (random() - 0.5) * 260;

  const distanceFromCenter = Math.sqrt(x * x + z * z);
  const groundHeight = terrainHeight(x, z);

  // Lascia libera la zona centrale della vallata
  if (distanceFromCenter < 28) continue;

  // Evita le cime più ripide
  if (groundHeight > 22) continue;

  const size = 1.5 + random() * 1.8;
  const rotation = random() * Math.PI * 2;

  // Tronco
  dummy.position.set(
    x,
    groundHeight + size * 0.45,
    z
  );

  dummy.rotation.set(0, rotation, 0);
  dummy.scale.set(size * 0.12, size * 0.9, size * 0.12);
  dummy.updateMatrix();

  trunkMesh.setMatrixAt(placedTrees, dummy.matrix);

  // Tre livelli di rami
  for (let layer = 0; layer < 3; layer++) {
    const index = placedTrees * 3 + layer;

    const layerScale = [0.85, 0.67, 0.48][layer];
    const layerHeight = [0.9, 1.55, 2.15][layer] * size;

    dummy.position.set(
      x,
      groundHeight + layerHeight,
      z
    );

    dummy.rotation.set(0, rotation, 0);

    dummy.scale.set(
      size * layerScale,
      size * layerScale,
      size * layerScale
    );

    dummy.updateMatrix();
    pineMeshes[layer].setMatrixAt(index, dummy.matrix);

    // Strato di neve sopra i rami
    dummy.position.y += size * 0.12;
    dummy.scale.set(
      size * layerScale * 0.78,
      size * layerScale * 0.82,
      size * layerScale * 0.78
    );

    dummy.updateMatrix();
    snowMeshes[layer].setMatrixAt(index, dummy.matrix);
  }

  placedTrees++;
}

// Aggiunge alla scena soltanto gli alberi effettivamente creati
trunkMesh.count = placedTrees;

for (const mesh of pineMeshes) {
  mesh.count = placedTrees * 3;
}

for (const mesh of snowMeshes) {
  mesh.count = placedTrees * 3;
}

scene.add(trunkMesh);

for (const mesh of pineMeshes) scene.add(mesh);
for (const mesh of snowMeshes) scene.add(mesh);


// =====================================
// LUNA
// =====================================

const moonGroup = new THREE.Group();

// Sfera lunare
const moonGeometry = new THREE.SphereGeometry(9, 48, 48);

const moonMaterial = new THREE.MeshStandardMaterial({
  color: 0xe9e3d5,
  roughness: 1,
  metalness: 0
});

const moon = new THREE.Mesh(moonGeometry, moonMaterial);

// Posizionata molto lontano, dietro le montagne
moonGroup.position.set(-55, 280, -390);

moonGroup.add(moon);
scene.add(moonGroup);

// Luce lunare
const moonGlow = new THREE.PointLight(
  0xc4d8ff,
  450,
  500,
  2
);

moonGlow.position.set(-55, 280, -370);
scene.add(moonGlow);

// Alone luminoso della luna
const glowGeometry = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: (() => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;

      const context = canvas.getContext('2d');

      const gradient = context.createRadialGradient(
        64, 64, 5,
        64, 64, 64
      );

      gradient.addColorStop(0, 'rgba(220,230,255,0.28)');
      gradient.addColorStop(0.35, 'rgba(180,205,255,0.10)');
      gradient.addColorStop(1, 'rgba(100,140,200,0)');

      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);

      const texture = new THREE.CanvasTexture(canvas);
      return texture;
    })(),
    transparent: true,
    depthWrite: false
  })
);

glowGeometry.position.copy(moonGroup.position);
glowGeometry.scale.set(65, 65, 1);
scene.add(glowGeometry);



 // =====================================
// CIELO STELLATO
// =====================================

const starPositions = [];

for (let i = 0; i < 1100; i++) {
  starPositions.push(
    (random() - 0.5) * 650,
    random() * 190 + 15,
    -280 - random() * 100
  );
}

const starGeometry = new THREE.BufferGeometry();

starGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(starPositions, 3)
);

// Texture circolare per stelle morbide
const starCanvas = document.createElement('canvas');
starCanvas.width = 64;
starCanvas.height = 64;

const starContext = starCanvas.getContext('2d');

const starGradient = starContext.createRadialGradient(
  32, 32, 0,
  32, 32, 30
);

starGradient.addColorStop(0, 'rgba(255,255,255,1)');
starGradient.addColorStop(0.25, 'rgba(230,240,255,0.9)');
starGradient.addColorStop(0.6, 'rgba(200,220,255,0.25)');
starGradient.addColorStop(1, 'rgba(200,220,255,0)');

starContext.fillStyle = starGradient;
starContext.fillRect(0, 0, 64, 64);

const starTexture = new THREE.CanvasTexture(starCanvas);

const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({
    color: 0xffffff,
    map: starTexture,
    transparent: true,
    alphaTest: 0.01,
    depthWrite: false,
    size: 2.2,
    sizeAttenuation: true,
    opacity: 0.9
  })
);

scene.add(stars);


// =====================================
// NEVE CHE CADE
// =====================================

const snowCount = 1400;
const snowPositions = [];

for (let i = 0; i < snowCount; i++) {
  snowPositions.push(
    (random() - 0.5) * 180,
    random() * 90,
    (random() - 0.5) * 180
  );
}

const snowGeometry = new THREE.BufferGeometry();

snowGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(snowPositions, 3)
);

const fallingSnow = new THREE.Points(
  snowGeometry,
  new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.35,
    transparent: true,
    opacity: 0.85
  })
);

scene.add(fallingSnow);

// =====================================
// ANIMAZIONE
// =====================================

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const positions = fallingSnow.geometry.attributes.position;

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

// =====================================
// ADATTAMENTO ALLO SCHERMO
// =====================================

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =====================================
// FINE CARICAMENTO
// =====================================

loading.style.display = 'none';
