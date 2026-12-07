// Filtri comuni a tutte le viste: anno, stato, tipologia, continente, paese, rilevanza, ricerca.
// Lo stato vive qui, fuori dalle viste, così resta quando si cambia vista. Si conserva per la sessione
// in sessionStorage: mai nell'indirizzo della pagina.

import { STATI, RILEVANZE, CONTINENTI, annoDi } from './modello.js';

const CHIAVE = 'totem-eventi-filtri';
const GRUPPI = ['stato', 'tipologia', 'continente', 'paese', 'rilevanza'];

export function creaFiltri() {
  const stato = { anno: null, stato: [], tipologia: [], continente: [], paese: [], rilevanza: [], testo: '' };
  const ascoltatori = new Set();
  try {
    const salvato = JSON.parse(sessionStorage.getItem(CHIAVE) ?? 'null');
    if (salvato && typeof salvato === 'object') {
      if (salvato.anno === 'tutti' || Number.isInteger(salvato.anno)) stato.anno = salvato.anno;
      for (const g of GRUPPI) if (Array.isArray(salvato[g])) stato[g] = salvato[g].filter((x) => typeof x === 'string').slice(0, 100);
    }
  } catch { /* sessione non leggibile: filtri di serie */ }

  const avvisa = () => {
    try { sessionStorage.setItem(CHIAVE, JSON.stringify({ ...stato, testo: undefined })); } catch { /* sessione non scrivibile */ }
    for (const fn of ascoltatori) fn();
  };
  const senzaAccenti = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  return {
    stato,
    ascolta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); },

    /** Alla prima apertura: l'anno in corso se ha eventi, altrimenti tutti. */
    annoIniziale(eventi) {
      if (stato.anno !== null) return;
      const anno = new Date().getFullYear();
      stato.anno = eventi.some((e) => annoDi(e) === anno) ? anno : 'tutti';
    },
    imposta(chiave, valore) { stato[chiave] = valore; avvisa(); },
    alterna(gruppo, voce) {
      const i = stato[gruppo].indexOf(voce);
      if (i >= 0) stato[gruppo].splice(i, 1); else stato[gruppo].push(voce);
      avvisa();
    },
    azzera(gruppo) {
      if (gruppo) stato[gruppo] = []; else { for (const g of GRUPPI) stato[g] = []; stato.testo = ''; }
      avvisa();
    },
    get attivi() { return GRUPPI.reduce((n, g) => n + stato[g].length, 0) + (stato.testo ? 1 : 0); },

    /**
     * Gli eventi che passano i filtri. `salta` esclude un gruppo (serve per i conteggi dentro i menu).
     * La rilevanza D (fuori target) resta nascosta finché non la si sceglie nel filtro Rilevanza.
     */
    applica(eventi, { salta = null } = {}) {
      const testo = senzaAccenti(stato.testo.trim());
      return eventi.filter((e) => {
        if (salta !== 'anno' && stato.anno !== 'tutti' && stato.anno !== null && annoDi(e) !== stato.anno) return false;
        for (const g of GRUPPI) {
          if (g === salta) continue;
          if (stato[g].length && !stato[g].includes(e[g] || '')) return false;
        }
        if (salta !== 'rilevanza' && e.rilevanza === 'D' && !stato.rilevanza.includes('D')) return false;
        if (testo && !senzaAccenti(`${e.nome} ${e.citta} ${e.luogo} ${e.paese} ${e.tipologia} ${e.organizzatore} ${e.note} ${e.vettura}`).includes(testo)) return false;
        return true;
      });
    },

    /** Voci disponibili per un gruppo, con quanti eventi ne ha ciascuna (dati gli altri filtri). */
    voci(gruppo, eventi, liste) {
      const base = this.applica(eventi, { salta: gruppo });
      const conta = new Map();
      for (const e of base) conta.set(e[gruppo] || '', (conta.get(e[gruppo] || '') ?? 0) + 1);
      let ordine;
      if (gruppo === 'stato') ordine = STATI;
      else if (gruppo === 'rilevanza') ordine = RILEVANZE.map((r) => r.codice);
      else if (gruppo === 'continente') ordine = CONTINENTI;
      else if (gruppo === 'tipologia') ordine = [...new Set([...(liste.tipologie ?? []), ...eventi.map((e) => e.tipologia).filter(Boolean)])];
      else ordine = [...new Set(eventi.map((e) => e[gruppo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
      const voci = ordine.map((v) => ({
        valore: v,
        nome: gruppo === 'rilevanza' ? `${v} ${RILEVANZE.find((r) => r.codice === v).nome}` : v,
        quanti: conta.get(v) ?? 0,
      }));
      if (conta.get('') && gruppo !== 'stato') voci.push({ valore: '', nome: 'Non indicato', quanti: conta.get('') });
      return voci;
    },
    anni(eventi) { return [...new Set(eventi.map(annoDi).filter(Boolean))].sort((a, b) => a - b); },
  };
}

export const NOMI_GRUPPI = { stato: 'Stato', tipologia: 'Tipologia', continente: 'Continente', paese: 'Paese', rilevanza: 'Rilevanza' };
