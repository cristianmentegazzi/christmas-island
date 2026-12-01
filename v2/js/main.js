
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const game = document.getElementById('game');
const loading = document.getElementById('loading');

// =====================================
// SCENA E TELECAMERA
// =====================================

const scene = new THREE.Scene();

scene.fog = new THREE.FogExp2(0x071323, 0.0012);

// TELECAMERA IN PRIMA PERSONA
const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 3, 12);
camera.lookAt(0, 5, -30);

// SKYBOX PANORAMICA 360°
const skyTexture = new THREE.TextureLoader().load(
new URL('../assets/night-sky-8k.jpg', import.meta.url).href,
  undefined,
  undefined,
  (error) => console.error('Errore caricamento skybox:', error)
);

skyTexture.mapping = THREE.EquirectangularReflectionMapping;
skyTexture.colorSpace = THREE.SRGBColorSpace;

scene.background = skyTexture;
scene.backgroundIntensity = 0.45;
// LUNA
const moonGeometry = new THREE.SphereGeometry(12, 32, 32);
const moonMaterial = new THREE.MeshBasicMaterial({
  color: 0xfff2d6
});

const moon = new THREE.Mesh(moonGeometry, moonMaterial);
moon.position.set(80, 220, -450);
scene.add(moon);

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
 // WINTER CABIN - MODELLO 3D GLB
 // =====================================

const cabinLoader = new GLTFLoader();

cabinLoader.load(
  new URL('../assets/winter-cabin.glb', import.meta.url).href,

  (gltf) => {
    const cabinModel = gltf.scene;

    // Calcola le dimensioni originali
    const originalBounds = new THREE.Box3().setFromObject(cabinModel);
    const originalSize = originalBounds.getSize(new THREE.Vector3());

    // Adatta la larghezza dello chalet a circa 18 metri
    const targetWidth = 18;
    const scale = targetWidth / originalSize.x;

    cabinModel.scale.setScalar(scale);

    // Ricalcola le dimensioni dopo il ridimensionamento
    const bounds = new THREE.Box3().setFromObject(cabinModel);
    const center = bounds.getCenter(new THREE.Vector3());

    // Posiziona la base sul terreno e centra il modello
    cabinModel.position.set(
      -center.x,
      terrainHeight(0, -42) - bounds.min.y,
      -42 - center.z
    );

    scene.add(cabinModel);

    console.log('Winter Cabin caricata correttamente!');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento Winter Cabin:', error);
  }
);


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
// WINTER CABIN - CHALET MODERNO
// =====================================

const cabin = new THREE.Group();

const cabinX = 0;
const cabinZ = -42;
const cabinGround = terrainHeight(cabinX, cabinZ);

// MATERIALI
const woodMaterial = new THREE.MeshStandardMaterial({
  color: 0x59402f,
  roughness: 0.85
});

const darkWoodMaterial = new THREE.MeshStandardMaterial({
  color: 0x30251f,
  roughness: 0.9
});

const stoneMaterial = new THREE.MeshStandardMaterial({
  color: 0x65666a,
  roughness: 1
});

const glassMaterial = new THREE.MeshStandardMaterial({
  color: 0xffc879,
  emissive: 0xff9b42,
  emissiveIntensity: 1.5,
  roughness: 0.25
});

const roofMaterial = new THREE.MeshStandardMaterial({
  color: 0x292f39,
  roughness: 0.95
});

const roofSnowMaterial = new THREE.MeshStandardMaterial({
  color: 0xe9f2fa,
  roughness: 1
});

// FUNZIONE PER CREARE BOX
function cabinBox(width, height, depth, material, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material
  );

  mesh.position.set(x, y, z);
  cabin.add(mesh);

  return mesh;
}

// BASAMENTO IN PIETRA
cabinBox(
  19, 0.8, 15,
  stoneMaterial,
  0, 0.4, 0
);

// PAVIMENTO
cabinBox(
  17.5, 0.35, 13.5,
  darkWoodMaterial,
  0, 0.95, 0
);

// PARETI PRINCIPALI
cabinBox(
  17, 7, 13,
  woodMaterial,
  0, 4.5, 0
);

// FASCE DECORATIVE IN LEGNO
for (const y of [2, 6.8, 8]) {
  cabinBox(
    17.4, 0.22, 13.3,
    darkWoodMaterial,
    0, y, 0
  );
}

// TETTO SPIovente
const roofAngle = Math.atan2(3.5, 9.5);

const leftRoof = cabinBox(
  10.2, 0.65, 15.5,
  roofMaterial,
  -4.7, 9.7, 0
);
leftRoof.rotation.z = roofAngle;

const rightRoof = cabinBox(
  10.2, 0.65, 15.5,
  roofMaterial,
  4.7, 9.7, 0
);
rightRoof.rotation.z = -roofAngle;

// NEVE SUL TETTO
const leftSnow = cabinBox(
  10.3, 0.22, 15.7,
  roofSnowMaterial,
  -4.7, 10.05, 0
);
leftSnow.rotation.z = roofAngle;

const rightSnow = cabinBox(
  10.3, 0.22, 15.7,
  roofSnowMaterial,
  4.7, 10.05, 0
);
rightSnow.rotation.z = -roofAngle;

// COLMO DEL TETTO
cabinBox(
  0.8, 0.8, 15.8,
  darkWoodMaterial,
  0, 11.45, 0
);

// PORTA D'INGRESSO
cabinBox(
  2.4, 4.2, 0.25,
  darkWoodMaterial,
  0, 3.1, 6.65
);

// VETRO DELLA PORTA
cabinBox(
  1.25, 2.5, 0.08,
  glassMaterial,
  0, 3.45, 6.81
);

// MANIGLIA
const handle = new THREE.Mesh(
  new THREE.SphereGeometry(0.13, 12, 12),
  new THREE.MeshStandardMaterial({
    color: 0xd7b66b,
    metalness: 0.75,
    roughness: 0.25
  })
);
handle.position.set(0.8, 2.8, 6.92);
cabin.add(handle);

// FINESTRE FRONTALI
for (const x of [-5.2, 5.2]) {
  cabinBox(
    3.2, 2.7, 0.18,
    darkWoodMaterial,
    x, 4.7, 6.62
  );

  cabinBox(
    2.8, 2.3, 0.1,
    glassMaterial,
    x, 4.7, 6.74
  );

  cabinBox(
    0.12, 2.3, 0.12,
    darkWoodMaterial,
    x, 4.7, 6.82
  );

  cabinBox(
    2.8, 0.12, 0.12,
    darkWoodMaterial,
    x, 4.7, 6.82
  );
}

// FINESTRE LATERALI
for (const side of [-1, 1]) {
  cabinBox(
    0.15, 2.4, 3.5,
    darkWoodMaterial,
    side * 8.55, 4.8, -1
  );

  cabinBox(
    0.08, 2.0, 3.1,
    glassMaterial,
    side * 8.65, 4.8, -1
  );
}

// COMIGNOLO IN PIETRA
cabinBox(
  1.5, 4.5, 1.5,
  stoneMaterial,
  -6, 12, -3
);

// CAPPELLO DEL CAMINO
cabinBox(
  2.1, 0.35, 2.1,
  darkWoodMaterial,
  -6, 14.3, -3
);

// TERRAZZA
cabinBox(
  20, 0.35, 5,
  darkWoodMaterial,
  0, 0.85, 10
);

// PILASTRI DELLA TERRAZZA
for (const x of [-8.5, 8.5]) {
  cabinBox(
    0.35, 3.5, 0.35,
    woodMaterial,
    x, 2.6, 11.8
  );
}

// RINGHIERA
cabinBox(
  17, 0.18, 0.2,
  darkWoodMaterial,
  0, 2.5, 11.8
);

// LANTERNE ESTERNE
for (const x of [-7, 7]) {
  cabinBox(
    0.55, 0.8, 0.4,
    darkWoodMaterial,
    x, 5.7, 7.1
  );

  const lanternLight = new THREE.PointLight(
    0xffbd70, 18, 14
  );

  lanternLight.position.set(x, 5.8, 8);
  cabin.add(lanternLight);
}

// LUCE CALDA DELLO CHALET
const cabinLight = new THREE.PointLight(
  0xffbd7a, 45, 35
);

cabinLight.position.set(0, 5, 4);
cabin.add(cabinLight);

// POSIZIONAMENTO NELLA VALLATA
cabin.position.set(
  cabinX,
  cabinGround - 0.2,
  cabinZ
);

scene.add(cabin);


// =====================================
// NEVE CHE CADE - FIOCCHI MORBIDI
// =====================================

const snowTextureCanvas = document.createElement('canvas');
snowTextureCanvas.width = 64;
snowTextureCanvas.height = 64;

const snowContext = snowTextureCanvas.getContext('2d');

const snowGradient = snowContext.createRadialGradient(
  32, 32, 1,
  32, 32, 31
);

snowGradient.addColorStop(0, 'rgba(255,255,255,1)');
snowGradient.addColorStop(0.35, 'rgba(255,255,255,0.9)');
snowGradient.addColorStop(0.7, 'rgba(255,255,255,0.3)');
snowGradient.addColorStop(1, 'rgba(255,255,255,0)');

snowContext.fillStyle = snowGradient;
snowContext.fillRect(0, 0, 64, 64);

const snowTexture = new THREE.CanvasTexture(snowTextureCanvas);

const snowSystems = [];

const snowLayers = [
  { count: 450, size: 0.65, speed: 1.5 },
  { count: 400, size: 1.0, speed: 2.2 },
  { count: 250, size: 1.5, speed: 2.8 }
];

for (const layer of snowLayers) {
  const positions = [];

  for (let i = 0; i < layer.count; i++) {
    positions.push(
      (random() - 0.5) * 180,
      random() * 90,
      (random() - 0.5) * 180
    );
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );

  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: layer.size,
    map: snowTexture,
    transparent: true,
    opacity: 0.8,
    alphaTest: 0.01,
    depthWrite: false,
    sizeAttenuation: true
  });

  const particles = new THREE.Points(geometry, material);

  scene.add(particles);

  snowSystems.push({
    particles,
    count: layer.count,
    speed: layer.speed
  });
}

// =====================================
// ANIMAZIONE
// =====================================

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  for (const system of snowSystems) {
    const positions = system.particles.geometry.attributes.position;

    for (let i = 0; i < system.count; i++) {
      const index = i * 3;

      // Caduta verticale
      positions.array[index + 1] -= system.speed * delta;

      // Leggero movimento del vento
      positions.array[index] +=
        Math.sin(elapsed * 0.7 + i * 0.15) * delta * 0.45;

      positions.array[index + 2] +=
        Math.cos(elapsed * 0.5 + i * 0.12) * delta * 0.3;

      // Ricomincia dall'alto quando raggiunge il terreno
      if (positions.array[index + 1] < 0) {
        positions.array[index + 1] = 90;
        positions.array[index] = (random() - 0.5) * 180;
        positions.array[index + 2] = (random() - 0.5) * 180;
      }
    }

    positions.needsUpdate = true;
  }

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
