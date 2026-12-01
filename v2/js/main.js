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
  // Nell'interno non usiamo collisioni approssimative sugli arredi:
  // il giocatore può muoversi liberamente e uscire sempre dalla porta.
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

    // Punto provvisorio d'ingresso sul lato +Z.
    exteriorEntrancePoint.set(
      (minX + maxX) / 2,
      terrainHeight((minX + maxX) / 2, maxZ + 3.8) + 1.7,
      maxZ + 3.8
    );

    const wallThickness = 0.8;
    const doorwayHalfWidth = 3.2;
    const doorCenterX = (minX + maxX) / 2;

    // Parete posteriore.
    addRectCollider(
      exteriorColliders,
      minX,
      maxX,
      minZ - wallThickness,
      minZ + wallThickness
    );

    // Parete sinistra.
    addRectCollider(
      exteriorColliders,
      minX,
      minX + wallThickness,
      minZ,
      maxZ
    );

    // Parete destra.
    addRectCollider(
      exteriorColliders,
      maxX - wallThickness,
      maxX,
      minZ,
      maxZ
    );

    // Parete frontale con apertura.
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

// La stanza ha solo la struttura architettonica essenziale.
// Arredi e decorazioni vengono caricati dai GLB dei pacchetti scaricati.
const interiorWood = new THREE.MeshStandardMaterial({ color: 0x60432f, roughness: 0.88 });
const interiorWall = new THREE.MeshStandardMaterial({ color: 0x72563f, roughness: 0.92 });
const interiorDarkWood = new THREE.MeshStandardMaterial({ color: 0x38271e, roughness: 0.86 });
const interiorGlass = new THREE.MeshStandardMaterial({
  color: 0x9bbbd0, emissive: 0x243b50, emissiveIntensity: 0.35,
  roughness: 0.25, transparent: true, opacity: 0.28, side: THREE.DoubleSide
});

function interiorBox(name, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  interior.add(mesh);
  return mesh;
}

// Pavimento, parete posteriore e pareti laterali.
interiorBox('InteriorFloor', 18, 0.3, 14, interiorWood, 0, 0, 0);
interiorBox('InteriorBackWall', 18, 8, 0.3, interiorWall, 0, 4, -7);
interiorBox('InteriorLeftWall', 0.3, 8, 14, interiorWall, -9, 4, 0);
interiorBox('InteriorRightWall', 0.3, 8, 14, interiorWall, 9, 4, 0);

// Frontale diviso in due parti per lasciare una porta centrale ampia.
interiorBox('InteriorFrontLeft', 7.1, 8, 0.3, interiorWall, -5.45, 4, 7);
interiorBox('InteriorFrontRight', 7.1, 8, 0.3, interiorWall, 5.45, 4, 7);
interiorBox('InteriorDoorHeader', 3.8, 0.45, 0.35, interiorDarkWood, 0, 6.05, 7);

// Soffitto e travi semplici: nessun arredo viene simulato con cubi.
interiorBox('InteriorCeiling', 18, 0.3, 14, interiorDarkWood, 0, 8, 0);
for (const z of [-5.2, -1.8, 1.8, 5.2]) {
  interiorBox('InteriorCeilingBeam', 18, 0.22, 0.28, interiorDarkWood, 0, 7.72, z);
}

// Finestre ampie laterali con telai in legno.
for (const side of [-1, 1]) {
  for (const z of [-3.1, 2.7]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.8), interiorGlass);
    pane.position.set(side * 8.82, 4.25, z);
    pane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    interior.add(pane);
    interiorBox('WindowFrameTop', 0.22, 0.18, 3.7, interiorDarkWood, side * 8.78, 5.72, z);
    interiorBox('WindowFrameBottom', 0.22, 0.18, 3.7, interiorDarkWood, side * 8.78, 2.78, z);
    interiorBox('WindowFrameLeft', 0.22, 3.0, 0.18, interiorDarkWood, side * 8.78, 4.25, z - 1.75);
    interiorBox('WindowFrameRight', 0.22, 3.0, 0.18, interiorDarkWood, side * 8.78, 4.25, z + 1.75);
  }
}

// Illuminazione calda.
interior.add(new THREE.AmbientLight(0xffc98a, 1.35));
const interiorMainLight = new THREE.PointLight(0xffc78a, 2.5, 24);
interiorMainLight.position.set(0, 6.5, 0);
interior.add(interiorMainLight);
const interiorFireLight = new THREE.PointLight(0xff8a35, 3.5, 13);
interiorFireLight.position.set(0, 2.0, -5.2);
interior.add(interiorFireLight);

// Caricamento GLB: adatta le dimensioni, appoggia il modello sul pavimento
// e usa esclusivamente file che esistono nei pacchetti ricevuti.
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

// Arredi e decorazioni REALI dai pacchetti Vinish e Winter Holiday.
loadInteriorGLB('winter-holiday', 'cosy-holiday-fireplace.glb', [0, 0, -5.35], 3.5);
loadInteriorGLB('winter-holiday', 'decorated-christmas-tree.glb', [-5.7, 0, -3.4], 5.0);
loadInteriorGLB('winter-holiday', 'toy-workshop-bench.glb', [5.8, 0, -3.8], 2.7, Math.PI);
loadInteriorGLB('winter-holiday', 'holiday-treats-set.glb', [3.3, 0, 0.8], 1.5);
loadInteriorGLB('winter-holiday', 'low-poly-holiday-decorations.glb', [-3.3, 0, 1.2], 1.8);
loadInteriorGLB('vinish-christmas', 'gift-boxes.glb', [-5.2, 0, -1.0], 1.25);
loadInteriorGLB('vinish-christmas', 'ornaments.glb', [-2.7, 0, -4.7], 1.1);
loadInteriorGLB('vinish-christmas', 'snow-globe.glb', [3.3, 0, 1.0], 0.75);
loadInteriorGLB('vinish-christmas', 'gingerbread-house.glb', [4.1, 0, 1.4], 1.15);
loadInteriorGLB('vinish-christmas', 'stocking.glb', [-2.8, 2.8, -6.72], 0.9);
loadInteriorGLB('vinish-christmas', 'candy-canes.glb', [6.8, 0, 3.5], 1.1);

// La stanza si trova sotto la mappa esterna, mantenendo la posizione già usata.
interior.position.set(0, -100, 0);
scene.add(interior);

const interiorBounds = {
  minX: -8.15,
  maxX: 8.15,
  minZ: -6.15,
  maxZ: 6.1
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

      // Lascia libera l'area del piccolo villaggio natalizio.
      const villageClearings = [
        [-34, -60, 16], [-18, -72, 13], [8, -78, 18],
        [38, -57, 22], [34, -22, 15], [-42, -25, 16], [0, -112, 21]
      ];
      if (villageClearings.some(([cx, cz, radius]) => Math.hypot(x - cx, z - cz) < radius)) continue;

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
// AREA NATALIZIA ESTERNA - MODELLI WINTER HOLIDAY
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

// Piccolo villaggio organizzato in una zona dedicata, non attorno alla porta.
loadExteriorLandmark('winter-market-stall.glb', -34, -60, 13, 0.15);
loadExteriorLandmark('hot-cocoa-stand.glb', -18, -72, 10, -0.2);
loadExteriorLandmark('snowy-town-corner.glb', 8, -78, 17, Math.PI);
loadExteriorLandmark('low-poly-ice-rink.glb', 38, -57, 22, 0.2);
loadExteriorLandmark('snowball-fort.glb', 34, -22, 13, -0.3);
loadExteriorLandmark('snowy-igloo-camp.glb', -42, -25, 14, 0.5);
loadExteriorLandmark('ice-palace-gate.glb', 0, -112, 19, 0);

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

    camera.position.set(0, -98.3, 4.8);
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
    // Il comando di uscita resta sempre disponibile: non può essere perso.
    canInteract = true;
    chaletButton.textContent = 'ESCI DALLO CHALET';
  } else {
    const entranceDistance = Math.hypot(
      camera.position.x - exteriorEntrancePoint.x,
      camera.position.z - exteriorEntrancePoint.z
    );

    canInteract = entranceDistance < 6;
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
    -Math.sin(movement.yaw), 0, -Math.cos(movement.yaw)
  );
  const side = new THREE.Vector3(
    Math.cos(movement.yaw), 0, -Math.sin(movement.yaw)
  );
  const velocity = new THREE.Vector3();
  velocity.addScaledVector(direction, forward);
  velocity.addScaledVector(side, right);

  if (velocity.lengthSq() > 0) {
    velocity.normalize();
    const distance = movement.speed * delta;
    const nextX = camera.position.x + velocity.x * distance;
    const nextZ = camera.position.z + velocity.z * distance;

    // Dentro la baita nessun mobile ha collider inventati: movimento libero.
    if (insideChalet) {
      camera.position.x = THREE.MathUtils.clamp(nextX, interiorBounds.minX, interiorBounds.maxX);
      camera.position.z = THREE.MathUtils.clamp(nextZ, interiorBounds.minZ, interiorBounds.maxZ);
    } else {
      if (!isPositionBlocked(nextX, camera.position.z)) camera.position.x = nextX;
      if (!isPositionBlocked(camera.position.x, nextZ)) camera.position.z = nextZ;
    }
  }

  if (insideChalet) {
    camera.position.y = -98.3;
  } else {
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -285, 285);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -285, 285);
    camera.position.y = terrainHeight(camera.position.x, camera.position.z) + 1.7;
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
