// Costruzione del DOM senza innerHTML: ogni testo passa da textContent, così i dati importati non diventano mai markup.

const SVG = 'http://www.w3.org/2000/svg';

/** h('button', { class: 'btn', onclick: fn, 'aria-label': '…' }, 'Testo', figlio) */
export function h(tag, attributi = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attributi ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && !k.startsWith('aria-') && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  aggiungi(el, figli);
  return el;
}
export function aggiungi(el, figli) {
  for (const f of figli.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}
export const svuota = (el) => { el.replaceChildren(); return el; };

const DISEGNI = {
  cerca: 'M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM11 11l4 4',
  piu: 'M8 2v12M2 8h12',
  meno: 'M2 8h12',
  chiudi: 'M3 3l10 10M13 3L3 13',
  annulla: 'M3 6h7a4 4 0 0 1 0 8H6M3 6l3-3M3 6l3 3',
  importa: 'M8 2v9M4.5 7.5 8 11l3.5-3.5M2 14h12',
  colonne: 'M2 3h12v10H2zM6 3v10M10 3v10',
  duplica: 'M5 5h9v9H5zM2 11V2h9',
  elimina: 'M3 4h10M6 4V2h4v2M4.5 4l.5 10h6l.5-10',
  apri: 'M6 3H3v10h10v-3M9 2h5v5M14 2 7 9',
  sole: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3',
  luna: 'M13 9.5A6 6 0 0 1 6.5 3 6 6 0 1 0 13 9.5Z',
  giu: 'M4 6l4 4 4-4',
  excel: 'M2 3h12v10H2zM2 6.5h12M2 10h12M6 3v10',
  globo: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM1.5 8h13M8 1.5c2 2 2 11 0 13M8 1.5c-2 2-2 11 0 13',
  freccia: 'M3 8h10M9 4l4 4-4 4',
  spunta: 'M3 8.5 6.5 12 13 4.5',
  schede: 'M2 2.5h12v4.5H2zM2 9h12v4.5H2z',
  // le frecce diagonali del configuratore: stesso gesto in tutti gli strumenti Totem
  espandi: 'M9.3 2.7h4v4M13.3 2.7 8.7 7.3M6.7 13.3h-4v-4M2.7 13.3l4.6-4.6',
  riduci: 'M13.3 6.7h-4v-4M9.3 6.7 14 2M2.7 9.3h4v4M6.7 9.3 2 14',
  prima: 'M10 3 5 8l5 5',
  dopo: 'M6 3l5 5-5 5',
  filtri: 'M2 4h12M4.5 8h7M7 12h2',
  calendario: 'M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3',
};
export function icona(nome) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', DISEGNI[nome]);
  s.append(p);
  return s;
}

/** Segno dello stato: cerchio pieno (Confermato), anello (Da decidere), croce (Non partecipa). Forma e colore insieme. */
export function segno(stato) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('class', 'segno'); s.setAttribute('aria-hidden', 'true'); s.dataset.stato = stato;
  const forma = document.createElementNS(SVG, stato === 'Non partecipa' ? 'path' : 'circle');
  if (stato === 'Non partecipa') { forma.setAttribute('d', 'M2 2l8 8M10 2l-8 8'); forma.setAttribute('stroke', 'currentColor'); forma.setAttribute('stroke-width', '1.8'); forma.setAttribute('fill', 'none'); }
  else {
    forma.setAttribute('cx', '6'); forma.setAttribute('cy', '6');
    if (stato === 'Confermato') { forma.setAttribute('r', '5'); forma.setAttribute('fill', 'currentColor'); }
    else { forma.setAttribute('r', '4.2'); forma.setAttribute('fill', 'none'); forma.setAttribute('stroke', 'currentColor'); forma.setAttribute('stroke-width', '1.6'); }
  }
  s.append(forma);
  return s;
}

/** Triangolo del verso di ordinamento. */
export function verso() {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 8 8'); s.setAttribute('class', 'verso'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', 'M4 1 7.5 7h-7z'); s.append(p);
  return s;
}

let contatore = 0;
export const idUnico = (prefisso = 'u') => `${prefisso}${(contatore += 1)}`;

/** Mette un menu a comparsa sotto (o sopra) l'elemento a cui è agganciato, dentro la finestra. */
export function posizionaMenu(menu, ancora) {
  const r = ancora.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.maxHeight = '';
  const sotto = window.innerHeight - r.bottom;
  const sopra = sotto < menu.offsetHeight + 16 && r.top > sotto;
  if (sopra) { menu.style.top = 'auto'; menu.style.bottom = `${window.innerHeight - r.top + 4}px`; }
  else { menu.style.bottom = 'auto'; menu.style.top = `${r.bottom + 4}px`; }
  // il menu non esce mai dalla finestra: se lo spazio non basta, scorre al suo interno
  const spazio = (sopra ? r.top : sotto) - 12;
  if (menu.offsetHeight > spazio && !window.matchMedia('(max-width: 767px)').matches) menu.style.maxHeight = `${Math.max(160, spazio)}px`;
}

/** Menu a comparsa agganciato a un pulsante (Popover API: si chiude con Esc o toccando fuori). */
export function menuSu(pulsante, riempi) {
  const menu = h('div', { class: 'menu vetro-alto', popover: 'auto', id: idUnico('menu') });
  pulsante.setAttribute('aria-haspopup', 'true');
  pulsante.setAttribute('aria-expanded', 'false');
  pulsante.setAttribute('aria-controls', menu.id);
  const posiziona = () => posizionaMenu(menu, pulsante);
  menu.addEventListener('toggle', (e) => {
    const aperto = e.newState === 'open';
    pulsante.setAttribute('aria-expanded', String(aperto));
    if (aperto) { svuota(menu); riempi(menu); posiziona(); menu.querySelector('input, button')?.focus(); }
    else if (document.activeElement === document.body || menu.contains(document.activeElement)) pulsante.focus();
  });
  pulsante.addEventListener('click', () => menu.togglePopover());
  document.body.append(menu);
  return menu;
}
