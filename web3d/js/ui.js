// Tabboz 3D - HTML overlay: HUD, place panels, toasts, splash, "Tabboz News" ticker.
import * as R from './rules.js';
import * as Snd from './audio.js';

const ENTRY_SOUND = { tabaccaio: 203, vestiti: 204 }; // played when the shop dialog opened, as in the original
export function flushSounds() { while (R.sfxQueue.length) Snd.play(R.sfxQueue.shift()); }

const $ = id => document.getElementById(id);
let hooks = { onChange() {}, onBillboard() {} };
let current = null; // { kind: 'place'|'view', id, view }
const queue = []; // messages with choices waiting for the panel

export function isPanelOpen() { return !$('panel').hidden || !$('splash').hidden; }

export async function start(h) {
  hooks = { ...hooks, ...h };
  await R.loadData();
  const sel = $('difficulty');
  for (const [v, l] of R.DIFFICOLTA) sel.add(new Option(l, v, false, v === 10));
  if (R.hasSave()) $('continue').hidden = false;
  $('panel-close').onclick = closePanel;
  $('panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') closePanel(); });
  addEventListener('keydown', e => {
    if (!$('splash').hidden) return;
    if (e.code === 'KeyT' && $('panel').hidden) openTipa();
    if (e.code === 'KeyI' && $('panel').hidden) openCard();
  });
  $('btn-tipa').onclick = openTipa;
  $('btn-card').onclick = openCard;
  const mute = $('btn-mute');
  const showMute = () => { mute.textContent = Snd.isMuted() ? '🔇' : '🔊'; };
  mute.onclick = () => { Snd.setMuted(!Snd.isMuted()); showMute(); };
  showMute();
  addEventListener('keydown', e => { if (e.code === 'KeyM' && $('splash').hidden) { Snd.setMuted(!Snd.isMuted()); showMute(); } });
  window.tabbozReady = true;
  await new Promise(resolve => {
    $('start').onclick = () => {
      R.newGame($('name').value.trim() || 'Tabbozzo', $('sex').value, +sel.value);
      R.save(); resolve();
      Snd.play(0, { volume: 0.6 }); Snd.preload();
      toast(`Benvenut${R.state.sesso === 'F' ? 'a' : 'o'} a Milano, ${R.state.nome}. Sei davanti a casa. Hai ${R.soldi(R.state.soldi)}: non spenderle tutte insieme.`);
    };
    $('continue').onclick = () => { R.load(); resolve(); Snd.preload(); toast('Bentornat' + (R.state.sesso === 'F' ? 'a' : 'o') + '. Non e\' cambiato niente.'); };
  });
  $('splash').hidden = true;
  refreshHUD();
  setInterval(refreshHUD, 250);
  setInterval(() => hooks.onBillboard(R.smokingWarning()), 20000);
  updateTicker();
}

// ---------- HUD ----------
function bar(label, v) {
  return `<div class="stat"><span>${label}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span>${v}</span></div>`;
}
let lastNews = '';
export function refreshHUD() {
  const s = R.state; if (!s) return;
  $('date').innerHTML = `${R.dateLabel(s)}<br><small>${R.vacanzaLabel(s)}</small>`;
  $('stats').innerHTML =
    `<div class="money">💰 ${R.soldi(s.soldi)}</div>` +
    bar('Reputazione', s.rep) + bar("Figosita'", s.fama) + bar('Studio', R.studio(s)) +
    (s.rapporti > 0 ? bar(s.nomeTipa, s.rapporti) : '') +
    (s.ditta ? bar('Impegno', s.impegno) : '') +
    `<div class="stat"><span>🚬 ${s.sizze}</span><span>${s.scooter ? `🛵 ${s.scooter.stato}% ⛽${(s.scooter.benzina / 10).toFixed(1)}L` : ''}</span><span>${s.cell ? '📱' : ''}</span></div>`;
  const n = s.news.join(' ★ ');
  if (n !== lastNews) { lastNews = n; updateTicker(); }
}
function updateTicker() {
  const s = R.state;
  const base = ['TABBOZ NEWS', "Il sindaco: \"Gli scooter truccati sono un patrimonio culturale\"", 'Previsioni meteo: nebbia, poi nebbia', 'Paninaro avvistato in centro: la polizia invita alla calma', 'Sondaggio: il 98% dei tabbozzi si dichiara "cioe\', tipo, boh"'];
  $('ticker-text').textContent = [...(s ? s.news : []), ...base].join('   ★   ');
}

// ---------- prompt ----------
let lastPrompt = null;
const TOUCH = matchMedia('(pointer: coarse)').matches;
export function setPrompt(place) {
  if (place === lastPrompt) return;
  lastPrompt = place;
  const p = $('prompt');
  if (!place) { p.hidden = true; return; }
  p.hidden = false;
  p.textContent = (TOUCH ? 'ENTRA: ' : '[E] Entra: ') + place.sign;
}

// ---------- toasts ----------
export function toast(text, kind = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = text;
  $('toasts').prepend(t);
  setTimeout(() => t.remove(), Math.min(14000, 4000 + text.length * 50));
  while ($('toasts').children.length > 5) $('toasts').lastChild.remove();
}

const DEFENSE = [
  "Difesa: {p}%. Non e' servito a niente.",
  "Difesa: {p}%. L'impegno c'era. Le ossa no.",
  "Difesa: {p}%. Il metallaro non se n'e' accorto.",
];
export function showMessages(msgs) {
  // a street brawl plays as a cutscene first, then the original message shows
  const fi = msgs.findIndex(m => m.fight);
  if (fi >= 0 && hooks.onFight) {
    const rest = msgs.map(m => (m.fight ? { ...m, fight: undefined } : m));
    flushSounds();
    hooks.onFight(msgs[fi].fight, pct => {
      rest[fi].text += '\n' + DEFENSE[Math.floor(Math.random() * DEFENSE.length)].replace('{p}', pct);
      showMessages(rest);
    });
    return;
  }
  for (const m of msgs) {
    if (m.choices || m.title || m.view) queue.push(m);
    else toast(m.text, m.kind);
  }
  hooks.onChange();
  flushSounds();
  if (queue.length && $('panel').hidden) openQueued();
}

function openQueued() {
  const m = queue.shift();
  if (!m) return;
  current = { kind: 'event' };
  render(m.title || 'Notizia', '', [], [m]);
}

// ---------- panels ----------
export function openPlace(place) {
  current = { kind: 'place', id: place.id };
  if (ENTRY_SOUND[place.id] && !R.view(R.state, place.id).desc.match(/chius|aprono|aperta/i)) Snd.play(ENTRY_SOUND[place.id]);
  renderPlace([]);
}
function openTipa() { current = { kind: 'tipa' }; renderPlace([]); }
function openCard() {
  current = { kind: 'card' };
  render("Carta d'identita'", R.idCard(R.state), [{ label: 'Opzioni: ricomincia da capo', hint: 'cancella la partita', run: () => [{ text: 'Sicur' + (R.state.sesso === 'F' ? 'a' : 'o') + '? Perderai tutto (cioe\' niente).', kind: 'bad', choices: [
    { label: 'Si, cancella', run: () => { localStorage.removeItem('tabboz3d'); location.reload(); return []; } },
    { label: 'No', run: () => [] },
  ] }] }], []);
}

function viewFor() {
  if (current.kind === 'place') return R.view(R.state, current.id);
  if (current.kind === 'tipa') return R.tipaView(R.state);
  if (current.kind === 'sub') return current.view;
  return null;
}

function renderPlace(results) {
  const v = viewFor();
  if (!v) return;
  render(v.title, v.desc + (v.info ? '\n\n' + v.info : ''), v.actions, results, v);
}

function render(title, desc, actions, results, v = {}) {
  $('panel').hidden = false;
  $('panel-title').textContent = title;
  const body = $('panel-body');
  body.innerHTML = '';
  if (desc) { const d = document.createElement('div'); d.className = 'desc'; d.textContent = desc; body.append(d); }

  if (v.quiz) { body.append(renderQuiz(v)); }

  // results of the last action (with optional Yes/No choices)
  let pendingChoice = false;
  for (const m of results) {
    if (m.view) continue;
    const r = document.createElement('div');
    r.className = `result ${m.kind || ''}`;
    r.textContent = m.text;
    if (m.choices) {
      pendingChoice = true;
      const row = document.createElement('div'); row.className = 'actions'; row.style.marginTop = '8px';
      for (const c of m.choices) {
        const b = document.createElement('button'); b.textContent = c.label;
        b.onclick = () => after(c.run());
        row.append(b);
      }
      r.append(row);
    }
    body.append(r);
  }

  if (!pendingChoice && actions.length) {
    const grid = document.createElement('div'); grid.className = 'actions';
    for (const a of actions) {
      const b = document.createElement('button');
      b.innerHTML = `${esc(a.label)}${a.hint ? `<small>${esc(a.hint)}</small>` : ''}`;
      b.onclick = () => after(a.run());
      grid.append(b);
    }
    body.append(grid);
  }
  if (!pendingChoice) {
    const row = document.createElement('div'); row.className = 'back';
    if (current.kind === 'sub' && v.back) {
      const b = document.createElement('button'); b.textContent = '← Indietro';
      b.onclick = () => { current = { kind: 'place', id: v.back }; renderPlace([]); };
      row.append(b);
    }
    const x = document.createElement('button'); x.textContent = current.kind === 'event' ? 'OK' : 'Esci';
    x.onclick = closePanel;
    row.append(' ', x);
    body.append(row);
  }
  hooks.onChange();
  flushSounds();
}

function after(results) {
  results = results || [];
  const race = results.find(m => m.race);
  if (race) { closePanel(); hooks.onRace?.(race.race); return; }
  const dance = results.find(m => m.dance);
  if (dance) { closePanel(); hooks.onDance?.(dance.dance); return; }
  const date = results.find(m => m.date);
  if (date) { closePanel(); hooks.onDate?.(date.date); return; }
  if (results.some(m => m.fight)) { closePanel(); showMessages(results); return; }
  const sub = results.find(m => m.view);
  // daily-tick messages with choices go to the queue; plain ones stay inline
  const inline = [];
  for (const m of results) {
    if (m.view) continue;
    inline.push(m);
  }
  if (sub) { current = { kind: 'sub', view: sub.view }; render(sub.view.title, sub.view.desc, sub.view.actions || [], inline, sub.view); return; }
  if (current.kind === 'event' || current.kind === 'card') {
    if (inline.length) { render('Notizia', '', [], inline); return; }
    closePanel(); return;
  }
  if (current.kind === 'sub' && !inline.some(m => m.choices)) {
    // sub-views are rebuilt from their parent after an action
    if (current.view.back) { current = { kind: 'place', id: current.view.back }; }
    else if (current.view.quiz) { current = { kind: 'event' }; render('Risultato', '', [], inline); return; }
  }
  if (current.kind === 'sub') { render(current.view.title, current.view.desc, current.view.actions || [], inline, current.view); return; }
  renderPlace(inline);
}

function renderQuiz(v) {
  const f = document.createElement('div');
  v.quiz.questions.forEach((q, qi) => {
    const h = document.createElement('h3'); h.textContent = `${'ABC'[qi]}. ${q.q || '(domanda illeggibile, macchiata di caffe\')'}`; f.append(h);
    q.options.forEach(o => {
      const l = document.createElement('label'); l.style.display = 'block';
      const c = document.createElement('input'); c.type = 'checkbox'; c.dataset.q = qi;
      l.append(c, ' ', o); f.append(l);
    });
  });
  const b = document.createElement('button'); b.textContent = 'Clicca qui quando hai finito di fare il test !'; b.style.marginTop = '10px';
  b.onclick = () => {
    const valid = v.quiz.questions.every((_, qi) => f.querySelectorAll(`input[data-q="${qi}"]:checked`).length === 1);
    after(v.onSubmit(valid));
  };
  f.append(b);
  return f;
}

export function closePanel() {
  $('panel').hidden = true;
  current = null;
  hooks.onChange();
  if (queue.length) setTimeout(openQueued, 200);
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
