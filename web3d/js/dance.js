// Tabboz 3D - disco dancing: a four-lane rhythm game over a 3D dance floor.
// The original had no music, so "Tunz Tunz (Extended Mix)" by DJ Zarro is synthesized live
// on WebAudio; the note chart is timed against the audio clock so it stays in sync.
import * as THREE from '../vendor/three.module.js';
import { makePerson, posePerson, setOutfit, signTexture } from './world.js';
import { bubble } from './fight.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const BPM = 128, BEAT = 60 / BPM;
const LEAD = 4 * BEAT;          // count-in before the first note
const PLAY_BEATS = 64;          // ~30 s of dancing
const PERFECT = 0.06, GOOD = 0.13, MISS = 0.18;
const LANES = ['←', '↓', '↑', '→'];
const LANE_COLORS = ['#ff4fa3', '#36e2ff', '#7dff5a', '#ffe14a'];
const KEYMAP = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const DJ_LINES = ['Mani in altooo!', 'Tutti insieme!', 'Questo pezzo e\' una bomba!', 'Fate casinooo!', 'Tunz tunz tunz!', 'Saluti a tutti gli amici del Bar Sport!'];

// ---------- music ----------
function makeMusic(ac, muted) {
  if (!ac) return null;
  const master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
  const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const kick = t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); env(g, t, 0.002, 1, 0.22); o.connect(g).connect(master); o.start(t); o.stop(t + 0.3); };
  const hat = (t, open) => { const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ac.createGain(); env(g, t, 0.001, open ? 0.25 : 0.15, open ? 0.12 : 0.04); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.2); };
  const clap = t => { const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; const g = ac.createGain(); env(g, t, 0.002, 0.35, 0.09); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.2); };
  const note = (t, freq, type, dur, vol, cutoff) => { const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff; env(g, t, 0.005, vol, dur); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05); };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const ROOTS = [45, 41, 48, 43]; // A F C G: the four chords every 1998 dance hit was legally required to use
  const CHORD = { 45: [57, 60, 64], 41: [53, 57, 60], 48: [60, 64, 67], 43: [55, 59, 62] };
  // schedule one sixteenth step
  return {
    master,
    step(i, t, total) {
      const beat = Math.floor(i / 4), sub = i % 4, bar = Math.floor(beat / 4);
      const root = ROOTS[Math.floor(bar / 2) % 4];
      const intro = beat < 4, outro = beat >= total - 1;
      if (sub === 0) kick(t);
      if (intro) { if (sub === 0) note(t, hz(81), 'square', 0.05, 0.12, 4000); return; } // count-in blips
      if (sub === 2) hat(t, true); else if (sub === 1 || sub === 3) hat(t, false);
      if (sub === 0 && beat % 2 === 1) clap(t);
      if (!outro && (sub === 2 || sub === 3)) note(t, hz(root), 'sawtooth', 0.14, 0.35, 700);
      if (!outro && sub === 2 && beat % 2 === 0) for (const n of CHORD[root]) note(t, hz(n + 12), 'square', 0.12, 0.06, 2600);
      if (!outro && beat >= 36 && sub === 0 && beat % 4 === 0) note(t, hz(CHORD[root][2] + 24), 'triangle', 0.4, 0.12, 6000);
    },
  };
}

// ---------- chart ----------
function makeChart(seed) {
  let r = seed >>> 0;
  const rnd = n => { r = (r * 1664525 + 1013904223) >>> 0; return r % n; };
  const notes = [];
  let last = -1;
  const lane = () => { let l = rnd(4); if (l === last && rnd(3)) l = (l + 1 + rnd(3)) % 4; last = l; return l; };
  for (let b = 0; b < PLAY_BEATS - 2; b++) {
    const sec = Math.floor(b / 16); // the song gets harder every 16 beats
    const t = LEAD + b * BEAT;
    if (sec === 0 && b % 2 === 1 && rnd(2)) continue;
    notes.push({ t, lane: lane() });
    if (sec >= 2 && rnd(4) === 0) { let l2 = (last + 2) % 4; notes.push({ t, lane: l2 }); } // jump: two at once
    if (sec >= 1 && rnd(sec >= 3 ? 2 : 4) === 0) notes.push({ t: t + BEAT / 2, lane: lane() });
  }
  return notes.map(n => ({ ...n, hit: null }));
}

// ---------- the club ----------
function buildClub(scene) {
  scene.background = new THREE.Color(0x07020f);
  scene.fog = new THREE.Fog(0x07020f, 14, 34);
  scene.add(new THREE.HemisphereLight(0x8060ff, 0x200030, 0.5));
  const tiles = [];
  const N = 7, S = 1.6;
  const tileGeo = new THREE.BoxGeometry(S * 0.96, 0.1, S * 0.96);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x220033 });
    const t = new THREE.Mesh(tileGeo, m); t.position.set((i - (N - 1) / 2) * S, 0.05, (j - (N - 1) / 2) * S - 2);
    scene.add(t); tiles.push({ m, i, j });
  }
  const dark = new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x140a20 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), dark); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x1d0b33 })); back.position.set(0, 7, -10); scene.add(back);
  // DJ booth with neon sign and speaker stacks
  const booth = new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, 1.4), new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x222222 })); booth.position.set(0, 1.6, -8.4); scene.add(booth);
  const boothFront = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.4), new THREE.MeshBasicMaterial({ map: signTexture('DJ ZARRO', '#ff00aa', '#fff', 256, 64) })); boothFront.position.set(0, 1.6, -7.69); scene.add(boothFront);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(7, 0.8, 3), new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x111111 })); riser.position.set(0, 0.4, -8.6); scene.add(riser);
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5), new THREE.MeshBasicMaterial({ map: signTexture('TUNZ TUNZ (EXTENDED MIX)', '#000', '#36e2ff', 512, 80), transparent: true }));
  neon.position.set(0, 7.5, -9.9); scene.add(neon);
  const spk = new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x0b0b0b });
  const cone = new THREE.MeshStandardMaterial({ roughness: 0.5,  color: 0x333333 });
  const woofers = [];
  for (const sx of [-6, 6]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 1.6), spk); st.position.set(sx, 2.5, -8.5); scene.add(st);
    for (const y of [1.3, 3.5]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.1, 16), cone); w.rotation.x = Math.PI / 2; w.position.set(sx, y, -7.65); scene.add(w); woofers.push(w); }
  }
  // mirror ball
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 2), new THREE.MeshPhongMaterial({ color: 0xcccccc, specular: 0xffffff, shininess: 100, flatShading: true }));
  ball.position.set(0, 8.5, -2); scene.add(ball);
  const ballLight = new THREE.PointLight(0xffffff, 8, 12); ballLight.position.set(0, 6.5, 2); scene.add(ballLight);
  // coloured spots and laser fans
  const spots = [];
  for (const [x, c] of [[-7, 0xff00aa], [7, 0x00e5ff], [0, 0x7dff5a]]) {
    const sp = new THREE.SpotLight(c, 60, 30, 0.35, 0.5, 1.2); sp.position.set(x, 10, 2); scene.add(sp, sp.target); spots.push(sp);
  }
  const lasers = new THREE.Group(); lasers.position.set(0, 7.8, -9.5); scene.add(lasers);
  const laserMat = new THREE.MeshBasicMaterial({ color: 0x00ff66, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 26), laserMat); l.geometry.translate(0, 0, 13); l.rotation.y = (i - 3) * 0.16; l.rotation.x = 0.3; lasers.add(l); }
  return { tiles, ball, spots, lasers, laserMat, woofers, ballLight };
}

// opts: { info: {nome}, look, playerSex, onEnd({ grade, accuracy, maxCombo, perfect, good, miss, abandoned }) }
export function createDance(opts) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 100);
  const club = buildClub(scene);
  if (opts.renderer) { const pm = new THREE.PMREMGenerator(opts.renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.12; pm.dispose(); }

  const me = makePerson({ sex: opts.playerSex || 'M', shades: true }); setOutfit(me, opts.look);
  me.position.set(0, 0.1, 1.2); scene.add(me);
  // a follow spot so you can find yourself in the crowd
  const follow = new THREE.SpotLight(0xffffff, 90, 20, 0.22, 0.4, 1); follow.position.set(0, 11, 4); follow.target = me; scene.add(follow);
  const ring = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.12, 1.2); scene.add(ring);
  const dj = makePerson({ jacket: 0x111111, hair: 0xffeb3b, hairStyle: 'ciuffo', shades: true });
  dj.position.set(0, 0.8, -9.2); scene.add(dj);
  const crowd = [];
  const COLS = [0xe91e63, 0x00bcd4, 0xffeb3b, 0x8bc34a, 0xff5722, 0x9c27b0, 0xffffff, 0x3f51b5];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3, r = 3.4 + Math.random() * 2.6;
    const p = makePerson({ sex: Math.random() < 0.5 ? 'F' : 'M', jacket: COLS[i % COLS.length], pants: COLS[(i + 3) % COLS.length], hair: [0x111111, 0xe6b422, 0x5d4037, 0xb71c1c][i % 4], hairStyle: ['ciuffo', 'long', 'bun', 'mullet', 'bald'][i % 5], shades: Math.random() < 0.4, scale: 0.9 + Math.random() * 0.2 });
    p.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r - 2.5);
    if (p.position.z > 0.5) p.position.z -= 4; // keep the space in front of the camera clear
    p.rotation.y = Math.atan2(-p.position.x, 1.2 - p.position.z);
    p.userData.phase = Math.random() * Math.PI * 2;
    scene.add(p); crowd.push(p);
  }

  // ---------- audio and timing ----------
  const ac = opts.audio || null;
  const music = makeMusic(ac, opts.muted);
  const t0 = ac ? ac.currentTime + 0.3 : performance.now() / 1000 + 0.3;
  const now = () => (ac ? ac.currentTime : performance.now() / 1000) - t0;
  const totalBeats = 4 + PLAY_BEATS;
  let nextStep = 0;
  const chart = makeChart(Math.random() * 1e9);
  const songEnd = LEAD + (PLAY_BEATS - 1) * BEAT;

  // ---------- overlay ----------
  const root = $('dance'), cv = $('dance-lanes'), g = cv.getContext('2d');
  const judgeEl = $('dance-judge'), scoreEl = $('dance-score');
  root.hidden = false; document.body.classList.add('dancing');
  let W = 0, H = 0, laneW = 0, hitY = 0, dpr = 1;
  function layout() {
    dpr = Math.min(devicePixelRatio, 2);
    W = Math.min(360, innerWidth * 0.92); H = innerHeight;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = W * dpr; cv.height = H * dpr;
    laneW = W / 4; hitY = H - (matchMedia('(pointer: coarse)').matches ? 150 : 110);
  }
  layout();
  const SPEED = () => H * 0.85; // px per second: a note is visible for ~1 s

  let score = 0, combo = 0, maxCombo = 0, perfect = 0, good = 0, miss = 0, fig = 50;
  let judge = null, judgeT = 0, ended = false, t = 0;
  const flashes = [0, 0, 0, 0];
  const moves = [0, 0, 0, 0]; // time left on each dance move
  const sprites = [];
  let nextShout = LEAD + 8 * BEAT;

  function showJudge(text, cls) {
    judgeEl.textContent = text; judgeEl.className = cls;
    judgeEl.style.animation = 'none'; void judgeEl.offsetWidth; judgeEl.style.animation = '';
  }
  function hit(lane) {
    if (ended) return;
    flashes[lane] = 0.12;
    const tn = now();
    let best = null, bd = 1;
    for (const n of chart) {
      if (n.hit !== null || n.lane !== lane) continue;
      const d = Math.abs(n.t - tn);
      if (d < bd) { bd = d; best = n; }
      if (n.t - tn > MISS) break;
    }
    if (!best || bd > GOOD) return; // a stray step: nobody noticed (nobody was looking)
    moves[lane] = 0.32;
    if (bd <= PERFECT) { best.hit = 'p'; perfect++; combo++; score += Math.round(100 * (1 + combo / 40)); fig = Math.min(100, fig + 3); showJudge('TUNZ!', 'p'); }
    else { best.hit = 'g'; good++; combo++; score += 50; fig = Math.min(100, fig + 1); showJudge('Tunz.', 'g'); }
    maxCombo = Math.max(maxCombo, combo);
  }

  const api = {
    scene, camera,
    _debug: { chart, now, hit },
    key(code) { if (code === 'Escape') { api.finish(true); return; } const l = KEYMAP[code]; if (l !== undefined) hit(l); },
    resize(w, h) { camera.aspect = w / h; camera.fov = w < h ? 72 : 55; camera.updateProjectionMatrix(); layout(); },
    update(dt) {
      if (ended) return;
      t += dt;
      const tn = now();
      // schedule music ahead (sixteenth steps)
      if (music) while (nextStep / 4 * BEAT < tn + 0.25 && nextStep < totalBeats * 4) { music.step(nextStep, t0 + nextStep / 4 * BEAT, totalBeats); nextStep++; }
      // misses
      for (const n of chart) {
        if (n.hit === null && tn - n.t > MISS) {
          n.hit = 'm'; miss++; combo = 0; fig = Math.max(0, fig - 4);
          showJudge(['Imbarazzante.', 'Ma che fai?', 'Fuori tempo.'][miss % 3], 'm');
        }
      }
      const beatPos = Math.max(0, tn / BEAT);
      const beatFrac = beatPos % 1, pulse = Math.pow(1 - beatFrac, 3);
      const bar = Math.floor(beatPos);

      // ---- club lights on the beat ----
      const pal = [0xff00aa, 0x00e5ff, 0x7dff5a, 0xffe14a, 0x8a2be2];
      club.tiles.forEach(({ m, i, j }) => {
        const on = ((i + j + bar) % 3 === 0) || ((i * j + bar) % 5 === 0);
        m.color.setHex(on ? pal[(i + j * 2 + bar) % pal.length] : 0x1a0026).multiplyScalar(on ? 0.4 + 0.6 * pulse : 1);
      });
      club.ball.rotation.y += dt * 0.8;
      club.spots.forEach((sp, k) => { sp.target.position.set(Math.sin(t * 0.9 + k * 2) * 6, 0, Math.cos(t * 0.7 + k) * 4 - 1); sp.intensity = 40 + 40 * pulse; });
      club.lasers.rotation.z = Math.sin(t * 0.6) * 0.5; club.lasers.rotation.y = Math.sin(t * 0.37) * 0.6;
      club.laserMat.color.setHex(bar % 8 < 4 ? 0x00ff66 : 0xff2266); club.laserMat.opacity = 0.25 + 0.4 * pulse;
      club.woofers.forEach(w => { w.scale.setScalar(1 + 0.12 * pulse); });

      // ---- dancers ----
      for (const p of crowd) {
        posePerson(p, t, 0, 'idle');
        const u = p.userData, ph = p.userData.phase;
        u.body.position.y = Math.abs(Math.sin(beatPos * Math.PI)) * 0.18;
        if (fig > 60 || (bar + Math.floor(ph * 3)) % 8 < 2) { u.arms.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (2.4 + Math.sin(beatPos * Math.PI + ph) * 0.3); }); }
        else { u.arms.forEach((a, k) => { a.rotation.z = (k ? -0.08 : 0.08); a.rotation.x = -0.6 + Math.sin(beatPos * Math.PI * 2 + ph) * 0.4; }); }
        u.head.rotation.x = Math.sin(beatPos * Math.PI * 2) * 0.15;
      }
      posePerson(dj, t, 0, 'idle');
      dj.userData.arms[0].rotation.x = -1.2; dj.userData.elbows[0].rotation.x = -1.2;
      dj.userData.arms[1].rotation.z = beatPos % 4 < 2 ? 2.6 : 0.08;
      dj.userData.head.rotation.x = Math.sin(beatPos * Math.PI * 2) * 0.25;

      // the player: moves from the arrows, plain bobbing otherwise
      posePerson(me, t, 0, 'idle');
      const u = me.userData;
      u.body.position.y = 0.1 + Math.abs(Math.sin(beatPos * Math.PI)) * 0.12;
      u.arms.forEach(a => { a.rotation.z = a === u.arms[0] ? 0.08 : -0.08; a.rotation.x = 0; });
      u.hips.position.y = 1.0; u.chest.rotation.set(0, 0, 0); u.head.rotation.set(0, 0, 0);
      for (let k = 0; k < 4; k++) moves[k] = Math.max(0, moves[k] - dt);
      if (moves[0]) { u.arms[0].rotation.z = -1.6; u.chest.rotation.z = 0.15; u.head.rotation.y = -0.4; }
      if (moves[3]) { u.arms[1].rotation.z = 1.6; u.chest.rotation.z = -0.15; u.head.rotation.y = 0.4; }
      if (moves[2]) { u.arms[0].rotation.z = -2.9; u.arms[1].rotation.z = 2.9; }
      if (moves[1]) { u.hips.position.y = 0.75; u.legs.forEach((l, k) => { l.rotation.z = k ? -0.35 : 0.35; }); u.knees.forEach(k => { k.rotation.x = 0.4; }); u.chest.rotation.x = 0.2; }
      else u.legs.forEach(l => { l.rotation.z = 0; });
      me.rotation.y = Math.sin(t * 0.5) * 0.15;

      // DJ shouts
      if (tn > nextShout && tn < songEnd - 2) {
        nextShout += 12 * BEAT;
        const b = bubble(DJ_LINES[Math.floor(Math.random() * DJ_LINES.length)]);
        b.position.set(0, 5.6, -9); b.scale.multiplyScalar(1.6); scene.add(b); sprites.push({ s: b, life: 2.2, t: 0 });
      }
      for (let i = sprites.length - 1; i >= 0; i--) { const sp = sprites[i]; sp.t += dt; sp.s.material.opacity = sp.t > sp.life - 0.3 ? Math.max(0, (sp.life - sp.t) / 0.3) : 1; if (sp.t > sp.life) { scene.remove(sp.s); sprites.splice(i, 1); } }

      // camera bobs with the bass
      const wide = innerWidth >= 900;
      camera.position.set(Math.sin(t * 0.25) * 2.2 + (wide ? 3 : 0), 4.2 + pulse * 0.08, 9.5);
      camera.lookAt(wide ? 3 : 0, 2.6, -1.5);

      // ---- lanes overlay ----
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.3, 'rgba(0,0,0,.35)'); grd.addColorStop(1, 'rgba(0,0,0,.55)');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (let k = 0; k < 4; k++) {
        flashes[k] = Math.max(0, flashes[k] - dt);
        g.fillStyle = flashes[k] ? hexA(LANE_COLORS[k], 0.25) : 'rgba(255,255,255,.04)';
        g.fillRect(k * laneW + 2, 0, laneW - 4, H);
        arrow(g, k, k * laneW + laneW / 2, hitY, laneW * 0.36, null, 0.5 + pulse * 0.3 + (flashes[k] ? 0.5 : 0));
      }
      const sp = SPEED();
      for (const n of chart) {
        if (n.hit === 'p' || n.hit === 'g') continue;
        const y = hitY - (n.t - tn) * sp;
        if (y < -60) break;
        if (y > H + 60) continue;
        arrow(g, n.lane, n.lane * laneW + laneW / 2, y, laneW * 0.34, LANE_COLORS[n.lane], n.hit === 'm' ? 0.25 : 1);
      }
      // count-in
      if (tn < LEAD) { g.fillStyle = '#fff'; g.font = '900 64px Impact, sans-serif'; g.textAlign = 'center'; g.fillText(tn < 0 ? '' : String(Math.max(1, 4 - Math.floor(tn / BEAT))), W / 2, H * 0.4); }
      scoreEl.innerHTML = `<b>${score}</b> punti · combo ${combo}<br><span class="fig"><i style="width:${fig}%"></i></span> figometro`;

      if (tn > songEnd + 1.2) api.finish(false);
    },
    tap(x) { const r = cv.getBoundingClientRect(); const l = Math.floor((x - r.left) / laneW); if (l >= 0 && l < 4) hit(l); },
    finish(abandoned) {
      if (ended) return;
      ended = true;
      if (music) { music.master.gain.setTargetAtTime(0, ac.currentTime, 0.1); setTimeout(() => music.master.disconnect(), 600); }
      root.hidden = true; document.body.classList.remove('dancing');
      const total = chart.length;
      const acc = total ? (perfect + good * 0.5) / total : 0;
      const grade = abandoned ? 'F' : acc >= 0.9 ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.55 ? 'B' : acc >= 0.35 ? 'C' : 'F';
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      opts.onEnd({ grade, accuracy: Math.round(acc * 100), maxCombo, perfect, good, miss: total - perfect - good, score, abandoned: !!abandoned });
    },
  };
  cv.onpointerdown = e => { e.preventDefault(); api.tap(e.clientX); };
  api.resize(innerWidth, innerHeight);
  return api;
}

function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
// a chunky arrow pointing in the lane's direction; fill=null draws the hollow receptor
function arrow(g, lane, x, y, r, fill, alpha) {
  const rot = [-Math.PI / 2, Math.PI, 0, Math.PI / 2][lane]; // ← ↓ ↑ →, drawn from an "up" arrow
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = alpha;
  g.beginPath();
  g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(r * 0.45, 0); g.lineTo(r * 0.45, r); g.lineTo(-r * 0.45, r); g.lineTo(-r * 0.45, 0); g.lineTo(-r, 0); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); }
  else { g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
  g.restore();
}
