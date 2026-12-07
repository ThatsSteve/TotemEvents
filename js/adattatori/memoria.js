// Adattatore in memoria: stessa interfaccia di indexeddb.js. Serve quando il browser nega l'archivio locale
// (navigazione privata) e come riferimento minimo per scrivere l'adattatore remoto.

import { RACCOLTE } from '../modello.js';

export function adattatoreMemoria(iniziale = {}) {
  const dati = Object.fromEntries(RACCOLTE.map((r) => [r, new Map((iniziale[r] ?? []).map((x) => [x.id, x]))]));
  return {
    nome: 'memoria',
    async apri() {},
    async carica() { return Object.fromEntries(RACCOLTE.map((r) => [r, [...dati[r].values()]])); },
    async applica(operazioni) {
      for (const op of operazioni) {
        if (op.tipo === 'metti') dati[op.raccolta].set(op.record.id, op.record); else dati[op.raccolta].delete(op.id);
      }
    },
  };
}
