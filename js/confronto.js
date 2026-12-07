// Confronto tra un pacchetto importato e i dati presenti, prima di scrivere qualsiasi cosa.
// «Unisci»: i record del file aggiornano quelli presenti solo dove il file ha un valore; nulla viene tolto.
// «Sostituisci»: eventi, contatti e liste diventano quelli del file.

import { CAMPI, CAMPI_CONTATTO, CAMPI_ATTIVITA, LISTE, annoDi, normalizzaEvento, normalizzaContatto, normalizzaAttivita, normalizzaVoci, mostra } from './modello.js';

const chiaveEvento = (e) => `${String(e.nome).trim().toLowerCase()}|${annoDi(e) ?? ''}`;
const chiaveContatto = (c) => `${String(c.email || c.nome).trim().toLowerCase()}|${String(c.evento).trim().toLowerCase()}`;
const vuoto = (v) => v === '' || v === null || v === undefined || v === false;

/** Controlla e pulisce un pacchetto JSON (backup o file di data/). Lancia un errore leggibile se non è valido. */
export function pacchettoDaJson(testo) {
  let dati;
  try { dati = JSON.parse(testo); } catch { throw new Error('Il file JSON non è leggibile.'); }
  if (!dati || typeof dati !== 'object' || dati.formato !== 'totem-eventi') throw new Error('Il file non è un archivio di Totem Eventi.');
  if (Number(dati.versione) > 1) throw new Error('Il file viene da una versione più recente dell’app.');
  const pacchetto = { eventi: [], contatti: [], liste: null, attivita: Array.isArray(dati.attivita) ? dati.attivita.slice(0, 20000).map(normalizzaAttivita).filter((a) => a.voce && a.evento) : null, avvisi: [], statiEspliciti: Array.isArray(dati.eventi) && dati.eventi.some((e) => e && typeof e === 'object' && 'stato' in e) };
  if (Array.isArray(dati.eventi)) pacchetto.eventi = dati.eventi.slice(0, 5000).map(normalizzaEvento).filter((e) => e.nome);
  if (Array.isArray(dati.contatti)) pacchetto.contatti = dati.contatti.slice(0, 5000).map(normalizzaContatto);
  if (Array.isArray(dati.liste)) {
    pacchetto.liste = {};
    for (const l of dati.liste) if (l && Object.hasOwn(LISTE, l.id)) pacchetto.liste[l.id] = normalizzaVoci(l.voci);
  }
  if (!pacchetto.eventi.length && !pacchetto.contatti.length && !pacchetto.liste && !pacchetto.attivita?.length) throw new Error('Nel file non ci sono eventi, contatti o liste.');
  return pacchetto;
}

/**
 * @returns riepilogo con i conteggi e `pacchetto(modo)`: ciò che va passato a store.importa.
 */
export function confronta(store, importato) {
  const presenti = store.elenca('eventi');
  const perId = new Map(presenti.map((e) => [e.id, e]));
  const perChiave = new Map(presenti.map((e) => [chiaveEvento(e), e]));
  const liste = Object.fromEntries(store.elenca('liste').map((l) => [l.id, l.voci]));

  const ev = { nuovi: [], cambiati: [], uguali: 0, soloQui: [] };
  const visti = new Set();
  const sostituti = [];
  const idFinale = new Map();   // id dell'evento nel file -> id nell'app (serve alle attività)
  for (const nuovo of importato.eventi) {
    const prima = perId.get(nuovo.id) ?? perChiave.get(chiaveEvento(nuovo));
    if (!prima || visti.has(prima.id)) { ev.nuovi.push(nuovo); sostituti.push(nuovo); idFinale.set(nuovo.id, nuovo.id); continue; }
    idFinale.set(nuovo.id, prima.id);
    visti.add(prima.id);
    sostituti.push({ ...nuovo, id: prima.id });
    const dopo = { ...prima };
    const campi = [];
    for (const c of CAMPI) {
      const v = nuovo[c.chiave];
      if (vuoto(v) || v === prima[c.chiave]) continue;
      if (c.chiave === 'stato' && v === 'Da decidere' && prima.stato !== 'Da decidere' && !importato.statiEspliciti) continue;
      dopo[c.chiave] = v;
      campi.push({ nome: c.nome, prima: mostra(c, prima[c.chiave], liste) || 'vuoto', dopo: mostra(c, v, liste) });
    }
    dopo.interno = prima.interno || nuovo.interno;
    if (campi.length) ev.cambiati.push({ prima, dopo, campi }); else ev.uguali += 1;
  }
  ev.soloQui = presenti.filter((e) => !visti.has(e.id));

  const contattiPresenti = store.elenca('contatti');
  const cPerChiave = new Map(contattiPresenti.map((c) => [chiaveContatto(c), c]));
  const co = { nuovi: [], cambiati: [], uguali: 0, soloQui: 0 };
  const cVisti = new Set();
  const cSostituti = [];
  for (const nuovo of importato.contatti) {
    const prima = cPerChiave.get(chiaveContatto(nuovo));
    if (!prima || cVisti.has(prima.id)) { co.nuovi.push(nuovo); cSostituti.push(nuovo); continue; }
    cVisti.add(prima.id);
    cSostituti.push({ ...nuovo, id: prima.id });
    const dopo = { ...prima };
    let cambia = false;
    for (const c of CAMPI_CONTATTO) if (!vuoto(nuovo[c.chiave]) && nuovo[c.chiave] !== prima[c.chiave]) { dopo[c.chiave] = nuovo[c.chiave]; cambia = true; }
    if (cambia) co.cambiati.push({ dopo }); else co.uguali += 1;
  }
  co.soloQui = contattiPresenti.length - cVisti.size;

  // attività: l'evento a cui appartengono prende l'id che l'evento ha (o avrà) nell'app
  const at = { nuove: [], cambiate: [], uguali: 0, record: [] };
  if (importato.attivita) {
    const presenti = new Map(store.elenca('attivita').map((a) => [a.id, a]));
    for (const a of importato.attivita) {
      const rec = { ...a, evento: idFinale.get(a.evento) ?? a.evento };
      at.record.push(rec);
      const prima = presenti.get(rec.id);
      if (!prima) at.nuove.push(rec);
      else if (CAMPI_ATTIVITA.some((c) => c.chiave !== 'ordine' && rec[c.chiave] !== prima[c.chiave])) at.cambiate.push(rec);
      else at.uguali += 1;
    }
  }

  const vociNuove = [];
  if (importato.liste) for (const [id, voci] of Object.entries(importato.liste)) for (const v of voci) if (!(liste[id] ?? []).includes(v)) vociNuove.push({ lista: id, voce: v });

  return {
    eventi: ev, contatti: co, attivita: at, vociNuove, avvisi: importato.avvisi ?? [],
    nelFile: { eventi: importato.eventi.length, contatti: importato.contatti.length, attivita: importato.attivita?.length ?? 0 },
    vuoto: !ev.nuovi.length && !ev.cambiati.length && !co.nuovi.length && !co.cambiati.length && !vociNuove.length && !at.nuove.length && !at.cambiate.length,
    pacchetto(modo) {
      if (modo === 'sostituisci') {
        // i record del file prendono l'id di quelli che sostituiscono; un id solo per record
        const p = {
          eventi: [...new Map(sostituti.map((e) => [e.id, e])).values()],
          contatti: [...new Map(cSostituti.map((c) => [c.id, c])).values()],
        };
        if (importato.liste) p.liste = Object.entries(importato.liste).map(([id, voci]) => ({ id, voci }));
        if (importato.attivita) p.attivita = at.record;
        return p;
      }
      const p = { eventi: [...ev.nuovi, ...ev.cambiati.map((x) => x.dopo)], contatti: [...co.nuovi, ...co.cambiati.map((x) => x.dopo)] };
      if (at.nuove.length || at.cambiate.length) p.attivita = [...at.nuove, ...at.cambiate];
      if (vociNuove.length) p.liste = Object.entries(importato.liste).map(([id, voci]) => ({ id, voci: [...new Set([...(liste[id] ?? []), ...voci])] }));
      return p;
    },
  };
}
