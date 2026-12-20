// Tabboz 3D - street brawl cutscene for the "rissa" random event (eventi.c, caso 1-10).
// The outcome comes from the rules (you always lose, as in 1998); this only shows it.
// A "defend yourself" meter fills while you mash SPACE. It changes nothing. Satire.
import * as THREE from '../vendor/three.module.js';
import { makePerson, posePerson, blocked } from './world.js';

const ENEMIES = {
  metallaro: { look: { jacket: 0x111111, pants: 0x1a237e, hair: 0x0a0a0a, hairStyle: 'long', shades: false, skin: 0xe8c39e, scale: 1.12 },
    taunt: ['Che cosa guardi, zarro?', 'Hai qualcosa contro i Maiden?', 'Togliti quegli occhiali, pagliaccio.'] },
  manovale: { look: { jacket: 0xff6f00, pants: 0x455a64, hairStyle: 'helmet', shades: false, skin: 0xc68642, scale: 1.18, shoes: 0x5d4037 },
    taunt: ['Ripetilo se hai coraggio.', "Io alle sei sono gia' in cantiere, e tu?", 'Ah, fai lo spiritoso?'] },
};
const REPLY = ['Cioe\'... tipo... niente...', 'Ehm... bella zio?', 'Non stavo guardando te, giuro.'];
const HITS = ['SBAM!', 'POW!', 'CRACK!', 'SDENG!', 'TUMP!'];

// ---------- sprites ----------
function canvasSprite(draw, w, h, scale) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(scale * w / h, scale, 1);
  s.renderOrder = 10;
  return s;
}
export function bubble(text) {
  return canvasSprite((g, w, h) => {
    g.font = 'bold 30px "Comic Sans MS", "Arial", sans-serif';
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 4;
    const r = 24;
    g.beginPath(); if (g.roundRect) g.roundRect(4, 4, w - 8, h - 36, r); else g.rect(4, 4, w - 8, h - 36); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(w / 2 - 16, h - 34); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 + 12, h - 34); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(w / 2 - 14, h - 38, 24, 6);
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, (h - 32) / 2 + 2);
  }, Math.max(260, text.length * 17 + 40), 110, 1.2);
}
export function burst(text) {
  return canvasSprite((g, w, h) => {
    const cx = w / 2, cy = h / 2, n = 14;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? w * 0.28 : w * 0.48;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8);
    }
    g.closePath(); g.fillStyle = '#ffeb3b'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#c62828'; g.stroke();
    g.font = '900 54px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText(text, cx, cy + 2);
    g.fillStyle = '#d50000'; g.fillText(text, cx, cy + 2);
  }, 300, 220, 1.6);
}
function starSprite() {
  return canvasSprite((g, w, h) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 12 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#ffeb3b'; g.fill(); g.strokeStyle = '#f57f17'; g.lineWidth = 3; g.stroke();
  }, 64, 64, 0.4);
}

// ---------- poses (on top of posePerson's rig) ----------
function guard(p, k = 1) { const u = p.userData; u.arms.forEach(a => { a.rotation.x = -1.25 * k; }); u.elbows.forEach(e => { e.rotation.x = -1.7 * k; }); }
function punch(p, side, k) { // k: 0 (guard) .. 1 (fully extended)
  const u = p.userData;
  u.arms[side].rotation.x = -1.25 - 0.3 * k;
  u.elbows[side].rotation.x = -1.7 * (1 - k);
  u.chest.rotation.y = (side ? -0.35 : 0.35) * k;
}
function uppercut(p, k) { const u = p.userData; u.arms[1].rotation.x = -0.4 - 2.4 * k; u.elbows[1].rotation.x = -1.6 * (1 - k * 0.6); u.chest.rotation.x = -0.15 * k; }
function resetExtras(p) { const u = p.userData; u.chest.rotation.set(0, 0, 0); u.head.rotation.set(0, 0, 0); u.body.rotation.set(0, 0, 0); u.body.position.z = 0; u.arms.forEach(a => { a.rotation.y = 0; }); }

// opts: { scene, colliders, player, camYaw, kind, onHit(n), onEnd(defensePercent) }
export function createFight(opts) {
  const { scene, player } = opts;
  const E = ENEMIES[opts.kind] || ENEMIES.metallaro;
  const g = new THREE.Group(); scene.add(g);
  const enemy = makePerson(E.look);
  g.add(enemy);
  const P = player.position.clone();
  const bodyY = player.userData.body.position.y;

  // pick an approach direction that's free and sideways to the camera, so both are in shot
  const side = new THREE.Vector3(Math.cos(opts.camYaw), 0, -Math.sin(opts.camYaw));
  let dir = side.clone();
  for (const a of [0, Math.PI, 0.6, -0.6, Math.PI + 0.6, Math.PI - 0.6, 1.2, -1.2]) {
    const d = side.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    let ok = true;
    for (let s = 2; s <= 11; s += 1.5) if (blocked(P.x + d.x * s, P.z + d.z * s, opts.colliders, 0.6)) { ok = false; break; }
    if (ok) { dir = d; break; }
  }
  const start = P.clone().addScaledVector(dir, 11);
  const stand = P.clone().addScaledVector(dir, 1.55);
  enemy.position.copy(start);
  const faceEnemy = Math.atan2(dir.x, dir.z);
  enemy.rotation.y = faceEnemy + Math.PI;

  const extras = [];
  const add = (s, life, pos, pop = true, follow = null) => { s.position.copy(pos); g.add(s); extras.push({ s, t: 0, life, base: s.scale.clone(), pop, follow, up: follow ? pos.y - follow.position.y : 0 }); return s; };
  const headPos = (p, up = 3.6) => p.position.clone().add(new THREE.Vector3(0, up, 0));

  let t = 0, mash = 0, ended = false, hitIndex = 0, shake = 0;
  const stars = [];
  const events = [
    [0.2, () => add(bubble(E.taunt[Math.floor(Math.random() * E.taunt.length)]), 1.8, headPos(enemy, 4.4), true, enemy)],
    [1.9, () => add(bubble(REPLY[Math.floor(Math.random() * REPLY.length)]), 1.4, headPos(player, 4.2))],
    [3.4, () => add(bubble('Paf.'), 0.8, headPos(enemy, 4.2))],
  ];
  const hits = [4.25, 4.75, 5.25, 6.05]; // three punches and the uppercut

  function hitFx(final) {
    const at = P.clone().add(new THREE.Vector3(dir.x * 0.4, final ? 3.2 : 2.9, dir.z * 0.4)).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.5, (Math.random() - 0.5) * 0.8));
    add(burst(final ? 'KABOOM!' : HITS[hitIndex % HITS.length]), 0.7, at);
    hitIndex++; shake = final ? 0.6 : 0.3;
    opts.onHit?.(hitIndex);
  }

  const api = {
    mash() { if (t > 1.5 && t < 6.0) mash = Math.min(100, mash + 7); },
    get defense() { return Math.round(mash); },
    get showMeter() { return t > 1.5 && t < 6.0; },
    get shake() { return shake; },
    get time() { return t; },
    dir,
    focus() { return P.clone().addScaledVector(dir, 0.8); },
    update(dt) {
      if (ended) return;
      t += dt;
      shake = Math.max(0, shake - dt * 1.5);
      while (events.length && t >= events[0][0]) events.shift()[1]();
      while (hits.length && t >= hits[0]) { hits.shift(); hitFx(hits.length === 0); }

      // --- enemy ---
      if (t < 1.6) { // runs in
        const k = Math.min(1, t / 1.6);
        enemy.position.lerpVectors(start, stand, 1 - (1 - k) * (1 - k));
        posePerson(enemy, t, 1.3);
      } else if (t < 4.0) { // squares up
        enemy.position.copy(stand); posePerson(enemy, t, 0, 'idle'); guard(enemy, Math.min(1, (t - 1.6) * 3));
        enemy.userData.chest.rotation.y = Math.sin(t * 5) * 0.08;
      } else if (t < 5.6) { // three punches
        const ph = (t - 4.0) / 0.5, i = Math.floor(ph), f = ph - i;
        guard(enemy); punch(enemy, i % 2, Math.sin(Math.min(1, f) * Math.PI));
      } else if (t < 6.3) { // uppercut
        const k = Math.min(1, (t - 5.6) / 0.45);
        guard(enemy); uppercut(enemy, Math.sin(k * Math.PI / 2));
      } else if (t < 7.4) { // admires his work
        guard(enemy, Math.max(0, 1 - (t - 6.3) * 2)); posePerson(enemy, t, 0, 'idle');
        if (t > 6.6 && !api._tsk) { api._tsk = true; add(bubble('Tsk. Zarri.'), 1.2, headPos(enemy, 4.4), true, enemy); }
      } else { // walks off
        const k = (t - 7.4) / 2.2;
        enemy.rotation.y = faceEnemy;
        enemy.position.copy(stand).addScaledVector(dir, k * 7);
        posePerson(enemy, t, 1);
      }

      // --- player ---
      const u = player.userData;
      player.rotation.y = faceEnemy;
      if (t < 1.6) { posePerson(player, t, 0, 'idle'); u.head.rotation.y = 0; }
      else if (t < 3.2) { posePerson(player, t, 0, 'idle'); guard(player, 0.6); u.chest.rotation.y = Math.sin(t * 9) * 0.05; } // trembling guard
      else if (t < 3.8) { const k = Math.sin(Math.min(1, (t - 3.2) / 0.6) * Math.PI); guard(player, 0.6); punch(player, 1, k * 0.8); } // the feeble punch
      else if (t < 6.05) {
        guard(player, 0.5);
        const since = Math.min(...[4.25, 4.75, 5.25].map(h => (t >= h ? t - h : 9)));
        const rec = since < 0.35 ? Math.sin((since / 0.35) * Math.PI) : 0;
        u.chest.rotation.x = -0.35 * rec; u.head.rotation.x = -0.5 * rec; u.head.rotation.z = (hitIndex % 2 ? 0.4 : -0.4) * rec;
      } else { // knocked flat on the back, slides a bit
        const k = Math.min(1, (t - 6.05) / 0.55);
        resetExtras(player);
        u.body.rotation.x = -Math.PI / 2 * (1 - Math.pow(1 - k, 3));
        u.body.position.y = bodyY + Math.sin(k * Math.PI) * 0.5 + 0.3 * k;
        u.body.position.z = -0.6 * k;
        posePerson(player, 0, 0, 'idle');
        u.arms.forEach((a, i) => { a.rotation.x = -2.6 * k; a.rotation.y = (i ? 0.5 : -0.5) * k; });
        u.legs[0].rotation.x = -0.3 * k; u.legs[1].rotation.x = 0.1 * k;
        if (k >= 1 && !stars.length) for (let i = 0; i < 5; i++) stars.push(add(starSprite(), 99, P.clone(), false));
      }
      // stars orbit the head (head is ~1.6 behind the feet once lying down)
      const headAt = P.clone().addScaledVector(dir, -2.0); headAt.y = 1.2;
      stars.forEach((s, i) => { const a = t * 4 + (i / stars.length) * Math.PI * 2; s.position.set(headAt.x + Math.cos(a) * 0.7, headAt.y + Math.sin(a * 2) * 0.1, headAt.z + Math.sin(a) * 0.7); });

      // --- fx lifetimes ---
      for (let i = extras.length - 1; i >= 0; i--) {
        const e = extras[i]; e.t += dt;
        if (e.follow) { e.s.position.copy(e.follow.position); e.s.position.y += e.up; }
        if (e.pop) { const k = Math.min(1, e.t / 0.12); e.s.scale.copy(e.base).multiplyScalar(0.4 + 0.6 * k); }
        e.s.material.opacity = e.t > e.life - 0.25 ? Math.max(0, (e.life - e.t) / 0.25) : 1;
        if (e.t > e.life) { g.remove(e.s); extras.splice(i, 1); }
      }

      if (t > 9.6) api.finish();
    },
    finish() {
      if (ended) return;
      ended = true;
      scene.remove(g);
      resetExtras(player);
      player.userData.body.position.y = bodyY;
      opts.onEnd(Math.round(mash));
    },
  };
  return api;
}
