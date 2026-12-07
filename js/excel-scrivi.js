// Scrittura del file Excel: fogli Eventi, Rubrica e Liste, con i colori di stato.
// Su una cartella esistente tocca solo le celle dei dati: formule, altri fogli e formati restano come sono.
// scriviCartella() non tocca il DOM: la usano il browser e le prove in Node.

import { CAMPO, CAMPI_CONTATTO, CAMPI_ATTIVITA } from './modello.js';
import { COLONNE_EVENTI, COLONNE_RUBRICA, COLONNE_LISTE, COLONNE_ATTIVITA, MAX_RIGHE, intestazioni, valore, apriCartella, caricaExcelJS } from './excel.js';

/** Campo -> intestazione scritta nel foglio quando la colonna manca. */
const TITOLI_EVENTI = {
  nome: 'EVENTO', tipologia: 'TIPOLOGIA', citta: 'LOCATION', luogo: 'LUOGO', paese: 'PAESE', continente: 'CONTINENTE', inizio: 'INIZIO', fine: 'FINE',
  stato: 'STATO', rilevanza: 'PRIORITÀ', ruolo: 'RUOLO TOTEM', referente: 'REFERENTE TOTEM', vettura: 'VETTURA', personale: 'PERSONALE',
  logistica: 'LOGISTICA / MEZZI', budget: 'BUDGET STIMATO', costo: 'COSTO EFFETTIVO', scadenza: 'SCADENZA ISCRIZIONE', sito: 'SITO WEB',
  documenti: 'CARTELLA / DOCUMENTI', note: 'NOTE', organizzatore: 'ORGANIZZATORE', lat: 'LATITUDINE', lon: 'LONGITUDINE', fonte: 'FONTE',
  verificato: 'VERIFICATO', verificatoIl: 'ULTIMA VERIFICA', id: 'ID',
};
const TITOLI_RUBRICA = { evento: 'EVENTO', organizzazione: 'ORGANIZZAZIONE', nome: 'NOME', ruolo: 'RUOLO', email: 'EMAIL', telefono: 'TELEFONO', web: 'SOCIAL / WEB', note: 'NOTE', ultimoContatto: 'ULTIMO CONTATTO' };
const TITOLI_LISTE = { tipologie: 'TIPOLOGIA', ruoli: 'RUOLO TOTEM', vetture: 'VETTURE', mezzi: 'LOGISTICA / MEZZI', fasi: 'FASI PREPARAZIONE' };
const TITOLI_ATTIVITA = { evento: 'ID EVENTO', nomeEvento: 'EVENTO', fase: 'FASE', voce: 'ATTIVITÀ', responsabile: 'RESPONSABILE', scadenza: 'SCADENZA', fatto: 'FATTO', note: 'NOTE', id: 'ID' };
const ETICHETTE_RILEVANZA = { A: 'A · Strategico', B: 'B · Importante', C: 'C · Opzionale', D: 'D · Fuori target' };   // la forma del file di partenza
const COLORI_STATO = {   // gli stessi del file di partenza
  Confermato: { testo: 'FF1E4D2B', fondo: 'FFE3ECE5' },
  'Non partecipa': { testo: 'FF8A2B1F', fondo: 'FFF3E1DE' },
};
const lettera = (n) => { let s = ''; for (let c = n; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s; return s; };

/** Valore da scrivere in una cella. */
function perCella(campo, tipo, v, Data) {
  if (v === '' || v === null || v === undefined || v === false) return null;
  if (tipo === 'data') return new Data(`${v}T00:00:00Z`);
  if (tipo === 'bool') return 'Sì';
  if (tipo === 'url') return { text: String(v).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), hyperlink: v };
  if (campo === 'rilevanza') return ETICHETTE_RILEVANZA[v] ?? v;
  if (campo === 'email') return { text: v, hyperlink: `mailto:${v}` };
  return v;
}

/** Trova o crea il foglio con le intestazioni; aggiunge in coda le colonne che mancano. */
function preparaFoglio(wb, nome, mappa, titoli, richiesti, { coloraStati = false } = {}) {
  let foglio = wb.getWorksheet(nome);
  let t = foglio ? intestazioni(foglio, richiesti, mappa) : null;
  if (!foglio) {
    foglio = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }] });
    t = { riga: 1, colonne: {} };
  } else if (!t) throw new Error(`Nel foglio «${nome}» non trovo le intestazioni attese.`);
  const rigaTitoli = foglio.getRow(t.riga);
  let ultima = 0;
  rigaTitoli.eachCell((cella, c) => { if (String(valore(cella)).trim()) ultima = Math.max(ultima, c); });
  for (const [campo, titolo] of Object.entries(titoli)) {
    if (campo in t.colonne) continue;
    ultima += 1;
    const cella = rigaTitoli.getCell(ultima);
    cella.value = titolo;
    cella.font = { name: 'Fraunces', bold: true, size: 9 };
    foglio.getColumn(ultima).width = ['nome', 'note', 'voce', 'nomeEvento'].includes(campo) ? 36 : 18;
    t.colonne[campo] = ultima;
  }
  if (coloraStati && !(foglio.conditionalFormattings ?? []).length && t.colonne.stato) {
    const col = lettera(t.colonne.stato);
    foglio.addConditionalFormatting({ ref: `${col}${t.riga + 1}:${col}${t.riga + MAX_RIGHE}`, rules: Object.entries(COLORI_STATO).map(([stato, c], i) => ({
      type: 'expression', priority: i + 1, formulae: [`$${col}${t.riga + 1}="${stato}"`],
      style: { font: { name: 'Fraunces', bold: true, color: { argb: c.testo } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: c.fondo }, fgColor: { argb: c.fondo } } } })) });
  }
  return { foglio, ...t };
}

/** Scrive le righe: solo le colonne dei dati, mai quelle con le formule del foglio. Le righe oltre l'elenco vengono svuotate. */
function scriviRighe({ foglio, riga, colonne }, record, tipoDi, Data) {
  const fine = Math.max(foglio.rowCount, riga + record.length);
  for (let i = 0; riga + 1 + i <= fine; i += 1) {
    const rec = record[i];
    const r = foglio.getRow(riga + 1 + i);
    for (const [campo, c] of Object.entries(colonne)) {
      const cella = r.getCell(c);
      const nuovo = rec ? perCella(campo, tipoDi(campo), rec[campo], Data) : null;
      if (nuovo === null && (cella.value === null || cella.value === undefined)) continue;
      cella.value = nuovo;
      if (tipoDi(campo) === 'data' && nuovo && !cella.numFmt) cella.numFmt = 'dd/mm/yyyy';
    }
  }
}

/** Riporta nella cartella Excel lo stato dell'app. `Data` serve solo alle prove in Node, dove ExcelJS vive in un altro contesto.
 * `liste` è { tipologie: [...], ruoli: [...], ... }. */
export function scriviCartella(wb, { eventi, contatti, liste, attivita = [] }, { Data = Date } = {}) {
  const ordinati = [...eventi].sort((a, b) => String(a.inizio || '9999').localeCompare(String(b.inizio || '9999')) || a.nome.localeCompare(b.nome, 'it'));
  scriviRighe(preparaFoglio(wb, 'Eventi', COLONNE_EVENTI, TITOLI_EVENTI, ['nome', 'inizio'], { coloraStati: true }), ordinati, (campo) => CAMPO[campo]?.tipo, Data);
  const tipoContatto = Object.fromEntries(CAMPI_CONTATTO.map((c) => [c.chiave, c.tipo]));
  scriviRighe(preparaFoglio(wb, 'Rubrica', COLONNE_RUBRICA, TITOLI_RUBRICA, ['evento', 'nome']),
    [...contatti].sort((a, b) => a.evento.localeCompare(b.evento, 'it') || a.nome.localeCompare(b.nome, 'it')), (campo) => tipoContatto[campo], Data);
  const lunghezza = Math.max(0, ...Object.values(liste ?? {}).map((v) => v.length));
  scriviRighe(preparaFoglio(wb, 'Liste', COLONNE_LISTE, TITOLI_LISTE, ['tipologie']),
    Array.from({ length: lunghezza }, (_, i) => Object.fromEntries(Object.keys(TITOLI_LISTE).map((k) => [k, liste[k]?.[i] ?? '']))), () => 'testo', Data);
  // preparazione: righe nell'ordine degli eventi, poi delle fasi; il nome dell'evento accanto all'ID, per chi legge il foglio
  const posto = new Map(ordinati.map((e, i) => [e.id, i]));
  const nomi = new Map(eventi.map((e) => [e.id, e.nome]));
  const fasi = liste?.fasi ?? [];
  const fase = (f) => { const i = fasi.indexOf(f); return i < 0 ? fasi.length : i; };
  const tipoAttivita = Object.fromEntries(CAMPI_ATTIVITA.map((c) => [c.chiave, c.tipo]));
  scriviRighe(preparaFoglio(wb, 'Preparazione', COLONNE_ATTIVITA, TITOLI_ATTIVITA, ['voce']),
    attivita.filter((a) => posto.has(a.evento))
      .sort((a, b) => posto.get(a.evento) - posto.get(b.evento) || fase(a.fase) - fase(b.fase) || (Number(a.ordine) || 0) - (Number(b.ordine) || 0))
      .map((a) => ({ ...a, nomeEvento: nomi.get(a.evento) })),
    (campo) => (campo === 'ordine' ? 'testo' : tipoAttivita[campo] ?? 'testo'), Data);
  return wb;
}

/**
 * I byte del file .xlsx aggiornato. Se `esistente` (ArrayBuffer del file collegato) è leggibile lo aggiorna sul posto,
 * altrimenti crea una cartella nuova con i tre fogli.
 */
export async function generaExcel(dati, esistente = null) {
  const ExcelJS = await caricaExcelJS();
  let wb = null;
  if (esistente?.byteLength) { try { wb = await apriCartella(ExcelJS, esistente); } catch { wb = null; } }
  if (!wb) { wb = new ExcelJS.Workbook(); wb.creator = 'Totem Eventi'; }
  scriviCartella(wb, dati);
  return wb.xlsx.writeBuffer();
}
