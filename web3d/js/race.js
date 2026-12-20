// Tabboz 3D - scooter race mini-game: two laps of the ring road ("circonvallazione")
// against the challenger from the Bar Sport. Arcade physics, rubber-free AI.
import * as THREE from '../vendor/three.module.js';
import { makePerson, makeScooter, setScooterModel, posePerson, spinWheels, blocked, ROADS } from './world.js';

const LAPS = 2;
// track centreline: the ring road rectangle, driven clockwise from the start line
const CORNERS = [[28, -20], [28, 28], [-28, 28], [-28, -20]];
const CHECKPOINTS = [...CORNERS, [0, -20]]; // last one is the finish line
const START = { x: -5, z: -20, h: Math.PI / 2 }; // heading +x

// dense, smoothed loop for the AI to follow (rounded corners)
function buildPath() {
  const pts = [];
  const loop = [[0, -20], ...CORNERS, [0, -20]];
  for (let i = 0; i < loop.length - 1; i++) {
    const [ax, az] = loop[i], [bx, bz] = loop[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  let p = pts;
  for (let pass = 0; pass < 4; pass++) {
    p = p.map((_, i) => {
      let sx = 0, sz = 0;
      for (let j = -4; j <= 4; j++) { const q = p[(i + j + p.length) % p.length]; sx += q[0]; sz += q[1]; }
      return [sx / 9, sz / 9];
    });
  }
  return p;
}
const PATH = buildPath();

const onRoad = (x, z) => ROADS.some(([rx, rz, w, d]) => Math.abs(x - rx) < w / 2 + 0.3 && Math.abs(z - rz) < d / 2 + 0.3);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function progressOf(r) {
  const [cx, cz] = CHECKPOINTS[r.cp];
  const [px, pz] = CHECKPOINTS[(r.cp + CHECKPOINTS.length - 1) % CHECKPOINTS.length];
  const seg = Math.hypot(cx - px, cz - pz) || 1;
  return r.lap * CHECKPOINTS.length + r.cp + Math.max(0, 1 - Math.hypot(cx - r.x, cz - r.z) / seg);
}
function passCheckpoint(r) {
  const [cx, cz] = CHECKPOINTS[r.cp];
  if (Math.hypot(cx - r.x, cz - r.z) < (r.cp === CHECKPOINTS.length - 1 ? 6.5 : 8.5)) {
    r.cp++;
    if (r.cp === CHECKPOINTS.length) { r.cp = 0; r.lap++; return true; }
  }
  return false;
}

// Creates a race. `opts`: { scene, colliders, player, scooter, me: {vmax}, opp: {nome, vmax}, onBeep, onEnd(result, damage) }
export function createRace(opts) {
  const { scene, colliders, player, scooter } = opts;
  const g = new THREE.Group(); scene.add(g);

  // finish banner across the road + a guide arrow over the next checkpoint
  const banner = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x2 = c.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x2.fillStyle = (i + j) % 2 ? '#000' : '#fff'; x2.fillRect(i * 16, j * 16, 16, 16); }
  const chk = new THREE.CanvasTexture(c); chk.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 8), new THREE.MeshBasicMaterial({ map: chk }));
  line.rotation.x = -Math.PI / 2; line.rotation.z = Math.PI / 2; line.position.set(0, 0.06, -20); banner.add(line);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.2), new THREE.MeshBasicMaterial({ map: chk, side: THREE.DoubleSide }));
  cloth.rotation.y = Math.PI / 2; cloth.position.set(0, 5.2, -20); banner.add(cloth);
  for (const z of [-24.5, -15.5]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.8, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd })); pole.position.set(0, 2.9, z); banner.add(pole); }
  g.add(banner);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.8, 4), new THREE.MeshBasicMaterial({ color: 0xffeb3b }));
  arrow.rotation.x = Math.PI; g.add(arrow);

  // the challenger
  const rider = makePerson({ jacket: 0x111111, pants: 0x263238, hair: 0x111111, hairStyle: 'mullet', shades: true });
  const oppScooter = makeScooter();
  setScooterModel(oppScooter, { nome: opts.opp.nome, marmitta: 2 });
  g.add(rider, oppScooter);

  const me = { x: START.x, z: START.z - 1.6, h: START.h, v: 0, lap: 0, cp: 0, done: false, time: 0 };
  const ai = { x: START.x, z: START.z + 1.6, h: START.h, v: 0, lap: 0, cp: 0, done: false, idx: 0, time: 0 };
  let countdown = 3, finished = null, endTimer = 0, damage = 0, bumpCooldown = 0, lastBeep = 4, elapsed = 0;

  function place(r, person, sc) {
    sc.position.set(r.x + Math.sin(r.h) * 0.6, 0, r.z + Math.cos(r.h) * 0.6);
    sc.rotation.y = r.h; sc.rotation.z = r.lean || 0;
    person.position.set(r.x, 0, r.z); person.rotation.y = r.h;
  }

  function stepPlayer(dt, input) {
    const vmax = opts.me.vmax * (onRoad(me.x, me.z) ? 1 : 0.5);
    if (input.throttle > 0) me.v += (opts.me.vmax / 2.2) * input.throttle * dt;
    else me.v -= 3.5 * dt;
    if (input.brake > 0) me.v -= 16 * input.brake * dt;
    if (me.v > vmax) me.v = Math.max(vmax, me.v - 14 * dt); // grass drags you down
    me.v = Math.max(me.v, -3);
    const turn = (2.5 - Math.min(1.2, Math.abs(me.v) * 0.035)) * Math.min(1, Math.abs(me.v) / 4) * Math.sign(me.v || 1);
    me.h += input.steer * turn * dt;
    me.lean = THREE.MathUtils.lerp(me.lean || 0, -input.steer * Math.min(0.35, me.v * 0.015), dt * 6);
    const nx = me.x + Math.sin(me.h) * me.v * dt, nz = me.z + Math.cos(me.h) * me.v * dt;
    bumpCooldown -= dt;
    if (blocked(nx, nz, colliders, 0.7) || Math.hypot(nx - ai.x, nz - ai.z) < 1.4) {
      if (bumpCooldown <= 0 && Math.abs(me.v) > 5) { damage += Math.abs(me.v) > 14 ? 4 : 2; opts.onBump?.(Math.abs(me.v)); bumpCooldown = 0.6; }
      me.v *= -0.25;
    } else { me.x = nx; me.z = nz; }
  }

  function stepAI(dt) {
    // find the path point we're at, aim a few metres ahead
    let best = ai.idx, bd = Infinity;
    for (let k = 0; k < 12; k++) { const i = (ai.idx + k) % PATH.length; const d = Math.hypot(PATH[i][0] - ai.x, PATH[i][1] - ai.z); if (d < bd) { bd = d; best = i; } }
    ai.idx = best;
    const tgt = PATH[(best + 5) % PATH.length], far = PATH[(best + 14) % PATH.length];
    const want = Math.atan2(tgt[0] - ai.x, tgt[1] - ai.z);
    const ahead = Math.abs(wrap(Math.atan2(far[0] - ai.x, far[1] - ai.z) - ai.h));
    ai.h += THREE.MathUtils.clamp(wrap(want - ai.h), -2.4 * dt, 2.4 * dt);
    const target = opts.opp.vmax * (1 - 0.42 * Math.min(1, ahead / 1.1));
    ai.v += THREE.MathUtils.clamp(target - ai.v, -12 * dt, (opts.opp.vmax / 2.4) * dt);
    ai.lean = THREE.MathUtils.lerp(ai.lean || 0, -wrap(want - ai.h) * 0.6, dt * 5);
    ai.x += Math.sin(ai.h) * ai.v * dt; ai.z += Math.cos(ai.h) * ai.v * dt;
  }

  return {
    get state() {
      const pm = progressOf(me), pa = progressOf(ai);
      return { countdown: Math.ceil(countdown), lap: Math.min(LAPS, me.lap + 1), laps: LAPS, position: me.done ? (finished === 'win' ? 1 : 2) : pm >= pa ? 1 : 2, kmh: Math.round(Math.abs(me.v) * 4.2), finished, damage, time: elapsed };
    },
    heading: () => me.h,
    pos: () => me,
    update(dt, input) {
      if (countdown > 0) {
        countdown -= dt;
        const n = Math.ceil(countdown);
        if (n !== lastBeep) { lastBeep = n; opts.onBeep?.(n); }
      } else if (!finished) {
        elapsed += dt;
        stepPlayer(dt, input);
        stepAI(dt);
        if (passCheckpoint(me) && me.lap >= LAPS) { me.done = true; finished = 'win'; }
        if (passCheckpoint(ai) && ai.lap >= LAPS && !finished) { ai.done = true; finished = 'lose'; }
        if (finished) { endTimer = 2.5; opts.onFinish?.(finished); }
      } else {
        // coast to a stop after the line
        me.v *= 1 - dt * 1.5; ai.v *= 1 - dt * 1.2;
        me.x += Math.sin(me.h) * me.v * dt; me.z += Math.cos(me.h) * me.v * dt;
        ai.x += Math.sin(ai.h) * ai.v * dt; ai.z += Math.cos(ai.h) * ai.v * dt;
        endTimer -= dt;
        if (endTimer <= 0) { this.dispose(); opts.onEnd(finished, damage); return; }
      }
      place(me, player, scooter);
      place(ai, rider, oppScooter);
      posePerson(player, 0, 0, 'ride'); posePerson(rider, 0, 0, 'ride');
      spinWheels(scooter, me.v * dt); spinWheels(oppScooter, ai.v * dt);
      const [nx, nz] = CHECKPOINTS[me.cp];
      arrow.position.set(nx, 5 + Math.sin(elapsed * 4) * 0.4, nz); arrow.rotation.y += dt * 3;
      arrow.visible = !finished;
    },
    abandon() { if (finished) return; finished = 'abandon'; this.dispose(); opts.onEnd('abandon', damage); },
    dispose() { scene.remove(g); scooter.rotation.z = 0; },
  };
}
