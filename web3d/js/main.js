// Tabboz 3D - main loop: renderer, input, camera, day/night, door triggers.
import * as THREE from '../vendor/three.module.js';
import { buildWorld, makePerson, makeScooter, makeNPCs, updateNPCs, posePerson, blocked, setOutfit, setScooterModel, spinWheels } from './world.js';
import * as R from './rules.js';
import * as UI from './ui.js';
import * as Snd from './audio.js';
import { createRace } from './race.js';
import { createFight } from './fight.js';
import { createDate } from './date.js';
import { createDance } from './dance.js';
import { Sky } from '../vendor/addons/objects/Sky.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('scene');
// phones and tablets get a lighter setup: smaller shadow map, capped resolution, fewer NPCs
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' }); }
catch (e) { throw new Error('WebGL non disponibile su questo browser/dispositivo'); }
const maxRatio = Math.min(devicePixelRatio, MOBILE ? 1.5 : 2);
let pixelRatio = maxRatio;
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xb0c4de, 0.0034);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

// physical sky (Preetham); it also lights the scene through a PMREM environment map
const sky = new Sky();
sky.scale.setScalar(500);
scene.add(sky);
const skyU = sky.material.uniforms;
skyU.turbidity.value = 6; skyU.rayleigh.value = 1.6; skyU.mieCoefficient.value = 0.006; skyU.mieDirectionalG.value = 0.85;
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSky = new Sky(); envSky.scale.setScalar(500); envScene.add(envSky);
let envRT = null, envHour = -1;
function updateEnvironment(sunDir, hour) {
  if (Math.abs(hour - envHour) < (MOBILE ? 1 : 0.25) && envRT) return; // re-bake every 15 game minutes (an hour on phones)
  envHour = hour;
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = skyU[k].value;
  envSky.material.uniforms.sunPosition.value.copy(sunDir);
  const old = envRT;
  envRT = pmrem.fromScene(envScene, 0, 0.1, 1000);
  scene.environment = envRT.texture;
  old?.dispose();
}
// stars, for the nights out
const stars = (() => {
  const n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); p.set([Math.cos(a) * r * 420, Math.abs(u) * 420 + 20, Math.sin(a) * r * 420], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(pts); return pts;
})();
// bloom (desktop only): neon, lamps and lit windows glow at night
let composer = null, bloom = null;
if (!MOBILE) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.5, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

const hemi = new THREE.HemisphereLight(0xddeeff, 0x445533, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true;
const SH = MOBILE ? 40 : 70; // the shadow box follows the player, so a smaller one keeps detail at 1024
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 250 });
scene.add(sun, sun.target);

const world = buildWorld(scene);
const npcs = makeNPCs(scene, MOBILE ? 8 : 12);
const player = makePerson();
const casaDoor = world.doors.find(d => d.place.id === 'casa');
player.position.set(casaDoor.x, 0, casaDoor.z);
scene.add(player);
const scooter = makeScooter();
scooter.visible = false;
scene.add(scooter);

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', e => {
  if (UI.isPanelOpen()) { if (e.code === 'Escape') UI.closePanel(); return; }
  if (dance) { e.preventDefault(); dance.key(e.code); return; }
  if (date) { date.key(e.code); return; }
  if (fight) { if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { e.preventDefault(); fight.mash(); } return; }
  keys.add(e.code);
  if (race) { if (e.code === 'Escape') race.abandon(); return; }
  if (e.code === 'KeyE' || e.code === 'Enter') tryEnter();
  if (e.code === 'KeyF') toggleScooter();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// touch joystick
const joy = { active: false, x: 0, y: 0, id: null, ox: 0, oy: 0 };
const stick = document.getElementById('stick');
const knob = document.getElementById('knob');
stick.addEventListener('pointerdown', e => {
  joy.active = true; joy.id = e.pointerId;
  const r = stick.getBoundingClientRect(); joy.ox = r.left + r.width / 2; joy.oy = r.top + r.height / 2;
  stick.setPointerCapture(e.pointerId); moveJoy(e);
});
stick.addEventListener('pointermove', e => { if (joy.active && e.pointerId === joy.id) moveJoy(e); });
const endJoy = () => { joy.active = false; joy.x = joy.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', endJoy);
stick.addEventListener('pointercancel', endJoy);
function moveJoy(e) {
  let dx = (e.clientX - joy.ox) / 50, dy = (e.clientY - joy.oy) / 50;
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joy.x = dx; joy.y = dy;
  knob.style.transform = `translate(${dx * 35}px, ${dy * 35}px)`;
}
document.getElementById('btn-enter').addEventListener('click', () => (fight ? fight.mash() : race ? race.abandon() : tryEnter()));
document.getElementById('btn-scooter').addEventListener('click', toggleScooter);

// camera orbit by dragging on the canvas
let camYaw = Math.atan2(casaDoor.x - casaDoor.place.x, casaDoor.z - casaDoor.place.z), camDist = 16, drag = null;
player.rotation.y = camYaw + Math.PI;
// one finger orbits, two fingers pinch-zoom; each pointer is tracked so the joystick finger doesn't turn the camera
const touches = new Map();
let pinch = null;
canvas.addEventListener('pointerdown', e => {
  if (fight) { fight.mash(); return; } // tap anywhere to "defend"
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 1) drag = { id: e.pointerId, x: e.clientX, yaw: camYaw };
  else if (touches.size === 2) { drag = null; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: camDist }; }
});
addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()];
    camDist = THREE.MathUtils.clamp(pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 6, 40);
  } else if (drag && drag.id === e.pointerId) camYaw = drag.yaw - (e.clientX - drag.x) * 0.008;
});
const endTouch = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; if (drag && drag.id === e.pointerId) drag = null; };
addEventListener('pointerup', endTouch);
addEventListener('pointercancel', endTouch);
canvas.addEventListener('wheel', e => { camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.02, 6, 40); }, { passive: true });

// ---------- game hooks ----------
let riding = false;
let race = null, fight = null, date = null, dance = null;
const fightEl = document.getElementById('fight');
const fightFill = document.getElementById('fight-fill');
const raceEl = document.getElementById('race');
const raceBig = document.getElementById('race-big');
const raceInfo = document.getElementById('race-info');
let nearDoor = null;

function toggleScooter() {
  const s = R.state;
  if (!riding && !R.hasScooter(s)) { UI.toast('Non hai lo scooter. Vai a piedi, sfigato.'); return; }
  if (!riding) {
    const why = R.cannotRide(s);
    if (why) { UI.toast(why); return; }
  }
  riding = !riding;
  scooter.visible = riding;
  applyLook();
  UI.toast(riding ? `In sella al ${s.scooter.nome}. Brum brum.` : 'Parcheggi lo scooter (sul marciapiede, ovviamente).');
}

function tryEnter() {
  if (!nearDoor || UI.isPanelOpen()) return;
  if (riding) toggleScooter();
  keys.clear();
  UI.openPlace(nearDoor.place);
}

function applyLook() {
  const look = R.lookColors(R.state);
  setOutfit(player, look);
  if (R.state.scooter) setScooterModel(scooter, R.state.scooter);
}

await UI.start({
  onChange: () => {
    applyLook();
    if (riding && !R.hasScooter(R.state)) { riding = false; scooter.visible = false; }
  },
  onBillboard: txt => world.setBillboard(txt),
  onRace: startRace,
  onFight: startFight,
  onDate: startDate,
  onDance: startDance,
});

// the disco: a rhythm game in its own 3D club, music synthesized live
function startDance(info) {
  if (race || fight || date || dance) return;
  if (riding) { riding = false; scooter.visible = false; }
  keys.clear();
  dance = createDance({
    renderer,
    info, look: R.lookColors(R.state), playerSex: R.state.sesso === 'F' ? 'F' : 'M',
    audio: Snd.audioCtx(), muted: Snd.isMuted(),
    onEnd: res => { dance = null; UI.showMessages(R.finishDance(R.state, info, res)); },
  });
}

// the date happens in its own little 3D pizzeria; the city waits (and the clock stops)
function startDate(info) {
  if (race || fight || date) return;
  if (riding) { riding = false; scooter.visible = false; }
  keys.clear();
  const h = [...info.nome].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const F = info.partnerSex === 'F';
  const pal = (arr, k) => arr[(h >>> k) % arr.length];
  const partnerLook = {
    sex: info.partnerSex, shades: false,
    skin: pal([0xf1c27d, 0xe0a96d, 0xc68642, 0xffdbac], 1),
    hair: pal([0x3e2723, 0xe6b422, 0x8d5524, 0x111111, 0xb71c1c], 3),
    hairStyle: F ? pal(['long', 'bun', 'long'], 5) : pal(['ciuffo', 'mullet', 'bald'], 5),
    jacket: pal([0xe91e63, 0x7b1fa2, 0x00897b, 0xff6f00, 0x1e88e5], 7),
    pants: pal([0x212121, 0x1a237e, 0x4e342e, 0x880e4f], 9),
    shoes: pal([0x111111, 0xffffff, 0xc62828], 11),
  };
  date = createDate({
    renderer,
    info, look: R.lookColors(R.state), playerSex: R.state.sesso === 'F' ? 'F' : 'M', partnerLook, startMood: info.startMood,
    onSound: k => {
      if (k === 'tick') Snd.beep(660, 0.06);
      else if (k === 'good') { Snd.beep(880, 0.08); setTimeout(() => Snd.beep(1320, 0.1), 90); }
      else if (k === 'bad') Snd.beep(150, 0.25);
      else if (k === 'kiss') { Snd.beep(1046, 0.12); setTimeout(() => Snd.beep(1318, 0.12), 130); setTimeout(() => Snd.beep(1568, 0.25), 260); }
      else if (k === 'slap') Snd.thud(true);
    },
    onEnd: result => { date = null; UI.showMessages(R.finishDate(R.state, result)); },
  });
}

// street brawl cutscene: the rules already decided you lose, this just shows it
function startFight(info, done) {
  if (race || fight) { done(0); return; }
  if (riding) { riding = false; scooter.visible = false; }
  keys.clear();
  player.position.y = 0;
  const savedDist = camDist;
  camDist = 10;
  fight = createFight({
    scene, colliders: world.colliders, player, camYaw, kind: info.kind,
    onHit: n => Snd.thud(n >= 4),
    onEnd: pct => { fight = null; fightEl.hidden = true; camDist = savedDist; done(pct); },
  });
  // side-on camera, on whichever side has a clear view
  const f = fight.focus(), base = Math.atan2(fight.dir.x, fight.dir.z);
  const clear = yaw => {
    for (let k = 1; k <= 20; k++) {
      const d = (k / 20) * camDist, cx = f.x + Math.sin(yaw) * d, cz = f.z + Math.cos(yaw) * d, cy = 2 + d * 0.6;
      if (world.colliders.some(c => c.h && cy < c.h && cx > c.minX - 0.8 && cx < c.maxX + 0.8 && cz > c.minZ - 0.8 && cz < c.maxZ + 0.8)) return k;
    }
    return 21;
  };
  let best = camYaw, score = -1;
  for (const o of [Math.PI / 2, -Math.PI / 2, Math.PI / 2 + 0.5, -Math.PI / 2 - 0.5, Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5]) {
    const sc = clear(base + o); if (sc > score) { score = sc; best = base + o; }
  }
  camYaw = best;
}
function fightFrame(dt) {
  fight.update(dt);
  if (!fight) return;
  fightEl.hidden = !fight.showMeter;
  fightFill.style.width = fight.defense + '%';
}

function startRace(info) {
  const why = R.cannotRide(R.state);
  if (why) { UI.toast(why, 'bad'); return; }
  riding = true; scooter.visible = true; applyLook();
  keys.clear();
  const sp = R.raceSpeeds(R.state, info.oppSpeed);
  const savedDist = camDist;
  camDist = 9;
  raceEl.hidden = false;
  UI.toast(`Gara clandestina contro il ${info.opp}: due giri della circonvallazione. W accelera, S frena, A/D sterza, Esc abbandona.`);
  world.setTraffic(false); // the ring road is closed for the race (illegally)
  race = createRace({
    scene, colliders: world.colliders, player, scooter,
    me: { vmax: sp.me }, opp: { nome: info.opp, vmax: sp.opp },
    onBeep: n => Snd.beep(n > 0 ? 440 : 880, n > 0 ? 0.15 : 0.45),
    onBump: () => Snd.beep(110, 0.12),
    onFinish: f => Snd.play(f === 'win' ? 303 + Math.floor(Math.random() * 3) : 302),
    onEnd: (result, damage) => {
      const time = race.state.time;
      race = null; raceEl.hidden = true; camDist = savedDist; world.setTraffic(true);
      UI.showMessages(R.finishRace(R.state, result, damage, time));
      if (!R.hasScooter(R.state)) { riding = false; scooter.visible = false; }
    },
  });
  camYaw = race.heading() + Math.PI;
}
applyLook();

// ---------- loop ----------
const clock = new THREE.Clock();
let t = 0;
const tmp = new THREE.Vector3();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h;
  camera.fov = w < h ? 72 : 55; // portrait phones: see more than a slice of the street
  camera.updateProjectionMatrix();
  date?.resize(w, h);
  dance?.resize(w, h);
}
addEventListener('resize', resize);
resize();

// adaptive resolution: if frames are slow for a couple of seconds, render fewer pixels (and back up when there's headroom)
let perfT = 0, perfN = 0;
function adaptResolution(raw) {
  perfT += raw; perfN++;
  if (perfT < 2) return;
  const avg = perfT / perfN; perfT = perfN = 0;
  let r = pixelRatio;
  if (avg > 1 / 40 && r > 0.6) r = Math.max(0.6, r - 0.25);
  else if (avg < 1 / 57 && r < maxRatio) r = Math.min(maxRatio, r + 0.25);
  if (r !== pixelRatio) { pixelRatio = r; renderer.setPixelRatio(r); resize(); }
}

function frame() {
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.05);
  t += dt;
  if (raw < 0.5) adaptResolution(raw); // ignore pauses (background tab)
  if (dance || date) {
    const d = dance || date; d.update(dt);
    if (dance || date) renderer.render(d.scene, d.camera);
    requestAnimationFrame(frame);
    return;
  }

  if (race) raceFrame(dt);
  else if (fight) fightFrame(dt);
  // game clock runs only while walking around (not inside shops or races)
  else if (!UI.isPanelOpen()) {
    const msgs = R.tickClock(R.state, dt);
    if (msgs.length) UI.showMessages(msgs);
  }

  // movement relative to camera
  let ix = 0, iz = 0;
  if (!UI.isPanelOpen() && !race && !fight) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
    ix += joy.x; iz += joy.y;
  }
  const len = Math.hypot(ix, iz);
  const speed = riding ? R.scooterSpeed(R.state) : (keys.has('ShiftLeft') ? 9 : 6);
  if (len > 0.1) {
    ix /= Math.max(1, len); iz /= Math.max(1, len);
    // camera forward on XZ
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = -fz, rz = fx;
    const mx = (rx * ix - fx * iz) * speed * dt;
    const mz = (rz * ix - fz * iz) * speed * dt;
    const p = player.position;
    if (!blocked(p.x + mx, p.z, world.colliders, 0.6)) p.x += mx;
    if (!blocked(p.x, p.z + mz, world.colliders, 0.6)) p.z += mz;
    const target = Math.atan2(mx, mz);
    let dr = target - player.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    player.rotation.y += dr * Math.min(1, dt * 12);
    if (riding) {
      const out = R.rideDistance(R.state, Math.hypot(mx, mz));
      if (out) { UI.toast(out, 'bad'); riding = false; scooter.visible = false; }
    }
  }
  if (race || fight) { /* race.js / fight.js pose the player */ } else if (riding) {
    // the seat sits behind the scooter's centre: push the scooter forward under the rider
    const fy = player.rotation.y;
    scooter.position.set(player.position.x + Math.sin(fy) * 0.6, 0, player.position.z + Math.cos(fy) * 0.6);
    scooter.rotation.y = fy;
    if (len > 0.1) spinWheels(scooter, speed * dt);
    player.position.y = R.lookColors(R.state).buffalo ? -0.25 : 0;
    posePerson(player, t, 0, 'ride');
  } else {
    player.position.y = 0;
    posePerson(player, t, len > 0.1 ? (keys.has('ShiftLeft') ? 1.3 : 1) : 0);
  }

  updateNPCs(npcs, dt, t, world.colliders);
  world.tick(dt, t, player.position, () => Snd.horn());

  // doors
  nearDoor = null;
  for (const d of world.doors) {
    if (Math.hypot(d.x - player.position.x, d.z - player.position.z) < d.radius) { nearDoor = d; break; }
  }
  UI.setPrompt(nearDoor && !UI.isPanelOpen() && !race && !fight ? nearDoor.place : null);

  // day / night from the game clock
  const hour = R.state.ora; // 0..24 float
  const daylight = THREE.MathUtils.clamp(Math.sin(((hour - 6) / 14) * Math.PI), 0, 1);
  const sunAng = ((hour - 6) / 12) * Math.PI;
  sun.position.set(player.position.x + Math.cos(sunAng) * 80, 10 + Math.sin(sunAng) * 90, player.position.z + 30);
  sun.target.position.copy(player.position);
  const sunDir = tmp.set(Math.cos(sunAng), Math.sin(sunAng), 0.35).normalize();
  skyU.sunPosition.value.copy(sunDir);
  sky.position.copy(camera.position);
  updateEnvironment(sunDir.clone(), hour);
  const golden = THREE.MathUtils.clamp(1 - Math.abs(sunDir.y) * 4, 0, 1); // warm light near sunrise/sunset
  sun.color.setRGB(1, 0.92 - golden * 0.3, 0.85 - golden * 0.5);
  sun.intensity = daylight * 3.4;
  hemi.intensity = 0.16 + daylight * 0.12; // a bit of moonlight at night
  hemi.color.setRGB(0.75 + daylight * 0.2, 0.82 + daylight * 0.12, 1);
  scene.environmentIntensity = 0.22 + daylight * 0.5;
  stars.material.opacity = THREE.MathUtils.clamp(1 - daylight * 4, 0, 1);
  stars.position.copy(camera.position);
  // fog takes the colour of the horizon
  const fogC = new THREE.Color(0x0a0f1e).lerp(new THREE.Color(0xc2d4e6), daylight);
  if (golden > 0 && daylight > 0) fogC.lerp(new THREE.Color(0xe8a878), golden * 0.5);
  scene.fog.color.copy(fogC);
  scene.background = null;
  const night = daylight < 0.25;
  if (bloom) bloom.strength = night ? 0.85 : 0.18;
  world.update(t, night);
  scooter.userData.lampMat.emissive.setHex(night && riding ? 0xffffcc : 0);

  // follow camera
  // shorten the boom if a building is in the way
  const focus = fight ? fight.focus() : player.position;
  let dist = camDist;
  for (let k = 1; k <= 40; k++) {
    const f = (k / 40) * camDist;
    const cx = focus.x + Math.sin(camYaw) * f, cz = focus.z + Math.cos(camYaw) * f, cy = 2 + f * 0.4;
    if (world.colliders.some(c => c.h && cy < c.h && cx > c.minX - 0.8 && cx < c.maxX + 0.8 && cz > c.minZ - 0.8 && cz < c.maxZ + 0.8)) { dist = Math.max(3, f - camDist / 40); break; }
  }
  tmp.set(Math.sin(camYaw) * dist, 2 + dist * 0.4, Math.cos(camYaw) * dist).add(focus);
  camera.position.lerp(tmp, Math.min(1, dt * 5));
  camera.lookAt(focus.x, focus.y + 2.6, focus.z);
  if (fight && fight.shake) camera.position.add(tmp.set((Math.random() - 0.5) * fight.shake, (Math.random() - 0.5) * fight.shake, 0));

  if (composer) composer.render(); else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function raceFrame(dt) {
  const k = c => keys.has(c);
  const input = {
    throttle: k('KeyW') || k('ArrowUp') ? 1 : Math.max(0, -joy.y * 1.4),
    brake: k('KeyS') || k('ArrowDown') ? 1 : Math.max(0, joy.y * 1.4 - 0.3),
    steer: ((k('KeyA') || k('ArrowLeft')) ? 1 : 0) - ((k('KeyD') || k('ArrowRight')) ? 1 : 0) - joy.x,
  };
  race.update(dt, input);
  if (!race) return; // finished this frame
  // chase camera
  let d = race.heading() + Math.PI - camYaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  camYaw += d * Math.min(1, dt * 3);
  const st = race.state;
  if (st.finished) raceBig.textContent = st.finished === 'win' ? 'HAI VINTO!' : 'HAI PERSO!';
  else if (st.countdown > 0) raceBig.textContent = st.countdown;
  else raceBig.textContent = st.time < 1 ? 'VIA!' : '';
  raceInfo.textContent = `Giro ${st.lap}/${st.laps} · ${st.position}° · ${st.kmh} km/h · ${st.time.toFixed(1)} s · Esc: abbandona`;
}

// debug handle for testing from the console
window.tabboz = { R, player, world, scene, renderer, startRace, startFight, startDate, getDate: () => date, startDance, getDance: () => dance, quality: () => ({ MOBILE, pixelRatio }), getRace: () => race, getFight: () => fight, cam: (yaw, dist) => { camYaw = yaw; camDist = dist; } };

// on phones, go fullscreen when the game starts (browser chrome eats a lot of a small screen)
if (MOBILE) for (const id of ['start', 'continue']) document.getElementById(id)?.addEventListener('click', () => {
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
});
