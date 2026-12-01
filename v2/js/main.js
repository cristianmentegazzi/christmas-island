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
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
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

function terrainHeight(x, z) {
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
let chaletRamp = null;

function getExteriorWalkHeight(x, z) {
  if (
    chaletRamp &&
    Math.abs(x) <= chaletRamp.halfWidth &&
    z >= chaletRamp.outerZ &&
    z <= chaletRamp.innerZ
  ) {
    const t = THREE.MathUtils.clamp(
      (chaletRamp.outerZ - z) /
      (chaletRamp.outerZ - chaletRamp.innerZ),
      0,
      1
    );

    return THREE.MathUtils.lerp(
      chaletRamp.outerY,
      chaletRamp.innerY,
      t
    );
  }

  return terrainHeight(x, z);
}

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
  if (insideChalet) {
    return collidesWith(interiorColliders, x, z);
  }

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
      terrainHeight((minX + maxX) / 2, maxZ + 3.2) + 1.7,
      maxZ + 3.2
    );

    const wallThickness = 0.55;
    const doorwayHalfWidth = 2.15;
    const doorCenterX = (minX + maxX) / 2;
    const frontMinZ = maxZ - wallThickness;
    const frontMaxZ = maxZ + wallThickness;

    addRectCollider(
      exteriorColliders,
      minX,
      maxX,
      minZ - wallThickness,
      minZ + wallThickness
    );

    addRectCollider(
      exteriorColliders,
      minX - wallThickness,
      minX + wallThickness,
      minZ,
      maxZ
    );

    addRectCollider(
      exteriorColliders,
      maxX - wallThickness,
      maxX + wallThickness,
      minZ,
      maxZ
    );

    addRectCollider(
      exteriorColliders,
      minX,
      doorCenterX - doorwayHalfWidth,
      frontMinZ,
      frontMaxZ
    );

    addRectCollider(
      exteriorColliders,
      doorCenterX + doorwayHalfWidth,
      maxX,
      frontMinZ,
      frontMaxZ
    );

    // RAMPA
    const rampHalfWidth = 1.9;
    const outerZ = maxZ + 4.2;
    const innerZ = maxZ - 0.15;
    const outerY = terrainHeight(0, outerZ) + 0.12;
    const innerY = terrainHeight(0, innerZ) + 1.05;

    chaletRamp = {
      halfWidth: rampHalfWidth,
      outerZ,
      innerZ,
      outerY,
      innerY
    };

    const rampGeometry = new THREE.BufferGeometry();

    const rampVertices = new Float32Array([
      -rampHalfWidth, outerY, outerZ,
       rampHalfWidth, outerY, outerZ,
      -rampHalfWidth, innerY, innerZ,
       rampHalfWidth, innerY, innerZ
    ]);

    rampGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(rampVertices, 3)
    );

    rampGeometry.setIndex([0, 1, 2, 1, 3, 2]);
    rampGeometry.computeVertexNormals();

    const ramp = new THREE.Mesh(
      rampGeometry,
      new THREE.MeshStandardMaterial({
        color: 0x68472f,
        roughness: 0.88,
        side: THREE.DoubleSide
      })
    );

    ramp.name = 'WalkableChaletRamp';
    scene.add(ramp);

    for (let i = 1; i <= 8; i++) {
      const t = i / 9;
      const z = THREE.MathUtils.lerp(outerZ, innerZ, t);
      const y = THREE.MathUtils.lerp(outerY, innerY, t) + 0.035;

      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(rampHalfWidth * 2, 0.07, 0.13),
        new THREE.MeshStandardMaterial({
          color: 0x49301f,
          roughness: 0.9
        })
      );

      slat.position.set(0, y, z);
      slat.rotation.x = Math.atan2(
        innerY - outerY,
        innerZ - outerZ
      );

      scene.add(slat);
    }

    exteriorEntrancePoint.set(
      0,
      outerY + 1.7,
      outerZ + 0.5
    );

    console.log('Winter Cabin caricata: collisioni e rampa configurate.');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento Winter Cabin:', error);
  }
);

// =====================================
// INTERNO DELLO CHALET
// =====================================

const interior = new THREE.Group();
interior.name = 'ChaletInterior';
interior.visible = false;

const woodMaterial = new THREE.MeshStandardMaterial({
  color: 0x68452f,
  roughness: 0.85
});

const wallMaterial = new THREE.MeshStandardMaterial({
  color: 0x9a795d,
  roughness: 0.9
});

const beamMaterial = new THREE.MeshStandardMaterial({
  color: 0x38251c,
  roughness: 0.82
});

const trimMaterial = new THREE.MeshStandardMaterial({
  color: 0x38251d,
  roughness: 0.8
});

function addInteriorBox(
  name,
  width,
  height,
  depth,
  material,
  x,
  y,
  z,
  rotationY = 0
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material
  );

  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  interior.add(mesh);
  return mesh;
}

// PAVIMENTO
const interiorFloor = new THREE.Mesh(
  new THREE.BoxGeometry(18, 0.3, 14),
  woodMaterial
);

interiorFloor.position.set(0, 0, 0);
interior.add(interiorFloor);

// PARETE POSTERIORE
addInteriorBox(
  'BackWall',
  18,
  8,
  0.3,
  wallMaterial,
  0,
  4,
  -7
);

// PARETI LATERALI
for (const x of [-9, 9]) {
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 2.9, 14),
    wallMaterial
  );

  lower.position.set(x, 1.45, 0);
  interior.add(lower);

  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 2.35, 14),
    wallMaterial
  );

  upper.position.set(x, 6.825, 0);
  interior.add(upper);

  for (const [z, depth] of [
    [-5.45, 3.1],
    [0.05, 1.5],
    [5.5, 3.0]
  ]) {
    addInteriorBox(
      'SideWallSection',
      0.3,
      2.5,
      depth,
      wallMaterial,
      x,
      4.35,
      z
    );
  }
}

// SOFFITTO
const ceilingMaterial = new THREE.MeshStandardMaterial({
  color: 0x493326,
  roughness: 0.9
});

addInteriorBox(
  'Ceiling',
  18,
  0.35,
  14,
  ceilingMaterial,
  0,
  8.05,
  0
);

// TRAVI DEL SOFFITTO
for (const z of [-5.5, -2.0, 1.5, 5.0]) {
  addInteriorBox(
    'CeilingBeam',
    18,
    0.32,
    0.38,
    beamMaterial,
    0,
    7.72,
    z
  );
}

// BATTISCOPA
addInteriorBox(
  'BackBaseboard',
  17.8,
  0.32,
  0.18,
  trimMaterial,
  0,
  0.35,
  -6.78
);

addInteriorBox(
  'LeftBaseboard',
  0.18,
  0.32,
  13.7,
  trimMaterial,
  -8.78,
  0.35,
  0
);

addInteriorBox(
  'RightBaseboard',
  0.18,
  0.32,
  13.7,
  trimMaterial,
  8.78,
  0.35,
  0
);

// FINESTRE
const glassMaterial = new THREE.MeshStandardMaterial({
  color: 0x789bb5,
  emissive: 0x243f59,
  emissiveIntensity: 0.45,
  roughness: 0.25,
  metalness: 0.05,
  transparent: true,
  opacity: 0.45,
  side: THREE.DoubleSide
});

const windowFrameMaterial = new THREE.MeshStandardMaterial({
  color: 0x3c291f,
  roughness: 0.75
});

function addSideWindow(side, z) {
  const x = side * 8.79;

  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.5),
    glassMaterial
  );

  pane.position.set(x, 4.35, z);
  pane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
  interior.add(pane);

  const frameX = side * 8.72;

  for (const offset of [-1.65, 1.65]) {
    addInteriorBox(
      'WindowFrameVertical',
      0.18,
      2.85,
      0.18,
      windowFrameMaterial,
      frameX,
      4.35,
      z + offset
    );
  }

  addInteriorBox(
    'WindowFrameTop',
    0.18,
    0.18,
    3.45,
    windowFrameMaterial,
    frameX,
    5.77,
    z
  );

  addInteriorBox(
    'WindowFrameBottom',
    0.18,
    0.18,
    3.45,
    windowFrameMaterial,
    frameX,
    2.93,
    z
  );

  addInteriorBox(
    'WindowCrossbar',
    0.2,
    0.12,
    3.2,
    windowFrameMaterial,
    frameX,
    4.35,
    z
  );
}

addSideWindow(-1, -2.3);
addSideWindow(1, -2.3);
addSideWindow(-1, 2.4);
addSideWindow(1, 2.4);

// PARETE FRONTALE CON PORTA
addInteriorBox(
  'FrontWallLeft',
  7.7,
  8,
  0.3,
  wallMaterial,
  -5.15,
  4,
  7
);

addInteriorBox(
  'FrontWallRight',
  7.7,
  8,
  0.3,
  wallMaterial,
  5.15,
  4,
  7
);

// CORNICE PORTA
const doorFrameMaterial = new THREE.MeshStandardMaterial({
  color: 0x38251d,
  roughness: 0.75
});

addInteriorBox(
  'ExitDoorJambLeft',
  0.28,
  4.0,
  0.38,
  doorFrameMaterial,
  -1.55,
  2.0,
  6.78
);

addInteriorBox(
  'ExitDoorJambRight',
  0.28,
  4.0,
  0.38,
  doorFrameMaterial,
  1.55,
  2.0,
  6.78
);

addInteriorBox(
  'ExitDoorHeader',
  3.35,
  0.3,
  0.38,
  doorFrameMaterial,
  0,
  4.0,
  6.78
);

// PORTA APERTA
const openDoorMaterial = new THREE.MeshStandardMaterial({
  color: 0x563a29,
  roughness: 0.82
});

addInteriorBox(
  'OpenExitDoor',
  2.7,
  3.8,
  0.16,
  openDoorMaterial,
  2.75,
  1.95,
  6.55,
  -0.75
);

// =====================================
// ILLUMINAZIONE INTERNA
// =====================================

const interiorLight = new THREE.AmbientLight(0xffc98a, 1.5);
interior.add(interiorLight);

const fireplaceLight = new THREE.PointLight(
  0xff8a35,
  5,
  15
);

fireplaceLight.position.set(0, 2.5, -4.5);
interior.add(fireplaceLight);

const ceilingLamp = new THREE.PointLight(0xffd49a, 2.2, 18);
ceilingLamp.position.set(0, 7, 0);
interior.add(ceilingLamp);

// LAMPADARIO
const goldMaterial = new THREE.MeshStandardMaterial({
  color: 0xc49a45,
  metalness: 0.55,
  roughness: 0.35
});

addInteriorBox(
  'CeilingLampShade',
  0.8,
  0.45,
  0.8,
  goldMaterial,
  0,
  7.15,
  0
);

// =====================================
// CAMINO 3D
// =====================================

cabinLoader.load(
  new URL(
    '../assets/vinish-christmas/fireplace.glb',
    import.meta.url
  ).href,

  (gltf) => {
    const fireplace = gltf.scene;

    fireplace.scale.setScalar(2);
    fireplace.position.set(0, 0.15, -5.8);

    interior.add(fireplace);

    addCircleCollider(
      interiorColliders,
      0,
      -5.8,
      1.8
    );

    console.log('Camino Vinish caricato!');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento camino:', error);
  }
);

// =====================================
// ALBERO DI NATALE 3D
// =====================================

const treeX = -5.8;
const treeZ = -4.25;

cabinLoader.load(
  new URL(
    '../assets/vinish-christmas/christmas-tree.glb',
    import.meta.url
  ).href,

  (gltf) => {
    const christmasTree = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(christmasTree);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 5.8 / Math.max(size.y, 0.001);

    christmasTree.scale.setScalar(scale);
    christmasTree.updateMatrixWorld(true);

    const scaledBounds = new THREE.Box3().setFromObject(christmasTree);

    christmasTree.position.set(
      treeX,
      -scaledBounds.min.y,
      treeZ
    );

    christmasTree.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = false;
        object.receiveShadow = true;
      }
    });

    interior.add(christmasTree);
    console.log('Albero di Natale 3D caricato.');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento albero:', error);
  }
);

addCircleCollider(interiorColliders, treeX, treeZ, 1.05);

// =====================================
// TAPPETO
// =====================================

const rugMaterial = new THREE.MeshStandardMaterial({
  color: 0x7d2630,
  roughness: 1
});

const rug = new THREE.Mesh(
  new THREE.BoxGeometry(7.2, 0.06, 5.0),
  rugMaterial
);

rug.position.set(0, 0.19, 0.1);
interior.add(rug);

// =====================================
// DIVANO
// =====================================

const sofaMaterial = new THREE.MeshStandardMaterial({
  color: 0x6b2630,
  roughness: 0.95
});

const cushionMaterial = new THREE.MeshStandardMaterial({
  color: 0x9b3d43,
  roughness: 0.95
});

const fabricCream = new THREE.MeshStandardMaterial({
  color: 0xe7d8bd,
  roughness: 1
});

const darkWood = new THREE.MeshStandardMaterial({
  color: 0x4a3022,
  roughness: 0.8
});

addInteriorBox(
  'SofaBase',
  3.8,
  0.65,
  1.35,
  sofaMaterial,
  5.8,
  0.65,
  0.4
);

addInteriorBox(
  'SofaBack',
  3.8,
  1.25,
  0.35,
  sofaMaterial,
  5.8,
  1.35,
  -0.15
);

addInteriorBox(
  'SofaArmLeft',
  0.35,
  1.0,
  1.35,
  sofaMaterial,
  3.9,
  1.0,
  0.4
);

addInteriorBox(
  'SofaArmRight',
  0.35,
  1.0,
  1.35,
  sofaMaterial,
  7.7,
  1.0,
  0.4
);

for (const x of [4.85, 5.8, 6.75]) {
  addInteriorBox(
    'SofaSeatCushion',
    0.88,
    0.18,
    1.0,
    cushionMaterial,
    x,
    1.05,
    0.48
  );

  addInteriorBox(
    'SofaBackCushion',
    0.82,
    0.82,
    0.2,
    fabricCream,
    x,
    1.62,
    -0.02
  );
}

addRectCollider(interiorColliders, 3.65, 7.95, -0.45, 1.25);

// =====================================
// POLTRONE
// =====================================

function addArmchair(x, z, rotation = 0) {
  const chair = new THREE.Group();

  chair.position.set(x, 0, z);
  chair.rotation.y = rotation;

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.55, 1.7),
    sofaMaterial
  );

  seat.position.y = 0.65;
  chair.add(seat);

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 1.25, 0.32),
    sofaMaterial
  );

  back.position.set(0, 1.35, -0.68);
  chair.add(back);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.9, 1.7),
      sofaMaterial
    );

    arm.position.set(sx * 0.84, 0.95, 0);
    chair.add(arm);
  }

  interior.add(chair);
  addCircleCollider(interiorColliders, x, z, 1.25);
}

addArmchair(-5.6, 0.2, Math.PI / 2);
addArmchair(-5.6, 3.4, Math.PI / 2);

// =====================================
// TAVOLINO
// =====================================

addInteriorBox(
  'CoffeeTableTop',
  2.6,
  0.18,
  1.45,
  darkWood,
  0,
  0.85,
  0.3
);

for (const x of [-1.05, 1.05]) {
  for (const z of [-0.22, 0.82]) {
    addInteriorBox(
      'CoffeeTableLeg',
      0.16,
      0.72,
      0.16,
      goldMaterial,
      x,
      0.47,
      z
    );
  }
}

addRectCollider(interiorColliders, -1.45, 1.45, -0.55, 1.15);

// =====================================
// REGALI 3D SOTTO L'ALBERO
// =====================================

cabinLoader.load(
  new URL(
    '../assets/vinish-christmas/gift-boxes.glb',
    import.meta.url
  ).href,

  (gltf) => {
    const giftSet = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(giftSet);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 2.8 / Math.max(size.y, size.x, size.z, 0.001);

    giftSet.scale.setScalar(scale);
    giftSet.updateMatrixWorld(true);

    const scaledBounds = new THREE.Box3().setFromObject(giftSet);

    giftSet.position.set(
      treeX + 0.15,
      0.18 - scaledBounds.min.y,
      treeZ + 0.15
    );

    interior.add(giftSet);
    console.log('Set di regali 3D caricato.');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento regali:', error);
  }
);

// =====================================
// QUADRI E DECORAZIONI
// =====================================

const pictureMaterial = new THREE.MeshStandardMaterial({
  color: 0x263e39,
  roughness: 0.8
});

addInteriorBox(
  'WinterPictureLeft',
  1.5,
  1.8,
  0.12,
  pictureMaterial,
  -4.4,
  5.0,
  -6.72
);

addInteriorBox(
  'WinterPictureRight',
  1.5,
  1.8,
  0.12,
  pictureMaterial,
  4.4,
  5.0,
  -6.72
);

const greenMaterial = new THREE.MeshStandardMaterial({
  color: 0x174d32,
  roughness: 0.9
});

const wreath = new THREE.Mesh(
  new THREE.TorusGeometry(0.72, 0.13, 8, 24),
  greenMaterial
);

wreath.position.set(0, 5.45, 6.72);
interior.add(wreath);

const wreathBow = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.18, 0.07, 40, 6),
  new THREE.MeshStandardMaterial({ color: 0xb52e37 })
);

wreathBow.position.set(0, 4.85, 6.68);
interior.add(wreathBow);

// DECORAZIONI 3D AGGIUNTIVE
function loadInteriorProp(file, position, targetSize, rotationY = 0) {
  cabinLoader.load(
    new URL(
      `../assets/vinish-christmas/${file}`,
      import.meta.url
    ).href,

    (gltf) => {
      const prop = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(prop);
      const size = bounds.getSize(new THREE.Vector3());
      const largest = Math.max(size.x, size.y, size.z, 0.001);

      prop.scale.setScalar(targetSize / largest);
      prop.updateMatrixWorld(true);

      const fitted = new THREE.Box3().setFromObject(prop);

      prop.position.set(
        position[0],
        position[1] - fitted.min.y,
        position[2]
      );

      prop.rotation.y = rotationY;
      interior.add(prop);
    },

    undefined,

    (error) => {
      console.warn(`Decorazione ${file} non caricata:`, error);
    }
  );
}

loadInteriorProp('snow-globe.glb', [2.4, 0.9, -1.0], 0.85);
loadInteriorProp('stocking.glb', [-2.7, 4.5, -6.72], 1.15);
loadInteriorProp('candy-canes.glb', [7.6, 0.2, -5.7], 1.4);

// =====================================
// COLLISIONI INTERNE
// =====================================

addRectCollider(interiorColliders, -9, 9, -7.3, -6.7);
addRectCollider(interiorColliders, -9.3, -8.7, -7, 7);
addRectCollider(interiorColliders, 8.7, 9.3, -7, 7);

addRectCollider(interiorColliders, -9, -1.95, 6.7, 7.3);
addRectCollider(interiorColliders, 1.95, 9, 6.7, 7.3);

const interiorBounds = {
  minX: -8.25,
  maxX: 8.25,
  minZ: -6.25,
  maxZ: 6.25
};

scene.add(interior);
interior.position.set(0, -100, 0);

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
// DECORAZIONI NATALIZIE ESTERNE
// =====================================

function loadExteriorProp(
  folder,
  file,
  x,
  z,
  targetHeight,
  rotationY = 0
) {
  cabinLoader.load(
    new URL(
      `../assets/${folder}/${file}`,
      import.meta.url
    ).href,

    (gltf) => {
      const prop = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(prop);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = targetHeight / Math.max(size.y, 0.001);

      prop.scale.setScalar(scale);
      prop.updateMatrixWorld(true);

      const fitted = new THREE.Box3().setFromObject(prop);

      prop.position.set(
        x,
        terrainHeight(x, z) - fitted.min.y,
        z
      );

      prop.rotation.y = rotationY;

      prop.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = false;
          object.receiveShadow = true;
        }
      });

      scene.add(prop);
    },

    undefined,

    (error) => {
      console.warn(`Prop esterno ${file} non caricato:`, error);
    }
  );
}

loadExteriorProp(
  'vinish-christmas',
  'snowman.glb',
  -13,
  -38,
  2.6,
  0.3
);

loadExteriorProp(
  'vinish-christmas',
  'sleigh.glb',
  12,
  -36,
  2.1,
  -0.5
);

loadExteriorProp(
  'vinish-christmas',
  'reindeer.glb',
  15,
  -47,
  2.5,
  -0.8
);

loadExteriorProp(
  'vinish-christmas',
  'wreath.glb',
  -10,
  -51,
  2.0,
  0.5
);

loadExteriorProp(
  'winter-holiday',
  'nutcracker-soldier-statue.glb',
  -7,
  -29,
  2.8,
  0.2
);

loadExteriorProp(
  'winter-holiday',
  'wooden-winter-sled.glb',
  8,
  -55,
  1.8,
  0.8
);

loadExteriorProp(
  'winter-holiday',
  'low-poly-snowman-set.glb',
  -19,
  -48,
  2.4,
  0.4
);

loadExteriorProp(
  'winter-holiday',
  'holiday-toy-train.glb',
  19,
  -34,
  1.5,
  0.2
);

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

renderer.domElement.style.touchAction = 'none';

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

let outsidePosition = new THREE.Vector3();
let outsideYaw = movement.yaw;
let outsidePitch = movement.pitch;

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

chaletButton.addEventListener('click', () => {
  if (!insideChalet) {
    outsidePosition.copy(camera.position);
    outsideYaw = movement.yaw;
    outsidePitch = movement.pitch;

    interior.visible = true;
    insideChalet = true;

    camera.position.set(0, -98.3, 0);
    setView(Math.PI, 0);

    chaletButton.textContent = 'ESCI DALLO CHALET';
  } else {
    interior.visible = false;
    insideChalet = false;

    camera.position.copy(outsidePosition);
    setView(outsideYaw, outsidePitch);

    chaletButton.textContent = 'ENTRA NELLO CHALET';
    chaletButton.style.display = 'none';
  }

  resetMovementInput();
});

// =====================================
// CONTROLLO DISTANZA DALLE PORTE
// =====================================

function updateChaletInteraction() {
  let canInteract = false;

  if (insideChalet) {
    const exitDistance = Math.hypot(
      camera.position.x,
      camera.position.z - 5.55
    );

    canInteract = exitDistance < 1.65;
    chaletButton.textContent = 'ESCI DALLO CHALET';
  } else {
    const entranceDistance = Math.hypot(
      camera.position.x - exteriorEntrancePoint.x,
      camera.position.z - exteriorEntrancePoint.z
    );

    canInteract = entranceDistance < 3.8;
    chaletButton.textContent = 'ENTRA NELLO CHALET';
  }

  chaletButton.style.display = canInteract ? 'block' : 'none';
}

// =====================================
// AGGIORNAMENTO MOVIMENTO
// =====================================

function updateMovement(delta) {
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

    if (!isPositionBlocked(nextX, camera.position.z)) {
      camera.position.x = nextX;
    }

    if (!isPositionBlocked(camera.position.x, nextZ)) {
      camera.position.z = nextZ;
    }
  }

  if (insideChalet) {
    camera.position.x = THREE.MathUtils.clamp(
      camera.position.x,
      interiorBounds.minX,
      interiorBounds.maxX
    );

    camera.position.z = THREE.MathUtils.clamp(
      camera.position.z,
      interiorBounds.minZ,
      interiorBounds.maxZ
    );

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
      getExteriorWalkHeight(camera.position.x, camera.position.z) + 1.7;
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
