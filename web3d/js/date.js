// Tabboz 3D - the date: a pizzeria mini-game for the tipa (or tipo).
// Five questions against the clock, maybe an interruption, then the bill.
// Her mood (0..10 hearts) decides between a kiss, a peck, polite boredom and a slap.
import * as THREE from '../vendor/three.module.js';
import { makePerson, posePerson, setOutfit, signTexture } from './world.js';
import { bubble, burst } from './fight.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const ANSWER_TIME = 8;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const lam = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
function box(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; }
function cyl(rt, rb, h, m, x, y, z, parent, seg = 16) { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); parent.add(c); return c; }

function heartSprite(scale = 0.45) {
  const t = canvasTex(64, 64, (g) => {
    g.fillStyle = '#e91e63'; g.strokeStyle = '#880e4f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(32, 56);
    g.bezierCurveTo(4, 36, 4, 10, 20, 10); g.bezierCurveTo(28, 10, 32, 18, 32, 22);
    g.bezierCurveTo(32, 18, 36, 10, 44, 10); g.bezierCurveTo(60, 10, 60, 36, 32, 56);
    g.fill(); g.stroke();
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(scale, scale, 1); s.renderOrder = 10;
  return s;
}

function buildPizzeria(scene) {
  scene.background = new THREE.Color(0x1e0f0a);
  scene.add(new THREE.HemisphereLight(0xffe0b2, 0x3e2723, 0.55));
  const key = new THREE.DirectionalLight(0xffcc80, 0.9); key.position.set(3, 8, 6); scene.add(key);
  const candle = new THREE.PointLight(0xffa040, 6, 8, 1.6); candle.position.set(0, 2.1, 0); scene.add(candle);

  // checkered floor and warm walls
  const floorTex = canvasTex(256, 256, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#eee' : '#222'; g.fillRect(i * 32, j * 32, 32, 32); } });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(5, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), lam(0xffffff, { map: floorTex })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const wallM = lam(0xc77d4a);
  box(24, 9, 0.2, wallM, 0, 4.5, -5, scene);
  box(0.2, 9, 24, wallM, -9, 4.5, 2, scene);
  box(24, 1.4, 0.25, lam(0x5d4037), 0, 0.7, -4.85, scene); // wood skirting
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshBasicMaterial({ map: signTexture('PIZZERIA BELLA NAPOLI', '#1b5e20', '#fff', 512, 96) }));
  sign.position.set(0.5, 6.2, -4.88); scene.add(sign);
  // the wood oven, glowing
  const oven = new THREE.Group(); oven.position.set(-5.5, 0, -3.6); scene.add(oven);
  box(3, 3.2, 2, lam(0xb0442a), 0, 1.6, 0, oven);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xb0442a)); dome.position.y = 3.2; oven.add(dome);
  const fire = box(1.2, 0.8, 0.1, new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 0, 1.8, 1.01, oven);
  const ovenLight = new THREE.PointLight(0xff6d00, 4, 7, 1.5); ovenLight.position.set(-5.5, 1.8, -2); scene.add(ovenLight);
  // a framed postcard of the Gulf, a plant, a fake fiasco of wine on a shelf
  box(1.6, 1.1, 0.06, lam(0x3e2723), 4, 4, -4.88, scene);
  box(1.4, 0.9, 0.02, new THREE.MeshBasicMaterial({ map: canvasTex(128, 80, (g) => { g.fillStyle = '#4fc3f7'; g.fillRect(0, 0, 128, 50); g.fillStyle = '#1565c0'; g.fillRect(0, 50, 128, 30); g.fillStyle = '#5d4037'; g.beginPath(); g.moveTo(40, 50); g.lineTo(70, 18); g.lineTo(100, 50); g.fill(); g.fillStyle = '#ccc'; g.fillRect(66, 10, 8, 8); }) }), 4, 4, -4.84, scene);
  cyl(0.35, 0.28, 0.6, lam(0x8d6e63), 6.5, 0.3, -3.8, scene);
  const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), lam(0x2e7d32, { flatShading: true })); plant.position.set(6.5, 1.2, -3.8); scene.add(plant);

  // the table: checkered cloth, pizzas, glasses, candle
  const table = new THREE.Group(); scene.add(table);
  const cloth = canvasTex(128, 128, (g) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#d32f2f'; g.fillRect(i * 16, j * 16, 16, 16); } });
  cyl(1.15, 1.15, 0.08, lam(0xffffff, { map: cloth }), 0, 1.6, 0, table, 24);
  cyl(1.17, 1.17, 0.35, lam(0xd32f2f), 0, 1.42, 0, table, 24).material.side = THREE.DoubleSide;
  cyl(0.08, 0.08, 1.4, lam(0x3e2723), 0, 0.7, 0, table);
  cyl(0.5, 0.5, 0.05, lam(0x3e2723), 0, 0.03, 0, table);
  const pizzaTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#e0a050'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.fillStyle = '#c62828'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.fillStyle = '#fff8e1'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(30 + Math.random() * 68, 30 + Math.random() * 68, 8, 0, 7); g.fill(); }
    g.fillStyle = '#2e7d32'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(40 + Math.random() * 48, 40 + Math.random() * 48, 6, 3, Math.random() * 3, 0, 7); g.fill(); }
  });
  const pizzaM = [lam(0xe0a050), new THREE.MeshStandardMaterial({ map: pizzaTex, roughness: 0.6 }), lam(0xe0a050)];
  for (const sx of [-0.55, 0.55]) {
    cyl(0.42, 0.42, 0.02, lam(0xffffff), sx, 1.65, 0, table, 20);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 20), pizzaM); p.position.set(sx, 1.67, 0); table.add(p);
    const glass = cyl(0.08, 0.06, 0.28, new THREE.MeshStandardMaterial({ roughness: 0.6,  color: 0xbbdefb, transparent: true, opacity: 0.5 }), sx * 0.9, 1.78, 0.6, table, 10);
    cyl(0.07, 0.055, 0.15, lam(0x6d0f1a), sx * 0.9, 1.73, 0.6, table, 10); glass.renderOrder = 2;
  }
  cyl(0.05, 0.05, 0.3, lam(0xfff8e1), 0, 1.79, -0.4, table, 8);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcc33 })); flame.scale.y = 1.8; flame.position.set(0, 2.0, -0.4); table.add(flame);
  candle.position.set(0, 2.1, -0.4);
  // chairs
  for (const sx of [-1.65, 1.65]) {
    const ch = new THREE.Group(); ch.position.set(sx, 0, 0); ch.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(ch);
    const wood = lam(0x6d4c41);
    box(0.9, 0.1, 0.9, wood, 0, 1.08, 0, ch);
    for (const [lx, lz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) box(0.08, 1.05, 0.08, wood, lx, 0.53, lz, ch);
    box(0.9, 1.3, 0.08, wood, 0, 1.75, -0.42, ch);
  }
  return { candle, flame, fire, ovenLight };
}

// opts: { renderer, info (from rules.dateSetup), look (player colours), partnerLook, onSound(kind), onEnd({mood, bill}) }
export function createDate(opts) {
  const { info } = opts;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
  const fx = buildPizzeria(scene);
  if (opts.renderer) { const pm = new THREE.PMREMGenerator(opts.renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35; pm.dispose(); }

  // the two of you, plus a bored waiter
  const me = makePerson({ sex: opts.playerSex || 'M', shades: true }); setOutfit(me, opts.look);
  me.position.set(-1.55, 0, 0); me.rotation.y = Math.PI / 2; scene.add(me);
  const her = makePerson(opts.partnerLook);
  her.position.set(1.55, 0, 0); her.rotation.y = -Math.PI / 2; scene.add(her);
  const waiter = makePerson({ jacket: 0xfafafa, pants: 0x111111, shoes: 0x111111, hair: 0x212121, hairStyle: 'bald', shades: false, scale: 1.05 });
  waiter.position.set(-3.2, 0, -2.6); waiter.rotation.y = 0.5; scene.add(waiter);
  for (const p of [me, her]) { posePerson(p, 0, 0, 'sit'); p.userData.body.position.y = 0.12; }

  // steps: questions, the interruption somewhere in the middle, then the bill
  const steps = info.questions.map(q => ({ ...q, kind: 'q' }));
  if (info.interruption) steps.splice(2 + Math.floor(Math.random() * 2), 0, { ...info.interruption, kind: 'x' });
  steps.push({ ...info.bill, kind: 'bill' });

  let mood = opts.startMood ?? 5, bill = 0, step = -1, phase = 'intro', phaseT = 0, timer = 0, t = 0, ended = false;
  let reaction = null; // { kind: 'good'|'bad'|'meh', t }
  let ending = null; // 'kiss' | 'peck' | 'meh' | 'slap'
  let shake = 0;
  const sprites = [];
  const addSprite = (s, pos, life, rise = 0) => { s.position.copy(pos); scene.add(s); sprites.push({ s, life, t: 0, rise, base: s.scale.clone() }); return s; };
  const herHead = () => her.position.clone().add(new THREE.Vector3(0, 4.1, 0));
  const meHead = () => me.position.clone().add(new THREE.Vector3(0, 4.1, 0));

  // ---------- overlay ----------
  const el = $('datebox'), qEl = $('date-q'), ansEl = $('date-answers'), timerEl = $('date-timer').firstElementChild;
  $('date-title').textContent = `Appuntamento con ${info.nome}`;
  el.hidden = false; document.body.classList.add('dating');
  const hearts = () => { $('date-hearts').textContent = '♥'.repeat(mood) + '♡'.repeat(10 - mood); };
  hearts();
  function show(stepObj) {
    const who = stepObj.kind === 'q' ? info.nome : stepObj.kind === 'x' ? stepObj.who : 'Il cameriere';
    qEl.innerHTML = `<b>${who}:</b> ${stepObj.kind === 'q' ? '"' + stepObj.q + '"' : stepObj.q}`;
    ansEl.innerHTML = '';
    stepObj.a.forEach((a, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<kbd>${i + 1}</kbd> ${a[0]}`;
      b.onclick = () => api.choose(i);
      ansEl.appendChild(b);
    });
    if (stepObj.kind === 'q') qSprite = addSprite(bubble(stepObj.q.length > 34 ? stepObj.q.slice(0, 32) + '...' : stepObj.q), herHead(), 3.5);
    if (stepObj.kind === 'bill') waiterWalk = 0;
  }
  function clearUI() { ansEl.innerHTML = ''; }
  let waiterWalk = -1, waiterBack = -1, qSprite = null;

  function next() {
    step++;
    if (step >= steps.length) { finale(); return; }
    phase = 'ask'; phaseT = 0; timer = ANSWER_TIME;
    show(steps[step]);
  }
  function react(delta, text) {
    if (qSprite) { const q = sprites.find(x => x.s === qSprite); if (q) q.life = Math.min(q.life, q.t + 0.3); qSprite = null; }
    mood = Math.max(0, Math.min(10, mood + delta)); hearts();
    reaction = { kind: delta > 0 ? 'good' : delta < 0 ? 'bad' : 'meh', t: 0 };
    if (text) addSprite(bubble(text.length > 30 ? text.slice(0, 28) + '...' : text), meHead(), 1.8);
    const herLine = delta >= 2 ? '♥ Che dolce!' : delta > 0 ? 'Carino.' : delta === 0 ? 'Mah.' : delta <= -3 ? 'Ma sei scemo?!' : 'Uff.';
    setTimeout(() => { if (!ended) addSprite(bubble(herLine), herHead(), 1.4); }, 650);
    if (delta > 0) for (let i = 0; i < Math.min(4, delta * 2); i++) addSprite(heartSprite(0.35 + Math.random() * 0.2), herHead().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.8, (Math.random() - 0.5) * 0.8)), 1.6, 1.2);
    opts.onSound?.(delta > 0 ? 'good' : delta < 0 ? 'bad' : 'meh');
    phase = 'react'; phaseT = 0; clearUI();
  }
  function finale() {
    ending = mood >= 9 ? 'kiss' : mood >= 6 ? 'peck' : mood >= 3 ? 'meh' : 'slap';
    phase = 'end'; phaseT = 0;
    const line = { kiss: 'Vieni qui...', peck: 'Bella serata, dai.', meh: "E' stata... carina.", slap: 'Sei un cretino!' }[ending];
    qEl.innerHTML = `<b>${info.nome}:</b> "${line}"`; clearUI();
    addSprite(bubble(line), herHead(), 2.2);
    $('date-timer').hidden = true;
  }

  const api = {
    scene, camera,
    get mood() { return mood; },
    get current() { return steps[step]; },
    choose(i) {
      if (phase !== 'ask') return;
      const s = steps[step], a = s.a[i];
      if (!a) return;
      if (s.kind === 'bill') bill = i;
      a[2]?.();
      react(a[1], s.kind === 'q' || s.kind === 'bill' ? a[0] : null);
    },
    key(code) { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code]; if (n !== undefined) api.choose(n); },
    resize(w, h) { camera.aspect = w / h; camera.fov = w < h ? 70 : 50; camera.updateProjectionMatrix(); },
    update(dt) {
      if (ended) return;
      t += dt; phaseT += dt;
      shake = Math.max(0, shake - dt * 1.5);
      // candle and oven flicker
      const fl = 0.85 + Math.sin(t * 17) * 0.08 + Math.sin(t * 7.3) * 0.07;
      fx.candle.intensity = 6 * fl; fx.flame.scale.set(1, 1.8 * fl, 1); fx.ovenLight.intensity = 4 * (0.9 + Math.sin(t * 5) * 0.1);

      if (phase === 'intro' && phaseT > 1.2) next();
      if (phase === 'ask' && steps[step].kind !== 'bill') {
        const before = Math.ceil(timer);
        timer -= dt;
        if (Math.ceil(timer) !== before && timer < 3 && timer > 0) opts.onSound?.('tick');
        if (timer <= 0) { addSprite(bubble('...'), meHead(), 1.4); react(-1, null); qEl.innerHTML = '<i>Silenzio imbarazzante.</i>'; }
      }
      $('date-timer').hidden = phase !== 'ask' || steps[step]?.kind === 'bill';
      timerEl.style.width = (Math.max(0, timer) / ANSWER_TIME * 100) + '%';
      if (phase === 'react' && phaseT > 2.0) next();

      // ---- poses ----
      for (const p of [me, her]) { posePerson(p, t, 0, 'sit'); p.userData.head.rotation.set(0, 0, 0); p.userData.chest.rotation.y = 0; }
      const hu = her.userData, mu = me.userData;
      // idle: she eats, you fidget
      hu.arms[1].rotation.x = -0.9 + Math.sin(t * 2) * 0.1; hu.elbows[1].rotation.x = -1.4;
      mu.head.rotation.y = Math.sin(t * 0.7) * 0.15;
      if (reaction) {
        reaction.t += dt;
        const k = Math.max(0, 1 - Math.abs(reaction.t - 0.8) / 0.8);
        if (reaction.kind === 'good') { hu.head.rotation.z = 0.3 * k; her.userData.body.position.y = 0.12 + Math.abs(Math.sin(reaction.t * 10)) * 0.08 * k; }
        else if (reaction.kind === 'bad') { hu.arms.forEach(a => { a.rotation.x = -1.3 * Math.min(1, reaction.t * 4); }); hu.elbows.forEach(e => { e.rotation.x = -2.0 * Math.min(1, reaction.t * 4); }); hu.head.rotation.y = 0.7 * k; }
        else { hu.head.rotation.z = Math.sin(reaction.t * 6) * 0.15 * k; }
        if (reaction.t > 1.8) reaction = null;
      }
      // the waiter brings the bill
      if (waiterWalk >= 0) {
        waiterWalk = Math.min(1, waiterWalk + dt * 0.8);
        waiter.position.set(-3.2 + waiterWalk * 2.8, 0, -2.6 + waiterWalk * 1.4); waiter.rotation.y = waiterWalk < 1 ? 1.1 : 0.2;
        posePerson(waiter, t, waiterWalk < 1 ? 1 : 0);
        if (waiterWalk >= 1 && phase !== 'end') { waiter.userData.arms[0].rotation.x = -1.2; }
        if (phase === 'end') { waiterWalk = -1; waiterBack = 0; }
      } else if (waiterBack >= 0 && waiterBack < 1) { // job done, back to the oven
        waiterBack = Math.min(1, waiterBack + dt * 0.8);
        waiter.position.set(-0.4 - waiterBack * 2.8, 0, -1.2 - waiterBack * 1.4); waiter.rotation.y = -2.0;
        posePerson(waiter, t, 1);
      } else posePerson(waiter, t, 0);

      // ---- finale ----
      if (phase === 'end') {
        const e = phaseT;
        if (ending === 'kiss') {
          const k = Math.min(1, Math.max(0, (e - 1.0) / 1.0));
          hu.chest.rotation.x = 0.85 * k; mu.chest.rotation.x = 0.85 * k;
          if (e > 2.0 && !api._smack) { api._smack = true; addSprite(burst('SMACK!'), new THREE.Vector3(0, 3.6, 0), 1.2); for (let i = 0; i < 8; i++) addSprite(heartSprite(0.4 + Math.random() * 0.3), new THREE.Vector3((Math.random() - 0.5) * 2, 2.8, (Math.random() - 0.5) * 1.5), 2, 1.5); opts.onSound?.('kiss'); }
        } else if (ending === 'peck') {
          if (e > 1.2 && !api._smack) { api._smack = true; addSprite(heartSprite(0.6), herHead(), 1.6, 0.8); opts.onSound?.('good'); }
        } else if (ending === 'slap') {
          const k = Math.min(1, Math.max(0, (e - 1.0) / 0.25));
          hu.arms[0].rotation.x = -1.6 * k; hu.arms[0].rotation.z = 0.8 * k; hu.chest.rotation.x = 0.35 * k;
          if (e > 1.25) mu.head.rotation.y = -0.9 * Math.max(0, 1 - (e - 1.25) * 0.6);
          if (e > 1.25 && !api._smack) { api._smack = true; addSprite(burst('SCIAFF!'), meHead().add(new THREE.Vector3(0.4, -0.6, 0)), 1.0); shake = 0.5; opts.onSound?.('slap'); }
        } else {
          hu.head.rotation.y = 0.5; // looks at her watch, basically
          hu.arms[0].rotation.x = -1.1; hu.elbows[0].rotation.x = -1.4;
        }
        if (e > 4.2) api.finish();
      }

      // ---- sprites ----
      for (let i = sprites.length - 1; i >= 0; i--) {
        const sp = sprites[i]; sp.t += dt;
        sp.s.position.y += sp.rise * dt;
        const k = Math.min(1, sp.t / 0.12); sp.s.scale.copy(sp.base).multiplyScalar(0.4 + 0.6 * k);
        sp.s.material.opacity = sp.t > sp.life - 0.3 ? Math.max(0, (sp.life - sp.t) / 0.3) : 1;
        if (sp.t > sp.life) { scene.remove(sp.s); sprites.splice(i, 1); }
      }

      // ---- camera: two-shot, pushing in for the finale ----
      const push = phase === 'end' && ending === 'kiss' ? Math.min(1, phaseT / 2) : 0;
      const sway = Math.sin(t * 0.3) * 0.4;
      const narrow = camera.aspect < 1;
      camera.position.set(sway, 4.3 - push * 0.3, (narrow ? 8.6 : 7.4) - push * 1.6);
      if (shake) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
      camera.lookAt(0, (narrow ? 1.2 : 1.9) + push * 0.6, 0); // low aim keeps the table above the dialog box
    },
    finish() {
      if (ended) return;
      ended = true;
      el.hidden = true; document.body.classList.remove('dating');
      $('date-timer').hidden = false;
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      opts.onEnd({ mood, bill });
    },
  };
  api.resize(innerWidth, innerHeight);
  return api;
}
