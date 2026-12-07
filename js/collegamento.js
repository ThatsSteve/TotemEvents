// File Excel collegato: a ogni modifica nell'app il file .xlsx sul computer viene aggiornato.
// Usa la File System Access API (Chrome ed Edge su computer). Il collegamento resta sul dispositivo, in un archivio
// a parte, e non entra nei backup. L'app scrive solo dopo che l'utente ha scelto il file e dato il permesso.
//
// Stati: nessuno, pronto, permesso (serve un clic per ridare il permesso), scrivo, aggiornato, occupato (file aperto in Excel), errore.

import { generaExcel } from './excel-scrivi.js';

const NOME_DB = 'totem-eventi-collegamento';
const ATTESA = 1500;
const TIPI = [{ description: 'Cartella di lavoro Excel', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }];

const attesa = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function archivio(modo, fn) {
  const apri = indexedDB.open(NOME_DB, 1);
  apri.onupgradeneeded = () => apri.result.createObjectStore('file');
  const db = await attesa(apri);
  try { return await attesa(fn(db.transaction('file', modo).objectStore('file'))); } finally { db.close(); }
}

export function creaCollegamento({ store }) {
  const supportato = 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;
  const ascoltatori = new Set();
  const stato = { fase: 'nessuno', nome: '', quando: null };
  let file = null;        // FileSystemFileHandle
  let timer = null;
  let scrivendo = false;
  let daRifare = false;

  const imposta = (fase, extra = {}) => { Object.assign(stato, { fase }, extra); for (const fn of ascoltatori) fn(stato); };
  const dati = () => ({ eventi: store.elenca('eventi'), contatti: store.elenca('contatti'), attivita: store.elenca('attivita'), liste: Object.fromEntries(store.elenca('liste').map((l) => [l.id, l.voci])) });

  async function scrivi() {
    if (!file) return;
    if (scrivendo) { daRifare = true; return; }
    scrivendo = true;
    imposta('scrivo');
    try {
      if (await file.queryPermission({ mode: 'readwrite' }) !== 'granted') { imposta('permesso'); return; }
      let esistente = null;
      try { esistente = await (await file.getFile()).arrayBuffer(); } catch { /* file nuovo o non leggibile: si crea da capo */ }
      const byte = await generaExcel(dati(), esistente);
      const scrittore = await file.createWritable();
      await scrittore.write(byte);
      await scrittore.close();
      imposta('aggiornato', { quando: new Date() });
    } catch (e) {
      // Excel tiene bloccato il file mentre è aperto: la scrittura riparte alla prossima modifica o con «Aggiorna ora»
      imposta(e?.name === 'NoModificationAllowedError' || e?.name === 'InvalidStateError' || e?.name === 'NotReadableError' ? 'occupato' : e?.name === 'NotAllowedError' ? 'permesso' : 'errore');
    } finally {
      scrivendo = false;
      if (daRifare) { daRifare = false; programma(); }
    }
  }
  function programma() {
    if (!file) return;
    clearTimeout(timer);
    timer = setTimeout(scrivi, ATTESA);
  }

  async function adotta(handle) {
    file = handle;
    await archivio('readwrite', (a) => a.put(handle, 'excel'));
    imposta('pronto', { nome: handle.name, quando: null });
  }

  store.ascolta((info) => { if (info.raccolte?.some((r) => ['eventi', 'contatti', 'liste', 'attivita'].includes(r))) programma(); });

  return {
    supportato,
    stato,
    ascolta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); },

    /** All'avvio: ritrova il file collegato. Il permesso di scrittura va ridato con un clic a ogni nuova sessione. */
    async riprendi() {
      if (!supportato) return;
      try {
        const handle = await archivio('readonly', (a) => a.get('excel'));
        if (!handle) return;
        file = handle;
        imposta(await handle.queryPermission({ mode: 'readwrite' }) === 'granted' ? 'pronto' : 'permesso', { nome: handle.name });
      } catch { /* archivio non disponibile: nessun collegamento */ }
    },
    /** Sceglie un file esistente. Restituisce il File da confrontare con i dati dell'app, oppure null se si rinuncia. */
    async collega() {
      let handle;
      try { [handle] = await window.showOpenFilePicker({ types: TIPI, excludeAcceptAllOption: true }); } catch { return null; }
      if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') { imposta('nessuno'); return null; }
      await adotta(handle);
      return handle.getFile();
    },
    /** Crea un file nuovo e ci scrive subito i dati dell'app. */
    async crea() {
      let handle;
      try { handle = await window.showSaveFilePicker({ suggestedName: 'Totem Eventi.xlsx', types: TIPI }); } catch { return false; }
      await adotta(handle);
      await scrivi();
      return true;
    },
    /** Da chiamare dentro un clic: ridà il permesso e scrive. */
    async aggiornaOra() {
      if (!file) return;
      if (await file.requestPermission({ mode: 'readwrite' }) !== 'granted') { imposta('permesso'); return; }
      clearTimeout(timer);
      await scrivi();
    },
    /** Il file com'è adesso sul disco, per riportare nell'app le modifiche fatte in Excel. */
    async leggi() { return file ? file.getFile() : null; },
    async scollega() {
      clearTimeout(timer);
      file = null;
      try { await archivio('readwrite', (a) => a.delete('excel')); } catch { /* già tolto */ }
      imposta('nessuno', { nome: '', quando: null });
    },
  };
}
