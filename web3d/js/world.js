// Tabboz 3D - world: a Milan suburb, people and scooters.
// Everything is procedural (no model files): surfaces are canvas-generated PBR textures
// (colour + normal map) projected in world space. Static scenery is merged into a few
// big meshes per material at the end of buildWorld() so it stays cheap to draw.
import * as THREE from '../vendor/three.module.js';

// Places the player can walk into. w = front width, d = depth (local frame, front faces the town centre).
export const PLACES = [
  { id: 'casa',      sign: 'CASA (MAMMA)',            x: -38, z: -30, w: 12, d: 10, h: 9,  color: 0xe3cfa4, roof: 0xa0522d },
  { id: 'scuola',    sign: 'ITIS G. MARCONI',         x:   0, z: -42, w: 26, d: 12, h: 12, color: 0xd8c3a0, roof: 0x8a8a8a },
  { id: 'compagnia', sign: 'BAR SPORT',               x:  38, z: -30, w: 12, d: 10, h: 7,  color: 0xf0e6cc, roof: 0x2e7d32 },
  { id: 'disco',     sign: 'DISCO',                   x:  42, z:  14, w: 16, d: 14, h: 10, color: 0x2b1b3d, roof: 0x111111 },
  { id: 'lavoro',    sign: 'UFFICIO DI COLLOCAMENTO', x:  40, z:  42, w: 14, d: 10, h: 18, color: 0x9aa5b1, roof: 0x5c6670 },
  { id: 'vestiti',   sign: 'NEGOZI ALLA MODA',        x:   0, z:  44, w: 22, d: 10, h: 8,  color: 0xf2d7e0, roof: 0xb03060 },
  { id: 'scooter',   sign: 'CONCESSIONARIO SCOOTER',  x: -40, z:  42, w: 14, d: 10, h: 7,  color: 0xd0d8e0, roof: 0x1565c0 },
  { id: 'tabaccaio', sign: 'TABACCHI',                x: -42, z:  12, w: 10, d: 8,  h: 7,  color: 0x6d7b84, roof: 0x263238 },
  { id: 'palestra',  sign: 'PALESTRA "IL MUSCOLO"',   x: -18, z:  14, w: 12, d: 10, h: 8,  color: 0xffcc80, roof: 0xe65100 },
  { id: 'telefono',  sign: 'TELEFONINI',              x:  18, z:  14, w: 10, d: 8,  h: 7,  color: 0xb2ebf2, roof: 0x00838f },
];

export const ROADS = [[0, 0, 12, 150], [0, 0, 150, 12], [0, -20, 110, 8], [0, 28, 110, 8], [-28, 0, 8, 110], [28, 0, 8, 110]];

// ---------- materials & geometry helpers ----------
const matCache = new Map();
// ---------- procedural PBR surfaces ----------
// Each surface is a greyscale height field drawn on a canvas; the colour map tints it and
// a normal map is derived from it with a Sobel filter. UVs are world-space (see mergeStatic),
// so one texture tile is `scale` metres whatever the size of the wall.
const SURF = {};
function heightToNormal(src, strength) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); const out = g.createImageData(w, h);
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = -dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; out.data[i] = (nx * 0.5 + 0.5) * 255; out.data[i + 1] = (ny * 0.5 + 0.5) * 255; out.data[i + 2] = nz * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c;
}
function surface(kind) {
  if (SURF[kind]) return SURF[kind];
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), r = mulberry(kind.length * 977);
  const speckle = (n, a, b, size = 1) => { for (let i = 0; i < n; i++) { const v = a + r() * (b - a); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * N, r() * N, size, size); } };
  let strength = 2, scale = 2, rough = 0.9;
  if (kind === 'plaster') { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, N, N); speckle(9000, 170, 235, 2); speckle(600, 120, 160, 3); strength = 1.4; scale = 3; rough = 0.92; }
  else if (kind === 'brick') {
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, N, N); // mortar
    const bw = 64, bh = 24;
    for (let row = 0; row < N / bh + 1; row++) for (let col = -1; col < N / bw + 1; col++) {
      const x = col * bw + (row % 2) * bw / 2, y = row * bh; const v = 150 + r() * 70;
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
    speckle(5000, 110, 200, 2); strength = 3.5; scale = 2.4; rough = 0.95;
  } else if (kind === 'asphalt') { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, N, N); speckle(16000, 60, 200, 2); g.strokeStyle = 'rgba(40,40,40,.6)'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); let x = r() * N, y = r() * N; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); } strength = 1.8; scale = 4; rough = 0.95; }
  else if (kind === 'concrete') { g.fillStyle = '#bdbdbd'; g.fillRect(0, 0, N, N); speckle(7000, 150, 220, 2); g.fillStyle = '#7a7a7a'; for (let i = 0; i <= N; i += N / 2) { g.fillRect(i - 1, 0, 3, N); g.fillRect(0, i - 1, N, 3); } strength = 2.5; scale = 2.4; rough = 0.9; }
  else if (kind === 'grass') { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, N, N); for (let i = 0; i < 9000; i++) { const v = 90 + r() * 140; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1; g.beginPath(); const x = r() * N, y = r() * N; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 5); g.stroke(); } for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 60 : 200},${r() < 0.5 ? 60 : 200},60,.08)`; g.beginPath(); g.arc(r() * N, r() * N, 20 + r() * 40, 0, 7); g.fill(); } strength = 1.6; scale = 3; rough = 1; }
  else if (kind === 'roof') { g.fillStyle = '#777'; g.fillRect(0, 0, N, N); for (let y = 0; y < N; y += 32) for (let x = 0; x < N; x += 32) { const gr = g.createLinearGradient(0, y, 0, y + 32); const v = 160 + r() * 60; gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v * 0.6},${v * 0.6},${v * 0.6})`); g.fillStyle = gr; g.beginPath(); g.roundRect ? g.roundRect(x + (y / 32 % 2) * 16 + 1, y, 30, 31, 8) : g.rect(x + 1, y, 30, 31); g.fill(); } strength = 3; scale = 2; rough = 0.8; }
  else if (kind === 'wood') { g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, N, N); for (let y = 0; y < N; y += 2) { const v = 130 + Math.sin(y * 0.15 + r()) * 30 + r() * 30; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, N, 2); } strength = 1.2; scale = 1.5; rough = 0.75; }
  else if (kind === 'tiles') { g.fillStyle = '#888'; g.fillRect(0, 0, N, N); for (let y = 0; y < N; y += 32) for (let x = 0; x < N; x += 32) { const v = 190 + r() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2, y + 2, 28, 28); } strength = 2.5; scale = 1.6; rough = 0.5; }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(heightToNormal(c, strength));
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return (SURF[kind] = { map, normalMap, scale, rough });
}
// kept for the dance/date interiors and old callers
function noiseTexture() { return surface('plaster').map; }

// Shared materials, keyed by colour and options, so the static merge can batch them.
// o.surf: 'plaster' | 'brick' | 'asphalt' | 'concrete' | 'grass' | 'roof' | 'wood' | 'tiles'
// o.std (shiny), o.metal, o.rough, o.flat, plus any MeshStandardMaterial option.
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const { std, tex, flat, surf, metal, rough, ...rest } = o;
  const kind = surf || (tex ? 'plaster' : null);
  const S = kind ? surface(kind) : null;
  const m = new THREE.MeshStandardMaterial({
    color, flatShading: !!flat,
    roughness: rough ?? (S ? S.rough : std ? 0.35 : 0.8),
    metalness: metal ?? (std ? 0.2 : 0),
    ...(S ? { map: S.map, normalMap: S.normalMap, normalScale: new THREE.Vector2(0.8, 0.8) } : {}),
    ...rest,
  });
  if (S) m.userData.worldUV = S.scale;
  matCache.set(key, m);
  return m;
}
function mesh(geo, material, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function box(w, h, d, color, parent, x, y, z, o) { return mesh(B(w, h, d), mat(color, o), x, y, z, parent); }
function cyl(rt, rb, h, color, parent, x, y, z, seg = 10, o) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, o), x, y, z, parent); }

export function signTexture(text, bg = '#111', fg = '#ffeb3b', w = 512, h = 96) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = fg;
  let size = Math.floor(h * 0.55);
  const font = s => `bold ${s}px "Arial Black", Impact, sans-serif`;
  g.font = font(size);
  while (g.measureText(text).width > w - 32 && size > 12) g.font = font(size -= 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function stripeTexture(a, b, n = 8) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 16;
  const g = c.getContext('2d');
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 128 / n, 0, 128 / n, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Prism roof: a triangle extruded along the building width.
function pitchedRoof(w, d, h, color) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2 - 0.5, 0); s.lineTo(d / 2 + 0.5, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w + 0.8, bevelEnabled: false });
  g.translate(0, 0, -(w + 0.8) / 2);
  g.rotateY(Math.PI / 2);
  return mesh(g, mat(color, { surf: 'roof' }));
}

// organic lump for foliage: a subdivided icosahedron with jittered vertices
function blob(r, rnd) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.attributes.position, v = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; // keep shared vertices together
    if (!seen.has(key)) seen.set(key, 0.82 + rnd() * 0.3);
    v.multiplyScalar(seen.get(key)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- people ----------
const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 14);

// A low-poly person. Options pick clothes and hair; parts can be toggled later with setOutfit().
export function makePerson(o = {}) {
  o = { sex: 'M', skin: 0xf1c27d, hair: 0x3e2723, hairStyle: 'ciuffo', jacket: 0x1b5e20, pants: 0x1a237e, shoes: 0xffffff, shades: true, scale: 1, ...o };
  // per-person PBR materials: fabric is rough, skin a little satin, hair (gel!) shinier
  const own = (c, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0, ...extra });
  const m = { skin: own(o.skin, 0.55), hair: own(o.hair, 0.45), jacket: own(o.jacket, 0.7), jacketDark: own(new THREE.Color(o.jacket).multiplyScalar(0.6), 0.75), pants: own(o.pants, 0.9), shoes: own(o.shoes, 0.5), sole: mat(0xf5f5f5), black: mat(0x111111, { rough: 0.4 }), white: mat(0xffffff), red: own(0xc62828) };
  const F = o.sex === 'F';
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body); // lifted by platform shoes
  const hips = new THREE.Group(); hips.position.y = 1.0; body.add(hips);
  mesh(new THREE.CylinderGeometry(F ? 0.33 : 0.3, F ? 0.33 : 0.28, 0.22, 18), m.pants, 0, 0, 0, hips).scale.z = 0.7;

  const legs = [], knees = [], stripes = [], platforms = [];
  for (const sx of [-0.15, 0.15]) {
    const hip = new THREE.Group(); hip.position.set(sx, 0, 0); hips.add(hip);
    mesh(caps(0.12, 0.3), m.pants, 0, -0.25, 0, hip);
    const knee = new THREE.Group(); knee.position.y = -0.5; hip.add(knee);
    mesh(caps(0.105, 0.3), m.pants, 0, -0.22, 0, knee);
    const st = box(0.03, 0.42, 0.05, 0xffffff, null, sx > 0 ? 0.12 : -0.12, -0.25, 0); hip.add(st); st.visible = false; stripes.push(st); // tracksuit stripe
    const st2 = box(0.03, 0.4, 0.05, 0xffffff, null, sx > 0 ? 0.105 : -0.105, -0.22, 0); knee.add(st2); st2.visible = false; stripes.push(st2);
    const foot = new THREE.Group(); foot.position.y = -0.47; knee.add(foot);
    const shoe = mesh(new THREE.CapsuleGeometry(0.11, 0.2, 4, 10), m.shoes, 0, 0, 0.07, foot); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1, 1, 0.65);
    mesh(new THREE.BoxGeometry(0.23, 0.05, 0.43, 1, 1, 1), m.sole, 0, -0.07, 0.07, foot);
    const plat = mesh(B(0.26, 0.2, 0.44), m.black, 0, -0.19, 0.06, foot); plat.visible = false; platforms.push(plat); // Buffalo!
    legs.push(hip); knees.push(knee);
  }

  const chest = new THREE.Group(); chest.position.y = 0.05; hips.add(chest);
  const torso = mesh(new THREE.CapsuleGeometry(F ? 0.27 : 0.31, 0.38, 6, 18), m.jacket, 0, 0.42, 0, chest); torso.scale.set(1.05, 1, 0.66);
  if (F) { mesh(new THREE.SphereGeometry(0.11, 14, 10), m.jacket, -0.1, 0.5, 0.14, chest); mesh(new THREE.SphereGeometry(0.11, 14, 10), m.jacket, 0.1, 0.5, 0.14, chest); }
  const band = mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.09, 18), m.jacketDark, 0, 0.07, 0, chest); band.scale.z = 0.68;
  const collar = mesh(new THREE.TorusGeometry(0.17, 0.06, 8, 18), m.jacketDark, 0, 0.77, 0, chest); collar.rotation.x = Math.PI / 2;
  box(0.025, 0.62, 0.02, 0xbdbdbd, chest, 0, 0.42, 0.205); // zip
  mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 12), m.skin, 0, 0.85, 0, chest);

  const head = new THREE.Group(); head.position.y = 1.1; head.scale.setScalar(1.12); chest.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.24, 24, 18), m.skin, 0, 0, 0, head); skull.scale.set(0.92, 1.12, 1.0);
  const jaw = mesh(new THREE.SphereGeometry(0.17, 18, 12), m.skin, 0, -0.12, 0.05, head); jaw.scale.set(1, 0.8, 1); // chin
  const nose = mesh(new THREE.ConeGeometry(0.035, 0.11, 8), m.skin, 0, 0, 0.255, head); nose.rotation.x = Math.PI / 2 - 0.3;
  for (const sx of [-0.225, 0.225]) { const ear = mesh(new THREE.SphereGeometry(0.05, 10, 8), m.skin, sx, 0, -0.01, head); ear.scale.set(0.5, 1, 0.8); }
  const shades = new THREE.Group(); head.add(shades);
  for (const sx of [-0.09, 0.09]) mesh(B(0.14, 0.07, 0.03), mat(0x050505, { metal: 0.6, rough: 0.08 }), sx, 0.05, 0.235, shades);
  mesh(B(0.32, 0.02, 0.02), m.black, 0, 0.075, 0.24, shades);
  const eyes = new THREE.Group(); head.add(eyes);
  for (const sx of [-0.08, 0.08]) {
    mesh(new THREE.SphereGeometry(0.032, 12, 8), m.white, sx, 0.05, 0.215, eyes);
    mesh(new THREE.SphereGeometry(0.017, 10, 6), m.black, sx, 0.05, 0.243, eyes);
    const brow = mesh(new THREE.BoxGeometry(0.08, 0.016, 0.02), m.hair, sx, 0.11, 0.232, eyes); brow.rotation.z = sx > 0 ? -0.12 : 0.12;
  }
  shades.visible = o.shades; eyes.visible = !o.shades;
  box(0.12, 0.02, 0.02, 0x8d4a3a, head, 0, -0.13, 0.235); // mouth

  // hair
  const cap = mesh(new THREE.SphereGeometry(0.26, 22, 10, 0, Math.PI * 2, 0, Math.PI / 1.85), m.hair, 0, 0.04, -0.02, head); cap.scale.set(0.95, 1.02, 1.04);
  if (o.hairStyle === 'bald') cap.visible = false;
  if (o.hairStyle === 'ciuffo') { // the gelled "ciuffo", pointing forward
    for (const [x, y, r] of [[-0.09, 0.2, 0.5], [0, 0.23, 0.6], [0.09, 0.2, 0.5]]) { const s = mesh(new THREE.ConeGeometry(0.08, 0.28, 10), m.hair, x, y, 0.14, head); s.rotation.x = 0.9 + r * 0.3; }
  } else if (o.hairStyle === 'long') {
    const back = mesh(new THREE.CapsuleGeometry(0.22, 0.32, 6, 16), m.hair, 0, -0.2, -0.12, head); back.scale.set(1.15, 1, 0.55);
    for (const sx of [-0.21, 0.21]) { const side = mesh(new THREE.CapsuleGeometry(0.06, 0.32, 4, 10), m.hair, sx, -0.12, 0.0, head); side.scale.z = 1.6; }
  } else if (o.hairStyle === 'bun') {
    mesh(new THREE.SphereGeometry(0.12, 16, 12), m.hair, 0, 0.22, -0.16, head);
  } else if (o.hairStyle === 'mullet') {
    { const mu = mesh(new THREE.CapsuleGeometry(0.16, 0.18, 5, 14), m.hair, 0, -0.18, -0.16, head); mu.scale.set(1.25, 1, 0.55); }
  } else if (o.hairStyle === 'helmet') { // hard hat
    cap.material = own(0xffc107); mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12), cap.material, 0, 0.05, 0.03, head);
  }
  // Santa outfit (Dec 15-24 offer in the clothes shop)
  const santa = new THREE.Group(); head.add(santa); santa.visible = false;
  const hat = mesh(new THREE.ConeGeometry(0.24, 0.45, 8), m.red, 0, 0.38, -0.03, santa); hat.rotation.x = -0.25;
  const brim = mesh(new THREE.TorusGeometry(0.23, 0.05, 5, 10), m.white, 0, 0.17, 0, santa); brim.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.06, 6, 4), m.white, 0, 0.58, -0.13, santa);
  mesh(B(0.36, 0.26, 0.12), m.white, 0, -0.2, 0.18, santa); // beard

  const arms = [], elbows = [];
  for (const sx of [-0.43, 0.43]) {
    const sh = new THREE.Group(); sh.position.set(sx, 0.72, 0); chest.add(sh);
    mesh(new THREE.SphereGeometry(0.13, 16, 12), m.jacket, 0, 0, 0, sh);
    mesh(caps(0.1, 0.28), m.jacket, 0, -0.22, 0, sh);
    const el = new THREE.Group(); el.position.y = -0.44; sh.add(el);
    mesh(caps(0.09, 0.26), m.jacket, 0, -0.2, 0, el);
    const hand = mesh(new THREE.SphereGeometry(0.085, 14, 10), m.skin, 0, -0.43, 0.01, el); hand.scale.set(0.8, 1.15, 1);
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), m.jacketDark, 0, -0.34, 0, el); // cuff
    sh.rotation.z = sx > 0 ? -0.08 : 0.08;
    arms.push(sh); elbows.push(el);
  }
  root.scale.setScalar(1.25 * o.scale);
  root.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = false; } });
  root.userData = { body, hips, chest, head, legs, knees, arms, elbows, stripes, platforms, santa, shades, m, sex: o.sex };
  return root;
}

export function setOutfit(p, { jacket, pants, shoes, skin, buffalo, tuta, santa }) {
  const u = p.userData;
  if (skin != null) u.m.skin.color.setHex(skin);
  if (jacket != null) { u.m.jacket.color.setHex(jacket); u.m.jacketDark.color.setHex(jacket).multiplyScalar(0.6); }
  if (pants != null) u.m.pants.color.setHex(pants);
  if (shoes != null) u.m.shoes.color.setHex(shoes);
  if (buffalo != null) { u.platforms.forEach(x => { x.visible = buffalo; }); u.body.position.y = buffalo ? 0.2 : 0; }
  if (tuta != null) u.stripes.forEach(x => { x.visible = tuta; });
  if (santa != null) u.santa.visible = santa;
}
// kept for older callers
export const setPersonColors = setOutfit;

// mode: 'walk' (speed 0..1+), 'ride', 'idle', 'sit'
export function posePerson(p, t, speed = 0, mode = 'walk') {
  const u = p.userData;
  const L = u.legs, K = u.knees, A = u.arms, E = u.elbows;
  if (mode === 'ride' || mode === 'sit') {
    L[0].rotation.x = L[1].rotation.x = -1.45;
    K[0].rotation.x = K[1].rotation.x = 1.35;
    A[0].rotation.x = A[1].rotation.x = mode === 'ride' ? -1.15 : -0.3;
    E[0].rotation.x = E[1].rotation.x = mode === 'ride' ? -0.25 : -1.2;
    u.hips.position.y = 1.0; u.chest.rotation.x = mode === 'ride' ? 0.12 : 0;
    return;
  }
  u.chest.rotation.x = 0;
  const k = Math.min(1, speed);
  if (k > 0.05) {
    const ph = t * (7 + 4 * k);
    const s = Math.sin(ph);
    L[0].rotation.x = -s * 0.65 * k; L[1].rotation.x = s * 0.65 * k;
    K[0].rotation.x = Math.max(0, Math.sin(ph - 1.2)) * 0.9 * k;
    K[1].rotation.x = Math.max(0, Math.sin(ph + Math.PI - 1.2)) * 0.9 * k;
    A[0].rotation.x = s * 0.55 * k; A[1].rotation.x = -s * 0.55 * k;
    E[0].rotation.x = E[1].rotation.x = -0.35 * k;
    u.hips.position.y = 1.0 + Math.abs(Math.cos(ph)) * 0.05 * k;
    u.head.rotation.y = 0;
  } else {
    const b = Math.sin(t * 1.8);
    L[0].rotation.x = L[1].rotation.x = 0; K[0].rotation.x = K[1].rotation.x = 0;
    A[0].rotation.x = b * 0.03; A[1].rotation.x = -b * 0.03;
    E[0].rotation.x = E[1].rotation.x = -0.12;
    u.hips.position.y = 1.0 + b * 0.008;
    u.head.rotation.y = Math.sin(t * 0.4 + (p.userData.seed || 0)) * 0.3;
  }
}
export function animateWalk(p, t, speed) { posePerson(p, t, speed, 'walk'); }

// ---------- scooter ----------
const SCOOTER_COLORS = {
  'Magutty Firecow': 0xd32f2f, 'Magutty Firecow+': 0xff6f00, 'Magutty Firecow II': 0x6a1b9a,
  'Honda F98': 0x1565c0, 'Honda F98s': 0xeceff1, 'Mizzubisci R200 Millenium': 0xfdd835,
};
export function makeScooter(color = 0xd32f2f) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.3 });
  // side profile (x = forward, y = up), extruded sideways
  const s = new THREE.Shape();
  const P = [[-1.0, 0.45], [-1.08, 0.75], [-0.95, 0.98], [-0.25, 1.0], [-0.12, 0.78], [-0.02, 0.5], [0.42, 0.5], [0.52, 0.62], [0.66, 1.42], [0.8, 1.45], [0.86, 0.7], [0.98, 0.58], [0.98, 0.5], [0.72, 0.42], [0.3, 0.32], [-0.4, 0.34], [-0.85, 0.36]];
  s.moveTo(...P[0]); for (const p of P.slice(1)) s.lineTo(...p); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -0.25); geo.rotateY(-Math.PI / 2); // shape x (forward) -> +z
  mesh(geo, paint, 0, 0, 0, g);
  mesh(B(0.5, 0.14, 0.75), mat(0x1a1a1a), 0, 1.07, -0.62, g); // seat
  box(0.62, 0.06, 0.5, 0x333333, g, 0, 0.55, 0.2); // floor mat
  const stem = cyl(0.05, 0.05, 0.55, 0x777777, g, 0, 1.68, 0.72, 8, { std: true }); stem.rotation.x = -0.25;
  const bar = cyl(0.04, 0.04, 0.95, 0x333333, g, 0, 1.92, 0.65, 8); bar.rotation.z = Math.PI / 2;
  for (const sx of [-0.48, 0.48]) { const gr = cyl(0.055, 0.055, 0.16, 0x111111, g, sx, 1.92, 0.65, 8); gr.rotation.z = Math.PI / 2; }
  mesh(B(0.42, 0.22, 0.24), paint, 0, 1.86, 0.72, g);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0x000000, roughness: 0.2 });
  const lamp = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), lampMat, 0, 1.86, 0.85, g); lamp.rotation.x = Math.PI / 2;
  for (const sx of [-0.4, 0.4]) { const mi = cyl(0.015, 0.015, 0.3, 0x888888, g, sx, 2.05, 0.62, 5); mi.rotation.z = sx > 0 ? -0.3 : 0.3; mesh(new THREE.SphereGeometry(0.06, 6, 4), mat(0x222222), sx * 1.18, 2.18, 0.62, g); }
  box(0.3, 0.12, 0.04, 0xffffff, g, 0, 0.7, -1.1); // plate
  box(0.22, 0.08, 0.05, 0xb71c1c, g, 0, 0.86, -1.1, { emissive: 0x330000 }); // tail light
  const wheels = [];
  for (const z of [-0.72, 0.86]) {
    const w = new THREE.Group(); w.position.set(0, 0.3, z); g.add(w);
    const tire = mesh(new THREE.TorusGeometry(0.22, 0.09, 6, 14), mat(0x151515), 0, 0, 0, w); tire.rotation.y = Math.PI / 2;
    const rim = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), mat(0xbdbdbd, { std: true }), 0, 0, 0, w); rim.rotation.z = Math.PI / 2;
    for (let k = 0; k < 3; k++) { const sp = box(0.13, 0.3, 0.04, 0x757575, w, 0, 0, 0); sp.rotation.x = k * Math.PI / 3; }
    wheels.push(w);
  }
  const fork = box(0.06, 0.5, 0.06, 0x777777, g, 0, 0.55, 0.9); fork.rotation.x = -0.25;
  // exhaust: grows with tuning ("marmitta" level 0..3)
  const exhaust = new THREE.Group(); exhaust.position.set(0.32, 0.35, -0.55); g.add(exhaust);
  const pipe = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.7, 8), mat(0x9e9e9e, { std: true }), 0, 0, 0, exhaust); pipe.rotation.x = Math.PI / 2 - 0.2;
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), mat(0x222222), 0, 0.07, -0.37, exhaust).rotation.x = Math.PI / 2 - 0.2;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { paint, wheels, exhaust, lampMat };
  return g;
}
export function setScooterModel(g, sc) {
  if (!sc) return;
  const u = g.userData;
  u.paint.color.setHex(SCOOTER_COLORS[sc.nome] ?? 0xd32f2f);
  const k = 1 + (sc.marmitta || 0) * 0.35;
  u.exhaust.scale.set(k, k, 1 + (sc.marmitta || 0) * 0.25);
}
export function spinWheels(g, dist) { for (const w of g.userData.wheels) w.rotation.x += dist / 0.3; }

// ---------- car (parked, purely decorative) ----------
function makeCar(color, parent, x, z, ry) {
  const g = new THREE.Group();
  const paint = mat(color, { metal: 0.5, rough: 0.28 });
  mesh(new THREE.BoxGeometry(1.8, 0.6, 4.0, 2, 1, 4), paint, 0, 0.6, 0, g);
  const s = new THREE.Shape(); s.moveTo(-1.2, 0); s.lineTo(1.0, 0); s.lineTo(0.5, 0.6); s.lineTo(-1.0, 0.6); s.closePath();
  const cab = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }); cab.translate(0, 0, -0.8); cab.rotateY(-Math.PI / 2);
  mesh(cab, paint, 0, 0.9, -0.2, g);
  const gs = new THREE.Shape(); gs.moveTo(-1.1, 0.05); gs.lineTo(0.92, 0.05); gs.lineTo(0.47, 0.55); gs.lineTo(-0.95, 0.55); gs.closePath();
  const glass = new THREE.ExtrudeGeometry(gs, { depth: 1.64, bevelEnabled: false }); glass.translate(0, 0, -0.82); glass.rotateY(-Math.PI / 2);
  mesh(glass, mat(0x0d1318, { metal: 0.9, rough: 0.05 }), 0, 0.9, -0.2, g).scale.set(1, 0.92, 0.98);
  for (const [wx, wz] of [[-0.85, 1.25], [0.85, 1.25], [-0.85, -1.25], [0.85, -1.25]]) { const w = cyl(0.36, 0.36, 0.28, 0x151515, g, wx, 0.36, wz, 12); w.rotation.z = Math.PI / 2; }
  for (const sx of [-0.6, 0.6]) { box(0.35, 0.16, 0.05, 0xfffde7, g, sx, 0.7, 2.0); box(0.35, 0.14, 0.05, 0xb71c1c, g, sx, 0.72, -2.0); }
  g.position.set(x, 0, z); g.rotation.y = ry;
  parent.add(g);
  return g;
}

// ---------- buildings ----------
function addWindows(list, parent, frontZ, cols, rows, w, h, y0, dy, xs, lit) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = cols === 1 ? 0 : -xs / 2 + (c * xs) / (cols - 1);
    const y = y0 + r * dy;
    box(w + 0.2, h + 0.2, 0.1, 0xf5f5f5, parent, x, y, frontZ + 0.02);
    list.push({ parent, x, y, z: frontZ + 0.09, w, h, lit: lit() });
    box(w + 0.3, 0.08, 0.25, 0xe0e0e0, parent, x, y - h / 2 - 0.12, frontZ + 0.1); // sill
  }
}

function buildPlace(p, staticG, dyn, win, rnd) {
  const g = new THREE.Group();
  const { w, d, h } = p;
  const fz = d / 2; // front face z in local frame
  const WALL = { scuola: 'brick', tabaccaio: 'brick', palestra: 'brick', lavoro: 'concrete' };
  const wall = mat(p.color, { surf: WALL[p.id] || 'plaster' });
  mesh(B(w, h, d), wall, 0, h / 2, 0, g);
  box(w + 0.1, 0.5, d + 0.1, new THREE.Color(p.color).multiplyScalar(0.75).getHex(), g, 0, 0.25, 0); // plinth
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture(p.sign, p.id === 'disco' ? '#ff00aa' : '#111', p.id === 'disco' ? '#fff' : '#ffeb3b') });
  const signW = Math.min(w - 1, 12);
  // door with frame and step
  const glassDoor = p.id === 'scooter' || p.id === 'telefono';
  box(2.8, 3.9, 0.15, 0xeeeeee, g, 0, 1.95, fz + 0.03);
  box(2.4, 3.6, 0.12, glassDoor ? 0x90caf9 : 0x4e342e, g, 0, 1.8, fz + 0.08, glassDoor ? { std: true } : {});
  box(0.12, 0.12, 0.2, 0xffd54f, g, 0.9, 1.8, fz + 0.18);
  box(3.6, 0.2, 1.2, 0xbdbdbd, g, 0, 0.1, fz + 0.6);
  const lit = () => rnd() < 0.55;

  switch (p.id) {
    case 'casa': {
      const roof = pitchedRoof(w, d, 3.2, p.roof); roof.position.y = h; g.add(roof);
      addWindows(win, g, fz, 2, 1, 1.6, 1.6, 2.2, 0, 7, lit);
      addWindows(win, g, fz, 2, 1, 1.4, 1.4, 6.4, 0, 9, lit);
      // balcony with laundry (mandatory)
      box(6, 0.2, 1.4, 0xcfcfcf, g, 0, 4.5, fz + 0.7);
      for (let i = 0; i < 7; i++) box(0.06, 1, 0.06, 0x555555, g, -2.9 + i * 0.97, 5.1, fz + 1.35);
      box(6, 0.07, 0.07, 0x555555, g, 0, 5.6, fz + 1.35);
      for (const [x, c] of [[-2, 0xffffff], [-1, 0x42a5f5], [0.2, 0xef5350], [1.4, 0xffffff], [2.4, 0xffee58]]) box(0.7, 0.8, 0.03, c, g, x, 6.25, fz + 1.3);
      box(6, 0.02, 0.02, 0x222222, g, 0, 6.7, fz + 1.3);
      box(0.6, 2.2, 0.6, 0x9e9e9e, g, w / 2 - 1, h + 2.2, -1); // chimney
      break;
    }
    case 'scuola': {
      mesh(B(w + 0.6, 0.6, d + 0.6), mat(p.roof), 0, h + 0.3, 0, g);
      addWindows(win, g, fz, 6, 2, 1.8, 1.8, 3, 4.2, w - 4, lit);
      for (let i = -1; i <= 1; i += 2) cyl(0.35, 0.35, 4, 0xeeeeee, g, i * 2.2, 2, fz + 1.0, 10);
      box(6, 0.4, 2.4, 0xeeeeee, g, 0, 4.1, fz + 1.0);
      // clock, stuck at 8:00 forever
      const clock = cyl(0.8, 0.8, 0.1, 0xffffff, g, 0, h - 0.6, fz + 0.12, 16); clock.rotation.x = Math.PI / 2;
      box(0.06, 0.55, 0.04, 0x111111, g, 0, h - 0.4, fz + 0.2); box(0.38, 0.06, 0.04, 0x111111, g, -0.17, h - 0.6, fz + 0.2);
      // flag pole with the tricolore
      cyl(0.08, 0.08, 9, 0xbdbdbd, g, w / 2 + 2, 4.5, fz + 2, 8);
      for (const [i, c] of [[0, 0x009246], [1, 0xffffff], [2, 0xce2b37]]) box(0.8, 1.6, 0.05, c, g, w / 2 + 2.5 + i * 0.8, 8, fz + 2);
      break;
    }
    case 'compagnia': {
      mesh(B(w + 0.6, 0.5, d + 0.6), mat(p.roof), 0, h + 0.25, 0, g);
      addWindows(win, g, fz, 2, 1, 2.6, 2.2, 2.2, 0, 7, () => true);
      // striped awning
      const aw = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, 2.6), new THREE.MeshLambertMaterial({ map: stripeTexture('#2e7d32', '#ffffff', 10), side: THREE.DoubleSide }));
      aw.position.set(0, 4.3, fz + 1.1); aw.rotation.x = -Math.PI / 2 + 0.45; aw.castShadow = true; g.add(aw);
      // tables, chairs and a parasol out front
      for (const tx of [-3.5, 3.5]) {
        cyl(0.6, 0.6, 0.06, 0xffffff, g, tx, 1.1, fz + 3.5, 12); cyl(0.05, 0.05, 1.1, 0x888888, g, tx, 0.55, fz + 3.5, 6);
        for (const a of [0, Math.PI]) {
          const cx = tx + Math.cos(a) * 0.9, cz = fz + 3.5 + Math.sin(a) * 0.9;
          box(0.5, 0.06, 0.5, 0xd32f2f, g, cx, 0.65, cz);
          box(0.06, 0.6, 0.5, 0xd32f2f, g, cx + Math.cos(a) * 0.25, 0.95, cz);
          for (const lx of [-0.2, 0.2]) box(0.04, 0.65, 0.04, 0x555555, g, cx + lx, 0.32, cz);
        }
      }
      cyl(0.04, 0.04, 2.8, 0x888888, g, 0, 1.4, fz + 4.2, 6);
      mesh(new THREE.ConeGeometry(1.6, 0.6, 8, 1, true), mat(0xffeb3b, { side: THREE.DoubleSide }), 0, 2.8, fz + 4.2, g);
      // the gang sits here, forever
      [[4.4, fz + 3.5, -Math.PI / 2], [2.6, fz + 3.5, Math.PI / 2], [-4.4, fz + 3.5, Math.PI / 2]].forEach(([px, pz, ry], i) => {
        const f = makePerson({ jacket: [0x212121, 0x0d47a1, 0x2e7d32][i], pants: 0x37474f, hairStyle: ['ciuffo', 'mullet', 'ciuffo'][i], shades: i !== 1 });
        f.position.set(px, -0.42, pz); f.rotation.y = ry; f.userData.seed = i * 3;
        g.add(f); dyn.sitters.push(f);
      });
      break;
    }
    case 'disco': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      // neon tubes around the facade
      const neonA = new THREE.MeshBasicMaterial({ color: 0xff2bd6 }), neonB = new THREE.MeshBasicMaterial({ color: 0x29e6ff });
      dyn.neon.push(neonA, neonB);
      for (const [y, m] of [[h - 0.3, neonA], [0.9, neonB], [h - 2.8, neonB]]) mesh(B(w + 0.1, 0.12, 0.12), m, 0, y, fz + 0.1, g);
      for (const x of [-w / 2, w / 2]) mesh(B(0.12, h - 1, 0.12), neonA, x, h / 2 + 0.2, fz + 0.1, g);
      // red carpet + velvet rope
      box(2.2, 0.03, 4, 0xb71c1c, g, 0, 0.21, fz + 2.6);
      for (const sx of [-1.4, 1.4]) for (const sz of [1.4, 4.2]) cyl(0.06, 0.06, 1.1, 0xffd54f, g, sx, 0.55, fz + sz, 8, { std: true });
      for (const sx of [-1.4, 1.4]) { const r = cyl(0.04, 0.04, 2.8, 0x880e4f, g, sx, 0.95, fz + 2.8, 6); r.rotation.x = Math.PI / 2; }
      // bouncer
      const bouncer = makePerson({ jacket: 0x111111, pants: 0x111111, shoes: 0x111111, hairStyle: 'bald', scale: 1.22, skin: 0xd8a071 });
      bouncer.position.set(2.4, 0, fz + 1.4); bouncer.rotation.y = -0.4; bouncer.userData.seed = 5;
      g.add(bouncer); dyn.idlers.push(bouncer);
      // sky beams (night only)
      for (let i = 0; i < 3; i++) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 2.2, 40, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: [0xff2bd6, 0x29e6ff, 0xffffff][i], transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        beam.geometry.translate(0, 20, 0);
        const holder = new THREE.Group(); holder.position.set(-4 + i * 4, h + 0.4, -2); holder.add(beam); g.add(holder);
        dyn.beams.push(holder);
      }
      break;
    }
    case 'lavoro': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      addWindows(win, g, fz, 4, 4, 1.8, 2.2, 6, 3.4, w - 3, lit);
      for (const sx of [-1, 1]) { const side = new THREE.Group(); side.rotation.y = sx * Math.PI / 2; g.add(side); addWindows(win, side, w / 2, 3, 5, 1.6, 2.2, 2.6, 3.4, d - 3, lit); }
      box(w - 2, 0.3, 2.2, 0x5c6670, g, 0, 4.2, fz + 1.1);
      break;
    }
    case 'vestiti': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      // shop windows with mannequins
      for (const sx of [-6.5, 6.5]) {
        box(5.5, 3.4, 0.1, 0xffffff, g, sx, 2.2, fz + 0.02);
        win.push({ parent: g, x: sx, y: 2.2, z: fz + 0.09, w: 5.2, h: 3.1, lit: true, shop: true });
        for (const mx of [-1.4, 1.4]) {
          const mq = makePerson({ jacket: [0x2e7d32, 0xf5f5f5, 0x212121, 0x4e342e][(sx > 0) * 2 + (mx > 0)], pants: 0x1565c0, skin: 0xeeeeee, hairStyle: 'bald', shades: true, scale: 0.75 });
          mq.position.set(sx + mx, 0.6, fz - 0.6); 
          posePerson(mq, 0, 0, 'idle'); g.add(mq);
        }
      }
      const aw = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, 2), new THREE.MeshLambertMaterial({ map: stripeTexture('#b03060', '#ffffff', 12), side: THREE.DoubleSide }));
      aw.position.set(0, 4.6, fz + 0.9); aw.rotation.x = -Math.PI / 2 + 0.5; g.add(aw);
      break;
    }
    case 'scooter': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      box(w - 5, 3.6, 0.1, 0xffffff, g, -3.6, 2.3, fz + 0.02);
      win.push({ parent: g, x: -3.6, y: 2.3, z: fz + 0.09, w: w - 5.3, h: 3.3, lit: true, shop: true });
      // scooters on display out front
      [0xd32f2f, 0x1565c0, 0xfdd835].forEach((c, i) => { const s = makeScooter(c); s.position.set(-4.5 + i * 3.4 + (i > 0 ? 1.5 : 0), 0.2, fz + 3.2); s.rotation.y = 0.5; g.add(s); });
      // bunting
      for (let i = 0; i < 9; i++) { const fl = mesh(new THREE.ConeGeometry(0.25, 0.5, 3), mat([0xd32f2f, 0xffeb3b, 0x1565c0][i % 3], { flat: true }), -5 + i * 1.25, h - 0.4, fz + 0.3, g); fl.rotation.x = Math.PI; }
      break;
    }
    case 'tabaccaio': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      addWindows(win, g, fz, 2, 1, 1.8, 2, 2.4, 0, 6.5, () => true);
      // the classic blue "T" sign, sticking out from the wall
      const tTex = new THREE.MeshBasicMaterial({ map: signTexture('T', '#0d47a1', '#fff', 128, 128) });
      const tsign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.15), [mat(0x0d47a1), mat(0x0d47a1), mat(0x0d47a1), mat(0x0d47a1), tTex, tTex]);
      tsign.rotation.y = Math.PI / 2; tsign.position.set(w / 2 - 0.6, 4.6, fz + 0.9); g.add(tsign);
      box(0.08, 0.08, 0.8, 0x333333, g, w / 2 - 0.6, 5.35, fz + 0.4);
      // cigarette vending machine (broken)
      box(0.9, 1.8, 0.6, 0x37474f, g, -w / 2 + 1.0, 0.9, fz + 0.4);
      box(0.6, 0.7, 0.05, 0xffeb3b, g, -w / 2 + 1.0, 1.3, fz + 0.71);
      break;
    }
    case 'palestra': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      addWindows(win, g, fz, 3, 1, 2.2, 1.8, 5.0, 0, 8, lit);
      // giant dumbbell on the roof
      const bar = cyl(0.25, 0.25, 7, 0x9e9e9e, g, 0, h + 1.6, 0, 10, { std: true }); bar.rotation.z = Math.PI / 2;
      for (const sx of [-3, -2.4, 2.4, 3]) { const pl = cyl(1.4, 1.4, 0.4, 0x212121, g, sx, h + 1.6, 0, 16); pl.rotation.z = Math.PI / 2; }
      break;
    }
    case 'telefono': {
      mesh(B(w + 0.4, 0.4, d + 0.4), mat(p.roof), 0, h + 0.2, 0, g);
      // antenna mast: everyone wants one on their roof
      cyl(0.12, 0.2, 9, 0xbdbdbd, g, 2, h + 4.5, -1, 6, { std: true });
      for (const y of [h + 6, h + 8]) box(2.2, 0.08, 0.08, 0xbdbdbd, g, 2, y, -1);
      mesh(new THREE.SphereGeometry(0.2, 6, 4), mat(0xff1744, { emissive: 0xff1744 }), 2, h + 9.1, -1, g);
      break;
    }
  }

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signW / 5.33), signMat);
  sign.position.set(0, h - 1.4, fz + 0.12);
  if (p.id === 'scuola') sign.position.set(0, 4.7, fz + 2.25);
  if (p.id === 'compagnia' || p.id === 'tabaccaio' || p.id === 'telefono') sign.position.y = h - 1.2;
  if (p.id === 'casa') sign.position.y = h - 0.75;
  if (p.id === 'palestra') sign.position.y = h - 0.9;
  if (p.id === 'vestiti') sign.position.y = h - 1.0;
  g.add(sign);

  // orient: front faces the town centre
  const toC = new THREE.Vector2(-p.x, -p.z);
  const faceZ = Math.abs(toC.y) >= Math.abs(toC.x);
  const dir = faceZ ? Math.sign(toC.y) : Math.sign(toC.x);
  g.rotation.y = faceZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  g.position.set(p.x, 0, p.z);
  staticG.add(g);

  const ww = faceZ ? w : d, dd = faceZ ? d : w;
  const off = d / 2 + 2.2;
  const door = { place: p, x: p.x + (faceZ ? 0 : dir * off), z: p.z + (faceZ ? dir * off : 0), radius: 3 };
  return { collider: { minX: p.x - ww / 2, maxX: p.x + ww / 2, minZ: p.z - dd / 2, maxZ: p.z + dd / 2, h: h + 1 }, door };
}

// Condominium ("palazzone") with balconies and windows
function palazzone(staticG, win, x, z, w, h, color, rnd) {
  const g = new THREE.Group();
  mesh(B(w, h, w), mat(color, { surf: rnd() < 0.35 ? 'brick' : 'plaster' }), 0, h / 2, 0, g);
  box(w + 0.3, 0.4, w + 0.3, new THREE.Color(color).multiplyScalar(0.7).getHex(), g, 0, h + 0.2, 0);
  const floors = Math.floor((h - 2) / 3.2);
  const cols = Math.max(2, Math.floor(w / 3));
  for (let side = 0; side < 4; side++) {
    const s = new THREE.Group(); s.rotation.y = side * Math.PI / 2; g.add(s);
    for (let f = 0; f < floors; f++) {
      const y = 2.6 + f * 3.2;
      for (let c = 0; c < cols; c++) win.push({ parent: s, x: -w / 2 + (c + 0.5) * (w / cols), y, z: w / 2 + 0.03, w: 1.3, h: 1.5, lit: rnd() < 0.4 });
      if (side === 0) { box(w * 0.8, 0.15, 1.0, 0xbdbdbd, s, 0, y - 1.0, w / 2 + 0.5); box(w * 0.8, 0.8, 0.06, 0x9e9e9e, s, 0, y - 0.55, w / 2 + 1.0); }
    }
  }
  for (let i = 0; i < 3; i++) { const a = cyl(0.03, 0.03, 2.2, 0x777777, g, -w / 4 + i * w / 4, h + 1.3, rnd() * w / 2 - w / 4, 4); a.rotation.z = (rnd() - 0.5) * 0.3; box(1, 0.04, 0.04, 0x777777, g, a.position.x, h + 2.1, a.position.z); }
  if (rnd() < 0.5) { const dish = mesh(new THREE.SphereGeometry(0.6, 8, 4, 0, Math.PI * 2, 0, Math.PI / 3), mat(0xeeeeee, { side: THREE.DoubleSide }), w / 2 - 1, h + 1, w / 2 - 1, g); dish.rotation.x = -1.2; }
  g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(-x, -z); // face the centre
  staticG.add(g);
  return { minX: x - w * 0.71, maxX: x + w * 0.71, minZ: z - w * 0.71, maxZ: z + w * 0.71, h };
}


// ---------- extra scenery: park, kiosk, phone booth, graffiti, mountains ----------
function graffitiTexture(text, color, w = 512, h = 160) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.font = `900 ${Math.floor(h * 0.55)}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(w / 2, h / 2); g.rotate(-0.06);
  g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeText(text, 0, 0);
  g.lineWidth = 6; g.strokeStyle = '#fff'; g.strokeText(text, 0, 0);
  g.fillStyle = color; g.fillText(text, 0, 0);
  for (let i = 0; i < 25; i++) { g.fillStyle = color; g.globalAlpha = 0.6; g.fillRect((Math.random() - 0.5) * w * 0.8, h * 0.2 + Math.random() * h * 0.2, 2, 6 + Math.random() * 18); } // drips
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function posterTexture(lines, bg, fg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 360;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 360);
  g.fillStyle = fg; g.textAlign = 'center';
  lines.forEach(([t, size], i) => { g.font = `900 ${size}px Impact, "Arial Black", sans-serif`; g.fillText(t, 128, 70 + i * 70); });
  g.globalAlpha = 0.15; for (let i = 0; i < 40; i++) { g.fillStyle = '#000'; g.fillRect(Math.random() * 256, Math.random() * 360, 30, 1); } // wear
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function decal(parent, tex, w, h, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z); m.rotation.y = ry; m.userData.keep = true; m.receiveShadow = true; parent.add(m); return m;
}

function buildPark(staticG, colliders, dyn) {
  const cx = -15, cz = -31, W = 14, D = 10;
  const park = new THREE.Group(); park.position.set(cx, 0, cz); staticG.add(park);
  // gravel path ring and a hedge with gaps
  const gravel = mat(0xc9bba0, { surf: 'concrete', rough: 1 });
  const ring = mesh(new THREE.RingGeometry(3.2, 4.4, 40), gravel, 0, 0.03, 0, park); ring.rotation.x = -Math.PI / 2; ring.castShadow = false;
  const hedge = mat(0x355e2b, { rough: 0.95 });
  for (const [x, z, w, d] of [[-4.5, -D / 2, 5, 0.8], [4.5, -D / 2, 5, 0.8], [-4.5, D / 2, 5, 0.8], [4.5, D / 2, 5, 0.8], [-W / 2, -3, 0.8, 4], [-W / 2, 3, 0.8, 4], [W / 2, -3, 0.8, 4], [W / 2, 3, 0.8, 4]]) {
    mesh(new THREE.BoxGeometry(w, 1.0, d, Math.ceil(w), 1, Math.ceil(d)), hedge, x, 0.5, z, park);
    colliders.push({ minX: cx + x - w / 2, maxX: cx + x + w / 2, minZ: cz + z - d / 2, maxZ: cz + z + d / 2 });
  }
  // flower beds
  const soil = mat(0x4e342e, { rough: 1 });
  for (const [x, z] of [[-5.3, 0], [5.3, 0]]) {
    mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.3, 20), soil, x, 0.15, z, park);
    const fl = [0xe53935, 0xfdd835, 0xffffff, 0x8e24aa];
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.22; mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(fl[i % 4], { rough: 0.6 }), x + Math.cos(a) * r, 0.4, z + Math.sin(a) * r, park); }
  }
  // the fountain: stone basin, column, animated water
  const stone = mat(0xbfb8aa, { surf: 'concrete', rough: 0.7 });
  const basin = new THREE.LatheGeometry([[0, 0], [2.4, 0], [2.5, 0.2], [2.5, 0.7], [2.3, 0.75], [2.25, 0.25], [0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  mesh(basin, stone, 0, 0, 0, park);
  mesh(new THREE.CylinderGeometry(0.3, 0.45, 2.2, 16), stone, 0, 1.1, 0, park);
  const bowl = new THREE.LatheGeometry([[0, 0], [0.9, 0.15], [1.0, 0.35], [0.85, 0.3], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  mesh(bowl, stone, 0, 2.0, 0, park);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3a6f86, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.25, 40), waterMat); water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.6, cz); water.userData.keep = true;
  staticG.add(water);
  // spray: a few hundred droplets on parabolas, updated every frame
  const N = 220, sp = new Float32Array(N * 3), seeds = [];
  for (let i = 0; i < N; i++) seeds.push({ a: Math.random() * Math.PI * 2, v: 0.6 + Math.random() * 0.5, ph: Math.random() });
  const sprayGeo = new THREE.BufferGeometry(); sprayGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xdff3ff, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }));
  spray.position.set(cx, 2.4, cz); spray.frustumCulled = false; dyn.spray = { spray, seeds, sp, geo: sprayGeo, water };
  dyn.extraScene.push(spray);
  colliders.push({ minX: cx - 2.6, maxX: cx + 2.6, minZ: cz - 2.6, maxZ: cz + 2.6 });
  // benches facing the fountain
  for (const [bx, bz] of [[-2.4, -3.9], [2.4, -3.9], [-2.4, 3.9], [2.4, 3.9]]) {
    const b = new THREE.Group(); b.position.set(cx + bx, 0, cz + bz); b.rotation.y = bz < 0 ? 0 : Math.PI; staticG.add(b);
    for (let k = 0; k < 3; k++) box(2, 0.08, 0.18, 0x8d6e63, b, 0, 0.7, -0.25 + k * 0.22, { surf: 'wood' });
    box(2, 0.18, 0.06, 0x8d6e63, b, 0, 1.05, -0.38, { surf: 'wood' });
    for (const sx of [-0.85, 0.85]) box(0.08, 0.7, 0.6, 0x263238, b, sx, 0.35, -0.1, { metal: 0.6, rough: 0.4 });
  }
  return { x: cx, z: cz };
}

function buildKiosk(staticG, colliders, x, z, ry) {
  const k = new THREE.Group(); k.position.set(x, 0, z); k.rotation.y = ry; staticG.add(k);
  const green = mat(0x1b5e20, { metal: 0.4, rough: 0.45 });
  box(3.4, 2.6, 2.4, 0x1b5e20, k, 0, 1.3, 0, { metal: 0.4, rough: 0.45 });
  mesh(new THREE.BoxGeometry(4.0, 0.15, 3.0), green, 0, 2.7, 0.2, k);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.5), new THREE.MeshBasicMaterial({ map: signTexture('EDICOLA', '#1b5e20', '#fff', 256, 48) }));
  sign.position.set(0, 2.4, 1.21); k.add(sign);
  // magazine racks on the front: colourful covers
  const covers = [0xe53935, 0xfdd835, 0x1e88e5, 0xffffff, 0xd81b60, 0x43a047, 0xff7043, 0x8e24aa];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const cv = box(0.42, 0.55, 0.03, covers[(r * 6 + c) % covers.length], k, -1.3 + c * 0.52, 0.7 + r * 0.6, 1.24, { rough: 0.4 }); cv.rotation.x = -0.15; }
  colliders.push({ minX: x - 2, maxX: x + 2, minZ: z - 1.6, maxZ: z + 1.6, h: 2.8 });
}

function buildPhoneBooth(staticG, colliders, x, z, ry) {
  const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; staticG.add(b);
  box(1.2, 0.15, 1.2, 0x9e9e9e, b, 0, 2.55, 0, { metal: 0.6, rough: 0.4 });
  for (const [sx, sz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) box(0.08, 2.5, 0.08, 0x9e9e9e, b, sx, 1.25, sz, { metal: 0.6, rough: 0.4 });
  const glass = mat(0xbfd8e6, { metal: 0.2, rough: 0.05, transparent: true, opacity: 0.35 });
  for (const [sx, sz, ry2] of [[-0.55, 0, Math.PI / 2], [0.55, 0, Math.PI / 2], [0, -0.55, 0]]) { const p = mesh(new THREE.PlaneGeometry(1.0, 2.0), glass, sx, 1.3, sz, b); p.rotation.y = ry2; p.castShadow = false; }
  box(0.4, 0.6, 0.2, 0x37474f, b, 0, 1.5, -0.45);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.25), new THREE.MeshBasicMaterial({ map: signTexture('TELEFONO', '#ef6c00', '#fff', 256, 56) }));
  sign.position.set(0, 2.35, 0.61); b.add(sign);
  colliders.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.7, maxZ: z + 0.7, h: 2.6 });
}

// the Alps on a clear day, which in Milan is about twice a year
function buildMountains(scene) {
  const rock = new THREE.MeshStandardMaterial({ color: 0x6b7480, roughness: 1, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.9, flatShading: true });
  const r = mulberry(99), g = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * 0.95 + (i / 25) * Math.PI * 0.9 + (r() - 0.5) * 0.05; // northern arc (negative z)
    const d = 300 + r() * 60, h = 40 + r() * 55, w = 50 + r() * 40;
    const geo = new THREE.ConeGeometry(w, h, 7, 3); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < h / 2 - 1) { p.setX(k, p.getX(k) * (0.8 + r() * 0.4)); p.setZ(k, p.getZ(k) * (0.8 + r() * 0.4)); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rock); m.position.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d); g.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.32, h * 0.32, 7), snow); cap.position.set(m.position.x, h - 2 - h * 0.16 + 0.5, m.position.z); g.add(cap);
  }
  scene.add(g);
}

// ---------- moving traffic on the main cross ----------
function makeTraffic(scene, colliders) {
  const cars = [];
  const lanes = [ // [axis, fixed coordinate, direction]
    ['z', 2.3, -1], ['z', -2.3, 1], ['x', -2.3, -1], ['x', 2.3, 1],
  ];
  const cols = [0xb71c1c, 0xeeeeee, 0x0d47a1, 0x212121, 0x9e9d24, 0x5d4037, 0x78909c];
  let k = 0;
  for (const [axis, fixed, dir] of lanes) for (let j = 0; j < 2; j++) {
    const g = new THREE.Group(); makeCar(cols[k % cols.length], g, 0, 0, 0); scene.add(g);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const col = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, h: 1.6, moving: true };
    colliders.push(col);
    cars.push({ g, axis, fixed, dir, s: -70 + j * 70 + k * 9, v: 9 + (k % 3) * 2, col, honk: 0 });
    k++;
  }
  return cars;
}
function updateTraffic(cars, dt, player, onHonk, enabled) {
  for (const c of cars) {
    c.g.visible = enabled;
    if (!enabled) { Object.assign(c.col, { minX: 1e4, maxX: 1e4, minZ: 1e4, maxZ: 1e4 }); continue; }
    // brake for the player (and honk, obviously)
    const px = c.axis === 'z' ? player.x : player.z, pz = c.axis === 'z' ? player.z : player.x;
    const ahead = (pz - c.s) * c.dir;
    const blockedAhead = Math.abs(px - c.fixed) < 2.2 && ahead > 0 && ahead < 9;
    const target = blockedAhead ? 0 : c.v;
    c.cur = (c.cur ?? c.v) + Math.max(-14 * dt, Math.min(5 * dt, target - (c.cur ?? c.v)));
    c.honk -= dt;
    if (blockedAhead && ahead < 7 && c.honk <= 0) { c.honk = 2.5; onHonk?.(); }
    c.s += c.cur * c.dir * dt;
    if (c.s * c.dir > 74) c.s = -74 * c.dir; // drive off into the palazzoni, come back from the other side
    const x = c.axis === 'z' ? c.fixed : c.s, z = c.axis === 'z' ? c.s : c.fixed;
    c.g.position.set(x, 0, z);
    c.g.rotation.y = c.axis === 'z' ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    const hx = c.axis === 'z' ? 1 : 2.1, hz = c.axis === 'z' ? 2.1 : 1;
    Object.assign(c.col, { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
    for (const w of c.g.userData.wheels || []) w.rotation.x += c.cur * dt / 0.36;
  }
}

// ---------- pigeons: they peck, then scatter when you get close ----------
function makePigeons(scene, cx, cz) {
  const body = new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.8 });
  const neck = new THREE.MeshStandardMaterial({ color: 0x5c6b73, roughness: 0.5, metalness: 0.2 });
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), body); b.scale.set(0.8, 0.75, 1.3); g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), neck); h.position.set(0, 0.14, 0.17); g.add(h);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 5), new THREE.MeshStandardMaterial({ color: 0xffb300 })); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.13, 0.27); g.add(beak);
    const wings = [-1, 1].map(sx => { const w = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.22), body); w.geometry.translate(sx * 0.14, 0, 0); w.position.set(sx * 0.08, 0.04, 0); g.add(w); return w; });
    const home = new THREE.Vector3(cx + (Math.random() - 0.5) * 9, 0.16, cz + 3.2 + Math.random() * 1.6 * (i % 2 ? 1 : -1) * 2);
    g.position.copy(home); g.rotation.y = Math.random() * 6;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    birds.push({ g, head: h, wings, home, state: 'ground', t: Math.random() * 5, vel: new THREE.Vector3() });
  }
  return birds;
}
function updatePigeons(birds, dt, t, player) {
  for (const b of birds) {
    b.t += dt;
    const near = Math.hypot(player.x - b.g.position.x, player.z - b.g.position.z) < 4.5;
    if (b.state === 'ground') {
      b.head.position.y = 0.14 - Math.max(0, Math.sin(b.t * 5)) * 0.1; // peck
      if (Math.sin(b.t * 0.7) > 0.98) b.g.rotation.y += dt * 3;
      b.wings.forEach(w => { w.rotation.z = 0; });
      if (near) { b.state = 'fly'; b.t = 0; const a = Math.random() * Math.PI * 2; b.vel.set(Math.cos(a) * 6, 5 + Math.random() * 3, Math.sin(a) * 6); b.g.rotation.y = Math.atan2(b.vel.x, b.vel.z); }
    } else if (b.state === 'fly') {
      b.g.position.addScaledVector(b.vel, dt); b.vel.y += dt * 0.5;
      b.wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 30) * 0.9 * (i ? -1 : 1); });
      if (b.t > 6) { b.state = 'away'; b.g.visible = false; b.t = 0; }
    } else if (b.state === 'away' && b.t > 10 && Math.hypot(player.x - b.home.x, player.z - b.home.z) > 12) {
      b.state = 'ground'; b.g.visible = true; b.g.position.copy(b.home);
    }
  }
}

// ---------- static merge ----------
function mergeStatic(root, scene) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const keep = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material) || o.userData.keep) { keep.push(o); return; }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push({ g, cast: o.castShadow });
  });
  for (const [m, list] of buckets) {
    let n = 0; for (const { g } of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o3 = 0, o2 = 0;
    const wuv = m.userData.worldUV;
    for (const { g } of list) {
      if (wuv) { // box-project UVs from world position on the dominant normal axis
        const P = g.attributes.position.array, Nn = g.attributes.normal ? g.attributes.normal.array : null;
        const U = new Float32Array((P.length / 3) * 2);
        for (let v = 0, k = 0; v < P.length; v += 3, k += 2) {
          const ax = Nn ? Math.abs(Nn[v]) : 0, ay = Nn ? Math.abs(Nn[v + 1]) : 1, az = Nn ? Math.abs(Nn[v + 2]) : 0;
          if (ay >= ax && ay >= az) { U[k] = P[v] / wuv; U[k + 1] = P[v + 2] / wuv; }
          else if (ax >= az) { U[k] = P[v + 2] / wuv; U[k + 1] = P[v + 1] / wuv; }
          else { U[k] = P[v] / wuv; U[k + 1] = P[v + 1] / wuv; }
        }
        g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      }
      pos.set(g.attributes.position.array, o3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, o3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o2);
      o3 += g.attributes.position.count * 3; o2 += g.attributes.position.count * 2;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const merged = new THREE.Mesh(geo, m);
    merged.castShadow = list.some(x => x.cast) && !m.isMeshBasicMaterial && !m.transparent;
    merged.receiveShadow = true;
    scene.add(merged);
  }
  // meshes that must stay separate keep their world transform
  for (const o of keep) { const mw = o.matrixWorld.clone(); o.parent.remove(o); scene.add(o); o.matrixAutoUpdate = false; o.matrix.copy(mw); o.matrixWorldNeedsUpdate = true; }
}

// ---------- world ----------
export function buildWorld(scene) {
  const colliders = [];
  const doors = [];
  const lamps = [];
  const win = [];
  const dyn = { neon: [], beams: [], sitters: [], idlers: [], extraScene: [] };
  const staticG = new THREE.Group();
  const rnd = mulberry(42);

  // ground
  const G = surface('grass');
  const grassTex = G.map.clone(), grassNor = G.normalMap.clone();
  for (const t of [grassTex, grassNor]) { t.repeat.set(160, 160); t.needsUpdate = true; }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(480, 480), new THREE.MeshStandardMaterial({ color: 0x7a9a55, map: grassTex, normalMap: grassNor, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const asphalt = mat(0x4a4a4a, { surf: 'asphalt' });
  const walk = mat(0xb8b2a6, { surf: 'concrete' });
  const curb = mat(0xd6d2ca, { surf: 'concrete', rough: 0.8 });
  ROADS.forEach(([x, z, w, d], i) => {
    const r = mesh(new THREE.PlaneGeometry(w, d), asphalt, x, 0.02 + i * 0.001, z, staticG); r.rotation.x = -Math.PI / 2; r.castShadow = false;
    const along = d > w; // runs along Z
    for (const s of [-1, 1]) {
      const off = (along ? x : z) + s * (w / 2 + 0.9 - (along ? 0 : w / 2 - d / 2)); // sidewalk line, perpendicular coordinate
      const perp = along ? x + s * (w / 2 + 0.9) : z + s * (d / 2 + 0.9);
      const c0 = along ? z - d / 2 : x - w / 2, c1 = along ? z + d / 2 : x + w / 2;
      // cut the sidewalk where a perpendicular road crosses it
      const cuts = ROADS.filter(([rx, rz, rw, rd]) => (rd > rw) !== along)
        .filter(([rx, rz, rw, rd]) => along ? Math.abs(perp - rx) < rw / 2 + 0.5 : Math.abs(perp - rz) < rd / 2 + 0.5)
        .map(([rx, rz, rw, rd]) => along ? [rz - rd / 2, rz + rd / 2] : [rx - rw / 2, rx + rw / 2])
        .sort((a, b) => a[0] - b[0]);
      let a = c0;
      const segs = [];
      for (const [k0, k1] of cuts) { if (k0 > a) segs.push([a, Math.min(k0, c1)]); a = Math.max(a, k1); }
      if (a < c1) segs.push([a, c1]);
      for (const [u0, u1] of segs) {
        const len = u1 - u0, mid = (u0 + u1) / 2;
        if (len < 0.5) continue;
        const sw = along ? mesh(B(1.8, 0.14, len), walk, perp, 0.07, mid, staticG) : mesh(B(len, 0.14, 1.8), walk, mid, 0.07, perp, staticG);
        sw.castShadow = false;
        const cp = along ? x + s * (w / 2 + 0.1) : z + s * (d / 2 + 0.1);
        const c = along ? mesh(B(0.2, 0.18, len), curb, cp, 0.09, mid, staticG) : mesh(B(len, 0.18, 0.2), curb, mid, 0.09, cp, staticG);
        c.castShadow = false;
      }
      void off;
    }
  });
  const paint = mat(0xe8e8e8, { rough: 0.7 });
  for (let i = -72; i < 72; i += 6) {
    if (Math.abs(i) < 9) continue;
    mesh(new THREE.PlaneGeometry(0.3, 3), paint, 0, 0.03, i, staticG).rotation.x = -Math.PI / 2;
    mesh(new THREE.PlaneGeometry(3, 0.3), paint, i, 0.03, 0, staticG).rotation.x = -Math.PI / 2;
  }
  // zebra crossings at the central crossroads
  for (let k = -5; k <= 5; k += 1.2) for (const [x, z, rx] of [[k, 8.5, 0], [k, -8.5, 0], [8.5, k, 1], [-8.5, k, 1]]) {
    const s = mesh(new THREE.PlaneGeometry(rx ? 3 : 0.6, rx ? 0.6 : 3), paint, x, 0.031, z, staticG); s.rotation.x = -Math.PI / 2;
  }

  for (const p of PLACES) {
    const r = buildPlace(p, staticG, dyn, win, rnd);
    colliders.push(r.collider); doors.push(r.door);
    if (p.id === 'disco') {
      const glow = new THREE.PointLight(0xff00cc, 0, 30);
      glow.position.set(r.door.x, 6, r.door.z); scene.add(glow); p.glow = glow;
    }
  }

  // palazzoni ring
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * Math.PI * 2 + 0.06;
    const rr = 82 + rnd() * 12;
    const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
    const h = 14 + rnd() * 26, w = 10 + rnd() * 6;
    colliders.push(palazzone(staticG, win, x, z, w, h, [0xbdb5a6, 0xa89f91, 0xc9b8a0, 0xd7ccc8, 0xb0a18f][i % 5], rnd));
  }

  // park, newsstand, phone booth, graffiti and posters
  const park = buildPark(staticG, colliders, dyn);
  buildKiosk(staticG, colliders, 17, -30, 0);
  buildPhoneBooth(staticG, colliders, 11.5, 21, Math.PI / 2);
  const tags = [['TABBOZ 4EVER', '#ff2bd6'], ['ZARRI SI NASCE', '#29e6ff'], ['W GLI 883', '#ffe14a'], ['CIOE\' TIPO', '#7dff5a'], ['MAMMA SCUSA', '#ff7043']];
  const posters = [posterTexture([['SABATO', 44], ['SPLUSH', 72], ['DJ ZARRO', 40], ['OMAGGIO', 34], ['DONNE', 34]], '#ff00aa', '#fff'), posterTexture([['VOTA', 50], ['NESSUNO', 56], ['TANTO', 40], ['E\' UGUALE', 40]], '#fff', '#c62828'), posterTexture([['CERCASI', 46], ['RAGAZZI', 46], ['VOLANTINAGGIO', 30], ['NO PERDITEMPO', 28]], '#ffeb3b', '#111')];
  PLACES.forEach((p, i) => {
    if (p.id === 'disco' || p.id === 'scuola') return;
    // graffiti on the side wall, posters by the door
    const side = new THREE.Group(); side.position.set(p.x, 0, p.z);
    const toC = new THREE.Vector2(-p.x, -p.z), faceZ = Math.abs(toC.y) >= Math.abs(toC.x);
    const dir = faceZ ? Math.sign(toC.y) : Math.sign(toC.x);
    side.rotation.y = faceZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    staticG.add(side);
    const [txt, col] = tags[i % tags.length];
    decal(side, graffitiTexture(txt, col), Math.min(p.d - 1, 6), 1.9, p.w / 2 + 0.02, 1.6, 0, Math.PI / 2);
    decal(side, posters[i % posters.length], 0.9, 1.26, -2.3, 1.7, p.d / 2 + 0.03);
  });
  buildMountains(scene);

  // windows: "lit at night", "always dark" and shop windows, merged with the rest
  // glass reflects the sky (scene.environment); lit ones glow warm at night
  const glassDark = new THREE.MeshStandardMaterial({ color: 0x1d2a35, roughness: 0.06, metalness: 0.9 });
  const glassLit = new THREE.MeshStandardMaterial({ color: 0x24323d, roughness: 0.08, metalness: 0.85, emissive: 0x000000 });
  const glassShop = new THREE.MeshStandardMaterial({ color: 0x9fb8c6, roughness: 0.05, metalness: 0.6, emissive: 0x000000 });
  for (const w of win) {
    const m = mesh(new THREE.PlaneGeometry(w.w, w.h), w.shop ? glassShop : w.lit ? glassLit : glassDark, w.x, w.y, w.z, w.parent);
    m.castShadow = false;
  }

  // street lamps
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [-8, -32], [8, 32], [32, -8], [-32, 8], [-32, -44], [32, 44], [-8, 52], [8, -52], [52, 8], [-52, -8]]) {
    const sx = Math.sign(-x || 1);
    cyl(0.1, 0.16, 6.5, 0x37474f, staticG, x, 3.25, z, 6);
    box(1.4, 0.1, 0.1, 0x37474f, staticG, x + 0.6 * sx, 6.4, z);
    const hx = x + 1.2 * sx;
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0x000000 });
    const head = mesh(new THREE.CylinderGeometry(0.25, 0.45, 0.35, 8), headMat, hx, 6.2, z, staticG);
    const light = new THREE.PointLight(0xffd8a0, 0, 20, 1.6); light.position.set(hx, 5.8, z); scene.add(light);
    lamps.push({ light, head, headMat });
    colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2 });
  }

  // trees, benches, bins, parked cars, a traffic light and a bus stop
  const onRoad = (x, z, m = 1) => ROADS.some(([rx, rz, w, d]) => Math.abs(x - rx) < w / 2 + 2 + m && Math.abs(z - rz) < d / 2 + 2 + m);
  const free = (x, z, r) => !colliders.some(c => x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) && !doors.some(d => Math.hypot(d.x - x, d.z - z) < 6);
  let trees = 0;
  for (let i = 0; i < 400 && trees < 34; i++) {
    const x = (rnd() - 0.5) * 150, z = (rnd() - 0.5) * 150;
    if (onRoad(x, z) || !free(x, z, 3) || Math.hypot(x, z) > 75) continue;
    trees++;
    const s = 0.8 + rnd() * 0.6;
    cyl(0.16 * s, 0.3 * s, 3 * s, 0x5d4037, staticG, x, 1.5 * s, z, 8, { surf: 'wood', rough: 0.95 });
    const leaf = mat([0x3f6b2a, 0x4a7a30, 0x5b7f2e][trees % 3], { rough: 0.85 });
    for (const [dx, dy, dz, r] of [[0, 3.4, 0, 1.6], [0.7, 2.9, 0.3, 1.1], [-0.6, 3.0, -0.4, 1.2], [0.1, 4.3, 0.1, 1.0], [-0.3, 3.9, 0.6, 0.9], [0.5, 3.7, -0.6, 0.9]]) mesh(blob(r * s, rnd), leaf, x + dx * s, dy * s, z + dz * s, staticG);
    colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }
  for (const [x, z, ry] of [[-10.5, -14, Math.PI / 2], [10.5, 14, -Math.PI / 2], [-14, 10.5, Math.PI], [14, -10.5, 0], [-33, -14, Math.PI / 2], [33, 22, -Math.PI / 2]]) {
    const b = new THREE.Group();
    for (let k = 0; k < 3; k++) box(2.2, 0.08, 0.18, 0x8d6e63, b, 0, 0.7, -0.25 + k * 0.22, { surf: 'wood' });
    for (let k = 0; k < 2; k++) box(2.2, 0.18, 0.06, 0x8d6e63, b, 0, 1.0 + k * 0.25, -0.38, { surf: 'wood' });
    for (const sx of [-0.95, 0.95]) box(0.08, 0.7, 0.6, 0x37474f, b, sx, 0.35, -0.1);
    b.position.set(x, 0, z); b.rotation.y = ry; staticG.add(b);
    colliders.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 1.2, maxZ: z + 1.2 });
  }
  for (const [x, z] of [[-10.5, -18], [10.5, 18], [-18, 10.5], [33, -18], [-33, 18], [18, -33]]) {
    cyl(0.35, 0.3, 1.0, 0x546e7a, staticG, x, 0.5, z, 8); cyl(0.38, 0.38, 0.08, 0x37474f, staticG, x, 1.02, z, 8);
    colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }
  const carColors = [0xc62828, 0xeeeeee, 0x1565c0, 0x424242, 0x2e7d32, 0xf9a825, 0x6d4c41];
  let ci = 0;
  for (const [x, z, ry] of [[-4.6, -30, 0], [4.6, 22, Math.PI], [-4.6, 38, 0], [4.6, -46, Math.PI], [-22, -4.6, Math.PI / 2], [22, 4.6, -Math.PI / 2], [50, -4.6, Math.PI / 2], [-50, 4.6, -Math.PI / 2], [30.4, -42, 0], [-30.4, 38, Math.PI]]) {
    makeCar(carColors[ci++ % carColors.length], staticG, x, z, ry);
    const along = Math.abs(Math.sin(ry)) < 0.5;
    colliders.push(along ? { minX: x - 1, maxX: x + 1, minZ: z - 2.1, maxZ: z + 2.1, h: 1.6 } : { minX: x - 2.1, maxX: x + 2.1, minZ: z - 1, maxZ: z + 1, h: 1.6 });
  }
  // traffic light, permanently amber
  cyl(0.1, 0.1, 4.5, 0x37474f, staticG, 7.4, 2.25, 7.4, 6);
  box(0.5, 1.4, 0.4, 0x212121, staticG, 7.4, 4.8, 7.4);
  [0x3e0000, 0xffab00, 0x002200].forEach((c, i) => mesh(new THREE.SphereGeometry(0.15, 8, 6), mat(c, c === 0xffab00 ? { emissive: 0xffab00 } : {}), 7.4, 5.25 - i * 0.42, 7.62, staticG));
  colliders.push({ minX: 7.2, maxX: 7.6, minZ: 7.2, maxZ: 7.6 });
  // bus stop: the bus never comes
  const bs = new THREE.Group();
  box(3.2, 0.1, 1.4, 0x546e7a, bs, 0, 2.6, 0);
  box(3.2, 2.4, 0.06, 0x90caf9, bs, 0, 1.3, -0.65, { std: true, transparent: true, opacity: 0.45 });
  for (const sx of [-1.55, 1.55]) box(0.1, 2.6, 0.1, 0x546e7a, bs, sx, 1.3, -0.6);
  box(2.6, 0.08, 0.4, 0x8d6e63, bs, 0, 0.6, -0.4);
  const busSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ map: signTexture('ATM: PASSA FORSE', '#ff8f00', '#000', 256, 96), side: THREE.DoubleSide }));
  busSign.position.set(1.9, 2.4, 0); busSign.rotation.y = Math.PI / 2; bs.add(busSign); cyl(0.05, 0.05, 2.4, 0x777777, bs, 1.9, 1.2, 0, 6);
  bs.position.set(-10.6, 0, 22); bs.rotation.y = Math.PI / 2; staticG.add(bs);
  colliders.push({ minX: -11.6, maxX: -9.6, minZ: 20, maxZ: 24 });

  // government health warning billboard, as required by law (texture swaps)
  const bbMat = new THREE.MeshBasicMaterial({ map: signTexture('IL FUMO NUOCE GRAVEMENTE', '#fff', '#000'), side: THREE.DoubleSide });
  const bbG = new THREE.Group(); bbG.position.set(-20, 0, -12); bbG.rotation.y = Math.PI / 5; staticG.add(bbG);
  mesh(new THREE.PlaneGeometry(14, 3), bbMat, 0, 8, 0.17, bbG);
  box(14.6, 3.6, 0.3, 0x37474f, bbG, 0, 8, 0);
  for (const sx of [-4, 4]) cyl(0.2, 0.2, 7, 0x555555, bbG, sx, 3.5, -0.1, 6);

  // people stay animated: pull them out before merging
  const people = [...dyn.sitters, ...dyn.idlers];
  staticG.updateMatrixWorld(true);
  const saved = people.map(p => { const w = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); p.matrixWorld.decompose(w, q, s); p.parent.remove(p); return { p, w, q, s }; });
  mergeStatic(staticG, scene);
  for (const { p, w, q, s } of saved) { p.position.copy(w); p.quaternion.copy(q); p.scale.copy(s); scene.add(p); }
  for (const s of dyn.sitters) posePerson(s, 0, 0, 'sit');
  for (const o of dyn.extraScene) scene.add(o);
  const traffic = makeTraffic(scene, colliders);
  const pigeons = makePigeons(scene, park.x, park.z);
  let trafficOn = true;

  return {
    colliders, doors, lamps,
    setTraffic: on => { trafficOn = on; },
    tick(dt, t, player, onHonk) {
      updateTraffic(traffic, dt, player, onHonk, trafficOn);
      updatePigeons(pigeons, dt, t, player);
      const S = dyn.spray;
      if (S) {
        for (let i = 0; i < S.seeds.length; i++) {
          const q = S.seeds[i], k = (t * q.v + q.ph) % 1, r = k * 1.6;
          S.sp[i * 3] = Math.cos(q.a) * r; S.sp[i * 3 + 1] = 1.4 * k * 4 * (1 - k) - k * 1.6; S.sp[i * 3 + 2] = Math.sin(q.a) * r;
        }
        S.geo.attributes.position.needsUpdate = true;
        S.water.position.y = 0.6 + Math.sin(t * 3) * 0.01;
      }
    },
    setBillboard: txt => { bbMat.map.dispose(); bbMat.map = signTexture(txt, '#fff', '#000'); bbMat.needsUpdate = true; },
    update(t, night) {
      glassLit.emissive.setHex(night ? 0xffcf7a : 0);
      glassShop.emissive.setHex(night ? 0xfff1d6 : 0);
      for (const l of lamps) { l.light.intensity = night ? 30 : 0; l.headMat.emissive.setHex(night ? 0xffe08a : 0); }
      const pulse = 0.6 + 0.4 * Math.sin(t * 6);
      dyn.neon[0].color.setRGB(1, 0.17 * pulse, 0.84 * pulse);
      dyn.neon[1].color.setRGB(0.16 * pulse, 0.9 * pulse, 1);
      dyn.beams.forEach((b, i) => { b.visible = night; b.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.5; b.rotation.x = Math.cos(t * 0.5 + i) * 0.4; });
      for (const p of PLACES) if (p.glow) p.glow.intensity = night ? 60 + Math.sin(t * 8) * 30 : 0;
      for (const s of dyn.idlers) posePerson(s, t, 0, 'idle');
    },
  };
}

// ---------- NPCs ----------
const ARCHETYPES = [
  { jacket: 0x212121, pants: 0x1a237e, hair: 0x111111, hairStyle: 'long', shades: false },          // metallaro
  { jacket: 0x0d47a1, pants: 0x283593, shoes: 0x8d6e63, hair: 0x5d4037, hairStyle: 'ciuffo' },      // paninaro
  { sex: 'F', jacket: 0x880e4f, pants: 0x212121, hair: 0xffd54f, hairStyle: 'long', shades: true }, // tabbozza
  { sex: 'F', jacket: 0x6a1b9a, pants: 0x4a148c, hair: 0xbdbdbd, hairStyle: 'bun', shades: false, shoes: 0x3e2723 }, // sciura
  { jacket: 0xff6f00, pants: 0x455a64, hairStyle: 'helmet', shades: false, shoes: 0x5d4037 },      // manovale
  { jacket: 0x9e9e9e, pants: 0x37474f, hair: 0x616161, hairStyle: 'bald', shades: false },          // pensionato
  { sex: 'F', jacket: 0xf5f5f5, pants: 0x1565c0, hair: 0x3e2723, hairStyle: 'bun', shades: true },  // tabbozza 2
];
export function makeNPCs(scene, n = 12) {
  const rnd = mulberry(7);
  const npcs = [];
  for (let i = 0; i < n; i++) {
    const p = makePerson({ ...ARCHETYPES[i % ARCHETYPES.length], skin: [0xf1c27d, 0xe0ac69, 0xc68642, 0xffdbac][i % 4] });
    p.position.set((rnd() - 0.5) * 50, 0, rnd() < 0.5 ? -6.9 : 6.9);
    p.userData.seed = i;
    scene.add(p);
    npcs.push({ mesh: p, target: new THREE.Vector3(), wait: 0, rnd, speed: i % 7 === 3 || i % 7 === 5 ? 1.8 : 3 });
  }
  return npcs;
}

export function updateNPCs(npcs, dt, t, colliders) {
  for (const n of npcs) {
    const pos = n.mesh.position;
    if (n.wait > 0) { n.wait -= dt; posePerson(n.mesh, t, 0); continue; }
    const d = n.target.clone().sub(pos); d.y = 0;
    if (d.length() < 0.5 || n.target.lengthSq() === 0) {
      // walk along the sidewalks of the main cross
      const onX = n.rnd() < 0.5;
      const v = (n.rnd() - 0.5) * 120;
      const side = n.rnd() < 0.5 ? -6.9 : 6.9;
      n.target.set(onX ? v : side, 0, onX ? side : v);
      n.wait = n.rnd() * 3;
      continue;
    }
    d.normalize();
    const nx = pos.x + d.x * n.speed * dt, nz = pos.z + d.z * n.speed * dt;
    if (blocked(nx, nz, colliders, 0.5)) { n.target.set(0, 0, 0); n.wait = 0.5; continue; }
    pos.x = nx; pos.z = nz;
    n.mesh.rotation.y = Math.atan2(d.x, d.z);
    posePerson(n.mesh, t + n.mesh.userData.seed, n.speed / 3);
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
