// Finestre, avvisi e modulo dell'evento.

import { h, icona, segno, aggiungi, svuota, idUnico, posizionaMenu } from './dom.js';
import { CAMPI, vociDi, pulisci, normalizzaEvento, normalizzaAttivita, nuovoId, attivitaDi, statoPreparazione, dataBreve, oggiIso, contattiDi } from './modello.js';
import { scaricaIcs } from './calendario.js';

/** Finestra modale (dialog nativo: trappola del fuoco ed Esc inclusi). Su telefono sale dal basso. */
export function finestra({ titolo, voce, corpo, piede, alChiudere }) {
  const idTitolo = idUnico('titolo');
  const d = h('dialog', { class: 'finestra vetro-alto', 'aria-labelledby': idTitolo },
    h('div', { class: 'capo' },
      h('div', {}, h('h2', { class: 'sezione', id: idTitolo }, titolo), voce && h('p', { class: 'voce' }, voce)),
      h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': 'Chiudi', onclick: () => d.close() }, icona('chiudi'))),
    h('div', { class: 'corpo' }, corpo),
    h('div', { class: 'piede' }, piede));
  d.addEventListener('close', () => { d.remove(); alChiudere?.(); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });   // tocco sul velo
  document.body.append(d);
  d.showModal();
  return d;
}

let zona = null;
/** Avviso breve in basso, letto dagli screen reader. Con `azione` mostra un pulsante (di solito Annulla). */
export function avviso(testo, { azione, etichetta = 'Annulla', errore = false, durata = 7000 } = {}) {
  zona ??= document.body.appendChild(h('div', { class: 'avvisi', role: 'status', 'aria-live': 'polite' }));
  const el = h('div', { class: `avviso vetro-alto${errore ? ' errore-avviso' : ''}` }, h('span', {}, testo),
    azione ? h('button', { class: 'btn', type: 'button', onclick: () => { el.remove(); azione(); } }, etichetta)
      : h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': 'Chiudi avviso', onclick: () => el.remove() }, icona('chiudi')));
  zona.replaceChildren(el);
  setTimeout(() => el.remove(), errore ? durata * 2 : durata);
}

/** Controllo adatto al tipo del campo. `valore()` restituisce il valore pulito. */
export function controllo(campo, valoreIniziale, liste, { id, classe = true } = {}) {
  let el;
  if (campo.tipo === 'scelta') {
    const voci = vociDi(campo, liste);
    if (valoreIniziale && !voci.some((v) => v.valore === valoreIniziale)) voci.push({ valore: valoreIniziale, nome: valoreIniziale });
    el = h('select', { class: classe && 'scelta', id },
      campo.lista !== 'stati' && h('option', { value: '' }, 'Non indicato'),
      voci.map((v) => h('option', { value: v.valore, selected: v.valore === valoreIniziale }, v.nome)));
  } else if (campo.tipo === 'lungo') {
    el = h('textarea', { class: classe && 'testo', id, rows: 4, value: valoreIniziale ?? '', maxLength: 4000 });
  } else if (campo.tipo === 'bool') {
    el = h('input', { type: 'checkbox', id, checked: valoreIniziale === true });
  } else {
    const tipo = { data: 'date', numero: 'number', euro: 'number', url: 'url' }[campo.tipo] ?? 'text';
    el = h('input', { class: classe && 'testo', type: tipo, id, value: valoreIniziale ?? '', maxLength: 500,
      step: campo.tipo === 'euro' ? '1' : campo.tipo === 'numero' ? 'any' : null, min: campo.min ?? (campo.tipo === 'euro' ? 0 : null), max: campo.max ?? null,
      inputMode: campo.tipo === 'euro' ? 'numeric' : campo.tipo === 'numero' ? 'decimal' : null, autocomplete: 'off' });
  }
  el.valore = () => pulisci(campo, campo.tipo === 'bool' ? el.checked : el.value);
  return el;
}

/**
 * Preparazione dell'evento: le attività divise per fase, da spuntare. Si salvano subito nello store,
 * quindi anche nel file Excel collegato (foglio «Preparazione»). Restituisce { elemento, smetti }.
 */
export function sezionePreparazione({ store, evento, fasi }) {
  const el = h('section', { class: 'gruppo preparazione', id: idUnico('prep') });
  const riepilogo = h('p', { class: 'nota' });
  const elenco = h('div', { class: 'fasi-prep' });
  const idVoce = idUnico('voce');
  const voce = h('input', { class: 'testo', type: 'text', id: idVoce, placeholder: 'Cosa c’è da fare', maxLength: 300, autocomplete: 'off' });
  const fase = h('select', { class: 'scelta', 'aria-label': 'Fase' }, fasi.map((f) => h('option', { value: f }, f)), h('option', { value: '' }, 'Senza fase'));
  const scadenza = h('input', { class: 'testo', type: 'date', 'aria-label': 'Scadenza' });
  const aggiungiAttivita = () => {
    const testo = voce.value.trim();
    if (!testo) { voce.focus(); return; }
    const presenti = attivitaDi(store.elenca('attivita'), evento.id);
    const a = normalizzaAttivita({ evento: evento.id, fase: fase.value, voce: testo, scadenza: scadenza.value, ordine: presenti.length + 1 });
    store.salva('attivita', a, { etichetta: `Attività «${a.voce}»` });
    voce.value = ''; voce.focus();
  };

  const disegna = () => {
    const tutte = attivitaDi(store.elenca('attivita'), evento.id, fasi);
    const s = statoPreparazione(tutte);
    const oggi = oggiIso();
    riepilogo.textContent = s.totale
      ? `${s.fatte} di ${s.totale} fatte. Le attività si salvano subito, senza bisogno di «Salva».`
      : 'Ancora nessuna attività. Scrivi cosa c’è da fare e scegli la fase: si salva subito.';
    const perFase = new Map();
    for (const a of tutte) { if (!perFase.has(a.fase)) perFase.set(a.fase, []); perFase.get(a.fase).push(a); }
    aggiungi(svuota(elenco), [...perFase].map(([nomeFase, voci]) => h('div', { class: 'fase-prep' },
      h('h4', { class: 'nome-campo' }, nomeFase || 'Senza fase', h('span', { class: 'quanti' }, `${voci.filter((a) => a.fatto).length} di ${voci.length}`)),
      h('ul', {}, voci.map((a) => {
        const id = idUnico('att');
        return h('li', { class: `attivita${a.fatto ? ' fatta' : ''}` },
          h('input', { type: 'checkbox', id, checked: a.fatto, onchange: (e) => store.salva('attivita', { ...a, fatto: e.target.checked }, { etichetta: `${e.target.checked ? 'Fatto' : 'Da fare'}: «${a.voce}»` }) }),
          h('label', { for: id }, a.voce),
          a.scadenza ? h('span', { class: `scade${!a.fatto && a.scadenza < oggi ? ' in-ritardo' : ''}` }, dataBreve(a.scadenza)) : null,
          h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': `Togli «${a.voce}»`, onclick: () => store.elimina('attivita', a.id, { etichetta: `Tolta l’attività «${a.voce}»` }) }, icona('chiudi')));
      })))));
  };
  const smetti = store.ascolta((info) => { if (info.raccolte?.includes('attivita')) disegna(); });
  disegna();
  aggiungi(el, [h('h3', { class: 'etichetta' }, 'Preparazione'), riepilogo, elenco,
    // Invio qui aggiunge l'attività e non invia il modulo dell'evento che la contiene
    h('div', { class: 'nuova-attivita', onkeydown: (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); aggiungiAttivita(); } } }, h('label', { class: 'solo-lettori', for: idVoce }, 'Nuova attività'), voce, fase, scadenza,
      h('button', { class: 'btn', type: 'button', onclick: aggiungiAttivita }, icona('piu'), 'Aggiungi'))]);
  return { elemento: el, smetti, voce };
}

/**
 * Contatti dell'evento dalla Rubrica, con le loro note: si leggono qui, si modificano nel file Excel.
 * Solo testo (textContent): i dati arrivano da un file importato. Email e telefono sono link che apre chi li tocca, l'app non scrive a nessuno.
 */
function sezioneContatti({ store, evento }) {
  const el = h('section', { class: 'gruppo contatti-evento' });
  const disegna = () => {
    const elenco = contattiDi(evento, store.elenca('contatti'));
    const sito = (u) => (/^https?:\/\//i.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')) : h('span', {}, u));
    aggiungi(svuota(el), [h('h3', { class: 'etichetta' }, 'Contatti'),
      elenco.length ? h('ul', { class: 'elenco-contatti' }, elenco.map((c) => h('li', { class: 'contatto' },
        h('p', { class: 'chi' }, c.nome || c.organizzazione || 'Contatto senza nome'),
        [c.nome && c.organizzazione, c.ruolo].some(Boolean) && h('p', { class: 'dove-lavora' }, [c.nome ? c.organizzazione : '', c.ruolo].filter(Boolean).join(', ')),
        h('p', { class: 'recapiti' },
          c.email && h('a', { href: `mailto:${c.email}` }, c.email),
          c.telefono && h('a', { href: `tel:${c.telefono.replace(/[^\d+]/g, '')}` }, c.telefono),
          c.web && sito(c.web)),
        c.note && h('p', { class: 'nota-contatto' }, c.note),
        c.ultimoContatto && h('p', { class: 'nota' }, `Ultimo contatto ${dataBreve(c.ultimoContatto)}`))))
        : h('p', { class: 'nota' }, store.conta('contatti') ? 'Nessun contatto in Rubrica per questo evento.' : 'La Rubrica non è sul dispositivo: si carica con «Excel» › «Importa da un file».')]);
  };
  const smetti = store.ascolta((info) => { if (info.raccolte?.includes('contatti')) disegna(); });
  disegna();
  return { elemento: el, smetti };
}

/** Modulo completo dell'evento: tutti i campi e, per un evento già salvato, la preparazione. */
export function moduloEvento({ store, liste, evento = null, alSalvare, alDuplicare, alEliminare, preparazione = false }) {
  const nuovo = !evento;
  const base = evento ?? normalizzaEvento({});
  const controlli = {};
  const errore = h('p', { class: 'errore', role: 'alert', hidden: true });
  const gruppi = ['Evento', 'Partecipazione', 'Logistica', 'Budget', 'Note', 'Verifica'];
  const prep = nuovo ? null : sezionePreparazione({ store, evento: base, fasi: liste?.fasi ?? [] });
  // i contatti seguono la partecipazione: chi sentire viene subito dopo se si va
  const rubrica = nuovo ? null : sezioneContatti({ store, evento: base });
  const corpo = gruppi.map((g) => [g === 'Logistica' && prep ? prep.elemento : null, gruppoCampi(g), g === 'Partecipazione' && rubrica ? rubrica.elemento : null]);
  function gruppoCampi(g) { return h('section', { class: 'gruppo' },
    h('h3', { class: 'etichetta' }, g),
    h('div', { class: 'griglia-campi' }, CAMPI.filter((c) => c.gruppo === g).map((c) => {
      const id = idUnico('campo');
      const el = (controlli[c.chiave] = controllo(c, base[c.chiave], liste, { id }));
      if (c.tipo === 'bool') return h('div', { class: 'riga-campo' }, h('label', { class: 'spunta', for: id }, el, c.nome));
      return h('div', { class: `riga-campo${c.tipo === 'lungo' || c.chiave === 'nome' ? ' larga' : ''}` }, h('label', { class: 'nome-campo', for: id }, c.nome), el);
    }))); }
  const salva = () => {
    const ev = { ...base };
    for (const c of CAMPI) ev[c.chiave] = controlli[c.chiave].valore();
    if (!ev.nome) { errore.textContent = 'Scrivi il nome dell’evento.'; errore.hidden = false; controlli.nome.focus(); return; }
    if (ev.inizio && ev.fine && ev.fine < ev.inizio) { errore.textContent = 'La fine viene prima dell’inizio.'; errore.hidden = false; controlli.fine.focus(); return; }
    const pulito = normalizzaEvento(ev);
    pulito.interno = base.interno;
    if (nuovo) pulito.id = nuovoId(pulito.nome, pulito.inizio, new Set(store.elenca('eventi').map((e) => e.id)));
    store.salva('eventi', pulito, { etichetta: nuovo ? `Nuovo evento «${pulito.nome}»` : `Modifica di «${pulito.nome}»` });
    d.close();
    alSalvare?.(pulito);
  };
  const d = finestra({
    titolo: nuovo ? 'Nuovo evento' : base.nome,
    voce: nuovo ? 'Bastano il nome e la data: il resto si completa dopo' : null,
    alChiudere: () => { prep?.smetti(); rubrica?.smetti(); },
    corpo: aggiungi(h('form', { class: 'corpo-modulo', onsubmit: (e) => { e.preventDefault(); salva(); } }), [corpo, errore, h('button', { type: 'submit', hidden: true })]),
    piede: [!nuovo && alDuplicare && h('button', { class: 'btn nudo sinistra', type: 'button', onclick: () => { d.close(); alDuplicare(base); } }, icona('duplica'), 'Duplica'),
      !nuovo && alEliminare && h('button', { class: 'btn nudo', type: 'button', onclick: () => { d.close(); alEliminare(base); } }, icona('elimina'), 'Elimina'),
      !nuovo && base.inizio && h('button', { class: 'btn nudo', type: 'button', title: 'Scarica un file .ics da aprire in Google Calendar, Outlook o Calendario', onclick: () => scaricaIcs([base], base.nome) }, icona('calendario'), 'Calendario'),
      h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Chiudi'), h('button', { class: 'btn pieno', type: 'button', onclick: salva }, nuovo ? 'Aggiungi' : 'Salva')],
  });
  if (nuovo) controlli.nome.focus();
  else if (preparazione && prep) { prep.elemento.scrollIntoView({ block: 'start' }); prep.voce.focus({ preventScroll: true }); }
  return d;
}

/**
 * Elenco a comparsa per scegliere una voce (al posto del menu nativo del browser).
 * Frecce per spostarsi, Invio per scegliere, Esc per chiudere. Restituisce la voce scelta oppure undefined.
 */
export function scegliVoce(ancora, voci, attuale, { etichetta, conSegno = false } = {}) {
  return new Promise((risolvi) => {
    let scelta;
    const menu = h('div', { class: 'menu elenco vetro-alto', popover: 'auto', role: 'listbox', 'aria-label': etichetta },
      voci.map((v) => h('button', { class: 'voce-menu', type: 'button', role: 'option', 'aria-selected': String(v.valore === attuale),
        onclick: () => { scelta = v.valore; menu.hidePopover(); } }, conSegno ? segno(v.valore) : null, h('span', {}, v.nome), v.valore === attuale ? icona('spunta') : null)));
    menu.addEventListener('keydown', (e) => {
      const pulsanti = [...menu.querySelectorAll('button')];
      const i = pulsanti.indexOf(document.activeElement);
      const vai = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: pulsanti.length - 1 }[e.key];
      if (vai !== undefined) { e.preventDefault(); pulsanti[Math.max(0, Math.min(pulsanti.length - 1, vai))].focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); menu.hidePopover(); }
    });
    menu.addEventListener('toggle', (e) => { if (e.newState === 'closed') { menu.remove(); risolvi(scelta); } });
    document.body.append(menu);
    menu.showPopover();
    posizionaMenu(menu, ancora);
    (menu.querySelector('[aria-selected="true"]') ?? menu.querySelector('button'))?.focus();
  });
}
