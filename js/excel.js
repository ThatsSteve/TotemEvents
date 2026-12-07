// Lettura del file Excel «Totem Events Calendar» (fogli Eventi, Rubrica, Liste) con ExcelJS.
// leggiCartella() non tocca il DOM: la usano il browser e lo strumento _tools/seme-da-excel.mjs.

import { eData, CAMPO, CAMPI_CONTATTO, normalizzaEvento, normalizzaContatto, normalizzaAttivita, normalizzaVoci, nuovoId, idCasuale } from './modello.js';

export const MAX_BYTE = 25 * 1024 * 1024;
export const MAX_RIGHE = 5000;

/** Intestazione del foglio Eventi (maiuscola) -> campo dell'evento. */
export const COLONNE_EVENTI = {
  ID: 'id', EVENTO: 'nome', NOME: 'nome', TIPOLOGIA: 'tipologia', LOCATION: 'citta', 'CITTÀ': 'citta', LUOGO: 'luogo', PAESE: 'paese',
  CONTINENTE: 'continente', INIZIO: 'inizio', FINE: 'fine', STATO: 'stato', 'PRIORITÀ': 'rilevanza', RILEVANZA: 'rilevanza',
  'RUOLO TOTEM': 'ruolo', 'REFERENTE TOTEM': 'referente', REFERENTE: 'referente', VETTURA: 'vettura', PERSONALE: 'personale',
  'LOGISTICA / MEZZI': 'logistica', LOGISTICA: 'logistica', 'BUDGET STIMATO': 'budget', BUDGET: 'budget', 'COSTO EFFETTIVO': 'costo',
  'SCADENZA ISCRIZIONE': 'scadenza', 'SITO WEB': 'sito', 'SITO UFFICIALE': 'sito', 'CARTELLA / DOCUMENTI': 'documenti', NOTE: 'note',
  ORGANIZZATORE: 'organizzatore', LATITUDINE: 'lat', LONGITUDINE: 'lon', FONTE: 'fonte', VERIFICATO: 'verificato', 'ULTIMA VERIFICA': 'verificatoIl',
};
export const COLONNE_RUBRICA = {
  ID: 'id', EVENTO: 'evento', ORGANIZZAZIONE: 'organizzazione', NOME: 'nome', RUOLO: 'ruolo', EMAIL: 'email', TELEFONO: 'telefono',
  'SOCIAL / WEB': 'web', NOTE: 'note', 'ULTIMO CONTATTO': 'ultimoContatto',
};
export const COLONNE_LISTE = { TIPOLOGIA: 'tipologie', 'RUOLO TOTEM': 'ruoli', VETTURE: 'vetture', 'LOGISTICA / MEZZI': 'mezzi', 'FASI PREPARAZIONE': 'fasi' };
/** Foglio «Preparazione»: una riga per attività. L'evento si riconosce dall'ID e, se manca, dal nome. */
export const COLONNE_ATTIVITA = {
  ID: 'id', 'ID EVENTO': 'evento', EVENTO: 'nomeEvento', FASE: 'fase', 'ATTIVITÀ': 'voce', ATTIVITA: 'voce', 'COSA FARE': 'voce',
  RESPONSABILE: 'responsabile', SCADENZA: 'scadenza', FATTO: 'fatto', NOTE: 'note', ORDINE: 'ordine',
};

/** Tipologie riservate: non entrano mai nell'elenco pubblico. */
export const TIPOLOGIE_INTERNE = ['Visita HQ / Cliente', 'Evento privato', 'Shooting / Media', 'Evento Totem'];

/** Il valore utile di una cella ExcelJS: testo, numero, data. Le formule danno il risultato, i link l'indirizzo. */
export function valore(cella, comeLink = false) {
  let v = cella?.value;
  if (v === null || v === undefined) return '';
  if (eData(v)) return v;
  if (typeof v === 'object') {
    if ('hyperlink' in v) return comeLink ? String(v.hyperlink ?? '').replace(/^mailto:/i, '') : testo(v.text);
    if ('richText' in v) return v.richText.map((p) => p.text).join('');
    if ('formula' in v || 'sharedFormula' in v) { v = v.result; return v === undefined || v === null || typeof v === 'object' && !eData(v) ? '' : v; }
    if ('error' in v) return '';
    return '';
  }
  return v;
}
const testo = (t) => (typeof t === 'object' && t?.richText ? t.richText.map((p) => p.text).join('') : String(t ?? ''));
const chiaveTitolo = (v) => String(v ?? '').trim().toUpperCase();

/** Trova la riga delle intestazioni: la prima che contiene tutti i titoli richiesti. */
export function intestazioni(foglio, richiesti, mappa) {
  for (let r = 1; r <= Math.min(foglio.rowCount, 12); r += 1) {
    const colonne = {};
    foglio.getRow(r).eachCell((cella, c) => { const campo = mappa[chiaveTitolo(valore(cella))]; if (campo && !(campo in colonne)) colonne[campo] = c; });
    if (richiesti.every((k) => k in colonne)) return { riga: r, colonne };
  }
  return null;
}

/**
 * @param wb cartella ExcelJS già caricata
 * @returns {{ eventi, contatti, liste, avvisi }} dati puliti; `liste` è { tipologie: [...], ... } o null
 */
export function leggiCartella(wb) {
  const avvisi = [];
  const fEventi = wb.getWorksheet('Eventi');
  if (!fEventi) throw new Error('Nel file manca il foglio «Eventi».');
  const tE = intestazioni(fEventi, ['nome', 'inizio'], COLONNE_EVENTI);
  if (!tE) throw new Error('Nel foglio «Eventi» non trovo le colonne EVENTO e INIZIO.');

  const eventi = [];
  const presi = new Set();
  let senzaData = 0;
  const ultima = Math.min(fEventi.rowCount, tE.riga + MAX_RIGHE);
  for (let r = tE.riga + 1; r <= ultima; r += 1) {
    const riga = fEventi.getRow(r);
    const grezzo = {};
    for (const [campo, c] of Object.entries(tE.colonne)) grezzo[campo] = valore(riga.getCell(c), CAMPO[campo]?.tipo === 'url');
    if (!String(grezzo.nome ?? '').trim()) continue;
    // «Londra · Royal Hospital Chelsea»: nel file di partenza città e luogo stanno nella stessa cella
    if (!grezzo.luogo && /\s·\s/.test(String(grezzo.citta ?? ''))) [grezzo.citta, grezzo.luogo] = String(grezzo.citta).split(/\s·\s(.*)/s);
    const ev = normalizzaEvento(grezzo);
    if (!ev.inizio) senzaData += 1;
    if (!ev.id || presi.has(ev.id)) ev.id = nuovoId(ev.nome, ev.inizio, presi);
    presi.add(ev.id);
    ev.interno = TIPOLOGIE_INTERNE.includes(ev.tipologia);
    eventi.push(ev);
  }
  if (senzaData) avvisi.push(`${senzaData} eventi senza data di inizio valida.`);

  const contatti = [];
  const fRubrica = wb.getWorksheet('Rubrica');
  const tR = fRubrica && intestazioni(fRubrica, ['evento', 'nome'], COLONNE_RUBRICA);
  if (tR) {
    const ultimaR = Math.min(fRubrica.rowCount, tR.riga + MAX_RIGHE);
    for (let r = tR.riga + 1; r <= ultimaR; r += 1) {
      const riga = fRubrica.getRow(r);
      const grezzo = {};
      for (const [campo, c] of Object.entries(tR.colonne)) grezzo[campo] = valore(riga.getCell(c), campo === 'email' || campo === 'web');
      if (!CAMPI_CONTATTO.some((c) => String(grezzo[c.chiave] ?? '').trim())) continue;
      const contatto = normalizzaContatto({ ...grezzo, id: grezzo.id || idCasuale('c') });
      contatti.push(contatto);
    }
  } else if (fRubrica) avvisi.push('Foglio «Rubrica» presente ma senza le colonne EVENTO e NOME: contatti non letti.');

  let liste = null;
  const fListe = wb.getWorksheet('Liste');
  const tL = fListe && intestazioni(fListe, ['tipologie'], COLONNE_LISTE);
  if (tL) {
    liste = {};
    for (const [nome, c] of Object.entries(tL.colonne)) {
      const voci = [];
      for (let r = tL.riga + 1; r <= Math.min(fListe.rowCount, tL.riga + 300); r += 1) voci.push(valore(fListe.getRow(r).getCell(c)));
      liste[nome] = normalizzaVoci(voci);
    }
  }
  // preparazione: facoltativa. Assente = null, così l'importazione non tocca le attività già nell'app
  let attivita = null;
  const fAttivita = wb.getWorksheet('Preparazione');
  const tA = fAttivita && intestazioni(fAttivita, ['voce'], COLONNE_ATTIVITA);
  if (tA) {
    attivita = [];
    const perNome = new Map();
    for (const ev of eventi) { const k = ev.nome.trim().toLowerCase(); perNome.set(k, perNome.has(k) ? null : ev.id); }   // null: nome ambiguo
    const ids = new Set(eventi.map((e) => e.id));
    let senzaEvento = 0;
    const ultimaA = Math.min(fAttivita.rowCount, tA.riga + MAX_RIGHE);
    for (let r = tA.riga + 1; r <= ultimaA; r += 1) {
      const riga = fAttivita.getRow(r);
      const grezzo = {};
      for (const [campo, c] of Object.entries(tA.colonne)) grezzo[campo] = valore(riga.getCell(c));
      if (!String(grezzo.voce ?? '').trim()) continue;
      const idEvento = String(grezzo.evento ?? '').trim();
      grezzo.evento = ids.has(idEvento) ? idEvento : perNome.get(String(grezzo.nomeEvento ?? '').trim().toLowerCase()) ?? '';
      if (!grezzo.evento) { senzaEvento += 1; continue; }
      attivita.push(normalizzaAttivita({ ...grezzo, ordine: grezzo.ordine === '' || grezzo.ordine === undefined ? r : grezzo.ordine }));
    }
    if (senzaEvento) avvisi.push(`${senzaEvento} attività del foglio «Preparazione» non corrispondono a nessun evento: non lette.`);
  }
  return { eventi, contatti, liste, attivita, avvisi, statiEspliciti: 'stato' in tE.colonne };
}

/** Apre un .xlsx. I disegni scritti senza prefisso (file generati da script) mandano in errore ExcelJS: qui si saltano. */
export async function apriCartella(ExcelJS, buffer) {
  const wb = new ExcelJS.Workbook();
  const lettore = wb.xlsx;
  lettore._processDrawingEntry = async (_voce, modello, nome) => { modello.drawings[nome] = { anchors: [] }; };
  await lettore.load(buffer);
  return wb;
}

/* ---------- solo browser ---------- */

let caricamento = null;
/** ExcelJS pesa circa 950 KB: si carica solo quando serve importare o esportare. */
export function caricaExcelJS() {
  if (globalThis.ExcelJS) return Promise.resolve(globalThis.ExcelJS);
  caricamento ??= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/exceljs.min.js';
    s.onload = () => (globalThis.ExcelJS ? ok(globalThis.ExcelJS) : no(new Error('ExcelJS non disponibile')));
    s.onerror = () => { caricamento = null; no(new Error('Non riesco a caricare la libreria Excel.')); };
    document.head.append(s);
  });
  return caricamento;
}

/** Legge un File .xlsx scelto dall'utente e restituisce il pacchetto pulito. */
export async function leggiFileExcel(file) {
  if (file.size > MAX_BYTE) throw new Error('File troppo grande (massimo 25 MB).');
  const buffer = await file.arrayBuffer();
  const firma = new Uint8Array(buffer.slice(0, 4));
  if (!(firma[0] === 0x50 && firma[1] === 0x4b)) throw new Error('Il file non è un .xlsx valido.');
  const ExcelJS = await caricaExcelJS();
  let wb;
  try { wb = await apriCartella(ExcelJS, buffer); } catch { throw new Error('Non riesco a leggere il file Excel: è danneggiato o protetto.'); }
  return leggiCartella(wb);
}
