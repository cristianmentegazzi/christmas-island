import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const game = document.getElementById('game');
const loading = document.getElementById('loading');

// =====================================
// SCENA E TELECAMERA
// =====================================

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x071323, 0.0012);

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 3, 12);
camera.lookAt(0, 5, -30);

// SKYBOX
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
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(12, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xfff2d6 })
);
moon.position.set(80, 220, -450);
scene.add(moon);

// =====================================
// RENDERER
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
// ILLUMINAZIONE ESTERNA
// =====================================

scene.add(new THREE.AmbientLight(0x9aafd0, 1.25));

const moonLight = new THREE.DirectionalLight(0xd0e0ff, 1.8);
moonLight.position.set(-50, 90, 40);
scene.add(moonLight);

// =====================================
// MONTAGNE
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

// Piazzole leggermente spianate sotto gli edifici e gli elementi più grandi.
// Il terreno resta naturale, ma le basi dei modelli non finiscono sospese
// a causa delle piccole ondulazioni della neve.
const terrainPads = [
  { x: 0, z: -42, radius: 17, inner: 11 },
  { x: -34, z: -60, radius: 12, inner: 8 },
  { x: -18, z: -72, radius: 9, inner: 6 },
  { x: 8, z: -78, radius: 16, inner: 11 },
  { x: 38, z: -57, radius: 20, inner: 15 },
  { x: 34, z: -22, radius: 12, inner: 8 },
  { x: -42, z: -25, radius: 13, inner: 9 },
  { x: 0, z: -112, radius: 18, inner: 13 },
  { x: -26, z: -53, radius: 7, inner: 4.5 },
  { x: -13, z: -51, radius: 6, inner: 3.5 },
  { x: -43, z: -67, radius: 7, inner: 4.5 },
  { x: 18, z: -64, radius: 8, inner: 5 },
  { x: 21, z: -91, radius: 9, inner: 6 },
  { x: -49, z: -34, radius: 6, inner: 3.5 },
  { x: -37, z: -36, radius: 6, inner: 3.5 },
  { x: 7, z: -62, radius: 8, inner: 5 }
];

function smoothBlend(a, b, t) {
  const value = THREE.MathUtils.clamp(t, 0, 1);
  return a + (b - a) * value * value * (3 - 2 * value);
}

function rawTerrainHeight(x, z) {
  let height = -1.5;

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

      const mountain = peak[2] * influence * ridgeNoise;
      mountainHeight = Math.max(mountainHeight, mountain);
    }
  }

  return height + mountainHeight;
}

function terrainHeight(x, z) {
  const naturalHeight = rawTerrainHeight(x, z);
  let adjustedHeight = naturalHeight;

  for (const pad of terrainPads) {
    const distance = Math.hypot(x - pad.x, z - pad.z);
    if (distance >= pad.radius) continue;

    const anchorHeight = rawTerrainHeight(pad.x, pad.z);
    const blend = smoothBlend(
      anchorHeight,
      naturalHeight,
      (distance - pad.inner) / (pad.radius - pad.inner)
    );

    adjustedHeight = distance <= pad.inner
      ? anchorHeight
      : blend;
  }

  return adjustedHeight;
}

// =====================================
// TERRENO INNEVATO
// =====================================

const terrainGeometry = new THREE.PlaneGeometry(600, 600, 220, 220);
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
// LOADER MODELLI
// =====================================

const ktx2Loader = new KTX2Loader();

ktx2Loader.setTranscoderPath(
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/'
);

ktx2Loader.detectSupport(renderer);

const cabinLoader = new GLTFLoader();
cabinLoader.setKTX2Loader(ktx2Loader);
cabinLoader.setMeshoptDecoder(MeshoptDecoder);

// =====================================
// SISTEMA COLLISIONI
// =====================================

const exteriorColliders = [];
const interiorColliders = [];
const treeColliders = [];

const playerRadius = 0.45;
let insideChalet = false;

const exteriorEntrancePoint = new THREE.Vector3(0, 0, -28);

function addRectCollider(list, minX, maxX, minZ, maxZ) {
  list.push({
    type: 'rect',
    minX,
    maxX,
    minZ,
    maxZ
  });
}

function addCircleCollider(list, x, z, radius) {
  list.push({
    type: 'circle',
    x,
    z,
    radius
  });
}

function collidesWith(list, x, z) {
  for (const obstacle of list) {
    if (obstacle.type === 'rect') {
      if (
        x + playerRadius > obstacle.minX &&
        x - playerRadius < obstacle.maxX &&
        z + playerRadius > obstacle.minZ &&
        z - playerRadius < obstacle.maxZ
      ) {
        return true;
      }
    }

    if (obstacle.type === 'circle') {
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      const minimumDistance = playerRadius + obstacle.radius;

      if (dx * dx + dz * dz < minimumDistance * minimumDistance) {
        return true;
      }
    }
  }

  return false;
}

function isPositionBlocked(x, z) {
  if (insideChalet) return false;

  return (
    collidesWith(exteriorColliders, x, z) ||
    collidesWith(treeColliders, x, z)
  );
}

// =====================================
// WINTER CABIN ESTERNO
// =====================================

cabinLoader.load(
  new URL('../assets/winter-cabin.glb', import.meta.url).href,

  (gltf) => {
    const cabinModel = gltf.scene;
    cabinModel.name = 'ExteriorCabin';

    const originalBounds = new THREE.Box3().setFromObject(cabinModel);
    const originalSize = originalBounds.getSize(new THREE.Vector3());

    const targetWidth = 18;
    const scale = targetWidth / originalSize.x;

    cabinModel.scale.setScalar(scale);

    const bounds = new THREE.Box3().setFromObject(cabinModel);
    const center = bounds.getCenter(new THREE.Vector3());

    cabinModel.position.set(
      -center.x,
      terrainHeight(0, -42) - bounds.min.y,
      -42 - center.z
    );

    scene.add(cabinModel);
    cabinModel.updateMatrixWorld(true);

    const cabinBounds = new THREE.Box3().setFromObject(cabinModel);

    const minX = cabinBounds.min.x;
    const maxX = cabinBounds.max.x;
    const minZ = cabinBounds.min.z;
    const maxZ = cabinBounds.max.z;

    exteriorEntrancePoint.set(
      (minX + maxX) / 2,
      terrainHeight((minX + maxX) / 2, maxZ + 3.8) + 1.7,
      maxZ + 3.8
    );

    const wallThickness = 0.8;
    const doorwayHalfWidth = 3.2;
    const doorCenterX = (minX + maxX) / 2;

    addRectCollider(
      exteriorColliders,
      minX,
      maxX,
      minZ - wallThickness,
      minZ + wallThickness
    );

    addRectCollider(
      exteriorColliders,
      minX,
      minX + wallThickness,
      minZ,
      maxZ
    );

    addRectCollider(
      exteriorColliders,
      maxX - wallThickness,
      maxX,
      minZ,
      maxZ
    );

    addRectCollider(
      exteriorColliders,
      minX,
      doorCenterX - doorwayHalfWidth,
      maxZ - wallThickness,
      maxZ + wallThickness
    );

    addRectCollider(
      exteriorColliders,
      doorCenterX + doorwayHalfWidth,
      maxX,
      maxZ - wallThickness,
      maxZ + wallThickness
    );

    console.log('Winter Cabin caricata correttamente!');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento Winter Cabin:', error);
  }
);

// =====================================
// INTERNO DELLO CHALET - OPEN PLAN
// =====================================

const interior = new THREE.Group();
interior.name = 'ChaletInterior';
interior.visible = false;

const interiorWood = new THREE.MeshStandardMaterial({
  color: 0x60432f,
  roughness: 0.88
});

const interiorWall = new THREE.MeshStandardMaterial({
  color: 0x72563f,
  roughness: 0.92
});

const interiorDarkWood = new THREE.MeshStandardMaterial({
  color: 0x38271e,
  roughness: 0.86
});

const interiorGlass = new THREE.MeshStandardMaterial({
  color: 0x9bbbd0,
  emissive: 0x243b50,
  emissiveIntensity: 0.35,
  roughness: 0.25,
  transparent: true,
  opacity: 0.28,
  side: THREE.DoubleSide
});

function interiorBox(name, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    material
  );

  mesh.name = name;
  mesh.position.set(x, y, z);
  interior.add(mesh);

  return mesh;
}

// PAVIMENTO E PARETI
interiorBox('InteriorFloor', 18, 0.3, 14, interiorWood, 0, 0, 0);
interiorBox('InteriorBackWall', 18, 8, 0.3, interiorWall, 0, 4, -7);
interiorBox('InteriorLeftWall', 0.3, 8, 14, interiorWall, -9, 4, 0);
interiorBox('InteriorRightWall', 0.3, 8, 14, interiorWall, 9, 4, 0);

// =====================================
// PORTA INTERNA IN LEGNO
// =====================================

// Parete frontale con porta centrale vera.
interiorBox('InteriorFrontLeft', 7.1, 8, 0.3, interiorWall, -5.45, 4, 7);
interiorBox('InteriorFrontRight', 7.1, 8, 0.3, interiorWall, 5.45, 4, 7);
interiorBox('InteriorDoorHeader', 3.9, 0.45, 0.38, interiorDarkWood, 0, 6.05, 7);
// Parete continua sopra l'architrave: elimina il vuoto tra porta e soffitto.
interiorBox('InteriorFrontUpperWall', 18, 1.72, 0.32, interiorWall, 0, 7.14, 7);
interiorBox('InteriorFrontUpperTrim', 18, 0.16, 0.42, interiorDarkWood, 0, 6.34, 6.96);

interiorBox('InteriorDoorJambLeft', 0.22, 6.0, 0.42, interiorDarkWood, -1.98, 3.0, 6.88);
interiorBox('InteriorDoorJambRight', 0.22, 6.0, 0.42, interiorDarkWood, 1.98, 3.0, 6.88);
interiorBox('InteriorDoorThreshold', 4.0, 0.16, 0.75, interiorDarkWood, 0, 0.05, 6.88);

// Anta in legno incernierata.
const doorPivot = new THREE.Group();
doorPivot.name = 'InteriorWoodenDoorPivot';
doorPivot.position.set(-1.78, 0.18, 6.78);
interior.add(doorPivot);

const doorPanel = new THREE.Mesh(
  new THREE.BoxGeometry(3.55, 5.55, 0.2),
  new THREE.MeshStandardMaterial({
    color: 0x513522,
    roughness: 0.9
  })
);

doorPanel.position.set(1.78, 2.78, 0);
doorPanel.castShadow = true;
doorPivot.add(doorPanel);

const doorInset = new THREE.Mesh(
  new THREE.BoxGeometry(2.85, 4.75, 0.07),
  new THREE.MeshStandardMaterial({
    color: 0x704b30,
    roughness: 0.88
  })
);

doorInset.position.set(1.78, 2.78, 0.13);
doorPivot.add(doorInset);

for (const y of [0.65, 4.9]) {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 0.16, 0.1),
    interiorDarkWood
  );

  rail.position.set(1.78, y, 0.19);
  doorPivot.add(rail);
}

for (let i = 0; i < 5; i++) {
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 4.65, 0.025),
    new THREE.MeshStandardMaterial({
      color: i % 2 ? 0x513522 : 0x795335,
      roughness: 0.95
    })
  );

  plank.position.set(0.55 + i * 0.61, 2.78, 0.18);
  doorPivot.add(plank);
}

const doorHandle = new THREE.Mesh(
  new THREE.SphereGeometry(0.105, 12, 12),
  new THREE.MeshStandardMaterial({
    color: 0xc49a48,
    metalness: 0.75,
    roughness: 0.28
  })
);

doorHandle.position.set(3.18, 2.75, 0.27);
doorPivot.add(doorHandle);

const doorHingeMaterial = new THREE.MeshStandardMaterial({
  color: 0xb58a4d,
  metalness: 0.65,
  roughness: 0.35
});

for (const y of [0.85, 2.8, 4.75]) {
  const hinge = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.34, 0.08),
    doorHingeMaterial
  );

  hinge.position.set(0.08, y, 0.17);
  doorPivot.add(hinge);
}

let doorTargetAngle = 0;

// =====================================
// SOFFITTO E TRAVI
// =====================================

interiorBox('InteriorCeiling', 18, 0.3, 14, interiorDarkWood, 0, 8, 0);

for (const z of [-5.2, -1.8, 1.8, 5.2]) {
  interiorBox(
    'InteriorCeilingBeam',
    18,
    0.22,
    0.28,
    interiorDarkWood,
    0,
    7.72,
    z
  );
}

// =====================================
// FINESTRE
// =====================================

for (const side of [-1, 1]) {
  for (const z of [-3.1, 2.7]) {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 2.8),
      interiorGlass
    );

    pane.position.set(side * 8.82, 4.25, z);
    pane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    interior.add(pane);

    interiorBox('WindowFrameTop', 0.22, 0.18, 3.7, interiorDarkWood, side * 8.78, 5.72, z);
    interiorBox('WindowFrameBottom', 0.22, 0.18, 3.7, interiorDarkWood, side * 8.78, 2.78, z);
    interiorBox('WindowFrameLeft', 0.22, 3.0, 0.18, interiorDarkWood, side * 8.78, 4.25, z - 1.75);
    interiorBox('WindowFrameRight', 0.22, 3.0, 0.18, interiorDarkWood, side * 8.78, 4.25, z + 1.75);
  }
}

// =====================================
// MENSOLE IN LEGNO
// =====================================

const shelfWood = new THREE.MeshStandardMaterial({
  color: 0x4a3021,
  roughness: 0.88
});

// Mensole più profonde, con supporti visibili e composizione sfalsata.
for (const shelf of [
  { y: 2.55, z: -3.55, length: 2.6 },
  { y: 3.72, z: -0.15, length: 2.2 },
  { y: 2.75, z: 3.05, length: 1.8 }
]) {
  interiorBox('WallShelf', 0.72, 0.14, shelf.length, shelfWood, -8.38, shelf.y, shelf.z);
  for (const offset of [-shelf.length * 0.32, shelf.length * 0.32]) {
    interiorBox('ShelfBracket', 0.42, 0.12, 0.12, interiorDarkWood, -8.60, shelf.y - 0.20, shelf.z + offset);
  }
}

// =====================================
// ILLUMINAZIONE INTERNA
// =====================================

interior.add(new THREE.AmbientLight(0xffc98a, 1.35));

const interiorMainLight = new THREE.PointLight(0xffc78a, 2.5, 24);
interiorMainLight.position.set(0, 6.5, 0);
interior.add(interiorMainLight);

const interiorFireLight = new THREE.PointLight(0xff8a35, 3.5, 13);
interiorFireLight.position.set(0, 2.0, -5.2);
interior.add(interiorFireLight);

// =====================================
// LAMPADARIO SOSPESO
// Non è presente un modello GLB di lampadario nell'archivio: viene creato
// un lampadario semplice in ottone, con cinque luci calde.
// =====================================

const chandelierMetal = new THREE.MeshStandardMaterial({
  color: 0x9a7138,
  metalness: 0.72,
  roughness: 0.3
});
const chandelierGlow = new THREE.MeshStandardMaterial({
  color: 0xffe0a1,
  emissive: 0xffb94f,
  emissiveIntensity: 1.8,
  roughness: 0.35
});

const chandelierChain = new THREE.Mesh(
  new THREE.CylinderGeometry(0.035, 0.035, 0.95, 10),
  chandelierMetal
);
chandelierChain.position.set(0, 7.32, 0);
interior.add(chandelierChain);

const chandelierHub = new THREE.Mesh(
  new THREE.SphereGeometry(0.22, 16, 12),
  chandelierMetal
);
chandelierHub.position.set(0, 6.78, 0);
interior.add(chandelierHub);

const chandelierRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.05, 0.065, 10, 48),
  chandelierMetal
);
chandelierRing.rotation.x = Math.PI / 2;
chandelierRing.position.set(0, 6.72, 0);
interior.add(chandelierRing);

for (let i = 0; i < 5; i++) {
  const angle = (i / 5) * Math.PI * 2;
  const x = Math.cos(angle) * 1.05;
  const z = Math.sin(angle) * 1.05;

  const arm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.72, 8),
    chandelierMetal
  );
  arm.position.set(x * 0.62, 6.95, z * 0.62);
  arm.rotation.z = Math.atan2(x, 0.72);
  arm.rotation.x = -Math.atan2(z, 0.72);
  interior.add(arm);

  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.09, 0.34, 10),
    new THREE.MeshStandardMaterial({ color: 0xf0dfbd, roughness: 0.85 })
  );
  candle.position.set(x, 7.02, z);
  interior.add(candle);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 14, 12),
    chandelierGlow
  );
  bulb.position.set(x, 7.25, z);
  interior.add(bulb);

  const bulbLight = new THREE.PointLight(0xffc777, 0.42, 5);
  bulbLight.position.set(x, 7.2, z);
  interior.add(bulbLight);
}

// =====================================
// TAPPETO CENTRALE
// =====================================

const rugBaseMaterial = new THREE.MeshStandardMaterial({ color: 0x762b35, roughness: 1 });
const rugBorderMaterial = new THREE.MeshStandardMaterial({ color: 0xc49a55, roughness: 0.92 });
const rugPatternMaterial = new THREE.MeshStandardMaterial({ color: 0xe6d4ad, roughness: 1 });

function makeRugLayer(name, radius, y, material, scaleX = 1, scaleZ = 1) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), material);
  mesh.name = name;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.35, y, 1.05);
  mesh.scale.set(scaleX, scaleZ, 1);
  interior.add(mesh);
  return mesh;
}

makeRugLayer('RugMainFabric', 2.55, 0.165, rugBaseMaterial, 1.12, 0.78);
makeRugLayer('RugOuterBorder', 2.42, 0.174, rugBorderMaterial, 1.12, 0.78);
makeRugLayer('RugInnerField', 2.28, 0.181, rugBaseMaterial, 1.12, 0.78);

for (const [x, z, rotation] of [
  [-1.65, 1.05, 0],
  [2.35, 1.05, Math.PI],
  [0.35, -0.55, Math.PI / 2],
  [0.35, 2.65, -Math.PI / 2]
]) {
  const motif = new THREE.Mesh(new THREE.CircleGeometry(0.24, 4), rugPatternMaterial);
  motif.rotation.set(-Math.PI / 2, 0, rotation);
  motif.position.set(x, 0.19, z);
  interior.add(motif);
}

// =====================================
// CARICAMENTO MODELLI GLB INTERNI
// =====================================

function loadInteriorGLB(folder, file, position, targetHeight, rotationY = 0) {
  cabinLoader.load(
    new URL(`../assets/${folder}/${file}`, import.meta.url).href,

    (gltf) => {
      const model = gltf.scene;

      model.rotation.y = rotationY;
      model.updateMatrixWorld(true);

      const initialBounds = new THREE.Box3().setFromObject(model);
      const initialSize = initialBounds.getSize(new THREE.Vector3());

      const scale = targetHeight / Math.max(initialSize.y, 0.001);
      model.scale.setScalar(scale);

      model.updateMatrixWorld(true);

      const fittedBounds = new THREE.Box3().setFromObject(model);

      model.position.set(
        position[0] - (fittedBounds.min.x + fittedBounds.max.x) / 2,
        position[1] - fittedBounds.min.y,
        position[2] - (fittedBounds.min.z + fittedBounds.max.z) / 2
      );

      model.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });

      interior.add(model);
      console.log(`Interno: caricato ${file}`);
    },

    undefined,

    (error) => console.error(`Errore caricamento ${file}:`, error)
  );
}

// =====================================
// DISPOSIZIONE NATURALE DEGLI OGGETTI
// =====================================

// Camino, albero e regali: manteniamo la disposizione approvata.
loadInteriorGLB('vinish-christmas', 'fireplace.glb', [0, 0, -5.82], 2.85);
loadInteriorGLB('vinish-christmas', 'christmas-tree.glb', [-5.65, 0, -3.95], 4.25);
loadInteriorGLB('vinish-christmas', 'gift-boxes.glb', [-5.05, 0, -1.55], 1.12);

// Zona laboratorio sul lato destro.
loadInteriorGLB('winter-holiday', 'toy-workshop-bench.glb', [6.45, 0, -2.05], 1.85, Math.PI / 2);
loadInteriorGLB('winter-holiday', 'holiday-treats-set.glb', [6.35, 0, 1.05], 0.88);

// Giochi distribuiti in diversi punti della stanza, senza creare un unico mucchio.
loadInteriorGLB('winter-holiday', 'holiday-toy-train.glb', [-1.55, 0, 3.75], 0.92, -0.18);
loadInteriorGLB('winter-holiday', 'wooden-winter-sled.glb', [4.25, 0, 3.55], 0.82, -0.45);
loadInteriorGLB('vinish-christmas', 'snowman.glb', [-3.45, 0, 2.75], 1.05, 0.22);
loadInteriorGLB('vinish-christmas', 'sleigh.glb', [2.15, 0, -0.45], 0.95, 0.55);
loadInteriorGLB('vinish-christmas', 'gingerbread-man.glb', [4.15, 0, 2.0], 0.72, -0.25);

// Ghirlanda e calze appese alla parete di fondo.
loadInteriorGLB('vinish-christmas', 'wreath.glb', [0, 5.05, -6.76], 1.45);
loadInteriorGLB('vinish-christmas', 'stocking.glb', [-3.45, 4.25, -6.76], 0.92);
loadInteriorGLB('vinish-christmas', 'stocking.glb', [-1.85, 4.05, -6.76], 0.82);
loadInteriorGLB('vinish-christmas', 'stocking.glb', [1.85, 4.05, -6.76], 0.82);
loadInteriorGLB('vinish-christmas', 'stocking.glb', [3.45, 4.25, -6.76], 0.92);

// Ghirlande sulle pareti laterali.
loadInteriorGLB('vinish-christmas', 'wreath.glb', [-8.72, 5.05, -3.1], 1.05, Math.PI / 2);
loadInteriorGLB('vinish-christmas', 'wreath.glb', [8.72, 5.05, -3.1], 1.05, -Math.PI / 2);

// Oggetti decorativi sulle mensole e sul banco.
loadInteriorGLB('vinish-christmas', 'ornaments.glb', [-8.02, 2.62, -3.55], 0.48, Math.PI / 2);
loadInteriorGLB('vinish-christmas', 'snow-globe.glb', [-8.02, 3.80, -0.15], 0.48, Math.PI / 2);
loadInteriorGLB('vinish-christmas', 'gingerbread-house.glb', [-8.02, 2.82, 3.05], 0.58, Math.PI / 2);
loadInteriorGLB('vinish-christmas', 'candy-canes.glb', [6.25, 1.02, 1.05], 0.48);

// Posizione dell'interno.
interior.position.set(0, -100, 0);
scene.add(interior);

const interiorBounds = {
  minX: -8.15,
  maxX: 8.15,
  minZ: -6.15,
  maxZ: 6.35
};

// =====================================
// FORESTA
// =====================================

const treeCount = 420;

const treeModelURL = new URL(
  '../assets/snowy-pine.glb',
  import.meta.url
).href;

let seed = 123456;

function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

cabinLoader.load(
  treeModelURL,

  (gltf) => {
    const model = gltf.scene;

    model.updateMatrixWorld(true);

    const originalBounds = new THREE.Box3().setFromObject(model);
    const originalSize = originalBounds.getSize(new THREE.Vector3());

    const targetHeight = 8.5;
    const scale = targetHeight / originalSize.y;

    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());

    model.position.x -= center.x;
    model.position.y -= bounds.min.y;
    model.position.z -= center.z;

    const treeTemplate = new THREE.Group();
    treeTemplate.add(model);

    let placedTrees = 0;
    let attempts = 0;

    while (
      placedTrees < treeCount &&
      attempts < treeCount * 8
    ) {
      attempts++;

      const x = (random() - 0.5) * 280;
      const z = (random() - 0.5) * 280;

      const distanceFromCenter = Math.sqrt(x * x + z * z);
      if (distanceFromCenter < 24) continue;

      const distanceFromCabin = Math.sqrt(
        x * x + Math.pow(z + 42, 2)
      );

      if (distanceFromCabin < 28) continue;

      const villageClearings = [
        [-34, -60, 16],
        [-18, -72, 13],
        [8, -78, 18],
        [38, -57, 22],
        [34, -22, 15],
        [-42, -25, 16],
        [0, -112, 21]
      ];

      if (
        villageClearings.some(
          ([cx, cz, radius]) => Math.hypot(x - cx, z - cz) < radius
        )
      ) continue;

      const groundHeight = terrainHeight(x, z);
      if (groundHeight > 22) continue;

      const variation = 0.8 + random() * 0.35;
      const rotation = random() * Math.PI * 2;

      const tree = treeTemplate.clone(true);

      tree.position.set(x, groundHeight, z);
      tree.rotation.y = rotation;
      tree.scale.setScalar(variation);

      tree.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = false;
          object.receiveShadow = false;
        }
      });

      scene.add(tree);

      addCircleCollider(
        treeColliders,
        x,
        z,
        1.8 * variation
      );

      placedTrees++;
    }

    console.log('Foresta caricata:', placedTrees, 'alberi');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento foresta:', error);
  }
);

// =====================================
// AREA NATALIZIA ESTERNA
// =====================================

function loadExteriorLandmark(file, x, z, targetFootprint, rotationY = 0) {
  cabinLoader.load(
    new URL(`../assets/winter-holiday/${file}`, import.meta.url).href,

    (gltf) => {
      const model = gltf.scene;

      model.rotation.y = rotationY;
      model.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());

      const footprint = Math.max(size.x, size.z, 0.001);

      model.scale.setScalar(targetFootprint / footprint);
      model.updateMatrixWorld(true);

      const fitted = new THREE.Box3().setFromObject(model);

      model.position.set(
        x - (fitted.min.x + fitted.max.x) / 2,
        terrainHeight(x, z) - fitted.min.y,
        z - (fitted.min.z + fitted.max.z) / 2
      );

      model.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });

      scene.add(model);
      console.log(`Area natalizia: caricato ${file}`);
    },

    undefined,

    (error) => console.error(`Errore caricamento ${file}:`, error)
  );
}

// Piccolo villaggio natalizio.
loadExteriorLandmark('winter-market-stall.glb', -34, -60, 13, 0.15);
loadExteriorLandmark('hot-cocoa-stand.glb', -18, -72, 10, -0.2);
loadExteriorLandmark('snowy-town-corner.glb', 8, -78, 17, Math.PI);
loadExteriorLandmark('low-poly-ice-rink.glb', 38, -57, 22, 0.2);
loadExteriorLandmark('snowball-fort.glb', 34, -22, 13, -0.3);
loadExteriorLandmark('snowy-igloo-camp.glb', -42, -25, 14, 0.5);
loadExteriorLandmark('ice-palace-gate.glb', 0, -112, 19, 0);

// Elementi aggiuntivi per rendere il villaggio più vissuto.
// Sono distribuiti vicino alle strutture principali, non isolati nel nulla.
loadExteriorLandmark('low-poly-reindeer.glb', -26, -53, 4.8, -0.35);
loadExteriorLandmark('wooden-winter-sled.glb', -13, -51, 3.6, 0.35);
loadExteriorLandmark('nutcracker-soldier-statue.glb', -43, -67, 4.2, 0);
loadExteriorLandmark('holiday-sleigh.glb', 18, -64, 5.8, -0.45);
loadExteriorLandmark('decorated-christmas-tree.glb', 21, -91, 7.0, 0.2);
loadExteriorLandmark('polar-bear-cub-pet.glb', -49, -34, 2.4, 0.5);
loadExteriorLandmark('cozy-penguin-pet.glb', -37, -36, 2.1, -0.2);
loadExteriorLandmark('low-poly-winter-props.glb', 7, -62, 6.5, 0.15);

// =====================================
// SENTIERI NELLA NEVE
// =====================================

const forestTrails = [
  [
    [0, -27],
    [5, -12],
    [12, 4],
    [8, 22],
    [18, 42],
    [12, 65],
    [25, 88],
    [35, 112]
  ],
  [
    [12, 4],
    [-8, 18],
    [-22, 35],
    [-35, 55],
    [-48, 78],
    [-65, 95]
  ],
  [
    [18, 42],
    [38, 48],
    [55, 62],
    [68, 80],
    [85, 95]
  ]
];

const trailMaterial = new THREE.MeshStandardMaterial({
  color: 0xa9bdcf,
  roughness: 1,
  metalness: 0,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
  side: THREE.DoubleSide
});

function createSnowTrail(points, width = 3.2) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.35
  );

  const segments = 180;
  const vertices = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t);

    const perpendicular = new THREE.Vector3(
      -tangent.z,
      0,
      tangent.x
    ).normalize();

    const variation =
      0.85 + Math.sin(t * Math.PI * 8) * 0.08;

    const halfWidth = width * variation * 0.5;

    const leftX = point.x + perpendicular.x * halfWidth;
    const leftZ = point.z + perpendicular.z * halfWidth;

    const rightX = point.x - perpendicular.x * halfWidth;
    const rightZ = point.z - perpendicular.z * halfWidth;

    const leftY = terrainHeight(leftX, leftZ) + 0.12;
    const rightY = terrainHeight(rightX, rightZ) + 0.12;

    vertices.push(
      leftX, leftY, leftZ,
      rightX, rightY, rightZ
    );

    if (i < segments) {
      const current = i * 2;

      indices.push(
        current, current + 1, current + 2,
        current + 1, current + 3, current + 2
      );
    }
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(vertices, 3)
  );

  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const trail = new THREE.Mesh(
    geometry,
    trailMaterial
  );

  scene.add(trail);
}

for (const points of forestTrails) {
  createSnowTrail(points);
}

// Percorso principale che accompagna lo chalet verso il villaggio.
createSnowTrail([
  [0, -25],
  [-5, -34],
  [-13, -43],
  [-22, -52],
  [-29, -61],
  [-24, -70],
  [-12, -77],
  [4, -79],
  [22, -72],
  [38, -57]
], 3.6);

// =====================================
// LANTERNE DEL SENTIERO
// =====================================

function addTrailLantern(x, z) {
  const y = terrainHeight(x, z);

  const postMaterial = new THREE.MeshStandardMaterial({
    color: 0x493326,
    roughness: 0.9
  });

  const glowMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd18a,
    emissive: 0xffa43d,
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.92
  });

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.13, 2.15, 8),
    postMaterial
  );

  post.position.set(x, y + 1.08, z);
  scene.add(post);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.12, 0.55),
    postMaterial
  );

  cap.position.set(x, y + 2.25, z);
  scene.add(cap);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.48, 0.34),
    glowMaterial
  );

  glass.position.set(x, y + 1.92, z);
  scene.add(glass);

  const light = new THREE.PointLight(0xffb65c, 1.25, 12);
  light.position.set(x, y + 1.95, z);
  scene.add(light);
}

[
  [-7, -34],
  [-17, -47],
  [-27, -60],
  [-17, -75],
  [2, -79],
  [22, -70],
  [36, -56]
].forEach(([x, z]) => addTrailLantern(x, z));

// =====================================
// NEVE CHE CADE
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
// MOVIMENTO IN PRIMA PERSONA
// =====================================

const movement = {
  forward: 0,
  right: 0,
  speed: 12,
  sensitivity: 0.004,
  yaw: camera.rotation.y,
  pitch: camera.rotation.x
};

const keys = {};

window.addEventListener('keydown', (event) => {
  keys[event.code] = true;
});

window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});

// =====================================
// JOYSTICK TOUCH
// =====================================

const controls = document.createElement('div');

controls.style.cssText = `
  position: fixed;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  touch-action: none;
`;

document.body.appendChild(controls);

const joystick = document.createElement('div');

joystick.style.cssText = `
  position: absolute;
  left: 35px;
  bottom: 45px;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: rgba(255,255,255,0.13);
  border: 2px solid rgba(255,255,255,0.35);
  pointer-events: auto;
  touch-action: none;
`;

controls.appendChild(joystick);

const stick = document.createElement('div');

stick.style.cssText = `
  position: absolute;
  width: 48px;
  height: 48px;
  left: 34px;
  top: 34px;
  border-radius: 50%;
  background: rgba(255,255,255,0.65);
`;

joystick.appendChild(stick);

let joystickPointer = null;

joystick.addEventListener('pointerdown', (event) => {
  joystickPointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});

joystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) {
    updateJoystick(event);
  }
});

function updateJoystick(event) {
  const rect = joystick.getBoundingClientRect();

  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);

  const distance = Math.min(Math.sqrt(dx * dx + dy * dy), 38);
  const angle = Math.atan2(dy, dx);

  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance;

  stick.style.transform = `translate(${x}px, ${y}px)`;

  movement.right = x / 38;
  movement.forward = -y / 38;
}

function stopJoystick(event) {
  if (event.pointerId === joystickPointer) {
    joystickPointer = null;
    movement.forward = 0;
    movement.right = 0;
    stick.style.transform = 'translate(0px, 0px)';
  }
}

joystick.addEventListener('pointerup', stopJoystick);
joystick.addEventListener('pointercancel', stopJoystick);

// =====================================
// ROTAZIONE DELLA VISUALE
// =====================================

let lookPointer = null;
let previousX = 0;
let previousY = 0;

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.clientX < window.innerWidth * 0.4) return;

  lookPointer = event.pointerId;
  previousX = event.clientX;
  previousY = event.clientY;

  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (event.pointerId !== lookPointer) return;

  const dx = event.clientX - previousX;
  const dy = event.clientY - previousY;

  previousX = event.clientX;
  previousY = event.clientY;

  movement.yaw -= dx * movement.sensitivity;
  movement.pitch -= dy * movement.sensitivity;

  movement.pitch = THREE.MathUtils.clamp(
    movement.pitch,
    -1.35,
    1.35
  );

  camera.rotation.order = 'YXZ';
  camera.rotation.y = movement.yaw;
  camera.rotation.x = movement.pitch;
});

function stopLooking(event) {
  if (event.pointerId === lookPointer) {
    lookPointer = null;
  }
}

renderer.domElement.addEventListener('pointerup', stopLooking);
renderer.domElement.addEventListener('pointercancel', stopLooking);

// =====================================
// PULSANTE DI INTERAZIONE
// =====================================

const chaletButton = document.createElement('button');

chaletButton.type = 'button';
chaletButton.textContent = 'ENTRA NELLO CHALET';

chaletButton.style.cssText = `
  position: fixed;
  display: none;
  left: 50%;
  bottom: 190px;
  transform: translateX(-50%);
  z-index: 100;
  padding: 16px 28px;
  border: 1px solid rgba(255,255,255,0.7);
  border-radius: 12px;
  background: rgba(25,35,48,0.92);
  color: white;
  font-size: 15px;
  font-weight: bold;
  letter-spacing: 1px;
  cursor: pointer;
  touch-action: manipulation;
`;

document.body.appendChild(chaletButton);

// =====================================
// CALENDARIO DELL'AVVENTO - 24 BIGLIETTINI
// =====================================
// Modifica i testi qui sotto: ogni messaggio apparirà nel bigliettino
// del rispettivo giorno. Il sistema usa la data italiana (Europe/Rome).

const adventMessages = [
  'ecco qua il tuo super calendario e buon terzo avvento insieme, sei bellissima🩵',
  'risolvi questi 3 calcoli e mettili in ordine 2000+24=? 3x5=? 6x2=?',
  'terzo giorno come tre sono gli anni che ci conosciamo',
  'unica coppia a non avere una panchina oerchè quella che sarebbe dovuta essere la nostra si sposta misteriosamente per puntaldia',
  '(non rispondere con il risultato effettivo ma dimmi cosa rappresenta 5x100=?',
  'ogni casella che apri è ogni giorno che ti amo sempre di più',
  'settimo giorno come il numero dei nostri patini (per ora)',
  'bonus per schiacciarmi un brufolo (vale solo e solamente per un brufolo)',
  'tra 8 miliardi di persone e 500km di distanza ci siamo comunque trovati, forse era destino',
  'da vorrei dirti di più ma per ora va già bene così a ti amo infinitamente',
  'assurdo come stando insieme per quasi due anni ogni giorno ho capito sempre di più che ho sempre ragione io',
  'ogni volta che ti guardo mi perdo nella tua bellezza e nei tuoi occhioni',
  'ogni volta che ci vediamo smetto di pensare ed è come se non esistesse nulla a parte noi in quei giorni',
  'ogni volta che ci troviamo di fronte ad una difficoltà sono felicissimo di riuscrire a superarla insieme con te al mio fianco',
  "Buon secondo anniversario, amore mio.\n\nTi amo alla follia. Due anni fa abbiamo deciso di metterci insieme e da quel giorno la mia vita è cambiata. Ho scoperto di avere al mio fianco non una ragazza qualsiasi, ma una persona speciale che mi accompagna in ogni mia avventura e che mi supporta sempre.\n\nIn questi due anni sei stata un po' di tutto per me: una psicologa che mi ascolta e mi aiuta con qualsiasi problema, un'amica con cui posso ridere e scherzare senza farmi problemi su quello che dico, una professoressa che mi aiuta sempre a studiare e una mental coach che riesce a motivarmi quando ne ho bisogno. Ma prima di tutto sei la mia fidanzata, una persona unica e speciale che non cambierei per niente al mondo.\n\nNonostante tutti i litigi e le incomprensioni che ci sono stati, in questi due anni ho imparato a conoscerti e a capirti sempre di più. Ho capito soprattutto quanto sei importante per me e quanto ormai tu faccia parte della mia vita. Ormai non riesco nemmeno a immaginare le mie giornate senza di te e so che sei una persona che voglio avere al mio fianco ancora per tantissimo tempo.\n\nTi amo perché sei gentile, sensibile, decisa ma allo stesso tempo indecisa, forte e ambiziosa. Potrei stare qui a elencare tutte le tue caratteristiche, ma alla fine non servirebbe a niente, perché ti amo semplicemente per quello che sei, con i tuoi pregi e i tuoi difetti. Amo la mia Sofia, esattamente così com'è, la mia Sofia perfetta.\n\nSono davvero felice di questi due anni insieme e spero che siano solo l'inizio di tantissimi altri anniversari. Non vedo l'ora che arrivi il giorno in cui tutta questa distanza sarà soltanto un ricordo e potremo finalmente stare insieme senza dover pensare a quando ci rivedremo.\n\nA noi e ad altri mille anniversari. Sei la mia persona preferita e non potrei chiedere di meglio.\n\nTi amo alla follia.\n\nTuo Cri 🩵🩵",
  'Best i ever had - Drake',
  'a altre infinite passeggiatine insieme per i vicoli di ogni città del mondo',
  'ti vedrò sempre come una piccola bimbina',
  'voglio affondare in un tuo abbraccio e smettere di pensare',
  '"sei bella come un gol di totti alla roma"',
  'amo ascoltare i tuoi discorsi per ore (pur sapendo che ho sempre ragione io)',
  'buono per massaggio o grattini',
  'amo te, solo te, per sempre te',
  'buona vigilia di natale amoremio, la casella di oggi nasconde una attivitàa tua scelta tra: cinema, cenetta, pranzo, film a casa, sala giochi, cucinare a casa insieme'
];

let calendarOpen = false;
let selectedGiftDay = null;
let currentCalendarYear = null;
let openedGiftDays = new Set();

function getItalianDateParts() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
}

function loadOpenedGiftDays(year) {
  currentCalendarYear = year;

  try {
    const saved = JSON.parse(
      localStorage.getItem(`christmasIsland.openedGifts.${year}`) || '[]'
    );

    openedGiftDays = new Set(
      Array.isArray(saved)
        ? saved.filter(day => Number.isInteger(day) && day >= 1 && day <= 24)
        : []
    );
  } catch (error) {
    console.warn('Impossibile leggere i regali già aperti:', error);
    openedGiftDays = new Set();
  }
}

function getUnlockedDay() {
  const date = getItalianDateParts();

  return date.month === 12
    ? Math.min(date.day, 24)
    : (date.month > 12 ? 24 : 0);
}

const calendarButton = document.createElement('button');
calendarButton.type = 'button';
calendarButton.textContent = 'APRI CALENDARIO';

calendarButton.style.cssText = `
  position: fixed;
  display: none;
  left: 50%;
  bottom: 190px;
  transform: translateX(-50%);
  z-index: 1000000;
  padding: 16px 25px;
  border: 1px solid rgba(255,224,170,0.9);
  border-radius: 12px;
  background: rgba(91,35,34,0.96);
  color: #fff6e8;
  font: 700 14px/1.2 Arial, sans-serif;
  letter-spacing: 1px;
  cursor: pointer;
  touch-action: manipulation;
  box-shadow: 0 6px 24px rgba(0,0,0,0.35);
`;

document.body.appendChild(calendarButton);

const calendarOverlay = document.createElement('div');

calendarOverlay.style.cssText = `
  position: fixed;
  inset: 0;
  z-index: 1000001;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 18px;
  box-sizing: border-box;
  background: rgba(4,10,18,0.82);
  backdrop-filter: blur(7px);
  -webkit-backdrop-filter: blur(7px);
  font-family: Georgia, 'Times New Roman', serif;
  color: #fff4df;
  touch-action: manipulation;
`;

document.body.appendChild(calendarOverlay);

const calendarPanel = document.createElement('div');

calendarPanel.style.cssText = `
  position: relative;
  width: min(620px, 100%);
  max-height: min(86vh, 760px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 26px 22px 22px;
  border: 1px solid rgba(226,190,126,0.75);
  border-radius: 18px;
  background: linear-gradient(155deg, #263b3b 0%, #17272b 55%, #3b2525 100%);
  box-shadow: 0 22px 70px rgba(0,0,0,0.55), inset 0 0 35px rgba(255,218,165,0.06);
`;

calendarOverlay.appendChild(calendarPanel);

function closeCalendar() {
  calendarOpen = false;
  selectedGiftDay = null;
  calendarOverlay.style.display = 'none';
  resetMovementInput();
}

function makeCalendarHeader() {
  const header = document.createElement('div');
  header.style.cssText = 'text-align:center; padding: 0 34px 18px;';

  const title = document.createElement('div');
  title.textContent = 'CHRISTMAS ISLAND';
  title.style.cssText = 'font: 700 12px Arial,sans-serif; letter-spacing: 3px; color:#e7c68e;';

  const subtitle = document.createElement('h2');
  subtitle.textContent = 'Calendario dell’Avvento';
  subtitle.style.cssText = 'font-size: clamp(23px, 5vw, 31px); font-weight: normal; margin: 8px 0 5px;';

  const hint = document.createElement('p');
  hint.textContent = 'Un piccolo pensiero per ogni giorno di dicembre';
  hint.style.cssText = 'margin:0; color:#d5c8b3; font: 13px Arial,sans-serif; line-height:1.5;';

  header.append(title, subtitle, hint);
  return header;
}

const calendarCloseButton = document.createElement('button');
calendarCloseButton.type = 'button';
calendarCloseButton.textContent = '×';
calendarCloseButton.setAttribute('aria-label', 'Chiudi calendario');

calendarCloseButton.style.cssText = `
  position:absolute; top:12px; right:14px; width:38px; height:38px;
  border:1px solid rgba(255,255,255,0.22); border-radius:50%;
  background:rgba(255,255,255,0.08); color:#fff4df; font:28px Arial;
  cursor:pointer; touch-action:manipulation;
`;

calendarCloseButton.addEventListener('pointerdown', event => {
  event.preventDefault();
  event.stopPropagation();
  closeCalendar();
});

const calendarGrid = document.createElement('div');
calendarGrid.style.cssText = 'display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px;';

const giftNote = document.createElement('div');

giftNote.style.cssText = `
  display:none; margin-top:18px; padding:22px 18px;
  border:1px solid rgba(220,185,126,0.8); border-radius:12px;
  background:linear-gradient(145deg,#f7e9ca,#e8d4ad);
  color:#493326; text-align:center; box-shadow:inset 0 0 22px rgba(120,75,35,0.08);
`;

const noteDay = document.createElement('div');
noteDay.style.cssText = 'font:700 11px Arial,sans-serif; letter-spacing:2px; color:#956b3c;';

const noteTitle = document.createElement('h3');
noteTitle.textContent = 'Un pensiero per te';
noteTitle.style.cssText = 'font-size:25px; font-weight:normal; margin:10px 0 14px;';

const noteMessage = document.createElement('p');
noteMessage.style.cssText = 'font-size:17px; line-height:1.65; white-space:pre-wrap; overflow-wrap:anywhere; margin:0;';

const noteBackButton = document.createElement('button');
noteBackButton.type = 'button';
noteBackButton.textContent = 'TORNA AI REGALI';

noteBackButton.style.cssText = `
  margin-top:20px; padding:11px 18px; border:0; border-radius:8px;
  background:#633b32; color:#fff4df; font:700 12px Arial,sans-serif;
  letter-spacing:1px; cursor:pointer;
`;

noteBackButton.addEventListener('pointerdown', event => {
  event.preventDefault();
  event.stopPropagation();
  renderCalendarGrid();
});

giftNote.append(noteDay, noteTitle, noteMessage, noteBackButton);

function openGiftNote(day) {
  const unlockedDay = getUnlockedDay();
  if (day > unlockedDay) return;

  selectedGiftDay = day;
  openedGiftDays.add(day);

  try {
    localStorage.setItem(
      `christmasIsland.openedGifts.${currentCalendarYear}`,
      JSON.stringify([...openedGiftDays].sort((a, b) => a - b))
    );
  } catch (error) {
    console.warn('Impossibile salvare lo stato dei regali:', error);
  }

  noteDay.textContent = `REGALO NUMERO ${String(day).padStart(2, '0')} · ${day} DICEMBRE`;
  noteMessage.textContent = adventMessages[day - 1] || 'Questo bigliettino è pronto per il tuo messaggio.';

  calendarGrid.style.display = 'none';
  giftNote.style.display = 'block';
}

function renderCalendarGrid() {
  const date = getItalianDateParts();

  if (currentCalendarYear !== date.year) {
    loadOpenedGiftDays(date.year);
  }

  calendarGrid.innerHTML = '';
  giftNote.style.display = 'none';
  calendarGrid.style.display = 'grid';

  const unlockedDay = getUnlockedDay();

  for (let day = 1; day <= 24; day++) {
    const isLocked = day > unlockedDay;
    const isOpened = openedGiftDays.has(day);

    const giftButton = document.createElement('button');
    giftButton.type = 'button';
    giftButton.disabled = isLocked;

    giftButton.style.cssText = `
      min-width:0; min-height:76px; padding:9px 4px;
      border:1px solid ${isLocked ? 'rgba(255,255,255,0.13)' : isOpened ? 'rgba(220,190,135,0.65)' : 'rgba(255,224,170,0.95)'};
      border-radius:10px;
      background:${isLocked ? 'rgba(255,255,255,0.045)' : isOpened ? 'rgba(190,151,91,0.22)' : 'linear-gradient(145deg,#a84c43,#71352f)'};
      color:${isLocked ? 'rgba(255,255,255,0.35)' : '#fff3df'};
      cursor:${isLocked ? 'not-allowed' : 'pointer'};
      opacity:${isLocked ? '0.72' : '1'};
      touch-action:manipulation;
    `;

    const number = document.createElement('span');
    number.textContent = String(day).padStart(2, '0');
    number.style.cssText = 'display:block; font:700 24px Georgia,serif;';

    const state = document.createElement('span');
    state.textContent = isLocked ? 'BLOCCATO' : isOpened ? 'GIÀ APERTO' : 'DA APRIRE';
    state.style.cssText = 'display:block; margin-top:5px; font:700 9px Arial,sans-serif; letter-spacing:.6px;';

    giftButton.append(number, state);

    if (!isLocked) {
      giftButton.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        openGiftNote(day);
      });
    }

    calendarGrid.appendChild(giftButton);
  }
}

function openCalendar() {
  const date = getItalianDateParts();

  if (currentCalendarYear !== date.year) {
    loadOpenedGiftDays(date.year);
  }

  calendarOpen = true;
  renderCalendarGrid();

  calendarPanel.replaceChildren(
    makeCalendarHeader(),
    calendarCloseButton,
    calendarGrid,
    giftNote
  );

  calendarOverlay.style.display = 'flex';
  resetMovementInput();
}

calendarButton.addEventListener('pointerdown', event => {
  event.preventDefault();
  event.stopPropagation();
  openCalendar();
});

calendarOverlay.addEventListener('pointerdown', event => {
  if (event.target === calendarOverlay) {
    closeCalendar();
  }
});

window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && calendarOpen) {
    closeCalendar();
  }
});

// Controllo iniziale dell'anno: ogni anno ha il proprio stato di apertura.
loadOpenedGiftDays(getItalianDateParts().year);

// Se il calendario resta aperto durante la notte, aggiorna gli sblocchi
// automaticamente: il nuovo regalo compare allo scoccare della mezzanotte italiana.
setInterval(() => {
  if (!calendarOpen || giftNote.style.display === 'block') return;

  const year = getItalianDateParts().year;

  if (currentCalendarYear !== year) {
    loadOpenedGiftDays(year);
  }

  renderCalendarGrid();
}, 30000);

function resetMovementInput() {
  movement.forward = 0;
  movement.right = 0;

  for (const key of Object.keys(keys)) {
    keys[key] = false;
  }

  stick.style.transform = 'translate(0px, 0px)';
}

function setView(yaw, pitch) {
  movement.yaw = yaw;
  movement.pitch = pitch;

  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
}

// Un solo listener: pointerdown funziona sia con mouse sia con touch.
chaletButton.style.pointerEvents = 'auto';
chaletButton.style.zIndex = '999999';
chaletButton.style.touchAction = 'manipulation';

chaletButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (!insideChalet) {
    interior.visible = true;
    insideChalet = true;

    camera.position.set(0, -98.3, 0.35);
    setView(Math.PI, 0);

    doorTargetAngle = -1.25;
    chaletButton.textContent = 'ESCI DALLO CHALET';
  } else {
    interior.visible = false;
    insideChalet = false;

    camera.position.copy(exteriorEntrancePoint);
    camera.position.y =
      terrainHeight(camera.position.x, camera.position.z) + 1.7;

    setView(0, 0);

    doorTargetAngle = 0;
    chaletButton.textContent = 'ENTRA NELLO CHALET';
    chaletButton.style.display = 'none';
    calendarButton.style.display = 'none';

    if (calendarOpen) {
      closeCalendar();
    }
  }

  resetMovementInput();
});

// =====================================
// CONTROLLO DISTANZA DALLE PORTE
// =====================================

function updateChaletInteraction() {
  let canInteract = false;

  if (insideChalet) {
    // Il tasto appare soltanto davanti alla porta.
    const nearInteriorDoor =
      Math.abs(camera.position.x) < 2.55 &&
      camera.position.z > 4.35;

    canInteract = nearInteriorDoor;

    chaletButton.textContent = 'ESCI DALLO CHALET';

    // La porta si apre quando il giocatore si avvicina.
    doorTargetAngle = nearInteriorDoor ? -1.25 : 0;
  } else {
    const entranceDistance = Math.hypot(
      camera.position.x - exteriorEntrancePoint.x,
      camera.position.z - exteriorEntrancePoint.z
    );

    canInteract = entranceDistance < 3.0;
    chaletButton.textContent = 'ENTRA NELLO CHALET';
  }

  chaletButton.style.display = canInteract ? 'block' : 'none';

  // Il calendario si attiva avvicinandosi al gruppo dei regali sotto l'albero.
  const giftAreaDistance = Math.hypot(
    camera.position.x - (-5.05),
    camera.position.z - (-1.55)
  );

  const nearGiftArea = insideChalet && giftAreaDistance < 3.4;

  calendarButton.style.display =
    nearGiftArea && !calendarOpen ? 'block' : 'none';
}

// =====================================
// AGGIORNAMENTO MOVIMENTO
// =====================================

function updateMovement(delta) {
  if (calendarOpen) {
    movement.forward = 0;
    movement.right = 0;
    return;
  }

  let forward = movement.forward;
  let right = movement.right;

  if (keys['KeyW'] || keys['ArrowUp']) forward = 1;
  if (keys['KeyS'] || keys['ArrowDown']) forward = -1;
  if (keys['KeyA'] || keys['ArrowLeft']) right = -1;
  if (keys['KeyD'] || keys['ArrowRight']) right = 1;

  const direction = new THREE.Vector3(
    -Math.sin(movement.yaw),
    0,
    -Math.cos(movement.yaw)
  );

  const side = new THREE.Vector3(
    Math.cos(movement.yaw),
    0,
    -Math.sin(movement.yaw)
  );

  const velocity = new THREE.Vector3();

  velocity.addScaledVector(direction, forward);
  velocity.addScaledVector(side, right);

  if (velocity.lengthSq() > 0) {
    velocity.normalize();

    const distance = movement.speed * delta;

    const nextX = camera.position.x + velocity.x * distance;
    const nextZ = camera.position.z + velocity.z * distance;

    if (insideChalet) {
      camera.position.x = THREE.MathUtils.clamp(
        nextX,
        interiorBounds.minX,
        interiorBounds.maxX
      );

      camera.position.z = THREE.MathUtils.clamp(
        nextZ,
        interiorBounds.minZ,
        interiorBounds.maxZ
      );
    } else {
      if (!isPositionBlocked(nextX, camera.position.z)) {
        camera.position.x = nextX;
      }

      if (!isPositionBlocked(camera.position.x, nextZ)) {
        camera.position.z = nextZ;
      }
    }
  }

  if (insideChalet) {
    camera.position.y = -98.3;
  } else {
    camera.position.x = THREE.MathUtils.clamp(
      camera.position.x,
      -285,
      285
    );

    camera.position.z = THREE.MathUtils.clamp(
      camera.position.z,
      -285,
      285
    );

    camera.position.y =
      terrainHeight(camera.position.x, camera.position.z) + 1.7;
  }
}

// =====================================
// ANIMAZIONE
// =====================================

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Aggiornamento neve.
  for (const system of snowSystems) {
    const positions = system.particles.geometry.attributes.position;

    for (let i = 0; i < system.count; i++) {
      const index = i * 3;

      positions.array[index + 1] -= system.speed * delta;

      positions.array[index] +=
        Math.sin(elapsed * 0.7 + i * 0.15) * delta * 0.45;

      positions.array[index + 2] +=
        Math.cos(elapsed * 0.5 + i * 0.12) * delta * 0.3;

      if (positions.array[index + 1] < 0) {
        positions.array[index + 1] = 90;
        positions.array[index] = (random() - 0.5) * 180;
        positions.array[index + 2] = (random() - 0.5) * 180;
      }
    }

    positions.needsUpdate = true;
  }

  updateMovement(delta);
  updateChaletInteraction();

  // Apertura e chiusura graduale della porta.
  doorPivot.rotation.y +=
    (doorTargetAngle - doorPivot.rotation.y) *
    Math.min(1, delta * 7);

  renderer.render(scene, camera);
}

animate();

// =====================================
// ADATTAMENTO SCHERMO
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
