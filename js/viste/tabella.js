// Vista Tabella: ordinamento, modifica in cella, aggiunta e duplicazione.
// Accanto al globo è un elenco essenziale scandito dai mesi (sotto i 768 px un elenco di schede);
// espansa diventa un foglio a tutto schermo, come in Excel: più colonne, griglia, numeri di riga, colonne ferme a sinistra.

import { h, icona, segno, verso, svuota, menuSu } from '../dom.js';
import { CAMPI, CAMPO, STATI, mostra, periodo, dataBreve, oggiIso, nuovoId, vociDi, durata, timing, contattoDi } from '../modello.js';
import { controllo, moduloEvento, avviso, scegliVoce } from '../ui.js';

const STRETTO = window.matchMedia('(max-width: 767px)');
const ID_IMPOSTAZIONI = 'tabella-5';
const COLONNE_VISTA = CAMPI.filter((c) => c.tabella).map((c) => c.chiave);
// come nel file Excel: le colonne calcolate (Gg, Timing, Contatto evento) stanno accanto ai dati da cui nascono
const COLONNE_FOGLIO = ['stato', 'nome', 'inizio', 'fine', 'durata', 'timing', 'citta', 'luogo', 'paese', 'tipologia', 'rilevanza', 'ruolo', 'vettura', 'referente', 'contatto', 'budget', 'costo', 'scadenza', 'note'];
const FISSE = ['stato', 'nome'];      // nel foglio restano ferme a sinistra, dopo il numero di riga
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const eNumero = (c) => c.tipo === 'euro' || c.tipo === 'numero';

export function vistaTabella({ store, filtri, liste, selezione }) {
  // colonne calcolate: si leggono, non si scrivono (le colonne grigie del file Excel)
  const CALCOLATE = [
    { chiave: 'durata', nome: 'Gg', tipo: 'numero', calcolata: true, valore: (ev) => durata(ev) },
    { chiave: 'timing', nome: 'Timing', tipo: 'testo', calcolata: true, valore: (ev, oggi) => timing(ev, oggi) },
    { chiave: 'contatto', nome: 'Contatto evento', tipo: 'testo', calcolata: true, valore: (ev) => contattoDi(ev, store.elenca('contatti')) },
  ];
  const COL = { ...CAMPO, ...Object.fromEntries(CALCOLATE.map((c) => [c.chiave, c])) };
  const valoreDi = (ev, campo, oggi = oggiIso()) => (campo.calcolata ? campo.valore(ev, oggi) : ev[campo.chiave]);
  const salvate = store.leggi('impostazioni', ID_IMPOSTAZIONI);
  let colonneFoglio = (salvate?.colonneFoglio ?? COLONNE_FOGLIO).filter((k) => COL[k]);
  let foglio = false;
  const colonne = () => (foglio ? colonneFoglio : COLONNE_VISTA);
  let ordine = salvate?.ordine && COL[salvate.ordine.chiave] ? salvate.ordine : { chiave: 'inizio', verso: 1 };
  let attiva = null;      // { id, chiave }: la cella selezionata, da ritrovare dopo ogni ridisegno
  let inModifica = false;
  const aSchede = () => STRETTO.matches && !foglio;

  const riquadro = h('div', { class: 'riquadro' });
  const ricorda = () => store.salva('impostazioni', { id: ID_IMPOSTAZIONI, colonneFoglio, ordine }, { annullabile: false });
  const passato = (ev, oggi) => Boolean(ev.fine || ev.inizio) && (ev.fine || ev.inizio) < oggi;

  /* ---------- dati ---------- */
  function righe() {
    const campo = COL[ordine.chiave];
    const oggi = oggiIso();
    const chiave = (e) => (campo.lista === 'stati' ? STATI.indexOf(e.stato) : valoreDi(e, campo, oggi));
    return filtri.applica(store.elenca('eventi')).sort((a, b) => {
      const x = chiave(a), y = chiave(b);
      const vx = x === '' || x === false, vy = y === '' || y === false;
      if (vx !== vy) return vx ? 1 : -1;                                   // i vuoti sempre in fondo
      const d = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true });
      return (d || String(a.inizio).localeCompare(String(b.inizio)) || a.nome.localeCompare(b.nome, 'it')) * ordine.verso;
    });
  }

  /* ---------- azioni ---------- */
  function salvaCampo(ev, campo, valore) {
    if (valore === ev[campo.chiave]) return;
    if (campo.obbligatorio && !valore) { avviso('Il nome dell’evento non può restare vuoto.', { errore: true }); return; }
    const dopo = { ...ev, [campo.chiave]: valore };
    if (dopo.inizio && dopo.fine && dopo.fine < dopo.inizio) { avviso('La fine viene prima dell’inizio: modifica non salvata.', { errore: true }); return; }
    store.salva('eventi', dopo, { etichetta: `${campo.nome} di «${ev.nome}»` });
  }
  function duplica(ev) {
    const copia = { ...ev, nome: `${ev.nome} (copia)`, stato: 'Da decidere', verificato: false, verificatoIl: '' };
    copia.id = nuovoId(copia.nome, copia.inizio, new Set(store.elenca('eventi').map((e) => e.id)));
    attiva = { id: copia.id, chiave: 'nome' };
    store.salva('eventi', copia, { etichetta: `Duplicato «${ev.nome}»` });
    selezione.imposta(copia.id);
  }
  function elimina(ev) {
    if (selezione.id === ev.id) selezione.imposta(null);
    store.elimina('eventi', ev.id, { etichetta: `Eliminato «${ev.nome}»` });
  }
  const apri = (ev, opzioni = {}) => moduloEvento({ store, liste: liste(), evento: store.leggi('eventi', ev.id) ?? ev, alDuplicare: duplica, alEliminare: elimina, ...opzioni });

  /* ---------- modifica in cella ---------- */
  function modifica(td, ev, campo, primoCarattere = null) {
    if (inModifica || campo.calcolata) return;
    if (campo.tipo === 'scelta') {                       // elenco dell'app, non il menu nativo del browser
      inModifica = true;
      td.classList.add('aperta');
      const voci = vociDi(campo, liste());
      if (campo.lista !== 'stati') voci.unshift({ valore: '', nome: 'Non indicato' });
      if (ev[campo.chiave] && !voci.some((v) => v.valore === ev[campo.chiave])) voci.push({ valore: ev[campo.chiave], nome: ev[campo.chiave] });
      scegliVoce(td, voci, ev[campo.chiave], { etichetta: `${campo.nome} di ${ev.nome}`, conSegno: campo.lista === 'stati' }).then((scelta) => {
        inModifica = false;
        td.classList.remove('aperta');
        attiva = { id: ev.id, chiave: campo.chiave };
        if (scelta !== undefined && scelta !== ev[campo.chiave]) salvaCampo(ev, campo, scelta); else vaiA(attiva);
      });
      return;
    }
    inModifica = true;
    const el = controllo(campo, ev[campo.chiave], liste(), { classe: false });
    el.setAttribute('aria-label', `${campo.nome} di ${ev.nome}`);
    if (primoCarattere !== null && el.type !== 'date' && el.type !== 'checkbox') el.value = primoCarattere;
    let chiuso = false;
    const chiudi = (salva, poi = null) => {
      if (chiuso) return;
      chiuso = true; inModifica = false;
      const valore = el.valore();
      const cambia = salva && valore !== ev[campo.chiave];
      if (poi) attiva = poi;
      if (cambia) salvaCampo(ev, campo, valore);
      if (!cambia || store.leggi('eventi', ev.id)?.[campo.chiave] !== valore) disegna();   // nessun salvataggio: si ridisegna a mano
    };
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); chiudi(true, vicina(ev.id, campo.chiave, 1, 0)); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chiudi(false); }
      else if (e.key === 'Tab') { e.preventDefault(); chiudi(true, vicina(ev.id, campo.chiave, 0, e.shiftKey ? -1 : 1)); }
    });
    el.addEventListener('blur', () => chiudi(true));
    if (el.type === 'checkbox') el.addEventListener('change', () => chiudi(true));
    td.classList.add('in-modifica');
    svuota(td).append(el);
    el.focus();
    if (primoCarattere === null && el.type !== 'date' && el.type !== 'checkbox') el.select?.();
  }

  /** La cella accanto: di quante righe e colonne spostarsi. */
  function vicina(id, chiave, dr, dc) {
    const ids = [...riquadro.querySelectorAll('tr[data-id]')].map((tr) => tr.dataset.id);
    const r = Math.max(0, Math.min(ids.length - 1, ids.indexOf(id) + dr));
    const cols = colonne();
    const c = Math.max(0, Math.min(cols.length - 1, cols.indexOf(chiave) + dc));
    return { id: ids[r] ?? id, chiave: cols[c] ?? chiave };
  }
  const trova = (cella) => riquadro.querySelector(`tr[data-id="${CSS.escape(cella.id)}"] td[data-chiave="${cella.chiave}"]`);
  function vaiA(cella) {
    attiva = cella;
    const td = trova(cella);
    riquadro.querySelector('td[tabindex="0"]')?.setAttribute('tabindex', '-1');
    if (td) { td.setAttribute('tabindex', '0'); td.focus(); td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }

  function tastiCella(e, td, ev, campo) {
    const mosse = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (mosse[e.key]) { e.preventDefault(); const dove = vicina(ev.id, campo.chiave, ...mosse[e.key]); vaiA(dove); if (dove.id !== ev.id) selezione.imposta(dove.id, 'tabella'); }
    // nell'elenco Invio apre la pagina, come il clic; F2 modifica la cella. Nel foglio Invio modifica, come in Excel
    else if (e.key === 'Enter' && !foglio && campo.lista !== 'stati') { e.preventDefault(); apri(ev); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); modifica(td, ev, campo); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { if (!campo.obbligatorio && !campo.calcolata && campo.lista !== 'stati') { e.preventDefault(); salvaCampo(ev, campo, campo.tipo === 'bool' ? false : ''); } }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (campo.tipo === 'scelta' || campo.tipo === 'data' || campo.tipo === 'bool') { if (e.key === ' ') { e.preventDefault(); modifica(td, ev, campo); } }
      else { e.preventDefault(); modifica(td, ev, campo, e.key); }
    }
  }

  /* ---------- disegno ---------- */
  function cella(ev, campo, oggi) {
    const valore = valoreDi(ev, campo, oggi);
    // l'anno si omette quando è già scritto altrove: nel titolo (anno scelto nei filtri) o nel titoletto del mese
    const annoGiaDetto = campo.tipo === 'data' && valore && ((filtri.stato.anno !== 'tutti' && Number(valore.slice(0, 4)) === filtri.stato.anno)
      || (!foglio && ordine.chiave === 'inizio' && ev.inizio && valore.slice(0, 4) === ev.inizio.slice(0, 4)));
    const testo = annoGiaDetto ? dataBreve(valore, false) : campo.calcolata ? String(valore) : mostra(campo, valore, liste());
    const td = h('td', { dataset: campo.chiave === 'timing' ? { chiave: campo.chiave, timing: testo } : { chiave: campo.chiave }, tabindex: '-1',
      class: [campo.chiave === 'nome' && 'nome', eNumero(campo) && 'numero', campo.lista === 'stati' && 'stato-cella', campo.calcolata && 'calcolata', !testo && 'vuota'].filter(Boolean).join(' '),
      title: campo.calcolata ? 'Calcolato dall’app' : testo.length > (foglio ? 18 : 28) ? testo : null });
    // la freccia dice che lo stato si cambia da qui
    if (campo.lista === 'stati') td.append(h('span', { class: 'stato-pill cambiabile', dataset: { stato: valore } }, segno(valore), valore, icona('giu')));
    else td.append(testo || (foglio ? '' : '–'));      // nel foglio una cella vuota resta vuota, come in Excel
    if (!testo) td.setAttribute('aria-label', `${campo.nome}: vuoto`);
    td.addEventListener('click', () => {
      // Lo stato si cambia subito, da qui. Nell'elenco un clic apre la pagina dell'evento (e il globo ci vola sopra);
      // nel foglio, come in Excel, un clic sceglie la cella e si modifica con doppio clic o Invio.
      selezione.imposta(ev.id, 'tabella');
      attiva = { id: ev.id, chiave: campo.chiave };
      if (campo.lista === 'stati') modifica(td, ev, campo);
      else if (foglio) vaiA(attiva);
      else apri(ev);
    });
    if (foglio) td.addEventListener('dblclick', () => modifica(td, ev, campo));
    td.addEventListener('keydown', (e) => { if (e.target === td) tastiCella(e, td, ev, campo); });
    td.addEventListener('focus', () => { attiva = { id: ev.id, chiave: campo.chiave }; });
    return td;
  }

  function tabella(elenco) {
    const oggi = oggiIso();
    const cols = colonne();
    const perMese = !foglio && ordine.chiave === 'inizio';     // accanto al globo, in ordine di data, l'elenco è scandito dai mesi
    const testa = h('tr', {},
      foglio ? h('th', { class: 'n-riga', scope: 'col' }, h('span', { class: 'solo-lettori' }, 'Riga')) : null,
      cols.map((k) => {
        const c = COL[k];
        return h('th', { scope: 'col', dataset: { chiave: k }, class: eNumero(c) && 'numero', 'aria-sort': ordine.chiave === k ? (ordine.verso === 1 ? 'ascending' : 'descending') : null },
          h('button', { type: 'button', onclick: () => { ordine = { chiave: k, verso: ordine.chiave === k ? -ordine.verso : 1 }; ricorda(); disegna(); } }, h('span', { class: 'testo-th' }, c.nome), verso()));
      }));
    const corpo = h('tbody');
    let mese = null;
    elenco.forEach((ev, i) => {
      const m = ev.inizio ? ev.inizio.slice(0, 7) : 'senza';
      if (perMese && m !== mese) {
        mese = m;
        const titolo = ev.inizio ? `${MESI[Number(m.slice(5)) - 1]}${filtri.stato.anno === 'tutti' ? ` ${m.slice(0, 4)}` : ''}` : 'Senza data';
        corpo.append(h('tr', { class: 'mese' }, h('th', { colSpan: cols.length, scope: 'rowgroup' }, titolo)));
      }
      corpo.append(h('tr', { dataset: { id: ev.id, stato: ev.stato }, class: [passato(ev, oggi) && 'passato', selezione.id === ev.id && 'scelta'].filter(Boolean).join(' ') || null,
        'aria-selected': String(selezione.id === ev.id) },
      // nel foglio il numero di riga apre tutti i campi, come l'intestazione di riga di Excel
      foglio ? h('th', { class: 'n-riga', scope: 'row' }, h('button', { type: 'button', 'aria-label': `${i + 1}: tutti i campi di ${ev.nome}`, title: 'Tutti i campi', onclick: () => apri(ev) },
        h('span', {}, i + 1), icona('apri'))) : null,
      // nell'elenco tutta la riga apre la pagina dell'evento: la colonna con il pulsante «apri» non serve più
      cols.map((k) => cella(ev, COL[k], oggi))));
    });
    return h('table', { class: foglio ? 'tabella foglio' : 'tabella' },
      h('caption', { class: 'solo-lettori' }, foglio ? 'Eventi. Frecce per spostarsi tra le celle, Invio per modificare, Esc per annullare.'
        : 'Eventi. Frecce per spostarsi, Invio per aprire la pagina dell’evento, F2 per modificare la cella.'), h('thead', {}, testa), corpo);
  }

  /**
   * Nel foglio tutte le colonne in vista, come «Adatta colonne» di Excel. Ogni colonna parte dalla sua misura naturale
   * (il contenuto più lungo, già limitato da --cella-foglio). Se la somma supera lo spazio, si stringono solo le colonne
   * lunghe, in proporzione a quanto possono cedere; nessuna scende sotto il minimo leggibile. Le colonne corte
   * (stato, date, Gg) restano intere. Sotto la somma dei minimi (schermi stretti) il foglio torna a scorrere di lato.
   * Il testo tagliato si legge per intero passando il mouse (title).
   */
  // Minimo leggibile (misurato il 7 dicembre 2026): a 56 px «Da chiudere» diventa «Da …» e le intestazioni una lettera.
  // A 72 px si leggono date con l'anno, «Da chiudere», «Concorso…». Con 20 colonne il foglio entra intero da circa 1500 px di schermo
  const MINIMO_COLONNA = 72;
  const MINIMO_NOME = 180;       // provato 220: le celle tagliate salgono da 40 a 44 (la Tipologia perde più di quanto guadagni il nome)
  const MINIMO_ESTREMO = 60;     // solo se altrimenti il foglio scorrerebbe di lato
  const MINIMO_VUOTA = 48;      // colonna senza dati: resta l'inizio del titolo, il titolo intero passando il mouse
  const CORTA = 104;            // una colonna che sta in 104 px non si stringe: «Da chiudere» (98), «Regno Unito» (97), «12 lug 2026»
  const MASSIMO_COLONNA = 220;   // come --cella-foglio
  const MASSIMO_NOME = 280;      // come --nome-foglio
  let naturali = null;
  let naturaliBrevi = null;      // con lo stato ridotto al solo segno
  function misura(tabella) {
    // a tabella larga zero ogni colonna prende la sua misura minima: il contenuto intero delle celle (che non vanno a capo)
    // e la parola più lunga dell'intestazione (che a capo ci va)
    tabella.querySelector('colgroup')?.remove();
    tabella.style.tableLayout = ''; tabella.style.width = '';
    tabella.classList.add('misura');
    const testa = [...tabella.tHead.rows[0].cells];
    const w = testa.map((th) => Math.min(Math.ceil(th.getBoundingClientRect().width), th.dataset.chiave === 'nome' ? MASSIMO_NOME : th.dataset.chiave === 'stato' ? Infinity : MASSIMO_COLONNA));
    tabella.classList.remove('misura');
    return w;
  }
  function adattaColonne(tabella) {
    const testa = [...tabella.tHead.rows[0].cells];
    if (!naturali) {
      tabella.classList.remove('stato-breve');
      naturali = misura(tabella);
      tabella.classList.add('stato-breve');
      naturaliBrevi = misura(tabella);
      tabella.classList.remove('stato-breve');
    }
    const spazio = riquadro.clientWidth;
    // colonne senza dati nelle righe in vista: larghe solo per il titolo, sono le prime a cedere
    const vuote = testa.map((th) => Boolean(th.dataset.chiave) && [...tabella.querySelectorAll(`tbody td[data-chiave="${th.dataset.chiave}"]`)].every((td) => !td.textContent.trim()));
    // le colonne corte con dati (numero, stato, date, Gg, Timing, paese) restano intere: si stringono solo le lunghe
    const minimiDi = (nat) => testa.map((th, i) => (vuote[i] ? Math.min(nat[i], MINIMO_VUOTA)
      : th.classList.contains('n-riga') || th.dataset.chiave === 'stato' || nat[i] <= CORTA ? nat[i]
        : th.dataset.chiave === 'nome' ? MINIMO_NOME : MINIMO_COLONNA));
    const somma = (l) => l.reduce((t, x) => t + x, 0);
    // lo stato scende al solo segno (forma e colore, come sul globo) solo se altrimenti il foglio non entra
    const breve = somma(naturali) > spazio && somma(minimiDi(naturali)) > spazio;
    tabella.classList.toggle('stato-breve', breve);
    const nat = breve ? naturaliBrevi : naturali;
    // cede chi può, in proporzione a quanto può cedere, fino a togliere `quanto`
    const cedi = (larg, minimi, quanto) => {
      const cedibile = larg.reduce((t, x, i) => t + Math.max(0, x - minimi[i]), 0);
      const togli = Math.min(quanto, cedibile);
      return larg.map((x, i) => (x > minimi[i] && cedibile ? Math.floor(x - (x - minimi[i]) * (togli / cedibile)) : x));
    };
    let larghe = nat;
    if (somma(nat) < spazio) {
      // spazio in avanzo (schermi molto larghi): va alle colonne fermate al massimo, cioè quelle con testi lunghi (note, contatto, nome)
      const lunghe = testa.map((th, i) => nat[i] >= (th.dataset.chiave === 'nome' ? MASSIMO_NOME : MASSIMO_COLONNA));
      const quante = lunghe.filter(Boolean).length;
      if (quante) { const in_piu = Math.floor((spazio - somma(nat)) / quante); larghe = nat.map((x, i) => (lunghe[i] ? x + in_piu : x)); }
    } else if (somma(nat) > spazio) {
      // prima le colonne vuote, fino a MINIMO_VUOTA; poi le colonne lunghe, fino al loro minimo
      const minimi = minimiDi(nat);
      larghe = cedi(nat, nat.map((x, i) => (vuote[i] ? minimi[i] : x)), somma(nat) - spazio);
      // poi un tetto comune per le colonne lunghe: si accorciano prima le più larghe (note, contatto, nome), le medie restano intere
      const livella = (fisse) => {
        const con = (tetto) => larghe.map((x, i) => Math.max(fisse[i], Math.min(x, tetto)));
        let basso = 0; let alto = Math.max(...larghe);
        for (let k = 0; k < 20; k += 1) { const m = (basso + alto) / 2; if (somma(con(m)) > spazio) alto = m; else basso = m; }
        return con(Math.floor(basso));
      };
      if (somma(larghe) > spazio) larghe = livella(larghe.map((x, i) => (vuote[i] ? x : minimi[i])));
      // ultimo passo, se manca poco (schermi da 1440 px): le colonne lunghe scendono fino a MINIMO_ESTREMO invece di far scorrere il foglio
      if (somma(larghe) > spazio) larghe = livella(larghe.map((x, i) => (vuote[i] || minimi[i] !== MINIMO_COLONNA ? x : Math.min(x, MINIMO_ESTREMO))));
    }
    // larghezze con il CSSOM (la Content-Security-Policy non ammette attributi style scritti nel markup)
    const cols = h('colgroup', {}, larghe.map((w) => { const c = h('col'); c.style.width = `${w}px`; return c; }));
    tabella.querySelector('colgroup')?.remove();
    tabella.prepend(cols);
    tabella.style.tableLayout = 'fixed';
    tabella.style.width = `${Math.max(spazio, larghe.reduce((t, w) => t + w, 0))}px`;
    // il testo tagliato si legge per intero al passaggio del mouse
    for (const el of tabella.querySelectorAll('tbody td:not(.stato-cella), thead th[data-chiave] .testo-th')) {
      const tagliato = el.scrollWidth > el.clientWidth + 1;
      if (tagliato) el.title = el.textContent; else if (el.title === el.textContent) el.removeAttribute('title');
    }
  }
  new ResizeObserver(() => {
    const t = foglio && riquadro.querySelector('table.foglio');
    if (t && naturali) { adattaColonne(t); fissaColonne(t); }
  }).observe(riquadro);

  /** Nel foglio il numero di riga, lo stato e il nome restano fermi a sinistra mentre si scorre di lato. */
  function fissaColonne(tabella) {
    const testa = [...tabella.tHead.rows[0].cells];
    const ferme = [];
    for (const th of testa) { if (th.classList.contains('n-riga') || FISSE.includes(th.dataset.chiave)) ferme.push(th); else break; }
    let x = 0;
    ferme.forEach((th, i) => {
      for (const riga of tabella.rows) {
        const cella = riga.cells[i];
        cella.classList.add('ferma');
        cella.classList.toggle('ultima-ferma', i === ferme.length - 1);
        cella.style.left = `${x}px`;
      }
      x += th.getBoundingClientRect().width;
    });
  }

  /** Telefono: una scheda per evento. Il testo sceglie l'evento; lo stato, a destra, è un comando a sé e si cambia con un tocco. */
  function schede(elenco) {
    const oggi = oggiIso();
    const campoStato = CAMPO.stato;
    return h('ul', { class: 'schede' }, elenco.map((ev) => {
      const pill = h('button', { class: 'stato-pill cambiabile', type: 'button', dataset: { stato: ev.stato }, 'aria-label': `Stato di ${ev.nome}: ${ev.stato}. Cambia`,
        onclick: () => modifica(pill, ev, campoStato) }, segno(ev.stato), h('span', { class: 'testo-stato' }, ev.stato), icona('giu'));
      return h('li', { class: `scheda${passato(ev, oggi) ? ' passato' : ''}${selezione.id === ev.id ? ' scelta' : ''}`, dataset: { id: ev.id, stato: ev.stato } },
        h('button', { class: 'apri-scheda', type: 'button', 'aria-pressed': String(selezione.id === ev.id),
          onclick: () => { selezione.imposta(ev.id, 'tabella'); apri(ev); } },
        h('span', { class: 'nome' }, ev.nome),
        h('span', { class: 'quando' }, [periodo(ev) || 'Senza data', [ev.citta, ev.paese].filter(Boolean).join(', ')].filter(Boolean).join(', '))),
        pill);
    }));
  }

  function disegna() {
    if (inModifica) return;
    const elenco = righe();
    const scorrimento = { x: riquadro.scrollLeft, y: riquadro.scrollTop };
    svuota(riquadro);
    riquadro.classList.toggle('a-foglio', foglio);
    btnColonne.hidden = !foglio;
    if (!elenco.length) {
      const totale = store.conta('eventi');
      riquadro.append(h('div', { class: 'nessuno' },
        h('p', { class: 'voce' }, totale ? 'Nessun evento con questi filtri' : 'Ancora nessun evento'),
        totale ? h('button', { class: 'btn', type: 'button', onclick: () => { filtri.azzera(); filtri.imposta('anno', 'tutti'); } }, 'Togli i filtri')
          : h('button', { class: 'btn pieno', type: 'button', onclick: nuovo }, icona('piu'), 'Nuovo evento')));
      return;
    }
    const contenuto = aSchede() ? schede(elenco) : tabella(elenco);
    riquadro.append(contenuto);
    if (foglio) { naturali = null; adattaColonne(contenuto); fissaColonne(contenuto); }
    riquadro.scrollTo(scorrimento.x, scorrimento.y);
    if (!aSchede()) {
      const dentro = attiva && trova(attiva);
      (dentro ?? riquadro.querySelector('tbody td'))?.setAttribute('tabindex', '0');
      if (dentro && (document.activeElement === document.body || riquadro.contains(document.activeElement))) dentro.focus();
    }
  }

  /** Segna la riga scelta senza ridisegnare; se la scelta arriva dal globo la porta in vista. */
  function segnaScelta(id, da) {
    const segna = (el, si) => { el.classList.toggle('scelta', si); if (el.tagName === 'TR') el.setAttribute('aria-selected', String(si)); else el.querySelector('.apri-scheda')?.setAttribute('aria-pressed', String(si)); };
    for (const el of riquadro.querySelectorAll('.scelta')) segna(el, false);
    const el = id && riquadro.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    segna(el, true);
    if (da !== 'tabella') el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  const btnColonne = h('button', { class: 'btn nudo', type: 'button', hidden: true, 'aria-label': 'Colonne' }, icona('colonne'), h('span', { class: 'testo-btn' }, 'Colonne'));

  function nuovo() {
    moduloEvento({ store, liste: liste(), alSalvare: (ev) => {
      attiva = { id: ev.id, chiave: 'nome' };
      if (filtri.stato.anno !== 'tutti' && ev.inizio && Number(ev.inizio.slice(0, 4)) !== filtri.stato.anno) filtri.imposta('anno', Number(ev.inizio.slice(0, 4)));
      selezione.imposta(ev.id);
    } });
  }

  /* ---------- pulsanti della barra ---------- */
  menuSu(btnColonne, (menu) => {
    menu.setAttribute('aria-label', 'Colonne visibili');
    // l'ordine delle colonne è quello di serie; quelle in più seguono l'ordine dei campi
    const tutte = [...COLONNE_FOGLIO, ...Object.keys(COL).filter((k) => !COLONNE_FOGLIO.includes(k))];
    for (const k of tutte) {
      menu.append(h('label', { class: 'voce-menu' },
        h('input', { type: 'checkbox', checked: colonneFoglio.includes(k), disabled: k === 'nome',
          onchange: (e) => { colonneFoglio = tutte.filter((x) => (x === k ? e.target.checked : colonneFoglio.includes(x))); ricorda(); disegna(); } }),
        COL[k].calcolata ? `${COL[k].nome} (calcolata)` : COL[k].nome));
    }
    menu.append(h('div', { class: 'piede' }, h('button', { class: 'btn nudo', type: 'button', onclick: () => { colonneFoglio = [...COLONNE_FOGLIO]; ricorda(); disegna(); menu.hidePopover(); } }, 'Colonne di serie')));
  });
  const btnNuovo = h('button', { class: 'btn pieno', type: 'button', onclick: nuovo, 'aria-label': 'Nuovo evento' }, icona('piu'), h('span', { class: 'testo-btn' }, 'Nuovo evento'));

  const smetti = [
    store.ascolta((info) => { if (!info.raccolte || info.raccolte.some((r) => r === 'eventi' || r === 'liste' || r === 'contatti')) disegna(); }),
    filtri.ascolta(disegna),
    selezione.ascolta(segnaScelta),
  ];
  STRETTO.addEventListener('change', disegna);
  disegna();

  return {
    elemento: riquadro,
    strumenti: [btnColonne, btnNuovo],
    /** Gli eventi in vista, nell'ordine dell'elenco: servono al riepilogo in fondo al pannello. */
    righe,
    apri, duplica, elimina,
    /** Foglio a tutto schermo sì o no. */
    espandi(si) { foglio = si; disegna(); },
    chiudi() { smetti.forEach((f) => f()); STRETTO.removeEventListener('change', disegna); },
  };
}
