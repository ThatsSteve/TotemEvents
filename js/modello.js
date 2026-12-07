// Modello dei dati di Totem Eventi: campi, liste, validazione. Nessuna dipendenza, usato dal browser e dagli strumenti Node.

export const STATI = ['Confermato', 'Da decidere', 'Non partecipa'];
export const STATO_PREDEFINITO = 'Da decidere';

/** Rilevanza per Totem: il codice e' il valore salvato, l'etichetta e' modificabile dalle liste. */
export const RILEVANZE = [
  { codice: 'A', nome: 'Strategico' },
  { codice: 'B', nome: 'Importante' },
  { codice: 'C', nome: 'Opzionale' },
  { codice: 'D', nome: 'Fuori target' },
];

export const CONTINENTI = ['Europa', 'Nord America', 'Sud America', 'Asia', 'Medio Oriente', 'Africa', 'Oceania'];

/** Raccolte dello store. Ogni record ha un campo `id`. */
export const RACCOLTE = ['eventi', 'contatti', 'liste', 'modelli', 'impostazioni', 'attivita'];

/** Liste modificabili dall'app (foglio Liste del file Excel). */
export const LISTE = {
  tipologie: 'Tipologie',
  ruoli: 'Ruoli Totem',
  vetture: 'Vetture',
  mezzi: 'Logistica e mezzi',
  fasi: 'Fasi di preparazione',
};

/**
 * Campi dell'evento. tipo: testo, lungo, data, scelta, numero, euro, url, bool.
 * `lista` indica da dove arrivano le voci di una scelta; `tabella` se la colonna e' visibile di serie.
 */
export const CAMPI = [
  { chiave: 'stato', nome: 'Stato', tipo: 'scelta', lista: 'stati', tabella: true, gruppo: 'Partecipazione' },
  { chiave: 'nome', nome: 'Evento', tipo: 'testo', tabella: true, gruppo: 'Evento', obbligatorio: true },
  { chiave: 'inizio', nome: 'Inizio', tipo: 'data', tabella: true, gruppo: 'Evento' },
  { chiave: 'fine', nome: 'Fine', tipo: 'data', tabella: true, gruppo: 'Evento' },
  { chiave: 'citta', nome: 'Città', tipo: 'testo', tabella: true, gruppo: 'Evento' },
  { chiave: 'luogo', nome: 'Luogo', tipo: 'testo', gruppo: 'Evento' },
  { chiave: 'paese', nome: 'Paese', tipo: 'testo', gruppo: 'Evento' },
  { chiave: 'continente', nome: 'Continente', tipo: 'scelta', lista: 'continenti', gruppo: 'Evento' },
  { chiave: 'tipologia', nome: 'Tipologia', tipo: 'scelta', lista: 'tipologie', gruppo: 'Evento' },
  { chiave: 'rilevanza', nome: 'Rilevanza', tipo: 'scelta', lista: 'rilevanze', gruppo: 'Partecipazione' },
  { chiave: 'ruolo', nome: 'Ruolo Totem', tipo: 'scelta', lista: 'ruoli', gruppo: 'Partecipazione' },
  { chiave: 'referente', nome: 'Referente', tipo: 'testo', gruppo: 'Partecipazione' },
  { chiave: 'vettura', nome: 'Vettura', tipo: 'scelta', lista: 'vetture', gruppo: 'Logistica' },
  { chiave: 'personale', nome: 'Personale', tipo: 'testo', gruppo: 'Logistica' },
  { chiave: 'logistica', nome: 'Logistica', tipo: 'testo', gruppo: 'Logistica' },
  { chiave: 'budget', nome: 'Budget', tipo: 'euro', gruppo: 'Budget' },
  { chiave: 'costo', nome: 'Costo effettivo', tipo: 'euro', gruppo: 'Budget' },
  { chiave: 'scadenza', nome: 'Scadenza iscrizione', tipo: 'data', gruppo: 'Partecipazione' },
  { chiave: 'organizzatore', nome: 'Organizzatore', tipo: 'testo', gruppo: 'Evento' },
  { chiave: 'sito', nome: 'Sito ufficiale', tipo: 'url', gruppo: 'Evento' },
  { chiave: 'documenti', nome: 'Cartella documenti', tipo: 'testo', gruppo: 'Logistica' },
  { chiave: 'note', nome: 'Note', tipo: 'lungo', gruppo: 'Note' },
  { chiave: 'lat', nome: 'Latitudine', tipo: 'numero', min: -90, max: 90, gruppo: 'Verifica' },
  { chiave: 'lon', nome: 'Longitudine', tipo: 'numero', min: -180, max: 180, gruppo: 'Verifica' },
  { chiave: 'fonte', nome: 'Fonte', tipo: 'url', gruppo: 'Verifica' },
  { chiave: 'verificato', nome: 'Verificato', tipo: 'bool', gruppo: 'Verifica' },
  { chiave: 'verificatoIl', nome: 'Ultima verifica', tipo: 'data', gruppo: 'Verifica' },
];
export const CAMPO = Object.fromEntries(CAMPI.map((c) => [c.chiave, c]));

const LUNGHEZZA = { testo: 300, lungo: 4000, url: 500 };

/** Paese (nome italiano) -> continente. Serve a compilare il continente quando manca. */
const PAESI = {
  Europa: ['Italia', 'Svizzera', 'Regno Unito', 'Monaco', 'Francia', 'Germania', 'Svezia', 'Paesi Bassi', 'Polonia', 'Belgio',
    'Danimarca', 'Estonia', 'Spagna', 'Portogallo', 'Austria', 'Norvegia', 'Finlandia', 'Irlanda', 'Grecia', 'Lussemburgo',
    'Repubblica Ceca', 'Ungheria', 'Croazia', 'Slovenia', 'Romania', 'San Marino', 'Liechtenstein', 'Lettonia', 'Lituania', 'Malta'],
  'Nord America': ['USA', 'Stati Uniti', 'Canada', 'Messico'],
  'Sud America': ['Brasile', 'Argentina', 'Cile', 'Uruguay', 'Colombia'],
  'Medio Oriente': ['Emirati Arabi', 'Emirati Arabi Uniti', 'Arabia Saudita', 'Qatar', 'Bahrein', 'Kuwait', 'Oman'],
  Asia: ['Giappone', 'Cina', 'Hong Kong', 'Singapore', 'Corea del Sud', 'India', 'Thailandia', 'Malesia', 'Taiwan', 'Indonesia'],
  Africa: ['Sudafrica', 'Marocco', 'Egitto'],
  Oceania: ['Australia', 'Nuova Zelanda'],
};
const CONTINENTE_DI = Object.fromEntries(Object.entries(PAESI).flatMap(([c, ps]) => ps.map((p) => [p.toLowerCase(), c])));
export const continenteDi = (paese) => CONTINENTE_DI[String(paese ?? '').trim().toLowerCase()] ?? '';

/* ---------- valori ---------- */

/** Vero anche per le date create in un altro contesto (ExcelJS nello strumento Node). */
export const eData = (v) => Object.prototype.toString.call(v) === '[object Date]';
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
export function dataValida(s) {
  if (typeof s !== 'string' || !DATA_ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const annoDi = (ev) => (ev.inizio ? Number(ev.inizio.slice(0, 4)) : null);
export const oggiIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function urlSicuro(s) {
  const t = String(s ?? '').trim();
  if (!t) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

export function slug(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'evento';
}

/** Identificativo stabile: nome e anno. Se e' gia' preso aggiunge un numero. */
export function nuovoId(nome, inizio, presi) {
  const base = `${slug(nome)}-${inizio ? inizio.slice(0, 4) : 'senza-data'}`;
  let id = base;
  for (let n = 2; presi.has(id); n += 1) id = `${base}-${n}`;
  return id;
}
export const idCasuale = (prefisso) => `${prefisso}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Porta un valore qualsiasi (da file importato o da un campo) al tipo del campo. Ciò che non è valido diventa vuoto. */
export function pulisci(campo, valore) {
  if (valore === null || valore === undefined) return campo.tipo === 'bool' ? false : '';
  switch (campo.tipo) {
    case 'bool':
      return valore === true || /^(s[iì]|true|1|x|yes)$/i.test(String(valore).trim());
    case 'data': {
      if (eData(valore)) return Number.isNaN(valore.getTime()) ? '' : valore.toISOString().slice(0, 10);
      const t = String(valore).trim().slice(0, 10);
      return dataValida(t) ? t : '';
    }
    case 'numero': case 'euro': {
      if (valore === '') return '';
      const n = typeof valore === 'number' ? valore : Number(String(valore).replace(/[€\s]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
      if (!Number.isFinite(n)) return '';
      if (campo.min !== undefined && n < campo.min) return '';
      if (campo.max !== undefined && n > campo.max) return '';
      return campo.tipo === 'euro' ? Math.round(n * 100) / 100 : n;
    }
    case 'url':
      return urlSicuro(valore).slice(0, LUNGHEZZA.url);
    case 'scelta': {
      const t = String(valore).trim().slice(0, LUNGHEZZA.testo);
      if (campo.lista === 'stati') return STATI.includes(t) ? t : STATO_PREDEFINITO;
      if (campo.lista === 'rilevanze') { const c = t.charAt(0).toUpperCase(); return RILEVANZE.some((r) => r.codice === c) ? c : ''; }
      if (campo.lista === 'continenti') return CONTINENTI.includes(t) ? t : '';
      return t;
    }
    default:
      return String(valore).replace(/\u0000/g, '').trim().slice(0, LUNGHEZZA[campo.tipo] ?? LUNGHEZZA.testo);
  }
}

/** Un evento completo e pulito a partire da dati parziali o importati. Campi sconosciuti scartati. */
export function normalizzaEvento(grezzo) {
  const ev = { id: String(grezzo?.id ?? '').replace(/[^\w-]/g, '').slice(0, 90) };
  for (const c of CAMPI) ev[c.chiave] = pulisci(c, grezzo?.[c.chiave]);
  if (!ev.stato) ev.stato = STATO_PREDEFINITO;
  if (!ev.continente) ev.continente = continenteDi(ev.paese);
  if (ev.inizio && ev.fine && ev.fine < ev.inizio) ev.fine = '';
  ev.interno = grezzo?.interno === true;   // visite e appuntamenti riservati: mai nell'elenco pubblico
  return ev;
}

export const CAMPI_CONTATTO = [
  { chiave: 'evento', nome: 'Evento', tipo: 'testo' },
  { chiave: 'organizzazione', nome: 'Organizzazione', tipo: 'testo' },
  { chiave: 'nome', nome: 'Nome', tipo: 'testo' },
  { chiave: 'ruolo', nome: 'Ruolo', tipo: 'testo' },
  { chiave: 'email', nome: 'Email', tipo: 'testo' },
  { chiave: 'telefono', nome: 'Telefono', tipo: 'testo' },
  { chiave: 'web', nome: 'Social o sito', tipo: 'testo' },
  { chiave: 'note', nome: 'Note', tipo: 'lungo' },
  { chiave: 'ultimoContatto', nome: 'Ultimo contatto', tipo: 'data' },
];
export function normalizzaContatto(grezzo) {
  const c = { id: String(grezzo?.id ?? '').replace(/[^\w-]/g, '').slice(0, 90) || idCasuale('c') };
  for (const campo of CAMPI_CONTATTO) c[campo.chiave] = pulisci(campo, grezzo?.[campo.chiave]);
  if (c.email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(c.email)) c.email = '';
  return c;
}

/**
 * Preparazione: le attività da fare per un evento, in tre livelli (evento › fase › attività).
 * Ogni attività è un record della raccolta `attivita`, legato all'evento dal suo id: la stessa forma
 * di una riga del foglio Excel «Preparazione» o di una voce di una lista di cose da fare esterna.
 */
export const CAMPI_ATTIVITA = [
  { chiave: 'evento', nome: 'ID evento', tipo: 'testo' },
  { chiave: 'fase', nome: 'Fase', tipo: 'testo' },
  { chiave: 'voce', nome: 'Attività', tipo: 'testo', obbligatorio: true },
  { chiave: 'responsabile', nome: 'Responsabile', tipo: 'testo' },
  { chiave: 'scadenza', nome: 'Scadenza', tipo: 'data' },
  { chiave: 'fatto', nome: 'Fatto', tipo: 'bool' },
  { chiave: 'note', nome: 'Note', tipo: 'lungo' },
  { chiave: 'ordine', nome: 'Ordine', tipo: 'numero' },
];
export function normalizzaAttivita(grezzo) {
  const a = { id: String(grezzo?.id ?? '').replace(/[^\w-]/g, '').slice(0, 90) || idCasuale('a') };
  for (const c of CAMPI_ATTIVITA) a[c.chiave] = pulisci(c, grezzo?.[c.chiave]);
  a.evento = a.evento.replace(/[^\w-]/g, '').slice(0, 90);
  return a;
}
/** Le attività di un evento, nell'ordine delle fasi della lista e poi del campo `ordine`. */
export function attivitaDi(tutte, idEvento, fasi = []) {
  const posto = (f) => { const i = fasi.indexOf(f); return i < 0 ? fasi.length : i; };
  return tutte.filter((a) => a.evento === idEvento)
    .sort((a, b) => posto(a.fase) - posto(b.fase) || String(a.fase).localeCompare(String(b.fase), 'it') || (Number(a.ordine) || 0) - (Number(b.ordine) || 0));
}
/** Riepilogo della preparazione: quante attività, quante fatte, la prossima da fare (scadenza più vicina). */
export function statoPreparazione(attivita) {
  const daFare = attivita.filter((a) => !a.fatto);
  const prossima = [...daFare].sort((a, b) => String(a.scadenza || '9999').localeCompare(String(b.scadenza || '9999')))[0] ?? null;
  return { totale: attivita.length, fatte: attivita.length - daFare.length, prossima };
}

/** Giorni interi da oggi a una data ISO (negativo se è passata). */
export function giorniA(iso, oggi = oggiIso()) {
  if (!iso) return null;
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${oggi}T00:00:00Z`)) / 86400000);
}
/** "oggi", "domani", "tra 12 giorni", "in corso". */
export function quandoManca(ev, oggi = oggiIso()) {
  const g = giorniA(ev.inizio, oggi);
  if (g === null) return '';
  if (g < 0) return (ev.fine || ev.inizio) >= oggi ? 'in corso' : '';
  if (g === 0) return 'oggi';
  if (g === 1) return 'domani';
  return `tra ${g} giorni`;
}
/** Durata in giorni, inizio e fine compresi: la colonna «Gg» del file Excel. */
export function durata(ev) {
  if (!ev.inizio) return '';
  return (giorniA(ev.fine || ev.inizio, ev.inizio) ?? 0) + 1;
}
/** Evento passato ancora «Da decidere»: la Dashboard del file Excel lo conta tra quelli da chiudere. */
export const daChiudere = (ev, oggi = oggiIso()) => Boolean(ev.inizio) && (ev.fine || ev.inizio) < oggi && (ev.stato === 'Da decidere' || !ev.stato);
/** La colonna «Timing» del file Excel: Tra N giorni, In corso, Concluso, Concluso e da chiudere. */
export function timing(ev, oggi = oggiIso()) {
  if (!ev.inizio) return '';
  if ((ev.fine || ev.inizio) < oggi) return daChiudere(ev, oggi) ? 'Da chiudere' : 'Concluso';
  const m = quandoManca(ev, oggi);
  return m.charAt(0).toUpperCase() + m.slice(1);
}
/** Il contatto dell'organizzatore dalla rubrica: prima per evento collegato, poi per nome uguale (come il CERCA.VERT del file Excel). */
/** Tutti i contatti di un evento: quelli legati al suo id e quelli che nella Rubrica portano il suo nome (la Rubrica scrive il nome, valido per ogni anno). */
export function contattiDi(ev, contatti) {
  const nome = String(ev.nome ?? '').trim().toLowerCase();
  return contatti.filter((x) => x.evento === ev.id || String(x.evento ?? '').trim().toLowerCase() === nome);
}

/** Colonna «Contatto evento» del foglio: il primo contatto, come nel file Excel, e quanti altri ce ne sono. */
export function contattoDi(ev, contatti) {
  const [c, ...altri] = contattiDi(ev, contatti);
  if (!c) return '';
  const primo = [c.nome || c.organizzazione, c.email].filter(Boolean).join(', ');
  return altri.length ? `${primo} e ${altri.length === 1 ? 'un altro' : `altri ${altri.length}`}` : primo;
}

/** I prossimi eventi da oggi in poi (in corso compresi), esclusi quelli a cui Totem non partecipa. */
export function prossimiEventi(eventi, quanti = 2, oggi = oggiIso()) {
  return eventi.filter((e) => e.inizio && e.stato !== 'Non partecipa' && (e.fine || e.inizio) >= oggi)
    .sort((a, b) => a.inizio.localeCompare(b.inizio) || a.nome.localeCompare(b.nome, 'it')).slice(0, quanti);
}

/** Voci di una lista: testi unici, senza vuoti. */
export const normalizzaVoci = (voci) => [...new Set((Array.isArray(voci) ? voci : []).map((v) => String(v ?? '').trim().slice(0, 80)).filter(Boolean))].slice(0, 200);

export const LISTE_PREDEFINITE = {
  tipologie: ["Concorso d'Eleganza", 'Motorshow / Salone', 'Evento pubblico', 'Evento privato', 'Gara / Motorsport', 'Rally / Tour',
    'Fiera', 'Shooting / Media', 'Visita HQ / Cliente', 'Evento Totem'],
  ruoli: ['Espositore', 'In concorso', 'Partner / Sponsor', 'Ospite', 'Visitatore', 'Organizzatore', 'Media'],
  vetture: [],
  mezzi: ['Bisarca chiusa', 'Tow', 'Van', 'Guidata su strada', 'Cargo aereo', 'Container'],
  fasi: ['Iscrizione', 'Vettura e trasporto', 'Viaggio e alloggio', 'Personale', 'Allestimento e materiali', 'Comunicazione', 'Budget', 'Dopo l’evento'],
};

/* ---------- lettura ---------- */

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export function dataBreve(iso, conAnno = true) {
  if (!iso) return '';
  const [a, m, g] = iso.split('-').map(Number);
  return `${g} ${MESI[m - 1]}${conAnno ? ` ${a}` : ''}`;
}
/** "5–8 mar 2026", "28 feb – 3 mar 2026", "5 mar 2026". */
export function periodo(ev) {
  if (!ev.inizio) return '';
  if (!ev.fine || ev.fine === ev.inizio) return dataBreve(ev.inizio);
  const [a1, m1, g1] = ev.inizio.split('-').map(Number);
  const [a2, m2] = ev.fine.split('-').map(Number);
  if (a1 === a2 && m1 === m2) return `${g1}–${dataBreve(ev.fine)}`;
  return `${dataBreve(ev.inizio, a1 !== a2)} – ${dataBreve(ev.fine)}`;
}
const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const euro = (n) => (n === '' || n === null || n === undefined ? '' : EURO.format(n));

/** Testo da mostrare per il valore di un campo. */
export function mostra(campo, valore, liste) {
  if (valore === '' || valore === null || valore === undefined) return '';
  switch (campo.tipo) {
    case 'data': return dataBreve(valore);
    case 'euro': return euro(valore);
    case 'bool': return valore ? 'Sì' : 'No';
    case 'url': return String(valore).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    case 'scelta':
      if (campo.lista === 'rilevanze') { const r = (liste?.rilevanze ?? RILEVANZE).find((x) => x.codice === valore); return r ? `${r.codice} ${r.nome}` : valore; }
      return valore;
    default: return String(valore);
  }
}

/** Voci ammesse per un campo a scelta, con le liste correnti. Ogni voce: { valore, nome }. */
export function vociDi(campo, liste) {
  if (campo.lista === 'stati') return STATI.map((s) => ({ valore: s, nome: s }));
  if (campo.lista === 'rilevanze') return RILEVANZE.map((r) => ({ valore: r.codice, nome: `${r.codice} ${r.nome}` }));
  if (campo.lista === 'continenti') return CONTINENTI.map((c) => ({ valore: c, nome: c }));
  return (liste?.[campo.lista] ?? []).map((v) => ({ valore: v, nome: v }));
}
