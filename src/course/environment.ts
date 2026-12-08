import * as THREE from 'three';
import { RockObstacle, TreeObstacle } from '../types/game';
import { HOLE_INFO, PALM_POSITIONS, ROCK_POSITIONS } from './holeData';
import { getHeightAt } from './terrain';

export interface CourseEnvironment {
  group: THREE.Group;
  trees: TreeObstacle[];
  rocks: RockObstacle[];
  flagMesh: THREE.Mesh;
  flagPoleGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  update: (time: number, ballPos: THREE.Vector3) => void;
}

function createPalmTree(x: number, z: number, scale: number): {
  mesh: THREE.Group;
  obstacle: TreeObstacle;
} {
  const baseY = getHeightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, baseY - 0.1, z);

  // Curved segmented trunk
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x8b5a2b,
    roughness: 0.9,
  });
  const segments = 6;
  const segH = 1.45 * scale;
  let curX = 0;
  let curY = 0;
  const leanDir = (x >= 0 ? 1 : -1) * 0.18;

  for (let i = 0; i < segments; i++) {
    const rBot = (0.42 - i * 0.04) * scale;
    const rTop = (0.37 - i * 0.04) * scale;
    const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH + 0.15, 7);
    const seg = new THREE.Mesh(segGeo, trunkMat);
    const tilt = leanDir * (i + 0.5) * 0.18;
    seg.position.set(curX + Math.sin(tilt) * segH * 0.5, curY + segH * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    curX += Math.sin(tilt) * segH * 0.88;
    curY += Math.cos(tilt) * segH * 0.95;
  }

  // Lush arched tropical palm fronds (3 curved segments per frond)
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x29a637,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + x * 0.3;
    const frondGroup = new THREE.Group();
    frondGroup.position.set(curX, curY, 0);
    frondGroup.rotation.y = angle;

    let fz = 0;
    let fy = 0;
    const frondSegs = 4;
    const segLen = 1.15 * scale;
    for (let s = 0; s < frondSegs; s++) {
      const w = (0.75 - s * 0.14) * scale;
      const bladeGeo = new THREE.PlaneGeometry(w, segLen);
      bladeGeo.translate(0, segLen * 0.5, 0);
      const blade = new THREE.Mesh(bladeGeo, leafMat);
      const pitch = 0.72 + s * 0.36;
      blade.position.set(0, fy, fz);
      blade.rotation.x = pitch;
      blade.castShadow = true;
      frondGroup.add(blade);
      fy += Math.cos(pitch) * segLen * 0.94;
      fz += Math.sin(pitch) * segLen * 0.94;
    }
    group.add(frondGroup);
  }

  // Coconuts cluster
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.8 });
  for (let c = 0; c < 3; c++) {
    const ca = (c / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.28 * scale, 8, 6), cocoMat);
    coco.position.set(curX + Math.cos(ca) * 0.35 * scale, curY - 0.25 * scale, Math.sin(ca) * 0.35 * scale);
    group.add(coco);
  }

  const obstacle: TreeObstacle = {
    x: x + curX * 0.4,
    z,
    baseY,
    trunkRadius: 0.55 * scale,
    trunkHeight: curY,
    canopyRadius: 3.1 * scale,
    canopyY: baseY + curY + 0.3 * scale,
    scale,
  };

  return { mesh: group, obstacle };
}

function createWaterMesh(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1400, 1400, 48, 48);
  geo.rotateX(-Math.PI / 2);

  // Vertex color gradient or shader-like look via standard material + canvas ripple
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15b8d4';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle caustic highlights
  for (let i = 0; i < 65; i++) {
    const rx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 256;
    const ry = (Math.cos(i * 78.233) * 0.5 + 0.5) * 256;
    const rad = 14 + (i % 18);
    const grad = ctx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    grad.addColorStop(0, 'rgba(130, 245, 255, 0.28)');
    grad.addColorStop(1, 'rgba(21, 184, 212, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(35, 35);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x29d4ef,
    roughness: 0.16,
    metalness: 0.15,
    transparent: true,
    opacity: 0.88,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, HOLE_INFO.waterLevel, -180);
  mesh.receiveShadow = true;
  return mesh;
}

function createCloud(x: number, y: number, z: number, s: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const puffs = [
    [0, 0, 0, 6],
    [5, -0.8, 1, 4.5],
    [-5.5, -1, -0.5, 4.8],
    [2, 1.8, -1, 4.2],
  ];
  for (const [px, py, pz, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), mat);
    m.position.set(px * s, py * s, pz * s);
    g.add(m);
  }
  g.position.set(x, y, z);
  return g;
}

function createMushroomTree(x: number, z: number, height: number, capRadius: number): THREE.Group {
  const baseY = getHeightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, baseY - 0.1, z);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0xf0e7d8, roughness: 0.72 });
  // Tapered pale stem with subtle base flare & ring collar
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.34, height, 12),
    stemMat
  );
  stem.position.y = height * 0.5;
  stem.castShadow = true;
  g.add(stem);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.055, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.8 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = height * 0.76;
  g.add(collar);

  // Smooth LatheGeometry mushroom cap dome
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = Math.sin(t * Math.PI * 0.5) * capRadius;
    const y = Math.cos(t * Math.PI * 0.5) * (capRadius * 0.45);
    pts.push(new THREE.Vector2(r, y));
  }
  const capGeo = new THREE.LatheGeometry(pts, 20);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe34e29, roughness: 0.48, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = height - capRadius * 0.06;
  cap.castShadow = true;
  g.add(cap);

  // Cream under-gill disc
  const gillDisc = new THREE.Mesh(
    new THREE.CircleGeometry(capRadius * 0.96, 20),
    new THREE.MeshStandardMaterial({ color: 0xf7ecd2, roughness: 0.85, side: THREE.DoubleSide })
  );
  gillDisc.rotation.x = Math.PI / 2;
  gillDisc.position.y = height - capRadius * 0.04;
  g.add(gillDisc);

  // Yellow-gold spots distributed naturally across cap surface
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xffe468, roughness: 0.4 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + x * 0.4;
    const ring = i % 2 === 0 ? 0.48 : 0.72;
    const r = capRadius * ring;
    const spotY = height - capRadius * 0.06 + Math.cos(ring * Math.PI * 0.5) * (capRadius * 0.45);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(capRadius * 0.13, 10, 8), spotMat);
    spot.scale.set(1.15, 0.38, 1.15);
    spot.position.set(Math.cos(a) * r, spotY + 0.02, Math.sin(a) * r);
    spot.lookAt(Math.cos(a) * r * 1.4, spotY + 1.5, Math.sin(a) * r * 1.4);
    g.add(spot);
  }

  // Lush fern tufts around stem base
  const fernMat = new THREE.MeshStandardMaterial({ color: 0x209446, roughness: 0.75 });
  for (let f = 0; f < 5; f++) {
    const fa = (f / 5) * Math.PI * 2;
    const fern = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 5), fernMat);
    fern.position.set(Math.cos(fa) * 0.45, 0.32, Math.sin(fa) * 0.45);
    fern.rotation.set(Math.sin(fa) * 0.45, 0, -Math.cos(fa) * 0.45);
    g.add(fern);
  }

  return g;
}

function createBroadleafTree(x: number, z: number, scale: number): {
  mesh: THREE.Group;
  obstacle: TreeObstacle;
} {
  const baseY = getHeightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, baseY - 0.1, z);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * scale, 0.78 * scale, 3.2 * scale, 12), trunkMat);
  trunk.position.y = 1.6 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  // Diverging upper branches
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + 0.5;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 2.2 * scale, 8), trunkMat);
    branch.position.set(Math.cos(ba) * 0.75 * scale, 3.4 * scale, Math.sin(ba) * 0.75 * scale);
    branch.rotation.set(Math.sin(ba) * 0.55, 0, -Math.cos(ba) * 0.55);
    branch.castShadow = true;
    g.add(branch);
  }

  const leafColors = [0x1a782b, 0x229437, 0x2cb544, 0x1e8431];
  const puffs: Array<[number, number, number, number]> = [
    [0, 4.7, 0, 2.4],
    [-1.8, 4.1, 0.9, 1.9],
    [1.8, 4.2, -0.8, 1.95],
    [0.6, 5.5, 1.1, 1.85],
    [-1.0, 5.3, -1.2, 1.85],
    [1.3, 4.9, 1.2, 1.65],
    [-1.2, 4.7, -1.4, 1.6],
    [0, 6.4, 0, 1.7],
  ];
  puffs.forEach(([px, py, pz, r], idx) => {
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * scale, 1),
      new THREE.MeshStandardMaterial({ color: leafColors[idx % leafColors.length], roughness: 0.78 })
    );
    leaf.position.set(px * scale, py * scale, pz * scale);
    leaf.castShadow = true;
    g.add(leaf);
  });

  return {
    mesh: g,
    obstacle: {
      x,
      z,
      baseY,
      trunkRadius: 0.75 * scale,
      trunkHeight: 3.6 * scale,
      canopyRadius: 3.4 * scale,
      canopyY: baseY + 4.8 * scale,
      scale,
    },
  };
}

function createCatBagProp(x: number, z: number): THREE.Group {
  const baseY = getHeightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.rotation.y = -0.35;

  // Cat face canvas texture with blush cheeks, whiskers & cute ^w^ mouth
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4dfc2';
  ctx.fillRect(0, 0, 256, 256);

  // Blush cheeks
  ctx.fillStyle = 'rgba(255, 130, 145, 0.55)';
  ctx.beginPath();
  ctx.ellipse(62, 112, 18, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(194, 112, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#402617';
  ctx.beginPath();
  ctx.arc(84, 92, 11, 0, Math.PI * 2);
  ctx.arc(172, 92, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 88, 4, 0, Math.PI * 2);
  ctx.arc(168, 88, 4, 0, Math.PI * 2);
  ctx.fill();

  // ^w^ mouth
  ctx.strokeStyle = '#402617';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(114, 108, 14, 0, Math.PI);
  ctx.arc(142, 108, 14, 0, Math.PI);
  ctx.stroke();

  // Whiskers
  ctx.lineWidth = 4;
  for (const wy of [94, 110]) {
    ctx.beginPath();
    ctx.moveTo(28, wy);
    ctx.lineTo(54, wy + 4);
    ctx.moveTo(228, wy);
    ctx.lineTo(202, wy + 4);
    ctx.stroke();
  }

  ctx.fillStyle = '#5c728a';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANGYA', 128, 206);

  const faceTex = new THREE.CanvasTexture(canvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  const bagMat = new THREE.MeshStandardMaterial({ color: 0xf4dfc2, roughness: 0.72 });
  const frontMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7c4e2b, roughness: 0.65 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xf4c944, metalness: 0.7, roughness: 0.25 });

  // Tapered main body + rounded side bolsters
  const bag = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.66, 1.38, 12),
    bagMat
  );
  bag.scale.set(1.08, 1, 0.72);
  bag.position.y = 0.69;
  bag.castShadow = true;
  g.add(bag);

  // Flat front face panel for crisp cat expression
  const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), frontMat);
  facePlate.position.set(0, 0.7, 0.44);
  g.add(facePlate);

  // Leather top handle strap & gold clasp
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.12), leatherMat);
  strap.position.set(0, 1.3, 0.42);
  g.add(strap);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), buckleMat);
  clasp.position.set(0, 1.25, 0.43);
  g.add(clasp);

  // Cute cat ears with pink inner triangles
  const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xf29da8, roughness: 0.6 });
  for (const sx of [-0.42, 0.42]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 4), bagMat);
    ear.position.set(sx, 1.5, 0);
    ear.rotation.y = Math.PI / 4;
    ear.castShadow = true;
    g.add(ear);

    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 4), innerEarMat);
    innerEar.position.set(sx, 1.47, 0.09);
    innerEar.rotation.y = Math.PI / 4;
    g.add(innerEar);
  }

  // Golf clubs peeking out behind the top of the bag!
  const clubColors = [0x2679e8, 0xff4566, 0xffc833];
  for (let c = -1; c <= 1; c++) {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6),
      new THREE.MeshStandardMaterial({ color: 0xd0d8e0, metalness: 0.7 })
    );
    shaft.position.set(c * 0.2, 1.52, -0.18);
    shaft.rotation.z = c * -0.12;
    g.add(shaft);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshStandardMaterial({ color: clubColors[c + 1], roughness: 0.45 })
    );
    head.scale.set(1.2, 0.85, 0.9);
    head.position.set(c * 0.24, 1.82, -0.18);
    g.add(head);
  }

  return g;
}

function createLighthouse(x: number, z: number, scale = 1): THREE.Group {
  const baseY = Math.max(HOLE_INFO.waterLevel + 0.3, getHeightAt(x, z));
  const g = new THREE.Group();
  g.position.set(x, baseY, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7a838e, roughness: 0.9 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.62 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2679e8, roughness: 0.52 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd9a44a, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.85 });

  // Stone foundation
  const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.2 * scale, 3.5 * scale, 0.7 * scale, 12), stoneMat);
  foundation.position.y = 0.35 * scale;
  g.add(foundation);

  // Base cottage + wooden door + warm lit windows
  const baseHut = new THREE.Mesh(new THREE.CylinderGeometry(2.6 * scale, 3.0 * scale, 2.2 * scale, 12), whiteMat);
  baseHut.position.y = 1.4 * scale;
  baseHut.castShadow = true;
  g.add(baseHut);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.85 * scale, 1.4 * scale, 0.25 * scale), woodMat);
  door.position.set(0, 1.1 * scale, 2.75 * scale);
  g.add(door);

  for (const wx of [-1.6, 1.6]) {
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.65 * scale, 0.65 * scale, 0.22 * scale),
      new THREE.MeshBasicMaterial({ color: 0xffe484 })
    );
    win.position.set(wx * scale, 1.6 * scale, 2.25 * scale);
    win.rotation.y = wx > 0 ? 0.55 : -0.55;
    g.add(win);
  }

  const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(3.35 * scale, 1.85 * scale, 12), roofMat);
  hutRoof.position.y = 3.35 * scale;
  hutRoof.castShadow = true;
  g.add(hutRoof);

  // Tower shaft
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * scale, 1.85 * scale, 11 * scale, 14), whiteMat);
  tower.position.y = 7.8 * scale;
  tower.castShadow = true;
  g.add(tower);

  // Blue stripe
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.24 * scale, 1.4 * scale, 1.6 * scale, 14), blueMat);
  stripe.position.y = 9.8 * scale;
  g.add(stripe);

  // Observation gallery balcony + railing
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.65 * scale, 1.4 * scale, 0.35 * scale, 14), blueMat);
  balcony.position.y = 13.15 * scale;
  g.add(balcony);

  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(1.55 * scale, 0.07 * scale, 8, 16),
    whiteMat
  );
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 13.7 * scale;
  g.add(rail);

  // Lantern room & cap
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22 * scale, 1.22 * scale, 1.45 * scale, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff5ad })
  );
  lantern.position.y = 14.0 * scale;
  g.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.58 * scale, 1.65 * scale, 12), blueMat);
  cap.position.y = 15.45 * scale;
  g.add(cap);

  return g;
}

function createSignpost(x: number, z: number): THREE.Group {
  const baseY = getHeightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.rotation.y = -0.3;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.88 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.5, 8), woodMat);
  post.position.y = 1.25;
  post.castShadow = true;
  g.add(post);

  const sign1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 0.08), new THREE.MeshStandardMaterial({ color: 0xf4e4c1 }));
  sign1.position.set(0.15, 1.9, 0);
  sign1.rotation.z = 0.08;
  g.add(sign1);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.65, 8), new THREE.MeshStandardMaterial({ color: 0xdab059 }));
  roof.position.y = 2.68;
  g.add(roof);

  return g;
}

export function createCourseEnvironment(): CourseEnvironment {
  const group = new THREE.Group();
  const trees: TreeObstacle[] = [];
  const rocks: RockObstacle[] = [];

  // Ocean water
  const waterMesh = createWaterMesh();
  group.add(waterMesh);

  // Distant decorative islands on horizon
  const distIslandMat = new THREE.MeshStandardMaterial({ color: 0x389c52, roughness: 0.9 });
  const distantIslands = [
    { x: -240, z: -320, r: 65, h: 24 },
    { x: 260, z: -260, r: 75, h: 30 },
    { x: 180, z: -560, r: 95, h: 36 },
    { x: -160, z: -540, r: 80, h: 28 },
  ];
  for (const isl of distantIslands) {
    const geo = new THREE.ConeGeometry(isl.r, isl.h, 12);
    const mesh = new THREE.Mesh(geo, distIslandMat);
    mesh.position.set(isl.x, isl.h * 0.35 - 2, isl.z);
    group.add(mesh);
  }

  // Fluffy sky clouds
  group.add(createCloud(-120, 75, -240, 2.2));
  group.add(createCloud(130, 82, -310, 2.5));
  group.add(createCloud(-30, 90, -470, 3.0));
  group.add(createCloud(210, 70, -140, 1.8));

  // Tee Box markers
  const teeY = getHeightAt(HOLE_INFO.teePos.x, HOLE_INFO.teePos.z);
  const markerMat = new THREE.MeshStandardMaterial({ color: 0x2b7cff, roughness: 0.35 });
  const teeBaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  for (const side of [-3.2, 3.2]) {
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), markerMat);
    marker.position.set(HOLE_INFO.teePos.x + side, teeY + 0.16, HOLE_INFO.teePos.z + 0.4);
    marker.castShadow = true;
    group.add(marker);

    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 8), teeBaseMat);
    peg.position.set(HOLE_INFO.teePos.x + side, teeY + 0.06, HOLE_INFO.teePos.z + 0.4);
    group.add(peg);
  }

  // Cup & Flag at Pin
  const pinX = HOLE_INFO.pinPos.x;
  const pinZ = HOLE_INFO.pinPos.z;
  const pinY = getHeightAt(pinX, pinZ);

  const cupRim = new THREE.Mesh(
    new THREE.RingGeometry(HOLE_INFO.cupRadius * 0.88, HOLE_INFO.cupRadius * 1.15, 24),
    new THREE.MeshBasicMaterial({ color: 0xeeeeee, side: THREE.DoubleSide })
  );
  cupRim.rotation.x = -Math.PI / 2;
  cupRim.position.set(pinX, pinY + 0.015, pinZ);
  group.add(cupRim);

  const cupHole = new THREE.Mesh(
    new THREE.CircleGeometry(HOLE_INFO.cupRadius * 0.9, 24),
    new THREE.MeshBasicMaterial({ color: 0x111111 })
  );
  cupHole.rotation.x = -Math.PI / 2;
  cupHole.position.set(pinX, pinY + 0.012, pinZ);
  group.add(cupHole);

  const flagPoleGroup = new THREE.Group();
  flagPoleGroup.position.set(pinX, pinY, pinZ);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f6, metalness: 0.3, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 3.2, 10), poleMat);
  pole.position.y = 1.6;
  pole.castShadow = true;
  flagPoleGroup.add(pole);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.5, roughness: 0.3 })
  );
  finial.position.y = 3.23;
  flagPoleGroup.add(finial);

  const flagGeo = new THREE.PlaneGeometry(1.15, 0.68, 8, 4);
  flagGeo.translate(0.575, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xff3b5c,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0, 2.82, 0);
  flagMesh.castShadow = true;
  flagPoleGroup.add(flagMesh);
  group.add(flagPoleGroup);

  // Vertical glowing cyan Pin Beam rising into the sky (classic Pangya pin marker)
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.18, 120, 8, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x35e8ff,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pinBeam = new THREE.Mesh(beamGeo, beamMat);
  pinBeam.position.set(pinX, pinY + 60, pinZ);
  group.add(pinBeam);

  // Broadleaf tropical trees framing left side of Tee Box
  const leftTrees = [
    { x: -12, z: -14, s: 1.35 },
    { x: -18, z: -26, s: 1.1 },
    { x: -25, z: -48, s: 1.25 },
  ];
  for (const lt of leftTrees) {
    const { mesh, obstacle } = createBroadleafTree(lt.x, lt.z, lt.s);
    group.add(mesh);
    trees.push(obstacle);
  }

  // Giant red-orange spotted Mushroom Trees on right side of Tee Box
  const mushrooms = [
    { x: 11.5, z: -13, h: 6.2, r: 2.3 },
    { x: 14.5, z: -16, h: 8.6, r: 2.9 },
    { x: 18.2, z: -12, h: 5.5, r: 2.0 },
    { x: 20.5, z: -19, h: 7.4, r: 2.6 },
    { x: 13.0, z: -23, h: 4.8, r: 1.8 },
  ];
  for (const m of mushrooms) {
    group.add(createMushroomTree(m.x, m.z, m.h, m.r));
  }

  // Cute Cat-ear Golf Bag & Wooden Signpost near Tee Box
  group.add(createCatBagProp(4.6, -6.2));
  group.add(createSignpost(7.0, -14.5));

  // White & Blue Lighthouses along Blue Lagoon coastline
  group.add(createLighthouse(36, -182, 1.05));
  group.add(createLighthouse(68, -325, 0.78));

  // Floating Golden Pangya Rings over the fairway
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffd53b,
    emissive: 0xaa6600,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.25,
  });
  const goldenRings: THREE.Mesh[] = [];
  const ringPositions = [
    { x: 2, y: 12.5, z: -96 },
    { x: 7, y: 12.0, z: -122 },
  ];
  for (const rp of ringPositions) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.36, 12, 28), ringMat);
    ring.position.set(rp.x, rp.y, rp.z);
    ring.castShadow = true;
    group.add(ring);
    goldenRings.push(ring);
  }

  // Palm trees
  for (const p of PALM_POSITIONS) {
    if (getHeightAt(p.x, p.z) > HOLE_INFO.waterLevel + 0.35) {
      const { mesh, obstacle } = createPalmTree(p.x, p.z, p.scale);
      group.add(mesh);
      trees.push(obstacle);
    }
  }

  // Coastal rocks
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x7d848b,
    roughness: 0.92,
    flatShading: true,
  });
  for (const r of ROCK_POSITIONS) {
    const baseY = getHeightAt(r.x, r.z);
    const geo = new THREE.DodecahedronGeometry(r.radius, 1);
    geo.scale(1.2, 0.72, 1.0);
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.position.set(r.x, baseY + r.radius * 0.25, r.z);
    mesh.rotation.set(r.x * 0.2, r.z * 0.4, 0.1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    rocks.push({ x: r.x, z: r.z, baseY, radius: r.radius * 0.95 });
  }

  const update = (time: number, ballPos: THREE.Vector3) => {
    // Animate water texture scroll
    const mat = waterMesh.material as THREE.MeshStandardMaterial;
    if (mat.map) {
      mat.map.offset.x = time * 0.018;
      mat.map.offset.y = time * 0.012;
    }

    // Animate flag waving
    const pos = flagMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const wave = Math.sin(time * 5.5 - px * 4.0) * 0.08 * px;
      pos.setZ(i, wave);
    }
    pos.needsUpdate = true;

    // Gentle hover & slow spin on golden Pangya rings
    goldenRings.forEach((ring, idx) => {
      ring.rotation.y = Math.sin(time * 0.9 + idx) * 0.25;
      ring.position.y = (idx === 0 ? 12.5 : 12.0) + Math.sin(time * 1.8 + idx * 1.3) * 0.45;
    });

    // Fade/lift flag slightly when ball approaches very closely
    const distToPin = Math.hypot(ballPos.x - pinX, ballPos.z - pinZ);
    flagPoleGroup.position.y = distToPin < 1.8 ? pinY + 0.65 : pinY;
  };

  return { group, trees, rocks, flagMesh, flagPoleGroup, waterMesh, update };
}
