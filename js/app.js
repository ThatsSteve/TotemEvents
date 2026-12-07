// Avvio di Totem Eventi: store, seed alla prima apertura, testata, filtri comuni, tabella e globo.

import { h, icona, segno, svuota, aggiungi, menuSu } from './dom.js';
import { creaStore } from './store.js';
import { adattatoreIndexedDB } from './adattatori/indexeddb.js';
import { adattatoreMemoria } from './adattatori/memoria.js';
import { STATI, LISTE, LISTE_PREDEFINITE, RILEVANZE, normalizzaEvento, normalizzaVoci, periodo, oggiIso, annoDi,
  prossimiEventi, quandoManca, attivitaDi, statoPreparazione, euro, daChiudere } from './modello.js';
import { scaricaIcs } from './calendario.js';
import { creaFiltri, NOMI_GRUPPI } from './filtri.js';
import { finestra, avviso } from './ui.js';
import { leggiFileExcel } from './excel.js';
import { confronta, pacchettoDaJson } from './confronto.js';
import { creaCollegamento } from './collegamento.js';
import { generaExcel } from './excel-scrivi.js';
import { vistaTabella } from './viste/tabella.js';

const NUMERI = ['Nessun', 'Un', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Otto', 'Nove', 'Dieci'];
const quanti = (n, uno, molti) => `${n <= 10 ? NUMERI[n] : n} ${n === 1 ? uno : molti}`;
const PLURALE = { Confermato: 'Confermati', 'Da decidere': 'Da decidere', 'Non partecipa': 'Non partecipa' };

/* ---------- dati ---------- */

async function apriStore() {
  let store = creaStore(adattatoreIndexedDB());
  try { await store.pronto(); } catch {
    store = creaStore(adattatoreMemoria());
    await store.pronto();
    avviso('Il browser non permette di salvare sul dispositivo: i dati restano solo finché la pagina è aperta.', { errore: true });
  }
  return store;
}

const json = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url); return r.json(); };

/** Prima apertura: elenco pubblico e liste; se la cartella riservata è sul dispositivo, anche stati e note interne. */
async function semina(store) {
  if (store.leggi('impostazioni', 'seme')) return;
  const pacchetto = { eventi: [], liste: Object.entries(LISTE_PREDEFINITE).map(([id, voci]) => ({ id, voci })) };
  try {
    const [pubblico, liste] = await Promise.all([json('data/eventi.json'), json('data/liste.json')]);
    pacchetto.eventi = (pubblico.eventi ?? []).map(normalizzaEvento).filter((e) => e.id && e.nome);
    for (const l of liste.liste ?? []) if (Object.hasOwn(LISTE, l.id)) pacchetto.liste.find((x) => x.id === l.id).voci = normalizzaVoci(l.voci);
  } catch { avviso('Non riesco a leggere l’elenco di partenza. Puoi importarlo da file.', { errore: true }); }
  try {
    const interno = await json('data/privato/interno.json');
    const perId = new Map(pacchetto.eventi.map((e) => [e.id, e]));
    for (const [id, campi] of Object.entries(interno.campi ?? {})) if (perId.has(id)) perId.set(id, normalizzaEvento({ ...perId.get(id), ...campi }));
    pacchetto.eventi = [...perId.values(), ...(interno.eventi ?? []).map((e) => ({ ...normalizzaEvento(e), interno: true })).filter((e) => e.id && e.nome && !perId.has(e.id))];
  } catch { /* versione ospitata: la cartella riservata non c'è */ }
  pacchetto.impostazioni = [{ id: 'seme', versione: 1, quando: new Date().toISOString() }];
  await store.importa(pacchetto, { annullabile: false });
}

/** La scelta corrente: un evento, lo stesso per tabella, globo e cartellino. */
function creaSelezione() {
  const ascoltatori = new Set();
  return {
    id: null,
    imposta(id, da = null) { if (id === this.id) return; this.id = id; for (const fn of ascoltatori) fn(id, da); },
    ascolta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); },
  };
}

/* ---------- importazione ---------- */

async function importa(store, file, { seUguale } = {}) {
  let letto;
  try {
    if (/\.xlsx$/i.test(file.name)) letto = await leggiFileExcel(file);
    else if (/\.json$/i.test(file.name)) { if (file.size > 25e6) throw new Error('File troppo grande (massimo 25 MB).'); letto = pacchettoDaJson(await file.text()); }
    else throw new Error('Scegli un file .xlsx o .json.');
  } catch (e) { avviso(e.message || 'Importazione non riuscita.', { errore: true }); return; }
  const c = confronta(store, letto);
  if (c.vuoto && seUguale) { avviso(seUguale); return; }
  mostraConfronto(store, c, file.name);
}

function mostraConfronto(store, c, nomeFile) {
  const riga = (n, testo, dettagli) => h('div', { class: 'riga' }, h('b', {}, n), h('span', {}, testo), dettagli);
  const elenco = (titolo, voci) => voci.length ? h('details', {}, h('summary', {}, titolo), h('ul', {}, voci.slice(0, 200).map((v) => h('li', {}, v)), voci.length > 200 && h('li', {}, `e altri ${voci.length - 200}`))) : null;
  const righe = [
    riga(c.eventi.nuovi.length, c.eventi.nuovi.length === 1 ? 'evento nuovo' : 'eventi nuovi', elenco('Vedi quali', c.eventi.nuovi.map((e) => e.nome))),
    riga(c.eventi.cambiati.length, c.eventi.cambiati.length === 1 ? 'evento con modifiche' : 'eventi con modifiche',
      elenco('Vedi le differenze', c.eventi.cambiati.flatMap((x) => x.campi.map((f) => [`${x.prima.nome}, ${f.nome.toLowerCase()}: `, h('span', {}, `${f.prima} `), `diventa ${f.dopo}`])))),
    riga(c.eventi.uguali, 'eventi senza differenze'),
    riga(c.contatti.nuovi.length + c.contatti.cambiati.length, 'contatti nuovi o aggiornati'),
    c.nelFile.attivita ? riga(c.attivita.nuove.length + c.attivita.cambiate.length, 'attività di preparazione nuove o aggiornate') : null,
    c.vociNuove.length ? riga(c.vociNuove.length, 'voci nuove nelle liste', elenco('Vedi quali', c.vociNuove.map((v) => `${LISTE[v.lista]}: ${v.voce}`))) : null,
  ];
  const soloQui = c.eventi.soloQui.length;
  const modo = (valore, titolo, nota, scelto) => h('label', {}, h('input', { type: 'radio', name: 'modo', value: valore, checked: scelto }), h('span', {}, titolo), h('small', {}, nota));
  const modi = h('fieldset', { class: 'modi' }, h('legend', { class: 'solo-lettori' }, 'Come importare'),
    modo('unisci', 'Unisci', 'Aggiunge i nuovi e aggiorna i presenti dove il file ha un valore. Non toglie nulla.', true),
    modo('sostituisci', 'Sostituisci tutto', soloQui ? `Eventi e contatti diventano quelli del file: ${soloQui} eventi presenti solo qui vengono tolti.` : 'Eventi e contatti diventano quelli del file.', false));
  const d = finestra({
    titolo: 'Importazione',
    voce: `${nomeFile}: ${quanti(c.nelFile.eventi, 'evento', 'eventi').toLowerCase()} e ${quanti(c.nelFile.contatti, 'contatto', 'contatti').toLowerCase()}`,
    corpo: [h('div', { class: 'confronto' }, righe), c.avvisi.length ? h('ul', { class: 'errore' }, c.avvisi.map((a) => h('li', {}, a))) : null, modi],
    piede: [
      h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Non importare'),
      h('button', { class: 'btn pieno', type: 'button', onclick: () => {
        const scelto = modi.querySelector('input:checked').value;
        const p = c.pacchetto(scelto);
        if (!c.nelFile.eventi) delete p.eventi;
        if (!c.nelFile.contatti) delete p.contatti;
        store.importa(p, { modo: scelto, etichetta: `Importazione di ${nomeFile}` });
        d.close();
      } }, 'Importa'),
    ],
  });
}

/* ---------- file Excel collegato ---------- */

const ora = (d) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const TESTO_FASE = {
  nessuno: () => 'Nessun file collegato',
  pronto: (s) => `Collegato a ${s.nome}`,
  permesso: (s) => `${s.nome}: serve il tuo permesso per aggiornarlo`,
  scrivo: (s) => `Aggiorno ${s.nome}`,
  aggiornato: (s) => `${s.nome} aggiornato alle ${ora(s.quando)}`,
  occupato: (s) => `${s.nome} è aperto in Excel: chiudilo e l’app lo aggiorna`,
  errore: (s) => `Non riesco a scrivere ${s.nome}`,
};

/** Scarica una copia .xlsx dei dati dell'app: vale in ogni browser, anche dove il collegamento diretto non c'è. */
async function scaricaExcel(store) {
  try {
    const byte = await generaExcel({ eventi: store.elenca('eventi'), contatti: store.elenca('contatti'), attivita: store.elenca('attivita'), liste: Object.fromEntries(store.elenca('liste').map((l) => [l.id, l.voci])) }, null);
    const url = URL.createObjectURL(new Blob([byte], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    h('a', { href: url, download: `Totem Eventi ${oggiIso()}.xlsx` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch { avviso('Non riesco a creare il file Excel.', { errore: true }); }
}

function pulsanteExcel(store, collegamento, scegliFile, filtri) {
  const btn = h('button', { class: 'btn', type: 'button' });
  const disegna = () => {
    const s = collegamento.stato;
    aggiungi(svuota(btn), [icona('excel'), h('span', { class: 'testo-btn' }, 'Excel'), s.fase !== 'nessuno' ? h('i', { class: 'spia', dataset: { fase: s.fase } }) : null]);
    btn.title = TESTO_FASE[s.fase](s);
    btn.setAttribute('aria-label', `File Excel. ${btn.title}`);
  };
  collegamento.ascolta((s) => {
    disegna();
    if (s.fase === 'occupato' || s.fase === 'errore') avviso(TESTO_FASE[s.fase](s), { errore: true, azione: () => collegamento.aggiornaOra(), etichetta: 'Riprova' });
  });
  disegna();

  btn.addEventListener('click', () => {
    const s = collegamento.stato;
    const collegato = s.fase !== 'nessuno';
    const riga = (titolo, nota, pulsante) => h('div', { class: 'azione-riga' }, h('div', {}, h('p', {}, titolo), h('p', { class: 'nota' }, nota)), pulsante);
    const chiudiPoi = (fn) => async () => { d.close(); await fn(); };
    const copia = riga('Scarica una copia', 'Un file .xlsx con lo stato dell’app in questo momento: fogli Eventi, Preparazione, Rubrica e Liste, con i colori di stato.',
      h('button', { class: 'btn', type: 'button', onclick: () => { d.close(); scaricaExcel(store); } }, 'Scarica'));
    const importaDaFile = riga('Importa da un file', 'Porta nell’app un .xlsx o un archivio .json: vedi il confronto prima di confermare.',
      h('button', { class: 'btn', type: 'button', onclick: () => { d.close(); scegliFile.click(); } }, 'Importa'));
    // come il file .ics del foglio Excel: gli eventi in vista, senza quelli a cui Totem non partecipa
    const inCalendario = filtri.applica(store.elenca('eventi')).filter((e) => e.inizio && e.stato !== 'Non partecipa');
    const calendario = riga('Aggiungi al calendario', `Un file .ics con ${quanti(inCalendario.length, 'evento', 'eventi').toLowerCase()} in vista, senza i Non partecipa: si apre in Google Calendar, Outlook o Calendario.`,
      h('button', { class: 'btn', type: 'button', disabled: !inCalendario.length, onclick: () => { d.close(); scaricaIcs(inCalendario, `Totem Eventi ${filtri.stato.anno === 'tutti' ? oggiIso() : filtri.stato.anno}`); } }, 'Scarica .ics'));
    const corpo = !collegamento.supportato
      ? [h('p', {}, 'Questo browser non permette a una pagina di aggiornare da sola un file sul computer: il collegamento diretto funziona con Chrome o Edge su computer. Qui puoi scaricare una copia aggiornata e riportare nell’app le modifiche fatte in Excel.'), copia, importaDaFile, calendario]
      : collegato ? [
        riga('Aggiorna ora', 'Scrive subito nel file lo stato dell’app. Serve anche a ridare il permesso dopo aver riaperto la pagina.',
          h('button', { class: 'btn pieno', type: 'button', onclick: chiudiPoi(() => collegamento.aggiornaOra()) }, 'Aggiorna')),
        riga('Rileggi dal file', 'Se hai modificato il file in Excel, porta qui le differenze. Vedi il confronto prima di confermare.',
          h('button', { class: 'btn', type: 'button', onclick: chiudiPoi(async () => { const f = await collegamento.leggi(); if (f) importa(store, f, { seUguale: 'Il file e l’app sono già allineati.' }); }) }, 'Rileggi')),
        riga('Scollega', 'L’app smette di aggiornare il file. Il file resta dov’è.',
          h('button', { class: 'btn', type: 'button', onclick: chiudiPoi(() => collegamento.scollega()) }, 'Scollega')),
        copia, importaDaFile, calendario,
      ] : [
        riga('Collega un file esistente', 'Scegli il tuo .xlsx con i fogli Eventi, Rubrica e Liste. Prima vedi il confronto con i dati dell’app; poi ogni modifica fatta qui viene scritta nel file.',
          h('button', { class: 'btn pieno', type: 'button', onclick: chiudiPoi(async () => { const f = await collegamento.collega(); if (f) importa(store, f, { seUguale: 'File collegato: è già allineato con l’app.' }); }) }, 'Scegli il file')),
        riga('Crea un file nuovo', 'L’app crea un .xlsx con i fogli Eventi, Preparazione, Rubrica e Liste e lo tiene aggiornato.',
          h('button', { class: 'btn', type: 'button', onclick: chiudiPoi(() => collegamento.crea()) }, 'Crea')),
        copia, importaDaFile, calendario,
      ];
    const d = finestra({
      titolo: 'File Excel',
      voce: collegato ? TESTO_FASE[s.fase](s) : 'Collega un file e l’app lo aggiorna a ogni modifica',
      corpo: [h('div', { class: 'azioni-lista' }, corpo),
        collegamento.supportato && h('p', { class: 'nota' }, 'L’app scrive solo le celle dei dati: formule, formati e gli altri fogli del file restano come sono. Excel blocca il file mentre è aperto: l’aggiornamento arriva appena lo chiudi.')],
      piede: [h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Chiudi')],
    });
  });
  return btn;
}

/* ---------- interfaccia ---------- */

function tema() {
  const scuro = () => document.documentElement.dataset.tema === 'scuro';
  const btn = h('button', { class: 'btn icona nudo', type: 'button' });
  const aggiorna = () => { svuota(btn).append(icona(scuro() ? 'sole' : 'luna')); btn.setAttribute('aria-label', scuro() ? 'Passa al tema chiaro' : 'Passa al tema scuro'); btn.title = scuro() ? 'Tema chiaro' : 'Tema scuro'; };
  btn.addEventListener('click', () => {
    if (scuro()) delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = 'scuro';
    try { localStorage.setItem('totem-eventi-tema', scuro() ? 'scuro' : 'chiaro'); } catch { /* resta per questa sessione */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scuro() ? '#0b0b0c' : '#eceae5');
    aggiorna();
  });
  aggiorna();
  return btn;
}

function nomeVoce(gruppo, valore) {
  if (valore === '') return 'Non indicato';
  if (gruppo === 'rilevanza') { const r = RILEVANZE.find((x) => x.codice === valore); return r ? `${r.codice} ${r.nome}` : valore; }
  return valore;
}

/** Ricerca, anno e un solo pannello «Filtri» con tutti i gruppi. Lo stato ha il suo comando a segmenti, sempre in vista. */
function barraFiltri(store, filtri, liste) {
  const eventi = () => store.elenca('eventi');
  const gruppi = Object.keys(NOMI_GRUPPI).filter((g) => g !== 'stato');
  const cerca = h('input', { type: 'search', placeholder: 'Cerca un evento, una città, un paese', 'aria-label': 'Cerca negli eventi', value: filtri.stato.testo, autocomplete: 'off', spellcheck: false,
    oninput: (e) => filtri.imposta('testo', e.target.value.slice(0, 80)) });
  // su telefono il campo è più corto: l'invito si accorcia invece di troncarsi
  const STRETTO = window.matchMedia('(max-width: 767px)');
  const invito = () => { cerca.placeholder = STRETTO.matches ? 'Cerca un evento o una città' : 'Cerca un evento, una città, un paese'; };
  STRETTO.addEventListener('change', invito);
  invito();

  const btnAnno = h('button', { class: 'btn nudo', type: 'button' });
  menuSu(btnAnno, (menu) => {
    menu.setAttribute('aria-label', 'Anno');
    for (const a of ['tutti', ...filtri.anni(eventi())]) {
      menu.append(h('label', { class: 'voce-menu' },
        h('input', { type: 'radio', name: 'anno', checked: filtri.stato.anno === a, onchange: () => { filtri.imposta('anno', a); menu.hidePopover(); } }),
        a === 'tutti' ? 'Tutti gli anni' : String(a),
        h('span', { class: 'quanti' }, filtri.applica(eventi(), { salta: 'anno' }).filter((e) => a === 'tutti' || Number(e.inizio.slice(0, 4)) === a).length)));
    }
  });

  // un pannello con tutti i gruppi: conteggi accanto a ogni voce, scelta multipla, si aggiorna mentre si sceglie
  const btnFiltri = h('button', { class: 'btn nudo', type: 'button' });
  const riempiFiltri = (menu) => {
    menu.classList.add('pannello-filtri');
    menu.setAttribute('aria-label', 'Filtri');
    const colonne = gruppi.map((g) => {
      const voci = filtri.voci(g, eventi(), liste()).filter((v) => v.quanti || filtri.stato[g].includes(v.valore));
      return h('fieldset', { class: 'gruppo-filtro' }, h('legend', { class: 'nome-campo' }, NOMI_GRUPPI[g]),
        voci.length ? voci.map((v) => h('label', { class: 'voce-menu' },
          h('input', { type: 'checkbox', dataset: { chiave: `${g}:${v.valore}` }, checked: filtri.stato[g].includes(v.valore), onchange: () => filtri.alterna(g, v.valore) }),
          h('span', {}, v.nome), h('span', { class: 'quanti' }, v.quanti)))
          : h('p', { class: 'vuoto' }, 'Nessuna voce con questi filtri'),
        g === 'rilevanza' ? h('p', { class: 'vuoto' }, 'Gli eventi fuori target (D) restano nascosti finché non li scegli qui.') : null);
    });
    aggiungi(menu, [h('div', { class: 'gruppi-filtro' }, colonne),
      h('div', { class: 'piede' }, h('button', { class: 'btn nudo', type: 'button', onclick: () => gruppi.forEach((g) => filtri.azzera(g)) }, 'Togli i filtri'),
        h('button', { class: 'btn pieno', type: 'button', onclick: () => menu.hidePopover() }, 'Fatto'))]);
  };
  const pannello = menuSu(btnFiltri, riempiFiltri);
  filtri.ascolta(() => {
    if (!pannello.matches(':popover-open')) return;
    const y = pannello.scrollTop;
    const fuoco = document.activeElement?.dataset?.chiave;
    svuota(pannello); riempiFiltri(pannello);
    pannello.scrollTop = y;
    if (fuoco) pannello.querySelector(`[data-chiave="${CSS.escape(fuoco)}"]`)?.focus();
  });

  // riepilogo dei filtri applicati: ognuno si toglie con un tocco
  const applicati = h('div', { class: 'applicati', role: 'group', 'aria-label': 'Filtri applicati' });
  const aggiorna = () => {
    aggiungi(svuota(btnAnno), [filtri.stato.anno === 'tutti' ? 'Tutti gli anni' : String(filtri.stato.anno), icona('giu')]);
    const n = gruppi.reduce((t, g) => t + filtri.stato[g].length, 0);
    aggiungi(svuota(btnFiltri), [icona('filtri'), h('span', { class: 'testo-btn' }, 'Filtri'), n ? h('span', { class: 'numero' }, n) : null]);
    btnFiltri.setAttribute('aria-pressed', String(n > 0));
    btnFiltri.setAttribute('aria-label', n ? `Filtri, ${n} scelti` : 'Filtri');
    const gettoni = [];
    for (const g of gruppi) {
      for (const v of filtri.stato[g]) gettoni.push(h('button', { class: 'gettone', type: 'button', 'aria-label': `Togli il filtro ${NOMI_GRUPPI[g]}: ${nomeVoce(g, v)}`, onclick: () => filtri.alterna(g, v) },
        h('span', { class: 'gruppo-nome' }, NOMI_GRUPPI[g]), nomeVoce(g, v), icona('chiudi')));
    }
    if (filtri.stato.testo) gettoni.push(h('button', { class: 'gettone', type: 'button', 'aria-label': 'Togli la ricerca', onclick: () => { cerca.value = ''; filtri.imposta('testo', ''); } },
      h('span', { class: 'gruppo-nome' }, 'Ricerca'), filtri.stato.testo, icona('chiudi')));
    if (gettoni.length > 1) gettoni.push(h('button', { class: 'btn nudo', type: 'button', onclick: () => { const s = [...filtri.stato.stato]; filtri.azzera(); cerca.value = ''; if (s.length) filtri.imposta('stato', s); } }, 'Togli tutti'));
    aggiungi(svuota(applicati), gettoni);
    applicati.hidden = !gettoni.length;
  };
  filtri.ascolta(aggiorna);
  aggiorna();
  return {
    cerca: h('label', { class: 'campo' }, icona('cerca'), cerca),
    anno: btnAnno,
    filtri: btnFiltri,
    applicati,
    azzeraRicerca: () => { cerca.value = ''; },
  };
}

/** Comando a segmenti degli stati: Tutti e i tre stati, ognuno con il suo conteggio. */
function segmentiStati(store, filtri) {
  const el = h('div', { class: 'segmenti', role: 'group', 'aria-label': 'Mostra per stato' });
  const aggiorna = () => {
    const base = filtri.applica(store.elenca('eventi'), { salta: 'stato' });
    const attuale = filtri.stato.stato.length === 1 ? filtri.stato.stato[0] : null;
    aggiungi(svuota(el), [
      h('button', { class: 'segmento', type: 'button', 'aria-pressed': String(!filtri.stato.stato.length), onclick: () => filtri.imposta('stato', []) }, h('b', {}, base.length), h('span', {}, 'Tutti')),
      STATI.map((s) => h('button', { class: 'segmento', type: 'button', dataset: { stato: s }, 'aria-pressed': String(attuale === s),
        onclick: () => filtri.imposta('stato', attuale === s ? [] : [s]) }, h('b', {}, base.filter((e) => e.stato === s).length), h('span', {}, PLURALE[s]))),
    ]);
  };
  store.ascolta(aggiorna); filtri.ascolta(aggiorna);
  aggiorna();
  return el;
}

/** L'anno nella testata, accanto a «Eventi»: un tocco per sceglierlo, le frecce per scorrere. */
function annoTestata(store, filtri, btnAnno) {
  const anni = () => filtri.anni(store.elenca('eventi'));
  const passa = (verso) => {
    const elenco = anni();
    const attuale = filtri.stato.anno;
    if (attuale === 'tutti' || attuale === null) { filtri.imposta('anno', verso < 0 ? elenco.at(-1) : elenco[0]); return; }
    const i = elenco.indexOf(attuale) + verso;
    if (i >= 0 && i < elenco.length) filtri.imposta('anno', elenco[i]);
  };
  const prec = h('button', { class: 'btn icona nudo', type: 'button', onclick: () => passa(-1) }, icona('prima'));
  const succ = h('button', { class: 'btn icona nudo', type: 'button', onclick: () => passa(1) }, icona('dopo'));
  btnAnno.classList.add('anno-titolo');
  const aggiorna = () => {
    const elenco = anni();
    const anno = filtri.stato.anno;
    const tutti = anno === 'tutti' || anno === null;
    const i = elenco.indexOf(anno);
    prec.disabled = !tutti && i <= 0;
    succ.disabled = !tutti && i >= elenco.length - 1;
    prec.setAttribute('aria-label', tutti ? 'Ultimo anno' : `Anno ${elenco[i - 1] ?? ''}`.trim());
    succ.setAttribute('aria-label', tutti ? 'Primo anno' : `Anno ${elenco[i + 1] ?? ''}`.trim());
    btnAnno.classList.toggle('tutti', tutti);
    btnAnno.setAttribute('aria-label', `Anno: ${tutti ? 'tutti gli anni' : anno}. Cambia anno`);
  };
  store.ascolta(aggiorna); filtri.ascolta(aggiorna);
  aggiorna();
  return h('div', { class: 'anno-vista', role: 'group', 'aria-label': 'Anno' }, prec, btnAnno, succ);
}

/**
 * In fondo all'elenco: quanti eventi si vedono e, a destra, il passaggio al foglio.
 * A foglio aperto aggiunge i numeri della Dashboard del file Excel: budget dei confermati, costo effettivo, eventi da chiudere.
 */
function piedeElenco(store, filtri, btnEspandi) {
  const voce = h('p', { class: 'voce riepilogo', 'aria-live': 'polite' });
  const conti = h('p', { class: 'conti' });
  let foglio = false;
  const aggiorna = () => {
    const visibili = filtri.applica(store.elenca('eventi'));
    const paesi = new Set(visibili.map((e) => e.paese).filter(Boolean)).size;
    voce.textContent = visibili.length
      ? `${quanti(visibili.length, 'evento', 'eventi')} in ${quanti(paesi, 'paese', 'paesi').toLowerCase()}${filtri.attivi ? ', con i filtri scelti' : ''}`
      : 'Nessun evento da mostrare';
    const oggi = oggiIso();
    const somma = (elenco, k) => elenco.reduce((t, e) => t + (Number(e[k]) || 0), 0);
    const confermati = visibili.filter((e) => e.stato === 'Confermato');
    const chiudere = visibili.filter((e) => daChiudere(e, oggi)).length;
    const parti = [];
    if (foglio) {
      parti.push(h('span', {}, 'Budget confermati ', h('b', {}, euro(somma(confermati, 'budget')))));
      parti.push(h('span', {}, 'Costo effettivo ', h('b', {}, euro(somma(visibili, 'costo')))));
    }
    // passati ma ancora «Da decidere»: il file Excel li chiama da chiudere
    if (chiudere) parti.push(h('span', { class: 'da-chiudere', title: 'Eventi passati ancora segnati Da decidere: aggiorna lo stato' }, `${chiudere} da chiudere`));
    aggiungi(svuota(conti), parti);
    conti.hidden = !parti.length;
  };
  store.ascolta(aggiorna); filtri.ascolta(aggiorna);
  aggiorna();
  return { elemento: h('footer', { class: 'piede-elenco' }, h('div', { class: 'riepiloghi' }, voce, conti), btnEspandi), foglio: (si) => { foglio = si; aggiorna(); } };
}

/** Il prossimo evento e quello dopo, con i giorni che mancano e lo stato della preparazione. */
function prossimi({ store, filtri, selezione, vista, liste, azzeraRicerca }) {
  const el = h('section', { class: 'prossimi vetro', 'aria-label': 'Prossimi eventi' });
  const maiuscola = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // porta l'evento nell'elenco (se i filtri lo nascondono, passa al suo anno senza filtri) e apre la sua pagina
  const vai = (ev) => {
    if (!filtri.applica(store.elenca('eventi')).some((e) => e.id === ev.id)) { azzeraRicerca(); filtri.azzera(); filtri.imposta('anno', annoDi(ev)); }
    selezione.imposta(ev.id);
    vista.apri(ev);
  };
  const aggiorna = () => {
    const oggi = oggiIso();
    const elenco = prossimiEventi(store.elenca('eventi'), 2, oggi);
    const tutte = store.elenca('attivita');
    if (!elenco.length) { aggiungi(svuota(el), h('p', { class: 'voce' }, 'Nessun evento in calendario da oggi in poi')); return; }
    aggiungi(svuota(el), elenco.map((ev, i) => {
      const prep = statoPreparazione(attivitaDi(tutte, ev.id, liste().fasi));
      const manca = quandoManca(ev, oggi);
      const dove = [ev.citta, ev.paese].filter(Boolean).join(', ');
      return h('article', { class: i === 0 ? 'prossimo primo' : 'prossimo', dataset: { stato: ev.stato } },
        h('button', { class: 'apri-prossimo', type: 'button', onclick: () => vai(ev), title: 'Apri la pagina dell’evento' },
          h('span', { class: 'manca' }, i === 0 ? maiuscola(manca) : `Poi, ${manca}`),
          h('span', { class: 'nome-prossimo' }, ev.nome),
          h('span', { class: 'quando-prossimo' }, [periodo(ev), dove].filter(Boolean).join(', '))),
        h('div', { class: 'piede-prossimo' },
          h('span', { class: 'stato-pill', dataset: { stato: ev.stato } }, segno(ev.stato), ev.stato),
          h('button', { class: 'btn piccolo', type: 'button', onclick: () => vista.apri(ev, { preparazione: true }),
            'aria-label': prep.totale ? `Preparazione di ${ev.nome}: ${prep.fatte} di ${prep.totale} fatte` : `Prepara ${ev.nome}` },
          prep.totale ? `Preparazione ${prep.fatte} di ${prep.totale}` : 'Prepara')));
    }));
  };
  store.ascolta((info) => { if (!info.raccolte || info.raccolte.some((r) => ['eventi', 'attivita', 'liste'].includes(r))) aggiorna(); });
  // i giorni che mancano cambiano a mezzanotte: si ricontano quando si torna sulla pagina
  document.addEventListener('visibilitychange', () => { if (!document.hidden) aggiorna(); });
  aggiorna();
  return el;
}

/** Il globo con il cartellino dell'evento scelto: dove si tiene, quando, e lo stato da cambiare con un tocco. */
function scena({ store, filtri, selezione, vista }) {
  const mappa = h('div', { class: 'mappa' });
  const cartellino = h('div', { class: 'cartellino vetro-alto', 'aria-live': 'polite' });
  // sotto i 1280 px il globo non occupa la pagina: si apre a tutto schermo con «Mappa» e si chiude con la X o con Esc
  const btnChiudi = h('button', { class: 'btn icona tondo vetro-alto chiudi-mappa', type: 'button', 'aria-label': 'Chiudi la mappa', onclick: () => apriMappa(false) }, icona('chiudi'));
  // + e −: lo zoom anche senza rotella o due dita (P: comandi visibili, bersaglio da 44 px)
  const zoom = h('div', { class: 'zoom-globo vetro-alto', role: 'group', 'aria-label': 'Zoom del globo' },
    h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': 'Avvicina', title: 'Avvicina', onclick: () => globo?.zoom(1) }, icona('piu')),
    h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': 'Allontana', title: 'Allontana', onclick: () => globo?.zoom(-1) }, icona('meno')));
  const el = h('section', { class: 'scena', 'aria-label': 'Globo' }, mappa, h('div', { class: 'scena-azioni' }, btnChiudi, zoom), cartellino);
  let globo = null;
  let gruppoAperto = null;
  let disegnato = '';
  const STACCATA = window.matchMedia('(max-width: 1279px)');
  function apriMappa(si) {
    el.classList.toggle('aperta', si);
    document.documentElement.classList.toggle('mappa-aperta', si);
    if (!si) gruppoAperto = null;
    if (si) { globo?.ridimensiona?.(); btnChiudi.focus(); }
    disegnaCartellino();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('aperta') && !document.querySelector(':popover-open, dialog[open]')) { e.preventDefault(); apriMappa(false); } });
  STACCATA.addEventListener('change', () => { if (!STACCATA.matches) apriMappa(false); else disegnaCartellino(); });

  const visibili = () => filtri.applica(store.elenca('eventi'));
  // dal gruppo si apre direttamente la pagina dell'evento, come da ogni altro punto dell'app
  const riga = (ev) => h('button', { class: 'voce-gruppo', type: 'button', onclick: () => apriEvento(ev.id) }, segno(ev.stato), h('span', {}, ev.nome), h('small', {}, periodo(ev)));
  /** Sceglie l'evento (il globo ci vola sopra) e apre la sua pagina. Dal globo aspetta la fine del volo, così si vede dove si è. */
  function apriEvento(id, { dopoVolo = false } = {}) {
    gruppoAperto = null;
    selezione.imposta(id);
    disegnaCartellino();
    const ev = store.leggi('eventi', id);
    if (!ev) return;
    if (dopoVolo && globo) globo.dopoVolo(() => { if (selezione.id === id && !document.querySelector('dialog[open]')) vista.apri(ev); });
    else vista.apri(ev);
  }

  /**
   * Il cartellino resta solo per due casi: l'invito con la legenda e i punti raggruppati.
   * L'evento scelto non ha più un riquadro sul globo: si apre la sua pagina.
   * L'animazione d'ingresso riparte solo quando cambia ciò che il cartellino mostra, non a ogni ridisegno.
   */
  function disegnaCartellino() {
    const tipo = gruppoAperto ? 'gruppo' : 'vuoto';
    const chiave = gruppoAperto ? `gruppo:${gruppoAperto.join(',')}` : 'vuoto';
    svuota(cartellino);
    cartellino.dataset.tipo = tipo;
    if (chiave !== disegnato) { cartellino.classList.remove('entra'); void cartellino.offsetWidth; cartellino.classList.add('entra'); disegnato = chiave; }
    if (gruppoAperto) {
      const eventi = gruppoAperto.map((id) => store.leggi('eventi', id)).filter(Boolean).sort((a, b) => String(a.inizio).localeCompare(String(b.inizio)));
      aggiungi(cartellino, [
        h('div', { class: 'capo-cartellino' }, h('h2', { class: 'nome-evento' }, `${quanti(eventi.length, 'evento', 'eventi')} in questo punto`),
          h('button', { class: 'btn icona nudo', type: 'button', 'aria-label': 'Chiudi', onclick: () => { gruppoAperto = null; disegnaCartellino(); } }, icona('chiudi'))),
        h('div', { class: 'elenco-gruppo' }, eventi.map(riga)),
      ]);
    } else {
      const senza = globo ? globo.senzaPunto() : 0;
      aggiungi(cartellino, [
        h('p', { class: 'voce' }, 'Scegli un evento nell’elenco o un punto sul globo'),
        h('div', { class: 'legenda' }, STATI.map((s) => h('span', {}, segno(s), s))),
        senza ? h('p', { class: 'nota' }, `${quanti(senza, 'evento non è', 'eventi non sono')} sul globo: manca il paese.`) : null,
      ]);
    }
  }

  selezione.ascolta((id) => { if (id) gruppoAperto = null; disegnaCartellino(); if (globo) { if (id) globo.mostra(id); else globo.insieme(); } });
  store.ascolta((info) => { if (info.raccolte?.includes('eventi')) { if (selezione.id && !store.leggi('eventi', selezione.id)) selezione.imposta(null); globo?.aggiorna(); disegnaCartellino(); } });
  filtri.ascolta(() => { globo?.aggiorna(); disegnaCartellino(); });

  disegnaCartellino();
  // il globo si carica dopo il primo disegno: l'elenco è subito utilizzabile
  import('./globo.js').then(({ creaGlobo }) => creaGlobo({ contenitore: mappa, eventi: visibili,
    alClic: (id) => apriEvento(id, { dopoVolo: true }),
    alGruppo: (ids) => { gruppoAperto = ids; disegnaCartellino(); } }))
    .then((g) => { globo = g; el.classList.add('pronta'); disegnaCartellino(); if (selezione.id) globo.mostra(selezione.id); })
    .catch(() => { mappa.append(h('p', { class: 'nota globo-assente' }, 'Il globo non è disponibile su questo dispositivo. L’elenco funziona lo stesso.')); });
  return { elemento: el, apriMappa };
}

async function avvia() {
  const store = await apriStore();
  await semina(store);
  // liste arrivate dopo la prima apertura (le fasi di preparazione): si aggiungono senza toccare le altre
  for (const [id, voci] of Object.entries(LISTE_PREDEFINITE)) if (!store.leggi('liste', id)) store.salva('liste', { id, voci }, { annullabile: false });
  const filtri = creaFiltri();
  filtri.annoIniziale(store.elenca('eventi'));
  const selezione = creaSelezione();
  const liste = () => Object.fromEntries(store.elenca('liste').map((l) => [l.id, l.voci]));
  const collegamento = creaCollegamento({ store });

  const scegliFile = h('input', { type: 'file', accept: '.xlsx,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true,
    onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importa(store, f); } });
  // Annulla vive nell'avviso che segue ogni modifica e in Ctrl+Z: la testata resta con due soli comandi
  store.ascolta((info) => {
    if (info.errore) avviso('Salvataggio non riuscito: controlla lo spazio sul dispositivo.', { errore: true });
    else if (info.annullato) avviso(info.etichetta);
    else if (info.etichetta && info.raccolte?.some((r) => r !== 'impostazioni') && store.ultimaAzione === info.etichetta) avviso(info.etichetta, { azione: () => store.annulla() });
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.closest('input, textarea, select')) { e.preventDefault(); store.annulla(); }
  });

  const vista = vistaTabella({ store, filtri, liste, selezione });
  const barra = barraFiltri(store, filtri, liste);

  /* vista espansa: solo il foglio degli eventi, a tutto schermo */
  const FERMO = window.matchMedia('(prefers-reduced-motion: reduce)');
  let espansa = false;
  // in fondo al pannello, dove l'elenco finisce: il gesto «apri tutto» sta dove si arriva scorrendo. Frecce diagonali del configuratore
  const btnEspandi = h('button', { class: 'btn espandi', type: 'button' });
  const principale = h('main', { class: 'vista', id: 'contenuto' });
  const piede = piedeElenco(store, filtri, btnEspandi);
  function disegnaEspandi() {
    aggiungi(svuota(btnEspandi), [icona(espansa ? 'riduci' : 'espandi'), h('span', { class: 'testo-btn' }, espansa ? 'Torna all’elenco' : 'Apri a foglio')]);
    btnEspandi.setAttribute('aria-pressed', String(espansa));
    btnEspandi.title = espansa ? 'Torna all’elenco (Esc)' : 'Tutte le colonne, come in Excel';
  }
  function espandi(si, { subito = false } = {}) {
    if (si === espansa) return;
    const cambia = () => {
      espansa = si;
      principale.classList.toggle('espansa', si);
      document.documentElement.classList.toggle('a-foglio', si);
      vista.espandi(si);
      piede.foglio(si);
      disegnaEspandi();
    };
    // passaggio animato: la lastra dell'elenco si allarga fino al foglio. I nomi di transizione esistono solo durante il passaggio
    if (document.startViewTransition && !FERMO.matches && !subito) {
      const radice = document.documentElement;
      radice.classList.add('in-transizione');
      document.startViewTransition(cambia).finished.finally(() => radice.classList.remove('in-transizione'));
    } else cambia();
    try { sessionStorage.setItem('totem-eventi-foglio', si ? '1' : ''); } catch { /* solo per questa pagina */ }
  }
  btnEspandi.addEventListener('click', () => espandi(!espansa));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !espansa || e.defaultPrevented) return;
    if (document.querySelector(':popover-open, dialog[open]') || e.target.closest('input, textarea, select')) return;
    espandi(false);
  });
  disegnaEspandi();

  // il marchio riporta alla vista d'insieme senza ricaricare la pagina
  const globo = scena({ store, filtri, selezione, vista });
  const btnMappa = h('button', { class: 'btn nudo solo-staccata', type: 'button', 'aria-label': 'Mappa', onclick: () => globo.apriMappa(true) }, icona('globo'), h('span', { class: 'testo-btn' }, 'Mappa'));
  const casa = () => { espandi(false); globo.apriMappa(false); barra.azzeraRicerca(); filtri.azzera(); const anno = new Date().getFullYear(); filtri.imposta('anno', store.elenca('eventi').some((e) => Number(String(e.inizio).slice(0, 4)) === anno) ? anno : 'tutti'); selezione.imposta(null); document.querySelector('.riquadro')?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); };
  // gerarchia: la testata dice dove sono (Totem Eventi, anno) e cerca › cosa arriva (prossimi) › l'elenco: stati, eventi, e in fondo il foglio
  aggiungi(principale, [
    prossimi({ store, filtri, selezione, vista, liste, azzeraRicerca: barra.azzeraRicerca }),
    h('section', { class: 'lavoro vetro', 'aria-label': 'Elenco degli eventi' },
      h('div', { class: 'capo-elenco' }, segmentiStati(store, filtri), h('div', { class: 'comandi' }, barra.filtri, btnMappa, vista.strumenti)),
      barra.applicati,
      vista.elemento,
      piede.elemento),
    globo.elemento,
  ]);
  const app = h('div', { class: 'app' },
    h('header', { class: 'testata vetro' },
      h('h1', { class: 'marchio-titolo' }, h('button', { class: 'marchio', type: 'button', 'aria-label': 'Totem Eventi: torna alla vista d’insieme', onclick: casa },
        h('img', { class: 'logo-su-chiaro', src: 'assets/img/totem-wordmark-black.svg', alt: '', width: 170, height: 14 }),
        h('img', { class: 'logo-su-scuro', src: 'assets/img/totem-wordmark-white.svg', alt: '', width: 170, height: 14 }),
        h('span', {}, 'Eventi'))),
      annoTestata(store, filtri, barra.anno),
      barra.cerca,
      h('div', { class: 'azioni' }, pulsanteExcel(store, collegamento, scegliFile, filtri), tema(), scegliFile)),
    principale);
  document.getElementById('avvio')?.remove();
  // coreografia d'apertura una volta sola: finita la salita dell'elenco la classe si toglie (con «riduci movimento» non parte affatto)
  const radice = document.documentElement;
  if (!FERMO.matches) {
    radice.classList.add('apertura');
    const lavoro = principale.querySelector('.lavoro');
    const fine = () => radice.classList.remove('apertura');
    lavoro.addEventListener('animationend', (e) => { if (e.target === lavoro) fine(); });
    setTimeout(fine, 3000);   // se l'animazione non parte (scheda in secondo piano), la classe non resta appesa
  }
  document.body.append(app);
  try { if (sessionStorage.getItem('totem-eventi-foglio')) espandi(true, { subito: true }); } catch { /* vista di serie */ }
  collegamento.riprendi();
}

avvia().catch((e) => {
  console.error(e);
  const p = document.getElementById('avvio');
  if (p) p.textContent = 'L’app non è riuscita ad avviarsi. Ricarica la pagina.';
});
