// Adattatore IndexedDB: i dati restano sul dispositivo. Tre funzioni: apri, carica, applica (vedi store.js).

import { RACCOLTE } from '../modello.js';

const NOME_DB = 'totem-eventi';
const VERSIONE = 2;   // 2: raccolta «attivita» (preparazione degli eventi)

const attesa = (richiesta) => new Promise((ok, no) => {
  richiesta.onsuccess = () => ok(richiesta.result);
  richiesta.onerror = () => no(richiesta.error);
});

export function adattatoreIndexedDB() {
  let db = null;
  return {
    nome: 'dispositivo',
    async apri() {
      const richiesta = indexedDB.open(NOME_DB, VERSIONE);
      richiesta.onupgradeneeded = () => {
        for (const r of RACCOLTE) if (!richiesta.result.objectStoreNames.contains(r)) richiesta.result.createObjectStore(r, { keyPath: 'id' });
      };
      db = await attesa(richiesta);
      db.onversionchange = () => db.close();
    },
    async carica() {
      const tx = db.transaction(RACCOLTE, 'readonly');
      const coppie = await Promise.all(RACCOLTE.map(async (r) => [r, await attesa(tx.objectStore(r).getAll())]));
      return Object.fromEntries(coppie);
    },
    applica(operazioni) {
      return new Promise((ok, no) => {
        const tx = db.transaction([...new Set(operazioni.map((o) => o.raccolta))], 'readwrite');
        tx.oncomplete = () => ok();
        tx.onerror = () => no(tx.error);
        tx.onabort = () => no(tx.error ?? new Error('Scrittura interrotta'));
        for (const op of operazioni) {
          const archivio = tx.objectStore(op.raccolta);
          if (op.tipo === 'metti') archivio.put(op.record); else archivio.delete(op.id);
        }
      });
    },
  };
}
