// Tabboz 3D - world: a low-poly Milan suburb built from boxes.
// Everything is procedural: no 3D model files needed.
import * as THREE from '../vendor/three.module.js';

// Locations the player can walk into. `id` maps to an action panel in ui.js.
export const PLACES = [
  { id: 'casa',      sign: 'CASA (MAMMA)',            x: -38, z: -30, w: 12, d: 10, h: 9,  color: 0xd9c9a3, roof: 0xa0522d },
  { id: 'scuola',    sign: 'ITIS G. MARCONI',         x:   0, z: -42, w: 26, d: 12, h: 12, color: 0xc8b89a, roof: 0x8a8a8a },
  { id: 'compagnia', sign: 'BAR SPORT',               x:  38, z: -30, w: 12, d: 10, h: 7,  color: 0xe8e0c8, roof: 0x2e7d32 },
  { id: 'disco',     sign: 'DISCO',                   x:  42, z:  10, w: 16, d: 14, h: 10, color: 0x2b1b3d, roof: 0x111111 },
  { id: 'lavoro',    sign: 'UFFICIO DI COLLOCAMENTO', x:  38, z:  42, w: 14, d: 10, h: 16, color: 0x9aa5b1, roof: 0x5c6670 },
  { id: 'vestiti',   sign: 'NEGOZI ALLA MODA',        x:   0, z:  44, w: 22, d: 10, h: 8,  color: 0xf2d7e0, roof: 0xb03060 },
  { id: 'scooter',   sign: 'CONCESSIONARIO SCOOTER',  x: -38, z:  42, w: 14, d: 10, h: 7,  color: 0xd0d8e0, roof: 0x1565c0 },
  { id: 'tabaccaio', sign: 'TABACCHI',                x: -42, z:  10, w: 10, d: 8,  h: 7,  color: 0x37474f, roof: 0x263238 },
  { id: 'palestra',  sign: 'PALESTRA "IL MUSCOLO"',   x: -18, z:  14, w: 12, d: 10, h: 8,  color: 0xffcc80, roof: 0xe65100 },
  { id: 'telefono',  sign: 'TELEFONINI',              x:  18, z:  14, w: 10, d: 8,  h: 7,  color: 0xb2ebf2, roof: 0x00838f },
];

function signTexture(text, bg = '#111', fg = '#ffeb3b') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 96);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(4, 4, 504, 88);
  g.fillStyle = fg;
  let size = 52;
  g.font = `bold ${size}px "Arial Black", Impact, sans-serif`;
  while (g.measureText(text).width > 480 && size > 16) { size -= 2; g.font = `bold ${size}px "Arial Black", Impact, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color, ...opts }),
  );
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Blocky "tabbozzo": big hair, sunglasses, bomber jacket. `colors` lets clothes recolour him.
export function makePerson(colors = {}) {
  const c = { skin: 0xf1c27d, jacket: 0x1b5e20, pants: 0x1a237e, shoes: 0xffffff, hair: 0x3e2723, ...colors };
  const g = new THREE.Group();
  const legs = [];
  for (const sx of [-0.25, 0.25]) {
    const leg = new THREE.Group();
    leg.position.set(sx, 1.0, 0);
    const l = box(0.4, 1.0, 0.4, c.pants); l.position.y = -0.5; leg.add(l);
    const s = box(0.45, 0.2, 0.6, c.shoes); s.position.set(0, -1.0, 0.08); leg.add(s);
    g.add(leg); legs.push(leg);
  }
  const torso = box(1.0, 1.1, 0.55, c.jacket); torso.position.y = 1.55; g.add(torso);
  const arms = [];
  for (const sx of [-0.65, 0.65]) {
    const arm = new THREE.Group();
    arm.position.set(sx, 2.05, 0);
    const a = box(0.3, 1.0, 0.35, c.jacket); a.position.y = -0.5; arm.add(a);
    const h = box(0.28, 0.25, 0.3, c.skin); h.position.y = -1.1; arm.add(h);
    g.add(arm); arms.push(arm);
  }
  const head = box(0.7, 0.7, 0.65, c.skin); head.position.y = 2.45; g.add(head);
  const hair = box(0.78, 0.3, 0.72, c.hair); hair.position.y = 2.88; g.add(hair);
  const shades = box(0.72, 0.14, 0.05, 0x000000); shades.position.set(0, 2.52, 0.34); g.add(shades);
  g.userData = { legs, arms, torso, head };
  return g;
}

export function setPersonColors(p, { jacket, pants, shoes, skin }) {
  const { torso, arms, legs, head } = p.userData;
  if (skin != null) { head.material.color.setHex(skin); arms.forEach(a => a.children[1].material.color.setHex(skin)); }
  if (jacket != null) { torso.material.color.setHex(jacket); arms.forEach(a => a.children[0].material.color.setHex(jacket)); }
  if (pants != null) legs.forEach(l => l.children[0].material.color.setHex(pants));
  if (shoes != null) legs.forEach(l => l.children[1].material.color.setHex(shoes));
}

export function animateWalk(p, t, speed) {
  const sw = Math.sin(t * 10) * Math.min(1, speed) * 0.7;
  const { legs, arms } = p.userData;
  legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
  arms[0].rotation.x = -sw; arms[1].rotation.x = sw;
}

export function makeScooter() {
  const g = new THREE.Group();
  const body = box(0.8, 0.6, 2.2, 0xd32f2f); body.position.y = 0.7; g.add(body);
  const seat = box(0.7, 0.2, 1.0, 0x111111); seat.position.set(0, 1.1, -0.3); g.add(seat);
  const stem = box(0.15, 1.1, 0.15, 0x555555); stem.position.set(0, 1.3, 0.95); g.add(stem);
  const bar = box(1.1, 0.12, 0.12, 0x333333); bar.position.set(0, 1.85, 0.95); g.add(bar);
  for (const z of [-0.85, 0.95]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12), new THREE.MeshLambertMaterial({ color: 0x111111 }));
    w.rotation.z = Math.PI / 2; w.position.set(0, 0.35, z); g.add(w);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function buildWorld(scene) {
  const colliders = []; // axis-aligned rects {minX,maxX,minZ,maxZ}
  const doors = [];     // {place, x, z, radius}
  const lamps = [];

  // Ground: grass + asphalt cross + sidewalks
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshLambertMaterial({ color: 0x6b8e4e }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const asphalt = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
  const roads = [[0, 0, 12, 150], [0, 0, 150, 12], [0, -20, 110, 8], [0, 28, 110, 8], [-28, 0, 8, 110], [28, 0, 8, 110]];
  for (const [x, z, w, d] of roads) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphalt);
    r.rotation.x = -Math.PI / 2; r.position.set(x, 0.02, z); r.receiveShadow = true; scene.add(r);
  }
  // dashed centre lines
  const dash = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  for (let i = -70; i < 70; i += 6) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 3), dash); a.rotation.x = -Math.PI / 2; a.position.set(0, 0.03, i); scene.add(a);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.3), dash); b.rotation.x = -Math.PI / 2; b.position.set(i, 0.03, 0); scene.add(b);
  }

  // Buildings with signs; the door faces the town centre.
  for (const p of PLACES) {
    const g = new THREE.Group();
    const body = box(p.w, p.h, p.d, p.color); body.position.y = p.h / 2; g.add(body);
    const roof = box(p.w + 0.6, 0.6, p.d + 0.6, p.roof); roof.position.y = p.h + 0.3; g.add(roof);
    // face the centre (0,0): pick the dominant axis
    const toC = new THREE.Vector2(-p.x, -p.z);
    const faceZ = Math.abs(toC.y) >= Math.abs(toC.x);
    const dir = faceZ ? Math.sign(toC.y) : Math.sign(toC.x);
    const halfFront = faceZ ? p.d / 2 : p.w / 2;
    const frontW = faceZ ? p.w : p.d;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(frontW - 1, 12), 2.2),
      new THREE.MeshBasicMaterial({ map: signTexture(p.sign, p.id === 'disco' ? '#ff00aa' : '#111', p.id === 'disco' ? '#fff' : '#ffeb3b') }));
    const door = box(2.4, 3.6, 0.2, 0x4e342e);
    const win = new THREE.MeshLambertMaterial({ color: 0x9ecbe0, emissive: 0x000000 });
    const windows = [];
    for (let i = -1; i <= 1; i += 2) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.6), win);
      w.position.set(i * Math.min(frontW / 3, 4), Math.min(p.h - 2, 5.5), halfFront + 0.02);
      windows.push(w);
    }
    sign.position.set(0, p.h - 1.4, halfFront + 0.05);
    door.position.set(0, 1.8, halfFront + 0.05);
    const front = new THREE.Group();
    front.add(sign, door, ...windows);
    if (faceZ) front.rotation.y = dir > 0 ? 0 : Math.PI;
    else front.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(front);
    g.position.set(p.x, 0, p.z);
    scene.add(g);
    p.windowMat = win;
    colliders.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2, h: p.h + 0.6 });
    const off = halfFront + 1.8;
    doors.push({ place: p, x: p.x + (faceZ ? 0 : dir * off), z: p.z + (faceZ ? dir * off : 0), radius: 3 });
    if (p.id === 'disco') {
      const glow = new THREE.PointLight(0xff00cc, 0, 30);
      glow.position.set(p.x + (faceZ ? 0 : dir * (halfFront + 2)), 6, p.z + (faceZ ? dir * (halfFront + 2) : 0));
      scene.add(glow); p.glow = glow;
    }
  }

  // Filler condominiums ("palazzoni") around the edge, for that hinterland feel
  const rnd = mulberry(42);
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const r = 78 + rnd() * 14;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
    const h = 14 + rnd() * 26, w = 10 + rnd() * 8;
    const b = box(w, h, w, [0xbdb5a6, 0xa89f91, 0xc9b8a0, 0x9e9e9e][i % 4]);
    b.position.set(x, h / 2, z); scene.add(b);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - w / 2, maxZ: z + w / 2, h });
  }

  // Street lamps
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [-8, -32], [8, 32], [32, -8], [-32, 8], [-32, -32], [32, 32]]) {
    const pole = box(0.25, 6, 0.25, 0x444444); pole.position.set(x, 3, z); scene.add(pole);
    const head = box(0.8, 0.3, 0.8, 0xffffcc, { emissive: 0x000000 }); head.position.set(x, 6.1, z); scene.add(head);
    const light = new THREE.PointLight(0xffe0a0, 0, 18); light.position.set(x, 5.8, z); scene.add(light);
    lamps.push({ light, head });
  }

  // Trees
  for (let i = 0; i < 24; i++) {
    const x = (rnd() - 0.5) * 140, z = (rnd() - 0.5) * 140;
    if (Math.abs(x) < 10 || Math.abs(z) < 10) continue;
    if (colliders.some(c => x > c.minX - 3 && x < c.maxX + 3 && z > c.minZ - 3 && z < c.maxZ + 3)) continue;
    const t = box(0.5, 2.5, 0.5, 0x6d4c41); t.position.set(x, 1.25, z); scene.add(t);
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0), new THREE.MeshLambertMaterial({ color: 0x2e7d32, flatShading: true }));
    f.position.set(x, 3.6, z); f.castShadow = true; scene.add(f);
    colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }

  // Government health warning billboard, as required by law
  const bb = new THREE.Mesh(new THREE.PlaneGeometry(14, 3), new THREE.MeshBasicMaterial({ map: signTexture('IL FUMO NUOCE GRAVEMENTE', '#fff', '#000'), side: THREE.DoubleSide }));
  bb.position.set(-20, 8, -14); bb.rotation.y = Math.PI / 5; scene.add(bb);
  const bbp = box(0.4, 7, 0.4, 0x555555); bbp.position.set(-20, 3.5, -14); scene.add(bbp);

  return { colliders, doors, lamps, billboard: bb, setBillboard: txt => { bb.material.map = signTexture(txt, '#fff', '#000'); bb.material.needsUpdate = true; } };
}

// Wandering NPCs ("gente del quartiere")
export function makeNPCs(scene, n = 10) {
  const rnd = mulberry(7);
  const palette = [0x880e4f, 0x4a148c, 0x0d47a1, 0xbf360c, 0x263238, 0xf57f17, 0x000000];
  const npcs = [];
  for (let i = 0; i < n; i++) {
    const p = makePerson({ jacket: palette[i % palette.length], pants: palette[(i + 3) % palette.length], hair: [0x3e2723, 0xffeb3b, 0x000000, 0xb71c1c][i % 4] });
    p.position.set((rnd() - 0.5) * 60, 0, (rnd() - 0.5) * 60);
    scene.add(p);
    npcs.push({ mesh: p, target: new THREE.Vector3(), wait: 0, rnd });
  }
  return npcs;
}

export function updateNPCs(npcs, dt, t, colliders) {
  for (const n of npcs) {
    const pos = n.mesh.position;
    if (n.wait > 0) { n.wait -= dt; animateWalk(n.mesh, t, 0); continue; }
    const d = n.target.clone().sub(pos); d.y = 0;
    if (d.length() < 0.5 || n.target.lengthSq() === 0) {
      // pick a road point
      const onX = n.rnd() < 0.5;
      const v = (n.rnd() - 0.5) * 100;
      n.target.set(onX ? v : (n.rnd() < 0.5 ? -4 : 4), 0, onX ? (n.rnd() < 0.5 ? -4 : 4) : v);
      n.wait = n.rnd() * 3;
      continue;
    }
    d.normalize();
    const nx = pos.x + d.x * 3 * dt, nz = pos.z + d.z * 3 * dt;
    if (blocked(nx, nz, colliders, 0.5)) { n.target.set(0, 0, 0); continue; }
    pos.x = nx; pos.z = nz;
    n.mesh.rotation.y = Math.atan2(d.x, d.z);
    animateWalk(n.mesh, t + pos.x, 1);
  }
}

export function blocked(x, z, colliders, r) {
  if (Math.abs(x) > 100 || Math.abs(z) > 100) return true;
  for (const c of colliders) if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
  return false;
}

export function mulberry(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
