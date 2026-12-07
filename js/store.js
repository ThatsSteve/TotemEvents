// Store: l'unica porta verso i dati. Le viste usano solo questa interfaccia e non sanno dove i dati sono salvati.
//
//   elenca(raccolta)                 tutti i record di una raccolta (copia in memoria, sincrona)
//   leggi(raccolta, id)              un record
//   salva(raccolta, record | [..])   crea o aggiorna
//   elimina(raccolta, id | [..])     toglie
//   importa(pacchetto, { modo })     'unisci' aggiunge e aggiorna, 'sostituisci' rimpiazza le raccolte presenti nel pacchetto
//   esporta()                        pacchetto completo per backup e ripristino
//   annulla()                        disfa l'ultima azione
//   ascolta(fn)                      avvisa a ogni cambiamento; restituisce la funzione per smettere
//
// Sotto c'è un adattatore con tre sole funzioni (vedi adattatori/indexeddb.js):
//   apri()             prepara l'archivio
//   carica()           { raccolta: [record, ...] }
//   applica(operazioni)  elenco atomico di { tipo: 'metti' | 'togli', raccolta, record | id }
// Per passare a un database condiviso basta un secondo adattatore con le stesse tre funzioni.

import { RACCOLTE } from './modello.js';

export const VERSIONE_PACCHETTO = 1;
const MAX_ANNULLA = 40;

export function creaStore(adattatore) {
  const dati = Object.fromEntries(RACCOLTE.map((r) => [r, new Map()]));
  const ascoltatori = new Set();
  const storia = [];   // { etichetta, inverse: [operazioni] }
  let coda = Promise.resolve();

  const copia = (x) => (x === undefined ? undefined : structuredClone(x));
  const avvisa = (info) => { for (const fn of ascoltatori) fn(info); };
  const controlla = (raccolta) => { if (!dati[raccolta]) throw new Error(`Raccolta sconosciuta: ${raccolta}`); };

  /** Applica le operazioni in memoria e nell'archivio; restituisce le operazioni inverse. */
  function esegui(operazioni) {
    const inverse = [];
    for (const op of operazioni) {
      controlla(op.raccolta);
      const mappa = dati[op.raccolta];
      const id = op.tipo === 'metti' ? op.record.id : op.id;
      if (!id) throw new Error('Record senza id');
      const prima = mappa.get(id);
      inverse.unshift(prima ? { tipo: 'metti', raccolta: op.raccolta, record: prima } : { tipo: 'togli', raccolta: op.raccolta, id });
      if (op.tipo === 'metti') mappa.set(id, copia(op.record)); else mappa.delete(id);
    }
    // le scritture vanno all'archivio una dopo l'altra, nell'ordine in cui sono state fatte
    const scritte = operazioni.map((op) => (op.tipo === 'metti' ? { ...op, record: copia(op.record) } : op));
    coda = coda.then(() => adattatore.applica(scritte)).catch((e) => { avvisa({ errore: e }); });
    return inverse;
  }

  function azione(etichetta, operazioni, { annullabile = true } = {}) {
    if (!operazioni.length) return coda;
    const inverse = esegui(operazioni);
    if (annullabile) { storia.push({ etichetta, inverse }); if (storia.length > MAX_ANNULLA) storia.shift(); }
    avvisa({ etichetta, raccolte: [...new Set(operazioni.map((o) => o.raccolta))] });
    return coda;
  }

  return {
    async pronto() {
      await adattatore.apri();
      const tutto = await adattatore.carica();
      for (const r of RACCOLTE) { dati[r].clear(); for (const rec of tutto[r] ?? []) dati[r].set(rec.id, rec); }
    },
    nome: adattatore.nome,

    elenca(raccolta) { controlla(raccolta); return [...dati[raccolta].values()].map(copia); },
    leggi(raccolta, id) { controlla(raccolta); return copia(dati[raccolta].get(id)); },
    conta(raccolta) { controlla(raccolta); return dati[raccolta].size; },

    salva(raccolta, record, { etichetta = 'Modifica', annullabile = true } = {}) {
      const elenco = Array.isArray(record) ? record : [record];
      return azione(etichetta, elenco.map((r) => ({ tipo: 'metti', raccolta, record: r })), { annullabile });
    },
    elimina(raccolta, id, { etichetta = 'Eliminazione' } = {}) {
      const ids = (Array.isArray(id) ? id : [id]).filter((x) => dati[raccolta]?.has(x));
      return azione(etichetta, ids.map((x) => ({ tipo: 'togli', raccolta, id: x })));
    },

    /** pacchetto: { eventi: [...], contatti: [...], liste: [...], ... }. Solo le raccolte presenti vengono toccate. */
    importa(pacchetto, { modo = 'unisci', etichetta = 'Importazione', annullabile = true } = {}) {
      const operazioni = [];
      for (const r of RACCOLTE) {
        const nuovi = pacchetto?.[r];
        if (!Array.isArray(nuovi)) continue;
        if (modo === 'sostituisci') {
          const restano = new Set(nuovi.map((x) => x.id));
          for (const id of dati[r].keys()) if (!restano.has(id)) operazioni.push({ tipo: 'togli', raccolta: r, id });
        }
        for (const rec of nuovi) operazioni.push({ tipo: 'metti', raccolta: r, record: rec });
      }
      return azione(etichetta, operazioni, { annullabile });
    },
    esporta() {
      const pacchetto = { formato: 'totem-eventi', versione: VERSIONE_PACCHETTO, esportato: new Date().toISOString() };
      for (const r of RACCOLTE) pacchetto[r] = this.elenca(r);
      return pacchetto;
    },

    get ultimaAzione() { return storia.at(-1)?.etichetta ?? null; },
    annulla() {
      const ultima = storia.pop();
      if (!ultima) return null;
      esegui(ultima.inverse);
      avvisa({ etichetta: `Annullato: ${ultima.etichetta}`, annullato: true, raccolte: [...new Set(ultima.inverse.map((o) => o.raccolta))] });
      return ultima.etichetta;
    },

    ascolta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); },
    /** Attende che tutte le scritture siano arrivate all'archivio. */
    salvato() { return coda; },
  };
}
