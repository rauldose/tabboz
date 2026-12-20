// Tabboz 3D - game rules, ported from the original C source (Tabboz Simulator 0.92q,
// (C) 1997-2000 Andrea Bonomi, Emanuele Caccialanza, Daniele Gazzarri, GPL v3).
// Pure logic: no DOM, no three.js. Money unit = 1000 lire, as in the original.
//
// Differences from the original, on purpose:
//  - Time is a real clock. Activities cost hours instead of a whole day; the daily
//    processing (Giorno + Evento) runs once at midnight. This also kills the original
//    "infinite grinding" of free actions (phone calls, dates, gym).
//  - Fixed bugs: extra-allowance cooldown never expired; every February had 29 days;
//    scooter trade-in scrapped before the money check; failed bribe could push grades
//    below 0; a phone at condition 0 was immortal; partner calls could underflow money;
//    asking for a raise was impossible on the hardest difficulty.

export let state = null;
let STR = {};
let LAV = { quiz: [], ads: {}, info: {} };

export async function loadData() {
  const [s, l] = await Promise.all([
    fetch('../resources/strings/strings.json').then(r => r.json()).catch(() => ({})),
    fetch('data/lavoro.json').then(r => r.json()).catch(() => LAV),
  ]);
  STR = s; LAV = l;
}
export const str = (id, fallback = '') => STR[String(id)] ?? fallback;

// ---------- helpers ----------
const rnd = n => (n <= 0 ? 0 : Math.floor(Math.random() * n));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ao = s => (s.sesso === 'F' ? 'a' : 'o');
const M = s => s.sesso !== 'F';
export const HOURS_PER_SEC = 1 / 12; // 1 game hour = 12 real seconds; a day = ~5 minutes

export function soldi(n) {
  if (n === 0) return '0 L.';
  return (n * 1000).toLocaleString('it-IT') + ' L.';
}

const msg = (text, kind = 'info', extra = {}) => ({ text, kind, ...extra });

// Original sound effects (resources/wavs/tabsNNNN.wav), same numbers as TabbozPlaySound() in the C code.
export const sfxQueue = [];
const sfx = n => { sfxQueue.push(n); };

export const WEEKDAYS = ["Lunedi'", "Martedi'", "Mercoledi'", "Giovedi'", "Venerdi'", 'Sabato', 'Domenica'];
export const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
export const MATERIE = ['Agraria', 'Fisica', "Attivita' culturali", "Attivita' matematiche", 'Scienze industriali', 'Elettrochimica', 'Petrolchimica', 'Filosofia aziendale', 'Metallurgia'];
export const DIFFICOLTA = [
  [0, 'Nightmare (Like my real life...)'], [5, 'Ultra-violence'], [10, 'Hurt me plenty'],
  [15, 'Hey, not to rough'], [20, "I'm too young be a tabbozzo"],
];

// ---------- catalogues (prices in units of 1000 L) ----------
export const DISCO = [
  { nome: 'Splush', prezzo: 36, minFama: 30, rep: 2, fama: 15, chiuso: 1, fuori: false, desc: 101 },
  { nome: 'QB', prezzo: 26, minFama: 0, rep: 1, fama: 7, chiuso: 4, fuori: false, desc: 102 },
  { nome: 'Spoking', prezzo: 30, minFama: 0, rep: 1, fama: 8, chiuso: 1, fuori: false, desc: 103 },
  { nome: 'Madame Close', prezzo: 36, minFama: 35, rep: 3, fama: 15, chiuso: 1, fuori: false, desc: 104 },
  { nome: 'Number 0', prezzo: 26, minFama: 0, rep: 2, fama: 6, chiuso: 3, fuori: false, desc: 105 },
  { nome: 'Spuce', prezzo: 22, minFama: 0, rep: 2, fama: 5, chiuso: 2, fuori: false, desc: 106 },
  { nome: 'Honeywood', prezzo: 30, minFama: 0, rep: 3, fama: 8, chiuso: 1, fuori: false, desc: 107 },
  { nome: 'Strap Line', prezzo: 36, minFama: 0, rep: 2, fama: 9, chiuso: 7, fuori: true, desc: 108 },
];

export const SCOOTERS = [
  { nome: 'Magutty Firecow', marmitta: 0, carb: 0, cc: 0, filtro: 0, prezzo: 2498 },
  { nome: 'Honda F98', marmitta: 0, carb: 1, cc: 1, filtro: 1, prezzo: 4348 },
  { nome: 'Mizzubisci R200 Millenium', marmitta: 1, carb: 1, cc: 2, filtro: 1, prezzo: 6498 },
  { nome: 'Magutty Firecow+', marmitta: 0, carb: 0, cc: 1, filtro: 1, prezzo: 4298 },
  { nome: 'Magutty Firecow II', marmitta: 0, carb: 1, cc: 2, filtro: 1, prezzo: 5998 },
  { nome: 'Honda F98s', marmitta: 0, carb: 1, cc: 2, filtro: 1, prezzo: 6348 },
];
const SPEED_T = [
  [65, 70, -100, -100, -100, -100],
  [70, 80, 95, -100, -100, -100],
  [-1000, 90, 100, 115, -100, -100],
  [-1000, -1000, 110, 125, 135, -100],
  [-1000, -1000, -1000, 130, 150, -100],
  [-1000, -1000, -1000, -1000, -1000, 250],
];
const CARB_L = ['12/10', '16/16', '19/19', '20/20', '24/24', 'custom'];
const CC_L = ['50cc', '70cc', '90cc', '120cc', '150cc', '3969cc'];
const MARM_L = ['standard', 'silenziosa', 'rumorosa', 'rumorosissima'];
const FILT_L = ['standard', 'P1', 'P2', 'P2+', 'Extreme'];
const ATTIVITA_L = ['mancante', 'funzionante', 'ingrippato', 'invasato', 'parcheggiato', 'sequestrato', 'a secco'];
const TRUCCHI = {
  marmitta: { label: 'Marmitta', prezzi: [400, 500, 600], nomi: MARM_L },
  carb: { label: 'Carburatore', prezzi: [300, 470, 650, 800], nomi: CARB_L },
  cc: { label: 'Cilindro', prezzi: [200, 400, 800, 1000], nomi: CC_L },
  filtro: { label: 'Filtro aria', prezzi: [50, 120, 270, 400], nomi: FILT_L },
};

export const VESTITI = [
  { shop: 'Bau House', slot: 'giubbotto', v: 1, nome: 'Giubbotto "Fatiscenza"', fama: 8, prezzo: 348 },
  { shop: 'Bau House', slot: 'giubbotto', v: 2, nome: 'Giubbotto "Fatiscenza" (nuova versione)', fama: 9, prezzo: 378 },
  { shop: 'Bau House', slot: 'giubbotto', v: 3, nome: 'Giubbotto blu', fama: 7, prezzo: 298 },
  { shop: 'Blue Riders', slot: 'giubbotto', v: 4, nome: 'Giacca di pelle', fama: 8, prezzo: 248 },
  { shop: 'Blue Riders', slot: 'giubbotto', v: 5, nome: 'Fatiscenza verde (Green Line)', fama: 9, prezzo: 378 },
  { shop: 'Blue Riders', slot: 'giubbotto', v: 6, nome: 'Fatiscenza bianco (White)', fama: 10, prezzo: 418 },
  { shop: 'Zoccolaro', slot: 'pantaloni', v: 1, nome: 'Pantaloni gessati', fama: 3, prezzo: 90 },
  { shop: 'Zoccolaro', slot: 'pantaloni', v: 2, nome: 'Pantaloni tuta', fama: 5, prezzo: 170 },
  { shop: 'Zoccolaro', slot: 'pantaloni', v: 3, nome: 'Pantaloni in plastica', fama: 6, prezzo: 248 },
  { shop: 'Zoccolaro', slot: 'pantaloni', v: 4, nome: 'Pantaloni scacchiera', fama: 5, prezzo: 190 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 1, nome: 'Scarpe da tabbozzi', fama: 4, prezzo: 122 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 2, nome: 'Buffalo', fama: 6, prezzo: 220 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 3, nome: 'Scarpe da tabbozzi (mattoni forati)', fama: 2, prezzo: 58 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 4, nome: 'Nuove scarpe bianche', fama: 4, prezzo: 142 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 5, nome: 'Nuove scarpe blu', fama: 4, prezzo: 142 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 6, nome: 'Nuove scarpe (Prugna/Tendenza)', fama: 5, prezzo: 166 },
  { shop: 'Footsmocker', slot: 'scarpe', v: 7, nome: 'Nuove Buffalo', fama: 6, prezzo: 230 },
];
const COLORS = {
  giubbotto: [0x9e9e9e, 0x5d4037, 0x4e342e, 0x0d47a1, 0x212121, 0x2e7d32, 0xf5f5f5],
  pantaloni: [0x5d6d7e, 0x263238, 0x1565c0, 0xff4081, 0x777777],
  scarpe: [0x8d6e63, 0xffffff, 0x111111, 0xb5651d, 0xeeeeee, 0x1e88e5, 0x8e24aa, 0x222222],
};

export const SIGARETTE = [
  ['Barclay', 2, 6], ['Camel', 1, 6], ['Davidoff Superior Lights', 2, 6], ['Davidoff Mildnes', 2, 6],
  ['Davidoff Classic', 2, 6], ['Diana Blu', 1, 5], ['Diana Rosse', 1, 5], ['Dunhill Lights', 0, 6],
  ['Merit', 0, 6], ['Gauloises Blu', 0, 6], ['Gauloises Rosse', 0, 6], ['Unlucky Strike', 1, 6],
  ['Unlucky Strike Lights', 1, 6], ['Malborro Medium', 2, 6], ['Malborro Rosse', 2, 6], ['Malborro Lights', 2, 6],
  ['NS Rosse', 0, 5], ['NS Mild', 0, 5], ['Poll Mon Blu', 1, 5], ['Poll Mon Rosse', 1, 5],
  ['Philip Morris', 2, 6], ['Philip Morris Super Light', 2, 6], ['Armadis', 1, 5], ['Winston', 0, 5],
].map(([nome, fama, prezzo], i) => ({ nome, fama, prezzo, desc: 1400 + i }));

export const TELEFONI = [
  { nome: 'Motorolo d170', fama: 2, prezzo: 290 },
  { nome: 'Motorolo 8700', fama: 7, prezzo: 590 },
  { nome: 'Macro TAC 8900', fama: 10, prezzo: 990 },
];
export const SIM = [
  { tipo: 'Abbonamento', op: 'Onmitel', credito: 50, prezzo: 100 },
  { tipo: 'Abbonamento', op: 'DIM', credito: 50, prezzo: 100 },
  { tipo: 'Abbonamento', op: 'Vind', credito: 100, prezzo: 100 },
  { tipo: 'Ricarica', op: 'Onmitel', credito: 50, prezzo: 60 },
  { tipo: 'Ricarica', op: 'Onmitel', credito: 100, prezzo: 110 },
  { tipo: 'Ricarica', op: 'DIM', credito: 50, prezzo: 60 },
  { tipo: 'Ricarica', op: 'DIM', credito: 100, prezzo: 110 },
  { tipo: 'Ricarica', op: 'Vind', credito: 50, prezzo: 50 },
  { tipo: 'Ricarica', op: 'Vind', credito: 100, prezzo: 100 },
];

export const DITTE = ['', 'Magneti Budelli', 'Diamine', 'Testmec', 'Ti Impalo Bene Bene', 'October', "Arlond's", "286 - Computer d' annata", 'Ricopio'];

const FESTE = {
  '1/1': ['Capodanno', "Oggi e' capodanno !"], '6/1': ['Epifania', 'Epifania...'],
  '25/4': ['Anniversario Liberazione', 'Oggi mi sento liberato'],
  '1/5': ['Festa dei lavoratori', 'Nonostante nella tua vita tu non faccia nulla, oggi fai festa anche tu...'],
  '15/8': ['Ferragosto', "Oggi e' ferragosto..."], '1/11': ['Tutti i Santi', 'Figata, oggi e\' vacanza...'],
  '7/12': ["Sant' Ambrogio", 'Visto che siamo a Milano, oggi facciamo festa.'],
  '8/12': ['Immacolata Concezione', "Oggi e' festa..."], '25/12': ['Natale', 'Buon Natale !!!'],
  '26/12': ['Santo Stefano', 'Buon Santo Stefano...'],
};

// ---------- state ----------
export function newGame(nome = 'Tabbozzo', sesso = 'M', fortuna = 10) {
  state = {
    v: 1, nome, sesso, fortuna,
    soldi: 10, paghetta: 30, rep: 0, fama: 0, voti: Array(9).fill(0),
    rapporti: 0, nomeTipa: '', figTipa: 0, ddp: 0, attesa: 0,
    ditta: 0, impegno: 0, stipendio: 0, gdl: 0, sizze: 0,
    scooter: null, cell: null, sim: null,
    pestaggio: 0, testa: 0, giubbotto: 0, pantaloni: 0, scarpe: 0, palestra: null,
    giorno: 30, mese: 9, anno: 1998, wday: 1, ora: 7.5, vacanza: 0,
    citta: str(400 + rnd(22), 'Milano'), via: `${str(450 + rnd(50), 'Via Roma')} n. ${1 + rnd(150)}`,
    news: [],
  };
  computeVacanza(state, []);
  return state;
}

export function save() { try { localStorage.setItem('tabboz3d', JSON.stringify(state)); } catch (e) { /* private mode */ } }
export function hasSave() { try { return !!localStorage.getItem('tabboz3d'); } catch (e) { return false; } }
export function load() { state = JSON.parse(localStorage.getItem('tabboz3d')); return state; }

export const studio = s => Math.floor(s.voti.reduce((a, b) => a + Math.max(0, b), 0) * 10 / 9);
export const hasScooter = s => !!s.scooter;
const addFama = (s, n) => { s.fama = clamp(s.fama + n, 0, 100); };
const addRep = (s, n) => { s.rep = clamp(s.rep + n, 0, 100); };
const news = (s, t) => { s.news.unshift(t); s.news.length = Math.min(s.news.length, 8); };

export function dateLabel(s) {
  const h = Math.floor(s.ora), m = Math.floor((s.ora - h) * 60);
  return `${WEEKDAYS[s.wday - 1]} ${s.giorno} ${MONTHS[s.mese - 1]} ${s.anno} — ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function vacanzaLabel(s) {
  return ['Giorno di scuola', 'Vacanza (scuole chiuse)', 'Festa: negozi chiusi'][s.vacanza];
}

// ---------- scooter ----------
function calcSpeed(sc) {
  sc.speed = sc.marmitta * 5 + sc.filtro * 5 + SPEED_T[sc.carb][sc.cc];
  if (sc.attivita === 4) return; // parked stays parked
  sc.attivita = 1;
  if (sc.speed <= -500) sc.attivita = 3;
  else if (sc.speed <= -1) sc.attivita = 2;
  else if (sc.benzina < 1) sc.attivita = 6;
}
export function scooterSpeed(s) { return s.scooter ? 6 + Math.max(0, s.scooter.speed) / 7 : 6; }
export function cannotRide(s) {
  const sc = s.scooter;
  if (!sc) return 'Non hai lo scooter.';
  if (sc.attivita === 6) return 'Lo scooter e\' a secco. Spingilo fino al concessionario, campione.';
  if (sc.attivita === 2) return 'Lo scooter e\' ingrippato. Bel lavoro col carburatore.';
  if (sc.attivita === 3) return 'Lo scooter e\' invasato. Non chiedere.';
  if (sc.attivita === 4) { sc.attivita = 1; calcSpeed(sc); return null; }
  return null;
}
let rideAcc = 0;
export function rideDistance(s, d) {
  const sc = s.scooter; if (!sc) return null;
  rideAcc += d;
  if (rideAcc > 90) {
    rideAcc = 0;
    sc.benzina = Math.max(0, sc.benzina - 1);
    if (sc.benzina === 0) { calcSpeed(sc); return 'Lo scooter tossisce e si spegne. Sei a secco.'; }
  }
  return null;
}
function scrapScooter(s) { s.scooter = null; }

// ---------- clothes / look ----------
export function lookColors(s) {
  const santa = s.giubbotto === 19;
  const skin = [0xf1c27d, 0xe0a96d, 0xc68642, 0x8d5524, 0x3b2219][s.testa];
  return {
    jacket: santa ? 0xc62828 : COLORS.giubbotto[s.giubbotto],
    pants: s.pantaloni === 19 ? 0xc62828 : COLORS.pantaloni[s.pantaloni],
    shoes: COLORS.scarpe[s.scarpe],
    skin,
    buffalo: s.scarpe === 2 || s.scarpe === 7, // Buffalo platforms
    tuta: s.pantaloni === 2,                   // tracksuit stripes
    santa,
  };
}

// ---------- time ----------
export function tickClock(s, dt) { return passTime(s, dt * HOURS_PER_SEC); }

export function passTime(s, hours) {
  const out = [];
  s.ora += hours;
  while (s.ora >= 24) { s.ora -= 24; out.push(...nuovoGiorno(s)); }
  return out;
}

const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function computeVacanza(s, out) {
  s.vacanza = 0;
  const g = s.giorno, m = s.mese;
  if (m === 1 && g < 7) s.vacanza = 1;
  if (m === 6 && g > 15) s.vacanza = 1;
  if (m === 7 || m === 8) s.vacanza = 1;
  if (m === 9 && g < 15) s.vacanza = 1;
  if (m === 12 && g > 22) s.vacanza = 1;
  if (s.wday === 7) s.vacanza = 2;
  const f = FESTE[`${g}/${m}`];
  if (f) { s.vacanza = 2; out.push(msg(f[1], 'info', { title: f[0] })); }
}

// Giorno(): the calendar tick (tempo.c)
function giorno(s, out) {
  s.giorno++;
  const dim = s.mese === 2 && isLeap(s.anno) ? 29 : DAYS_IN[s.mese - 1];
  if (s.giorno > dim) { s.giorno = 1; s.mese++; }
  if (s.mese > 12) { s.mese = 1; s.anno++; out.push(msg(`Buon anno ${s.anno}! Stessa vita, numero diverso.`, 'good')); }
  if (s.mese === 2 && s.giorno === 29) out.push(msg('Anno bisesto, anno funesto...'));
  s.wday = s.wday % 7 + 1;
  if (s.wday === 1 && s.testa > 0) s.testa--;

  if (s.impegno > 0) {
    s.gdl++;
    if (s.giorno === 27 && s.gdl > 3) {
      const pay = s.gdl > 29 ? s.stipendio : Math.floor(s.stipendio * s.gdl / 30);
      s.soldi += pay; s.gdl = 1;
      out.push(msg(`Giorno di paga! La ${DITTE[s.ditta] || 'ditta'} ti versa ${soldi(pay)}.`, 'good'));
    }
  }
  if (s.palestra && s.palestra.g === s.giorno && s.palestra.m === s.mese) {
    s.palestra = null; out.push(msg("L'abbonamento alla palestra e' scaduto. I muscoli pure."));
  }
  const g = s.giorno, m = s.mese;
  if (m === 6 && g === 15) out.push(msg('Da domani iniziano le vacanze estive!', 'good'));
  if (m === 6 && g === 22) pagella(s, out);
  if (m === 9 && g === 15) { s.voti.fill(0); out.push(msg("Questa mattina devi tornare a scuola. Tutti i voti ripartono da zero, come la tua voglia.", 'bad')); }
  if (m === 12 && g === 25 && s.giubbotto === 19 && s.pantaloni === 19) { addFama(s, 20); out.push(msg('Il vestito da Babbo Natale fa furore. Figosita\' +20.', 'good')); }
  if (m === 12 && g === 28 && (s.giubbotto === 19 || s.pantaloni === 19)) { addFama(s, -5); out.push(msg("Sei ancora vestito da Babbo Natale. Il 28 dicembre. Figosita' -5.", 'bad')); }
  computeVacanza(s, out);
}

function pagella(s, out) {
  const k = s.voti.reduce((a, v) => a + (v < 6) + (v < 4), 0);
  const lines = MATERIE.map((m, i) => `${m}: ${s.voti[i]}`).join('\n');
  if (k > 4) out.push(msg(`PAGELLA\n${lines}\n\nNON ammess${ao(s)}. Ci vediamo l'anno prossimo, stessa classe.`, 'bad', { title: 'Pagella' }));
  else { s.soldi += 200; out.push(msg(`PAGELLA\n${lines}\n\nAmmess${ao(s)}! I tuoi, increduli, ti regalano ${soldi(200)}.`, 'good', { title: 'Pagella' })); }
}

// Evento(): the daily processing (eventi.c), run at midnight
function nuovoGiorno(s) {
  const out = [];
  giorno(s, out);
  if (s.attesa > 0) s.attesa--;
  if (s.pestaggio > 0) s.pestaggio--;

  if (s.sizze > 0) {
    s.sizze--;
    if (s.sizze === 0) { out.push(msg("Apri il pacchetto di sigarette e lo trovi disperatamente vuoto.", 'bad')); if (s.rep > 10) s.rep -= 3; }
    else if (s.sizze < 3) out.push(msg(`Ti restano solo ${s.sizze} sigarette.`));
  }
  if (s.sim && s.sim.credito > 0 && s.cell) {
    s.sim.credito--;
    if (s.fama < 55) s.fama++;
    if (s.sim.credito === 0) out.push(msg('Hai finito i soldi sul telefonino. Ora sei solo un tizio con un soprammobile.', 'bad'));
    else if (s.sim.credito < 3) out.push(msg('Credito del telefonino quasi esaurito.'));
  }
  if (s.cell && s.cell.stato <= 0) { s.cell = null; out.push(msg('Dopo una lunga agonia, il tuo cellulare si spacca.', 'bad')); }

  if (s.rapporti > 3 && rnd(5) - 3 > 0) s.rapporti--;
  if (s.rapporti > 0 && s.rapporti < 98) {
    const i = rnd((s.rapporti + s.fortuna + s.fama) * 3 + 1) + 1;
    if (i < 11) {
      const who = s.nomeTipa;
      s.rapporti = 0; s.figTipa = 0; sfx(603);
      out.push(msg(`${who}: "${str((M(s) ? 1040 : 1340) + i, 'Ti lascio.')}"`, 'bad', { title: `${who} ti ha lasciat${ao(s)}` }));
      addRep(s, -(11 - i));
      news(s, `${s.nome} mollat${ao(s)} da ${who}: il quartiere ride`);
    }
  }
  if (s.impegno > 3 && rnd(7) - 3 > 0) s.impegno--;
  if (s.ditta > 0 && rnd(s.impegno * 2 + s.fortuna * 3) < 2) {
    s.impegno = s.gdl = s.stipendio = 0; s.ditta = 0; sfx(504);
    out.push(msg(`Un bel giorno ti svegli e scopri di essere stat${ao(s)} licenziat${ao(s)}.`, 'bad'));
  }
  if (s.wday === 6) {
    const st = studio(s);
    if (st >= 45) {
      s.soldi += s.paghetta;
      if (st >= 80) { s.soldi += s.paghetta; sfx(1100); out.push(msg(`Visto che vai bene a scuola, paghetta doppia: ${soldi(s.paghetta * 2)}!`, 'good')); }
      else out.push(msg(`Arriva la paghetta settimanale: ${soldi(s.paghetta)}.`, 'good'));
    } else {
      const p = Math.floor(s.paghetta / 2); s.soldi += p; sfx(1200);
      out.push(msg(`Visto che vai male a scuola, ricevi solo meta' paghetta: ${soldi(p)}.`, 'bad'));
    }
  }
  out.push(...eventoCasuale(s));
  if (s.scooter) calcSpeed(s.scooter);
  save();
  return out;
}

function via() { const v = str(450 + rnd(50), 'via Roma'); return v.charAt(0).toLowerCase() + v.slice(1); }

function eventoCasuale(s) {
  const out = [];
  const caso = rnd(100 + s.fortuna * 2);
  const fam = (n, c) => { addFama(s, -n); out.push(msg(str(1000 + c), 'bad', { title: `Sei fortunat${ao(s)}...` })); news(s, str(1000 + c).slice(0, 70)); };
  if (caso >= 1 && caso <= 10) {
    if (!M(s)) return out;
    addRep(s, -caso); s.pestaggio = 5;
    const v = via();
    const t = [
      `Cerchi la rissa con un metallaro che passa in ${v} e lui ti spacca tutte le ossa.`,
      `Incontri un metallaro in ${v}, lo minacci e lui ti spacca tutte le ossa.`,
      `Insulti un gruppo di metallari che passano in ${v} e uno di questi ti spacca le ossa.`,
      'Cerchi la rissa con un metallaro e lui ti spacca tutte le ossa.',
      `Mentre cammini per ${v} cerchi la rissa con un metallaro e lui ti spacca tutte le ossa.`,
      "Senza un preciso motivo, prendi per il culo un manovale che, essendo privo di senso dell' umorismo, ti fa' a pezzi.",
    ];
    const k = rnd(6);
    out.push(msg(t[k] + `\n(Reputazione -${caso}. Puoi chiamare la compagnia per vendicarti.)`, 'bad', { title: 'Rissa', fight: { kind: k === 5 ? 'manovale' : 'metallaro' } }));
    news(s, `Tabbozzo pestato in ${v}. Testimoni: "se l'e' cercata"`);
  } else if (caso >= 11 && caso <= 20) {
    const sc = s.scooter;
    if (!sc || sc.attivita !== 1) return out;
    if (s.cell) s.cell.stato = Math.max(0, s.cell.stato - rnd(8));
    if (caso <= 16) { sc.stato -= 35; out.push(msg(`Facendo il pirla con lo scooter in ${via()} riesci a fare incazzare un camionista.`, 'bad', { title: 'Camionista' })); }
    else { sc.stato -= 20; out.push(msg("Mentre giri per la citta' con il tuo scooter, incontri sfortunatamente un muro...", 'bad', { title: 'Incidente' })); }
    addRep(s, -2);
    if (sc.stato <= 0) { scrapScooter(s); out.push(msg('Il tuo scooter e\' ora un ammasso di rottami.', 'bad')); news(s, 'Scooter ridotto a rottame: il muro sta bene'); }
  } else if (caso >= 21 && caso <= 23) fam(9, caso);
  else if (caso >= 24 && caso <= 25) fam(4, caso);
  else if (caso >= 26 && caso <= 27) fam(3, caso);
  else if (caso >= 28 && caso <= 30) fam(2, caso);
  else if (caso >= 31 && caso <= 40) {
    if (s.vacanza !== 0) return out;
    const m = rnd(9);
    if (s.voti[m] >= 2) s.voti[m] -= 2;
    out.push(msg(str(1000 + caso) + MATERIE[m] + '.', 'bad', { title: 'Scuola' }));
  } else if (caso >= 41 && caso <= 42) {
    if (s.fama < 35) return out;
    const fig = 30 + rnd(s.fama - 30);
    const nome = str((M(s) ? 200 : 1200) + rnd(20), 'Qualcuno');
    out.push(msg(`${nome} (figosita' ${fig}) ti si avvicina e ti chiede se vuoi metterti con lei.`, 'info', {
      title: 'Ci provano con te!',
      choices: [
        { label: 'Si', run: () => mettitiCon(s, nome, fig, 45 + rnd(15)) },
        { label: 'No', run: () => { if (fig >= 79 && s.rapporti === 0 && M(s)) { addRep(s, -4); return [msg('I tuoi amici vengono a saperlo e ti danno del finocchio. Reputazione -4.', 'bad')]; } return [msg(`${nome} se ne va delusa.`)]; } },
      ],
    }));
  } else if (caso === 43 && s.rapporti > 0 && M(s)) {
    out.push(msg(`${s.nomeTipa}: "Mi ami ???"`, 'info', { title: 'Domanda inutile', choices: [
      { label: 'Si', run: () => [msg(`${s.nomeTipa} sorride. Per ora.`, 'good')] },
      { label: 'No', run: () => { s.rapporti = Math.max(5, s.rapporti - 45); return [msg('Risposta sbagliata. Rapporti -45.', 'bad')]; } },
    ] }));
  } else if (caso === 44 && s.rapporti > 0 && M(s)) {
    out.push(msg(`${s.nomeTipa}: "Ma sono ingrassata ???"`, 'info', { title: 'Domanda trabocchetto', choices: [
      { label: 'Si', run: () => { s.rapporti = Math.max(5, s.rapporti - 20); return [msg("Sincerita' premiata come merita. Rapporti -20.", 'bad')]; } },
      { label: 'No', run: () => [msg('Bravo. Hai imparato qualcosa.', 'good')] },
    ] }));
  } else if (caso >= 49 && caso <= 50 && s.cell) {
    s.cell.stato = Math.max(0, s.cell.stato - rnd(8));
    out.push(msg('Il telefonino ti cade di tasca.', 'bad'));
  }
  return out;
}

function mettitiCon(s, nome, fig, rapporti) {
  if (s.rapporti > 0) {
    const old = s.nomeTipa;
    return [msg(`Ma sei gia' con ${old}... che fai?`, 'info', { title: 'Due donne', choices: [
      { label: 'Le voglio tutte e due!', run: () => { s.rapporti = 0; addRep(s, -8); addFama(s, -4); return [msg(`Lo scoprono tutte e due nel giro di un'ora. Ora non hai nessuno. Reputazione -8, figosita' -4.`, 'bad')]; } },
      { label: `Preferisco ${nome}`, run: () => { setTipa(s, nome, fig, 30 + rnd(15)); return [msg(`Molli ${old} per ${nome}. Che classe.`, 'good')]; } },
      { label: `Resto con ${old}`, run: () => [msg(`Rimani con ${old}. Fedele, o forse solo pigro.`)] },
    ] })];
  }
  setTipa(s, nome, fig, rapporti);
  news(s, `${s.nome} si mette con ${nome}. Nessuno se lo spiega`);
  return [msg(`Ti metti con ${nome}!`, 'good')];
}
function setTipa(s, nome, fig, r) {
  s.nomeTipa = nome; s.figTipa = fig; s.rapporti = r;
  addFama(s, Math.floor(fig / 10)); addRep(s, Math.floor(fig / 13));
}

function nomoney(s, ctx) {
  const t = { DISCO: 'Il buttafuori guarda il tuo portafoglio e ride.', VESTITI: 'La commessa ti guarda come si guarda un tabbozzo senza soldi.', PALESTRA: 'Senza soldi niente muscoli.', SCOOTER: 'Il meccanico ti caccia a calci.', TABACCAIO: 'Il tabaccaio ti fa notare che non hai abbastanza soldi.', TEL: 'Non hai abbastanza soldi.' }[ctx];
  if (ctx === 'DISCO' && s.rep > 3) s.rep--;
  if (ctx === 'VESTITI') { if (s.fama > 12) s.fama -= 3; if (s.rep > 4) s.rep -= 2; }
  if (ctx === 'PALESTRA') { if (s.fama > 14) s.fama -= 4; if (s.rep > 18) s.rep -= 4; }
  if (ctx === 'SCOOTER') {
    if (M(s)) { if (s.rep > 7) s.rep -= 5; if (s.scooter && s.scooter.stato > 7) s.scooter.stato -= 5; }
    else { if (s.rep > 6) s.rep -= 4; if (s.fama > 3) s.fama -= 2; }
  }
  if (ctx === 'TABACCAIO' || ctx === 'TEL') { if (s.fama > 2) s.fama--; }
  return msg(t + ' (Non hai abbastanza soldi.)', 'bad');
}

// ---------- places ----------
// A view: { title, desc, closed?, actions:[{label, hint, run}], sections?, quiz? }
// run() returns an array of messages, optionally with { view } to open a sub-view.
const A = (label, hours, run, hint = '') => ({ label, hint: hint || (hours ? `${hours < 1 ? Math.round(hours * 60) + ' min' : hours + ' h'}` : ''), run: () => { const r = run() || []; const res = Array.isArray(r) ? r : [r]; if (hours) res.push(...passTime(state, hours)); save(); return res; } });

function openHours(s, place) {
  const h = s.ora;
  const H = {
    scuola: () => s.vacanza !== 0 ? 'Oggi la scuola e\' chiusa. Goditela, finche\' dura.' : (h < 8 || h >= 13 ? "La scuola e' aperta dalle 8 alle 13. Il bidello ti guarda male dalla finestra." : null),
    lavoro: () => s.vacanza === 2 ? 'Cancelli chiusi: oggi e\' festa anche per gli sfruttatori.' : (h < 8 || h >= 18 ? "Ufficio aperto dalle 8 alle 18. Fuori orario sfruttano solo i turnisti." : null),
    vestiti: () => s.vacanza === 2 ? 'Negozi chiusi. Oggi resti vestito come sei. Coraggio.' : (h < 9 || h >= 19.5 ? 'I negozi aprono alle 9 e chiudono alle 19:30.' : null),
    scooter: () => s.vacanza === 2 ? 'Concessionario chiuso per festa.' : (h < 9 || h >= 19 ? 'Il concessionario apre alle 9 e chiude alle 19.' : null),
    tabaccaio: () => s.vacanza === 2 ? 'Tabaccheria chiusa. Il distributore automatico e\' rotto da 1987.' : (h < 7 || h >= 20 ? 'Tabaccheria aperta dalle 7 alle 20.' : null),
    palestra: () => s.vacanza === 2 ? 'Palestra chiusa: anche i muscoli fanno festa.' : (h < 7 || h >= 22 ? 'Palestra aperta dalle 7 alle 22.' : null),
    telefono: () => s.vacanza === 2 ? 'Negozio di telefonini chiuso per festa.' : (h < 9 || h >= 19.5 ? 'Il negozio di telefonini apre alle 9 e chiude alle 19:30.' : null),
    compagnia: () => (h >= 2 && h < 7 ? 'Il Bar Sport e\' chiuso. Perfino i tuoi amici dormono, a volte.' : null),
    disco: () => (h >= 4 && h < 22 ? "Le discoteche aprono alle 22. Adesso c'e' solo l'odore di ieri sera." : null),
  };
  return H[place] ? H[place]() : null;
}

export function view(s, place) {
  const closed = openHours(s, place);
  const base = VIEWS[place](s);
  if (closed) return { title: base.title, desc: closed, actions: [] };
  return base;
}

const VIEWS = {
  casa: s => ({
    title: 'Casa (Famiglia)',
    desc: `Casa dolce casa. Tua madre urla dalla cucina, tuo padre guarda il TG.\nPaghetta settimanale: ${soldi(s.paghetta)} (arriva il sabato).`,
    actions: [
      A('Chiedi aumento paghetta', 0.5, () => {
        const st = studio(s);
        if (st <= 40) return msg('"Quando andrai meglio a scuola, forse..."', 'bad');
        if (st - s.paghetta + s.fortuna > 75 + rnd(50) && s.paghetta < 96) { s.paghetta += 5; return msg(`Incredibile: la paghetta sale a ${soldi(s.paghetta)}!`, 'good'); }
        return msg('"Scordatelo. Ai miei tempi lavoravamo in miniera a sei anni."', 'bad');
      }),
      A('Chiedi paghetta extra', 0.5, () => {
        if (studio(s) < 40) return msg('"Non pensi di dover andare un po\' meglio a scuola, prima di chiedere soldi?"', 'bad');
        if (s.attesa === 0) { s.soldi += 10; s.attesa = 5; return msg(`Ti danno ${soldi(10)}. E un sospiro.`, 'good'); }
        return msg('"Te li abbiamo dati pochi giorni fa! Credi che i soldi crescano sugli alberi?"', 'bad');
      }),
      A("Papa', mi dai 100.000 lire?", 0.5, () => { sfx(801); return msg('"Non pensarci neanche lontanamente..."', 'bad'); }),
      A('Dormi', 0, () => {
        const h = s.ora;
        const sleep = h < 7 ? 7.5 - h : 24 - h + 7.5;
        return [msg(`Dormi come un sasso fino alle 7:30.${s.sizze === 0 ? ' Sogni un pacchetto di sigarette.' : ''}`), ...passTime(s, sleep)];
      }, 'fino alle 7:30'),
    ],
  }),

  compagnia: s => ({
    title: 'Bar Sport (la Compagnia)',
    desc: `I tuoi amici sono qui, come sempre, a fare niente con impegno.\nReputazione con la compagnia: ${s.rep}/100.`,
    actions: [
      A('Esci con la compagnia', 3, () => {
        let d = (s.rep < 57) + (s.rep < 37) + (s.rep < 12); addRep(s, d);
        return msg(d ? `Passi la serata a fare cagnara. Reputazione +${d}.` : 'Passi la serata con gli amici. Ormai sei una leggenda, non serve altro.', 'good');
      }),
      A('Gareggia con lo scooter', 1, () => gara(s)),
      A('Chiama la compagnia (vendetta)', 2, () => {
        if (s.rep < 16) return msg('Chiami i tuoi amici... non viene nessuno. Che figura.', 'bad');
        if (s.pestaggio <= 0) return msg('Non c\'e\' nessuno da minacciare. I tuoi amici tornano al bar delusi.');
        if (rnd(2)) { if (s.rep < 80) addRep(s, 3); return msg('Tu e la compagnia trovate il metallaro e gliele date di santa ragione. Reputazione +3.', 'good'); }
        if (s.rep < 95) addRep(s, 5);
        return msg('Il metallaro pesta anche i tuoi amici. Ma almeno ora siete in tanti con le ossa rotte: spirito di gruppo! Reputazione +5.', 'good');
      }),
      A('Cerca una tipa' + (M(s) ? '' : ' (un tipo)'), 2, () => cercaTipa(s)),
    ],
  }),

  disco: s => {
    const wd = s.ora < 6 ? (s.wday + 5) % 7 + 1 : s.wday; // after midnight it's still "last night"
    return {
      title: 'Zona Discoteche',
      desc: 'Musica tunz-tunz, buttafuori con il collo largo come la tua coscia. Scegli il locale:',
      actions: DISCO.map(d => {
        const prezzo = M(s) ? d.prezzo : d.prezzo - 10;
        return A(`${d.nome}`, 0, () => {
          if (d.chiuso === wd) return msg(`Il ${d.nome} oggi e' chiuso. Lo sapevano tutti tranne te.`, 'bad');
          const r = [];
          if (d.fuori && !s.scooter) { r.push(msg(`Lo ${d.nome} e' fuori citta'. Senza scooter ci arrivi a piedi domani mattina.`, 'bad')); r.push(...passTime(s, 2)); return r; }
          if (prezzo > s.soldi) r.push(nomoney(s, 'DISCO'));
          else if (M(s) && s.fama < d.minFama) {
            if (s.rep > 2) s.rep--; if (s.fama > 2) s.fama--;
            sfx(302);
            r.push(msg('Il buttafuori: "Conciato cosi\' qui non puo\' entrare." Figosita\' e reputazione -1.', 'bad'));
          } else {
            // in you go: the night is decided on the dance floor (see finishDance)
            s.soldi -= prezzo;
            return [{ text: '', dance: { nome: d.nome, fama: d.fama, rep: d.rep } }];
          }
          r.push(...passTime(s, s.ora >= 22 ? 28 - s.ora : Math.max(0.5, 4 - s.ora)));
          return r;
        }, `${soldi(prezzo)} · chiuso ${WEEKDAYS[d.chiuso - 1]}${d.minFama && M(s) ? ` · figosita' ${d.minFama}+` : ''}`);
      }),
      info: DISCO.map(d => `${d.nome}: ${str(d.desc).replace('%s', soldi(M(s) ? d.prezzo : d.prezzo - 10)).split('\n')[0]}`).join('\n'),
    };
  },

  scuola: s => ({
    title: 'ITIS G. Marconi',
    desc: `Studio: ${studio(s)}/100\n` + MATERIE.map((m, i) => `${m}: ${s.voti[i]}`).join(' · '),
    actions: [
      { label: 'Studia una materia...', hint: '2 h', run: () => [{ view: pickMateria(s, 'Studia', m => {
        if (s.rep > 10) s.rep -= 5; if (s.fama > 5) s.fama--;
        s.voti[m] = Math.min(10, s.voti[m] + 1);
        return [msg(`Studi ${MATERIE[m]} (voto ${s.voti[m]}). I tuoi amici ti hanno visto: reputazione -5, figosita' -1.`), ...passTime(s, 2)];
      }) }] },
      { label: 'Corrompi un prof...', hint: '1 h', run: () => [{ view: pickMateria(s, 'Corrompi', m => {
        const p = 30 + rnd(30) * 2;
        return [msg(`Il prof di ${MATERIE[m]} ti fa capire che con ${soldi(p)} il voto potrebbe migliorare...`, 'info', { choices: [
          { label: 'Paga', run: () => {
            if (s.soldi >= p) { s.soldi -= p; s.voti[m] = Math.min(10, s.voti[m] + 3); return [msg(`Affare fatto. ${MATERIE[m]}: ${s.voti[m]}.`, 'good'), ...passTime(s, 1)]; }
            s.voti[m] = Math.max(0, s.voti[m] - 2);
            return [msg("Non hai abbastanza soldi. Il prof si offende e ti abbassa il voto.", 'bad'), ...passTime(s, 1)];
          } },
          { label: "Lascia perdere", run: () => passTime(s, 1) },
        ] })];
      }) }] },
      { label: M(s) ? 'Minaccia un prof...' : 'Seduci un prof...', hint: '1 h', run: () => [{ view: pickMateria(s, M(s) ? 'Minaccia' : 'Seduci', m => {
        const ok = M(s) ? (s.rep >= 30 || rnd(10) < 1) : (s.fama >= 50 || rnd(10) < 2);
        const r = [];
        if (ok) { s.voti[m] = Math.min(10, s.voti[m] + 2); r.push(msg(`Il prof di ${MATERIE[m]} ${M(s) ? 'impallidisce' : 'arrossisce'}. Voto +2.`, 'good')); }
        else { sfx(402); if (s.rep > 3) s.rep -= 2; if (s.voti[m] > 2) s.voti[m]--; r.push(msg(`Il prof di ${MATERIE[m]} ${M(s) ? 'ti ride in faccia' : 'ti ignora'} e ti mette una nota. Voto -1, reputazione -2.`, 'bad')); }
        r.push(...passTime(s, 1));
        return r;
      }) }] },
    ],
  }),

  lavoro: s => {
    const acts = [];
    if (!s.ditta) acts.push({ label: 'Cerca lavoro', hint: '2 h', run: () => cercaLavoro(s) });
    else acts.push(
      A('Lavora', 8, () => { sfx(501); if (s.impegno < 85) s.impegno++; return msg(['Otto ore di catena di montaggio. Senti di aver dato un senso alla tua vita. No, non e\' vero.', 'Lavori. Il capo passa e non dice niente: e\' un complimento.', 'Timbri, lavori, ritimbri. Il ciclo della vita.'][rnd(3)]); }),
      A('Fai il leccaculo', 1, () => { sfx(503); if (s.rep > 20) s.rep--; if (s.impegno < 99) s.impegno++; return msg('Porti il caffe\' al capo e ridi alle sue battute. Impegno +1, reputazione -1.'); }),
      A('Sciopera', 4, () => { sfx(502); if (s.rep < 85) addRep(s, 10); if (s.impegno > 19) s.impegno -= 15; return msg('Sciopero! Fischietti, striscioni, panini. Reputazione +10, impegno -15.', 'good'); }),
      A('Chiedi un aumento', 1, () => {
        if (s.impegno <= 90) return msg('"SCORDATELO." (Serve impegno sopra 90.)', 'bad');
        if (s.fortuna + 10 > rnd(50)) { s.stipendio += 100; s.impegno -= 30; return msg(`Aumento concesso: stipendio ${soldi(s.stipendio)}. Ma ora ti guardano tutti male.`, 'good'); }
        s.impegno -= 20; return msg('Il capo ride per dieci minuti. Impegno -20.', 'bad');
      }),
      A('Licenziati', 0.5, () => ({ ...msg('Vuoi davvero licenziarti?'), choices: [
        { label: 'Si, mi licenzio', run: () => { s.ditta = s.impegno = s.stipendio = s.gdl = 0; return [msg('Ti licenzi. Il capo non se ne accorge per tre settimane.')]; } },
        { label: 'No', run: () => [] },
      ] })),
    );
    acts.push({ label: 'Elenco ditte', hint: '', run: () => [{ view: { title: 'Elenco ditte', desc: Object.values(LAV.info || {}).map(l => l.join('\n')).join('\n\n') || DITTE.slice(1).join('\n'), actions: [] } }] });
    return {
      title: 'Ufficio di collocamento',
      desc: s.ditta ? `Lavori alla ${DITTE[s.ditta]}.\nStipendio: ${soldi(s.stipendio)} al mese (paga il 27) · Impegno: ${s.impegno}/100` : `Sei disokkupat${ao(s)}. Il cartello dice "Non si accettano curriculum". Lo dice da 1992.`,
      actions: acts,
    };
  },

  vestiti: s => {
    const santa = s.mese === 12 && s.giorno >= 15 && s.giorno <= 24 && s.giubbotto !== 19;
    const acts = VESTITI.map(v => A(`${v.shop}: ${v.nome}`, 1, () => {
      if (v.prezzo > s.soldi) return nomoney(s, 'VESTITI');
      if (v.slot === 'scarpe') sfx(205); s.soldi -= v.prezzo; s[v.slot] = v.v; addFama(s, v.fama);
      return msg(`Compri ${v.nome}. Figosita' +${v.fama}. Ti senti un figo. Sei un figo? Non ancora.`, 'good');
    }, `${soldi(v.prezzo)} · +${v.fama} fig.${s[v.slot] === v.v ? ' · INDOSSATO' : ''}`));
    if (santa) acts.unshift(A('Vestito da Babbo Natale', 0, () => {
      if (s.soldi < 58) return nomoney(s, 'VESTITI');
      s.soldi -= 58; s.giubbotto = s.pantaloni = 19;
      return msg('Ora sei vestito da Babbo Natale. A Natale farai furore. Dopo Natale, un po\' meno.', 'good');
    }, `${soldi(58)} · offerta di stagione`));
    return { title: 'Negozi alla moda', desc: 'Bau House, Blue Riders, Zoccolaro e Footsmocker: tutto quello che serve per essere uguale a tutti gli altri.', actions: acts };
  },

  tabaccaio: s => ({
    title: 'Tabacchi',
    desc: `Sigarette rimaste: ${s.sizze}. Un pacchetto = 20 sigarette (ne fumi una al giorno, sei un tabbozzo moderato).`,
    actions: SIGARETTE.map(c => A(c.nome, 0.25, () => {
      if (c.prezzo > s.soldi) return nomoney(s, 'TABACCAIO');
      s.soldi -= c.prezzo; s.sizze += 20; addFama(s, c.fama);
      return msg(`Compri un pacchetto di ${c.nome}.${c.fama ? ` Figosita' +${c.fama}.` : ''}\n\n"${str(600 + rnd(8), 'Il fumo nuoce gravemente alla salute')}"`, 'good');
    }, `${soldi(c.prezzo)}${c.fama ? ` · +${c.fama} fig.` : ''}`)),
  }),

  palestra: s => {
    const tan = ['Non abbronzat' + ao(s), 'Lieve', 'Media', 'Pesante', 'Carbonizzat' + ao(s)][s.testa];
    const acts = [];
    if (s.palestra) acts.push(A('Vai in palestra', 2, () => { sfx(201);
      if (s.fama < 82) s.fama++;
      const i = rnd(29 + Math.floor(s.fortuna / 2));
      if (i <= 9) { if (s.rep > 10) s.rep -= 4; return msg(str(1100 + i) + ' Reputazione -4.', 'bad'); }
      return msg('Sollevi pesi guardandoti allo specchio. Figosita\' +1.', 'good');
    }));
    else for (const [label, prezzo, mesi] of [['Abbonamento 1 mese', 50, 1], ['Abbonamento 6 mesi', 270, 6], ['Abbonamento 1 anno', 500, 12]]) {
      acts.push(A(label, 0.5, () => {
        if (prezzo > s.soldi) return nomoney(s, 'PALESTRA');
        s.soldi -= prezzo;
        let m = s.mese + mesi, g = s.giorno; while (m > 12) m -= 12;
        g = Math.min(g, DAYS_IN[m - 1]);
        s.palestra = { g, m };
        return msg(`Abbonamento attivo fino al ${g}/${m}. Ora devi solo andarci.`, 'good');
      }, soldi(prezzo)));
    }
    acts.push(A('Lampada abbronzante', 0.5, () => {
      if (s.soldi < 14) return nomoney(s, 'PALESTRA');
      s.soldi -= 14; sfx(202);
      if (s.testa < 3) { s.testa++; let d = (s.fama < 20) + (s.fama < 45) + (s.fama < 96); addFama(s, d); return msg(`Esci piu' abbronzat${ao(s)}. Figosita' +${d}.`, 'good'); }
      s.testa = 4; if (s.fama > 8) s.fama -= 8; if (s.rep > 5) s.rep -= 5;
      return msg(`Sei carbonizzat${ao(s)}. La gente ti scambia per un tizzone. Figosita' -8, reputazione -5.`, 'bad');
    }, `${soldi(14)}`));
    return { title: 'Palestra "Il Muscolo"', desc: `Abbonamento: ${s.palestra ? `fino al ${s.palestra.g}/${s.palestra.m}` : 'nessuno'} · Abbronzatura: ${tan}`, actions: acts };
  },

  telefono: s => {
    const acts = TELEFONI.map(t => A(`Compra ${t.nome}`, 0.5, () => {
      if (t.prezzo > s.soldi) return nomoney(s, 'TEL');
      s.soldi -= t.prezzo; s.cell = { nome: t.nome, stato: 100, prezzo: t.prezzo }; addFama(s, t.fama);
      return msg(`Ora hai un ${t.nome}. Figosita' +${t.fama}. Ti serve una SIM, genio.`, 'good');
    }, `${soldi(t.prezzo)} · +${t.fama} fig.`));
    if (s.cell) acts.push(A(`Vendi ${s.cell.nome}`, 0.25, () => {
      const offer = Math.floor(s.cell.prezzo / 2) + 15;
      return { ...msg(`Il negoziante ti offre ${soldi(offer)}.`), choices: [
        { label: 'Accetta', run: () => { s.soldi += offer; s.cell = null; return [msg('Venduto. Ora sei irraggiungibile, come le tue ambizioni.')]; } },
        { label: 'Rifiuta', run: () => [msg('"Allora vai a farti fottere", dice il negoziante con un sorriso.')] },
      ] };
    }));
    for (const sim of SIM) acts.push(A(`${sim.tipo} ${sim.op} (${sim.credito}k credito)`, 0.25, () => {
      if (sim.tipo === 'Ricarica' && (!s.sim || s.sim.op !== sim.op)) return msg("Che te ne fai di una ricarica se non hai la SIM di quell'operatore?", 'bad');
      if (sim.prezzo > s.soldi) return nomoney(s, 'TEL');
      s.soldi -= sim.prezzo;
      if (s.cell) sfx(602);
      if (sim.tipo === 'Abbonamento') s.sim = { op: sim.op, credito: sim.credito }; else s.sim.credito += sim.credito;
      return msg(`Fatto. Credito ${sim.op}: ${s.sim.credito}.`, 'good');
    }, soldi(sim.prezzo)));
    return { title: 'Telefonini', desc: `Telefono: ${s.cell ? `${s.cell.nome} (stato ${s.cell.stato}%)` : 'nessuno'} · SIM: ${s.sim ? `${s.sim.op}, credito ${s.sim.credito}` : 'nessuna'}\nAvere il cellulare con credito ti da' +1 di figosita' al giorno (fino a 55). E' scienza.`, actions: acts };
  },

  scooter: s => {
    const sc = s.scooter;
    const acts = [];
    const buy = SCOOTERS.map(m => A(`Compra ${m.nome}`, 1, () => {
      const tradeIn = sc ? 1000 : 0;
      if (m.prezzo > s.soldi + tradeIn) return nomoney(s, 'SCOOTER');
      const r = [];
      if (sc) r.push(msg(`Il tuo vecchio ${sc.nome} viene rottamato con una "supervalutazione" di ${soldi(1000)}.`));
      s.soldi += tradeIn - m.prezzo;
      s.scooter = { ...m, stato: 100, benzina: 20, attivita: 1 }; calcSpeed(s.scooter); addRep(s, 4);
      r.push(msg(`Ora hai un ${m.nome}! Reputazione +4. Premi F (o 🛵) per salirci.`, 'good'));
      news(s, `${s.nome} compra un ${m.nome}: i vicini comprano tappi per le orecchie`);
      return r;
    }, `${soldi(m.prezzo)} · ${SPEED_T[m.carb][m.cc] + m.marmitta * 5 + m.filtro * 5} km/h`));
    if (sc) {
      acts.push(A('Fai benzina', 0.25, () => {
        if (s.soldi < 10) return nomoney(s, 'SCOOTER');
        s.soldi -= 10; sc.benzina = sc.cc === 5 ? 850 : 50; calcSpeed(sc);
        return msg('Pieno fatto (5 litri, non esageriamo).', 'good');
      }, soldi(10)));
      if (sc.stato < 100) {
        const cost = Math.floor(sc.prezzo / 100) * (100 - sc.stato) + 10;
        acts.push(A('Ripara lo scooter', 1, () => {
          if (cost > s.soldi) return nomoney(s, 'SCOOTER');
          sfx(102); s.soldi -= cost; sc.stato = 100; calcSpeed(sc);
          return msg('Il meccanico ripara lo scooter. Dice che "faceva un rumore strano". Fa sempre un rumore strano.', 'good');
        }, soldi(cost)));
      }
      acts.push({ label: 'Trucca lo scooter...', hint: '', run: () => { sfx(101); return [{ view: truccaView(s) }]; } });
      acts.push(A('Vendi lo scooter', 0.25, () => {
        const base = sc.attivita === 1 || sc.attivita === 4 ? sc.stato - 10 - rnd(10) : sc.stato - 50 - rnd(10);
        const offer = Math.max(50, Math.floor(sc.prezzo / 100) * base);
        return { ...msg(`Il concessionario ti offre ${soldi(offer)} per il tuo ${sc.nome}.`), choices: [
          { label: 'Accetta', run: () => { s.soldi += offer; s.scooter = null; return [msg('Venduto. Ora sei un pedone. Come i bambini.')]; } },
          { label: 'Rifiuta', run: () => [msg('Tieni il tuo gioiello.')] },
        ] };
      }));
    }
    return {
      title: 'Concessionario & Meccanico',
      desc: sc ? `Il tuo scooter: ${sc.nome}\nStato: ${sc.stato}% · ${ATTIVITA_L[sc.attivita]} · Velocita': ${sc.speed} km/h · Benzina: ${(sc.benzina / 10).toFixed(1)} L\nMarmitta ${MARM_L[sc.marmitta]} · Carburatore ${CARB_L[sc.carb]} · Cilindro ${CC_L[sc.cc]} · Filtro ${FILT_L[sc.filtro]}` : 'Non hai uno scooter. Senza scooter sei nessuno. Lo dice anche la Costituzione (articolo 50cc).',
      actions: [...acts, ...buy],
    };
  },
};

function truccaView(s) {
  const sc = s.scooter;
  const acts = [];
  for (const [k, t] of Object.entries(TRUCCHI)) {
    t.prezzi.forEach((p, i) => {
      const lvl = i + 1;
      if (sc[k] === lvl) return;
      acts.push(A(`${t.label}: ${t.nomi[lvl]}`, 1, () => {
        if (!s.scooter) return msg('Lo scooter non c\'e\' piu\'.', 'bad');
        if (p > s.soldi) return nomoney(s, 'SCOOTER');
        s.soldi -= p; sc[k] = lvl; calcSpeed(sc);
        if (sc.attivita === 2) return msg(`Montato. Lo scooter ora e' INGRIPPATO: carburatore e cilindro non vanno d'accordo. Velocita' ${sc.speed}.`, 'bad');
        if (sc.attivita === 3) return msg('Montato. Lo scooter ora e\' INVASATO. Complimenti.', 'bad');
        return msg(`Montato. Velocita' ${sc.speed} km/h.`, 'good');
      }, soldi(p)));
    });
  }
  return { title: 'Trucca lo scooter', desc: `Carburatore e cilindro devono essere compatibili, altrimenti lo scooter si ingrippa.\nAttuale: ${CARB_L[sc.carb]} / ${CC_L[sc.cc]} · ${sc.speed} km/h`, actions: acts, back: 'scooter' };
}

function pickMateria(s, verb, fn) {
  return { title: `${verb}: quale materia?`, desc: '', back: 'scuola', actions: MATERIE.map((m, i) => ({ label: m, hint: `voto ${s.voti[i]}`, run: () => { const r = fn(i); save(); return r; } })) };
}

function gara(s) {
  const sc = s.scooter;
  if (!sc || sc.stato <= 0 || sc.attivita !== 1) return msg('Senza uno scooter funzionante puoi gareggiare solo a piedi. Ti ridono dietro.', 'bad');
  sfx(701);
  const opp = SCOOTERS[rnd(6)];
  const oppSpeed = SPEED_T[opp.carb][opp.cc] + opp.marmitta * 5 + opp.filtro * 5;
  return { ...msg(`Un tizio con un ${opp.nome} (${oppSpeed} km/h) ti sfida: due giri della circonvallazione. Il tuo ${sc.nome} fa ${sc.speed} km/h.`), choices: [
    // the outcome is now decided by driving: see race.js and finishRace()
    { label: 'Accetta la sfida', run: () => [{ race: { opp: opp.nome, oppSpeed } }] },
    { label: 'Rifiuta', run: () => { raceLose(s); return [msg('Ti tiri indietro. "Coniglio!" urlano tutti. Reputazione giu\'.', 'bad')]; } },
  ] };
}
function raceLose(s) { if (s.rep > 80) s.rep -= 3; if (s.rep > 10) s.rep -= 2; }

// Top speeds (m/s) for the driving mini-game. Same ingredients as the original dice roll
// (scooter speed, its condition and Fortuna), turned into physics.
export function raceSpeeds(s, oppSpeed) {
  const sc = s.scooter;
  return {
    me: (7 + Math.max(0, sc.speed) / 6) * (0.6 + 0.4 * Math.max(0, sc.stato) / 100),
    opp: (7 + oppSpeed / 6) * (0.97 + Math.random() * 0.08 - s.fortuna * 0.003),
  };
}

// result: 'win' | 'lose' | 'abandon'; damage: scooter condition lost in crashes
export function finishRace(s, result, damage = 0, time = 0) {
  const sc = s.scooter;
  const out = [];
  if (sc) {
    if (sc.stato > 30) sc.stato -= rnd(2);
    sc.stato -= damage;
    sc.benzina = Math.max(0, sc.benzina - 5);
  }
  if (result === 'win') {
    addRep(s, 10);
    out.push(msg(`Vinci${time ? ` in ${time.toFixed(1)} secondi` : ''}! Il quartiere parla di te. Reputazione +10.`, 'good'));
    news(s, `${s.nome} vince una gara clandestina sulla circonvallazione`);
  } else if (result === 'lose') {
    raceLose(s);
    out.push(msg('Perdi. Lui ti saluta col dito medio. Reputazione giu\'.', 'bad'));
  } else {
    raceLose(s);
    out.push(msg('Abbandoni la gara a meta\'. "Coniglio!" urlano tutti dal Bar Sport. Reputazione giu\'.', 'bad'));
  }
  if (damage) out.push(msg(`Lo scooter ha preso qualche botta: stato -${damage}%.`, 'bad'));
  if (sc && sc.stato <= 0) { s.scooter = null; out.push(msg('Il tuo scooter e\' ora un ammasso di rottami.', 'bad')); }
  else if (sc) calcSpeed(sc);
  save();
  return out;
}

function descFig(s, fig) {
  const T = M(s)
    ? [[97, 'Ultramegafiga'], [90, 'Fighissima'], [83, 'Molto figa'], [72, 'Figa'], [67, 'Abbastanza figa'], [55, 'Interessante'], [45, 'Passabile'], [35, "Puo' piacere..."], [-1, "E' un tipo..."]]
    : [[97, 'Ultramegafigo'], [90, 'Bellissimo'], [83, 'Molto figo'], [72, 'Bello'], [67, 'Abbastanza figo'], [55, 'Interessante'], [45, 'Passabile'], [35, "Puo' piacere..."], [-1, 'Inutile...']];
  return T.find(([t]) => fig > t)[1];
}

function cercaTipa(s) {
  const fig = 30 + rnd(71);
  const nome = str((M(s) ? 200 : 1200) + rnd(20), 'Qualcuno');
  return { ...msg(`Adocchi ${nome}.\nFigosita': ${fig}/100 — ${descFig(s, fig)}`), title: M(s) ? 'Cerca tipa' : 'Cerca tipo', choices: [
    { label: 'Ci provo!', run: () => {
      if (fig * 2 + rnd(50) <= s.fama + s.rep + rnd(30)) return mettitiCon(s, nome, fig, 30 + rnd(15));
      s.ddp++; addRep(s, -2); addFama(s, -2);
      return [msg(`${nome}: "${str((M(s) ? 300 : 1300) + rnd(20), 'No.')}"\n\n(Due di picche n. ${s.ddp}. Reputazione e figosita' -2.)`, 'bad', { title: 'Due di picche' })];
    } },
    { label: 'Lascia stare', run: () => [msg('Saggia decisione. Forse.')] },
  ] };
}

// ---------- the date (pizzeria mini-game) ----------
// Each answer moves her mood (-3..+3). "Taste" questions get their right answer re-rolled
// every date, because nobody has ever understood what they want. Satire, 1998 edition.
const pick = a => a[rnd(a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function dateQuestions(s) {
  const m = M(s), lx = m ? 'a' : 'o'; // the partner's gender ending
  const taste = (q, opts) => { const good = rnd(opts.length); return { q, a: opts.map((t, i) => [t, i === good ? 2 : -1]) }; };
  const Q = [
    { q: 'Ti piace il mio taglio nuovo?', a: [["Stupendo. Cioe', tipo, stupendo.", 2], ["Perche', l'hai cambiato?", -2], ['Uguale a quello di mia cugina.', -1]] },
    taste('Che musica ascolti?', ['Gli 883, ovvio.', "Gigi D'Agostino e basta.", 'I Metallica, ma di nascosto.']),
    taste('Che film andiamo a vedere sabato?', ['Titanic. Di nuovo.', "L'ultimo di Natale coi cinepanettoni.", 'Un film francese, sottotitolato.']),
    { q: 'Hai visto Titanic?', a: [['Si, ho pianto come un vitello.', 2], ['Si: la nave affonda, fine.', -1], ['Preferisco Fantozzi.', 0]] },
    { q: `Mi trovi ingrassat${lx}?`, a: [['Ma no! Sei perfett' + lx + '.', 1], ['Un pochino, dai.', -3], ['(fingi di soffocare con la pizza)', 0]] },
    { q: `Chi era quell${m ? 'a' : 'o'} con cui parlavi ieri al Bar?`, a: [['Mi' + (m ? 'a cugina.' : 'o cugino.'), 0], ["Chi? Non c'era nessuno.", pick([-2, 1])], [m ? 'Una tipa, perche\'?' : 'Un tipo, perche\'?', -3]] },
    { q: 'Cosa vuoi fare da grande?', a: [["Il deejay a Ibiza.", 1], ['Boh.', -1], ["L'imprenditore. Di me stesso.", 0]] },
    { q: 'Mi ami?', a: [['Si.', 1], ["Cioe'... tipo... in che senso?", -2], ['Mi passi il peperoncino?', -1]] },
    { q: 'Cosa facciamo dopo?', a: [[s.scooter ? 'Giro in centro in scooter.' : 'Giro in centro a piedi, romantico.', s.scooter ? 2 : 0], ['Ti porto a conoscere mia mamma.', -2], ['Andiamo al Bar Sport dai miei amici.', -1]] },
    { q: 'Ti piacciono i miei amici?', a: [['Simpaticissimi!', 1], [m ? 'Soprattutto la tua amica bionda.' : 'Soprattutto il tuo amico palestrato.', -3], ['Quali amici?', -1]] },
    { q: s.cell ? 'Mi fai vedere il telefonino?' : 'Ma perche\' non hai il telefonino?', a: s.cell
      ? [['(lo mostri come un trofeo)', 1], ['No, ci sono i messaggi dei miei amici.', -2], ['(lo fai squillare da solo per farti figo)', 0]]
      : [["Sono contro la tecnologia. E' una scelta.", 0], ['Costa troppo.', -1], ['Uso la cabina, fa molto vintage.', 1]] },
    taste('Dove andiamo in vacanza?', ['Riccione, come tutti.', 'Sharm, a fare il bagno coi pesci.', 'In montagna dai miei nonni.']),
  ];
  return shuffle(Q).slice(0, 5);
}
function dateInterruption(s) {
  const opts = [
    { who: 'Il venditore di rose', q: '"Rosa, amico? Rosa per bella signora?"', a: [['Compra una rosa (' + soldi(5) + ')', 2, () => { s.soldi = Math.max(0, s.soldi - 5); }], ['No grazie.', -1], ['Fingi di non parlare italiano.', 0]] },
    { who: 'I tuoi amici', q: 'Passano davanti alla vetrina suonando il clacson e urlando il tuo nome.', a: [['Li saluti.', -1, () => addRep(s, 1)], ['Fingi di non conoscerli.', 1, () => addRep(s, -1)], ['Li mandi a quel paese col gesto dell\'ombrello.', 0]] },
  ];
  if (s.cell) opts.push({ who: 'Il tuo telefonino', q: 'Squilla. Suoneria: la Macarena.', a: [['Rispondi.', -2], ['Rifiuti la chiamata.', 1], ['Lo spegni con nonchalance.', 1]] });
  return pick(opts);
}
function dateSetup(s) {
  return {
    nome: s.nomeTipa, fig: s.figTipa, partnerSex: M(s) ? 'F' : 'M', startMood: 4 + Math.round(s.rapporti / 50),
    questions: dateQuestions(s).map(q => ({ ...q, a: shuffle(q.a.slice()) })),
    interruption: (() => { if (rnd(100) >= 60) return null; const x = dateInterruption(s); return { ...x, a: shuffle(x.a.slice()) }; })(),
    bill: { q: 'Il cameriere porta il conto: ' + soldi(15) + '.', a: [['Pago io, ovvio.', 1], ['Facciamo alla romana?', -1], ['Fingi di andare in bagno e scappi dalla finestra.', -4]] },
  };
}
// result: { mood: 0..10, choiceBill: 0|1|2 }
export function finishDate(s, result) {
  const out = [];
  const cost = result.bill === 1 ? 8 : result.bill === 2 ? 0 : 15;
  s.soldi = Math.max(0, s.soldi - cost);
  if (s.scooter) s.scooter.benzina = Math.max(0, s.scooter.benzina - 3);
  const mood = result.mood;
  let d;
  if (mood >= 9) { d = 12; if (s.figTipa > s.fama) s.fama = Math.min(100, s.fama + 2); out.push(msg(`Bacio sotto casa di ${s.nomeTipa}. Il motorino ha fatto da testimone.\nRapporti +12.`, 'good', { title: 'Appuntamento: trionfo' })); }
  else if (mood >= 6) { d = 6; if (s.figTipa > s.fama) s.fama++; out.push(msg(`Bella serata con ${s.nomeTipa}. Bacetto sulla guancia, che e' sempre qualcosa.\nRapporti +6.`, 'good', { title: 'Appuntamento' })); }
  else if (mood >= 3) { d = 0; out.push(msg(`${s.nomeTipa} dice che "e' stata una serata carina". Traduzione: noiosa.\nRapporti invariati.`, 'info', { title: 'Appuntamento' })); }
  else { d = -12; out.push(msg(`${s.nomeTipa} ti molla uno schiaffo e torna a casa in autobus.\nRapporti -12.`, 'bad', { title: 'Appuntamento: disastro' })); }
  if (result.bill === 2) { addRep(s, 2); out.push(msg('I tuoi amici, quando lo sapranno, ti faranno un monumento. Reputazione +2.', 'good')); }
  s.rapporti = Math.min(100, s.rapporti + d);
  if (s.rapporti <= 0) {
    s.rapporti = 0; sfx(603);
    out.push(msg(`${s.nomeTipa}: "${str(M(s) ? 1341 + rnd(10) : 1041 + rnd(10), 'Addio.')}"\nTi ha lasciato.`, 'bad', { title: 'Mollat' + (M(s) ? 'o' : 'a') }));
    news(s, `Appuntamento finito male per ${s.nome}: testimoni parlano di "schiaffo udibile da Monza"`);
  }
  out.push(...passTime(s, 3));
  save();
  return out;
}

// ---------- the dance floor ----------
// result: { grade: S|A|B|C|F, accuracy, maxCombo, abandoned }
export function finishDance(s, info, res) {
  const out = [];
  const G = {
    S: [1.5, 3, 'Sei il re della pista. Il deejay ti dedica un pezzo. Tre tipe ti chiedono se sei un ballerino di Non e\' la Rai.'],
    A: [1.2, 1, 'Balli da paura. Qualcuno prova a copiarti i passi, con scarsi risultati.'],
    B: [1, 0, 'Te la cavi. Nessuno ti nota, che in discoteca e\' quasi un complimento.'],
    C: [0.5, 0, 'Balli come uno zio al matrimonio della cugina. Almeno ti sei divertit' + ao(s) + '.'],
    F: [0, -1, 'Ti muovi come un frigorifero in un trasloco. Il buttafuori ti tiene d\'occhio per sicurezza.'],
  }[res.grade];
  const fama = res.grade === 'F' ? -2 : Math.round(info.fama * G[0]);
  const rep = Math.round(info.rep + G[1]);
  addFama(s, fama); addRep(s, rep);
  const sign = n => (n >= 0 ? '+' : '') + n;
  const head = res.abandoned ? `Te ne vai dalla pista a meta' pezzo. ` : '';
  out.push(msg(`${head}${G[2]}\n\nVoto: ${res.grade} · precisione ${res.accuracy}% · combo massima ${res.maxCombo}\nFigosita' ${sign(fama)}, reputazione ${sign(rep)}.`, res.grade === 'F' || res.grade === 'C' ? 'bad' : 'good', { title: `${info.nome}: ${res.grade === 'S' ? 'serata leggendaria' : 'serata finita'}` }));
  if (res.grade === 'S' || res.grade === 'A') sfx(303 + rnd(3)); else if (res.grade === 'F') sfx(302);
  news(s, res.grade === 'S' ? `${info.nome}: ${s.nome} incendia la pista, il deejay chiede l'autografo` : res.grade === 'F' ? `${info.nome}: ${s.nome} balla da sol${ao(s)}, la pista si svuota` : `Serata al ${info.nome}: avvistat${ao(s)} ${s.nome} che balla`);
  // great dancing and single: someone comes over
  if (res.grade === 'S' && s.rapporti <= 0 && rnd(2)) {
    const fig = 50 + rnd(51), nome = str((M(s) ? 200 : 1200) + rnd(20), 'Qualcuno');
    out.push(...mettitiCon(s, nome, fig, 30 + rnd(15)).map(m => ({ ...m, title: m.title || 'Colpo di fulmine', text: `${nome} (figosita' ${fig}) ti ha vist${ao(s)} ballare e ti lascia il numero di telefono.\n` + m.text })));
  }
  out.push(...passTime(s, s.ora >= 22 ? 28 - s.ora : Math.max(0.5, 4 - s.ora)));
  save();
  return out;
}

export function tipaView(s) {
  const lei = M(s) ? 'la tua tipa' : 'il tuo tipo';
  if (s.rapporti <= 0) return { title: M(s) ? 'Tipa' : 'Tipo', desc: `Sei single. Al Bar Sport puoi cercare ${M(s) ? 'una tipa' : 'un tipo'}.\nDue di picche collezionati: ${s.ddp}.`, actions: [] };
  return {
    title: s.nomeTipa,
    desc: `${s.nomeTipa} · figosita' ${s.figTipa} (${descFig(s, s.figTipa)})\nRapporti: ${s.rapporti}/100`,
    actions: [
      A('Telefona', 0.5, () => {
        const credit = s.cell && s.sim && s.sim.credito >= 2;
        if (!credit && s.soldi <= 5) return msg('Non hai credito ne\' soldi, e se usi ancora il telefono di casa tuo padre arriva con l\'ascia.', 'bad');
        sfx(602); if (credit) s.sim.credito -= 2; else s.soldi -= 5;
        if (s.rapporti <= 60) s.rapporti++;
        return msg(`Passi mezz'ora al telefono con ${s.nomeTipa} a dire "no, attacca tu".`, 'good');
      }),
      A(`Esci con ${s.nomeTipa}`, 0, () => {
        const sc = s.scooter;
        if (M(s) && (!sc || sc.attivita !== 1 || sc.stato <= 35)) return msg(`${s.nomeTipa}: "E dove andiamo, a piedi? Senza uno scooter decente non esco."`, 'bad');
        if (s.soldi < 15) return msg(`Non hai nemmeno ${soldi(15)} per una pizza.`, 'bad');
        return { text: '', date: dateSetup(s) };
      }, `3 h · ${soldi(15)} · appuntamento in pizzeria`),
      A(`Lascia ${s.nomeTipa}`, 0.5, () => ({ ...msg(`Vuoi davvero lasciare ${s.nomeTipa}?`), choices: [
        { label: 'Si, la mollo', run: () => {
          s.rapporti = 0; sfx(603);
          const r = [msg(`"${str(M(s) ? 1341 + rnd(10) : 1041 + rnd(10), 'Addio.')}"\nHai lasciato ${s.nomeTipa}.`)];
          if (M(s) && s.figTipa >= 79) { addRep(s, -8); r.push(msg("Era una figa pazzesca: i tuoi amici ti prendono a scarpate. Reputazione -8.", 'bad')); }
          if (M(s) && s.figTipa <= 40) { addRep(s, 4); r.push(msg('Ti sei liberato di un cesso. I tuoi amici approvano. Reputazione +4.', 'good')); }
          return r;
        } },
        { label: 'No', run: () => [] },
      ] })),
    ],
  };
}

function cercaLavoro(s) {
  if (s.ditta) return [msg('Hai gia\' un lavoro. Uno basta e avanza.')];
  const n = 1 + rnd(8);
  const ad = (LAV.ads || {})[n] || { text: 'Cercasi personale.', yes: 'Mi presento!', no: 'Lascio perdere...' };
  return [{ ...msg(`${DITTE[n]}\n\n${ad.text}`), title: 'Annunci - Offro Lavoro', choices: [
    { label: ad.yes, run: () => {
      const q = (LAV.quiz || [])[rnd((LAV.quiz || []).length)];
      if (!q) return assumi(s, n);
      return [{ view: { title: q.title || 'Test attitudinale', desc: q.intro, quiz: q, onSubmit: valid => {
        if (!valid) return [msg('"Mi dispiace, ma lei non e\' neanche in grado di mettere delle crocette." (Una crocetta per domanda, genio.)', 'bad')];
        return assumi(s, n);
      } } }];
    } },
    { label: ad.no, run: () => [msg('"Allora sparisci..."')] },
  ] }];
}

function assumi(s, n) {
  const r = [];
  if (s.rep + s.fortuna + rnd(80) > rnd(200)) {
    s.impegno = 10 + rnd(20); s.gdl = 1; s.stipendio = 1000 + rnd(10) * 100; s.ditta = n;
    r.push(msg(`Sei stat${ao(s)} assunt${ao(s)} alla ${DITTE[n]}! Stipendio: ${soldi(s.stipendio)} al mese.`, 'good'));
    news(s, `${DITTE[n]} assume ${s.nome}: il titolo crolla in borsa`);
  } else {
    if (s.rep > 10) s.rep -= 2;
    r.push(msg('"Le faremo sapere." (Traduzione: no.)', 'bad'));
  }
  r.push(...passTime(s, 2));
  save();
  return r;
}

export function idCard(s) {
  const st = studio(s);
  return [
    `Nome: ${s.nome}`, `Nat${ao(s)} a: ${s.citta}`, `Residenza: Milano, ${s.via}`,
    `Soldi: ${soldi(s.soldi)} · Paghetta: ${soldi(s.paghetta)}`,
    `Reputazione: ${s.rep} · Figosita': ${s.fama} · Studio: ${st}`,
    `Lavoro: ${s.ditta ? DITTE[s.ditta] : 'disokkupat' + ao(s)}`,
    `${M(s) ? 'Tipa' : 'Tipo'}: ${s.rapporti > 0 ? `${s.nomeTipa} (rapporti ${s.rapporti})` : 'nessuna, come sempre'}`,
    `Scooter: ${s.scooter ? `${s.scooter.nome} (${s.scooter.stato}%)` : 'a piedi'}`,
    `Telefonino: ${s.cell ? s.cell.nome : 'nessuno'} · Sigarette: ${s.sizze}`,
    `Due di picche: ${s.ddp}`,
    `Difficolta': ${(DIFFICOLTA.find(d => d[0] === s.fortuna) || [0, '?'])[1]}`,
  ].join('\n');
}

export function smokingWarning() { return str(600 + rnd(8), 'IL FUMO NUOCE GRAVEMENTE').toUpperCase(); }
