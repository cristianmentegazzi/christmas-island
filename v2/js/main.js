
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

const ktx2Loader = new KTX2Loader();

ktx2Loader.setTranscoderPath(
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/'
);

ktx2Loader.detectSupport(renderer);

const cabinLoader = new GLTFLoader();

cabinLoader.setKTX2Loader(ktx2Loader);
cabinLoader.setMeshoptDecoder(MeshoptDecoder);

cabinLoader.load(
  new URL('../assets/winter-cabin.glb', import.meta.url).href,

  (gltf) => {
    const cabinModel = gltf.scene;
    cabinModel.name = 'ExteriorCabin';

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
// CHRISTMAS ISLAND - INTERNO DELLO CHALET
// =====================================

const interior = new THREE.Group();
interior.name = 'ChaletInterior';
interior.visible = false;

// Materiali
const woodMaterial = new THREE.MeshStandardMaterial({
  color: 0x68452f,
  roughness: 0.85
});

const wallMaterial = new THREE.MeshStandardMaterial({
  color: 0x9a795d,
  roughness: 0.9
});

// Pavimento
const interiorFloor = new THREE.Mesh(
  new THREE.BoxGeometry(18, 0.3, 14),
  woodMaterial
);
interiorFloor.position.set(0, 0, 0);
interior.add(interiorFloor);

// Parete posteriore
const backWall = new THREE.Mesh(
  new THREE.BoxGeometry(18, 8, 0.3),
  wallMaterial
);
backWall.position.set(0, 4, -7);
interior.add(backWall);

// Parete sinistra
const leftWall = new THREE.Mesh(
  new THREE.BoxGeometry(0.3, 8, 14),
  wallMaterial
);
leftWall.position.set(-9, 4, 0);
interior.add(leftWall);

// Parete destra
const rightWall = new THREE.Mesh(
  new THREE.BoxGeometry(0.3, 8, 14),
  wallMaterial
);
rightWall.position.set(9, 4, 0);
interior.add(rightWall);

// Illuminazione calda
const interiorLight = new THREE.AmbientLight(0xffc98a, 1.5);
interior.add(interiorLight);

const fireplaceLight = new THREE.PointLight(
  0xff8a35,
  5,
  15
);
fireplaceLight.position.set(0, 2.5, -4.5);
interior.add(fireplaceLight);

// Caricamento camino Vinish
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

    console.log('Camino Vinish caricato!');
  },

  undefined,

  (error) => {
    console.error('Errore caricamento camino:', error);
  }
);

scene.add(interior);
interior.position.set(0, -100, 0);

 // =====================================
 // FORESTA REALISTICA - SNOWY PINE
 // =====================================

const treeCount = 420;
const treeColliders = [];

const treeModelURL = new URL(
  '../assets/snowy-pine.glb',
  import.meta.url
).href;

// Generatore casuale ripetibile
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

    // Dimensioni originali del modello
    const originalBounds = new THREE.Box3().setFromObject(model);
    const originalSize = originalBounds.getSize(new THREE.Vector3());

    // Altezza degli alberi
    const targetHeight = 8.5;
    const scale = targetHeight / originalSize.y;

    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    // Centra il modello e allinea la base
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());

    model.position.x -= center.x;
    model.position.y -= bounds.min.y;
    model.position.z -= center.z;

    // Modello originale da duplicare
    const treeTemplate = new THREE.Group();
    treeTemplate.add(model);

    let placedTrees = 0;
    let attempts = 0;

    // Distribuzione degli alberi
    while (
      placedTrees < treeCount &&
      attempts < treeCount * 8
    ) {
      attempts++;

      const x = (random() - 0.5) * 280;
      const z = (random() - 0.5) * 280;

      // Zona centrale più libera
      const distanceFromCenter = Math.sqrt(x * x + z * z);

      if (distanceFromCenter < 24) continue;

      // Spazio libero intorno allo chalet
      const distanceFromCabin = Math.sqrt(
        x * x + Math.pow(z + 42, 2)
      );

      if (distanceFromCabin < 28) continue;

      const groundHeight = terrainHeight(x, z);

      // Evita le cime più ripide
      if (groundHeight > 22) continue;

      // Variazioni naturali
      const variation = 0.8 + random() * 0.35;
      const rotation = random() * Math.PI * 2;

      const tree = treeTemplate.clone(true);

      tree.position.set(x, groundHeight, z);
      tree.rotation.y = rotation;
      tree.scale.setScalar(variation);

      // Ottimizzazione per dispositivi mobili
      tree.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = false;
          object.receiveShadow = false;
        }
      });

      scene.add(tree);

      // Collisione con il tronco
      treeColliders.push({
        x: x,
        z: z,
        radius: 1.8 * variation
      });

      placedTrees++;
    }

    console.log(
      'Foresta caricata:',
      placedTrees,
      'alberi'
    );
  },

  undefined,

  (error) => {
    console.error(
      'Errore caricamento foresta:',
      error
    );
  }
);

// =====================================
// SENTIERI NATURALI NELLA NEVE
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

console.log('Sentieri innevati caricati!');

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

// CONTROLLI TOUCH

const controls = document.createElement('div');

controls.style.cssText = `
  position: fixed;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  touch-action: none;
`;

document.body.appendChild(controls);

// JOYSTICK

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

// ROTAZIONE DELLA VISUALE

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

// AGGIORNAMENTO DEL MOVIMENTO

let insideChalet = false;
// =====================================
// INTERAZIONE CON LO CHALET
// =====================================

let outsidePosition = new THREE.Vector3();

const chaletButton = document.createElement('button');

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
  background: rgba(25,35,48,0.9);
  color: white;
  font-size: 15px;
  font-weight: bold;
  letter-spacing: 1px;
  cursor: pointer;
`;

document.body.appendChild(chaletButton);

// Entrata e uscita
chaletButton.addEventListener('click', () => {

  if (!insideChalet) {

    // Salva la posizione esterna
    outsidePosition.copy(camera.position);

    // Mostra l'interno
    interior.visible = true;

    // Teletrasporto all'interno
    camera.position.set(0, -98.3, 4);

    insideChalet = true;

    chaletButton.textContent = 'ESCI DALLO CHALET';

  } else {

    // Nasconde l'interno
    interior.visible = false;

    // Ritorna all'esterno
    camera.position.copy(outsidePosition);

    insideChalet = false;

    chaletButton.style.display = 'none';
  }
});

// Controlla se il giocatore è vicino all'ingresso
function updateChaletInteraction() {

  if (insideChalet) {
    chaletButton.style.display = 'block';
    return;
  }

  const distance = Math.sqrt(
    Math.pow(camera.position.x, 2) +
    Math.pow(camera.position.z + 28, 2)
  );

  if (distance < 6) {
    chaletButton.style.display = 'block';
  } else {
    chaletButton.style.display = 'none';
  }
}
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
    camera.position.addScaledVector(
      velocity,
      movement.speed * delta
    );
  }

  // Mantiene il giocatore sul terreno
  camera.position.x = THREE.MathUtils.clamp(
    camera.position.x, -285, 285
  );

  camera.position.z = THREE.MathUtils.clamp(
    camera.position.z, -285, 285
  );

 if (insideChalet) {
  camera.position.y = -98.3;
} else {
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
  updateMovement(delta);
  updateChaletInteraction();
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
