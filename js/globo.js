// Globo: MapLibre GL JS in proiezione globo, con terre e confini di Natural Earth serviti in locale. Nessuna tile online.
// I punti portano lo stato con forma e colore (cerchio pieno, anello, croce); i punti vicini si raggruppano.

import { h } from './dom.js';
import { caricaLuoghi, posizioneDi } from './luoghi.js';

const FERMO = window.matchMedia('(prefers-reduced-motion: reduce)');
const ICONA = { Confermato: 'p-confermato', 'Da decidere': 'p-decidere', 'Non partecipa': 'p-no' };

let caricamento = null;
function caricaMapLibre() {
  if (globalThis.maplibregl) return Promise.resolve(globalThis.maplibregl);
  caricamento ??= new Promise((ok, no) => {
    document.head.append(h('link', { rel: 'stylesheet', href: 'vendor/maplibre-gl.css' }));
    const s = h('script', { src: 'vendor/maplibre-gl.js' });
    s.onload = () => ok(globalThis.maplibregl);
    s.onerror = () => { caricamento = null; no(new Error('Non riesco a caricare la libreria del globo.')); };
    document.head.append(s);
  });
  return caricamento;
}

const colore = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

/** Disegna su un canvas e restituisce i dati dell'immagine per MapLibre (a densità doppia). */
function immagine(lato, disegna) {
  const c = document.createElement('canvas');
  c.width = c.height = lato * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  disegna(g, lato);
  return g.getImageData(0, 0, lato * 2, lato * 2);
}
function punto(stato) {
  return immagine(22, (g, l) => {
    const m = l / 2;
    g.lineWidth = 2;
    // un bordo del colore del fondo stacca il segno dalla terra
    g.strokeStyle = colore('--fondo');
    if (stato === 'Confermato') {
      g.fillStyle = colore('--verde'); g.beginPath(); g.arc(m, m, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (stato === 'Da decidere') {
      g.fillStyle = colore('--fondo'); g.beginPath(); g.arc(m, m, 6.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = colore('--grigio'); g.lineWidth = 2.4; g.beginPath(); g.arc(m, m, 5.4, 0, Math.PI * 2); g.stroke();
    } else {
      g.lineCap = 'square';
      for (const [spessore, tinta] of [[6, colore('--fondo')], [2.6, colore('--rosso')]]) {
        g.strokeStyle = tinta; g.lineWidth = spessore; g.beginPath(); g.moveTo(m - 5, m - 5); g.lineTo(m + 5, m + 5); g.moveTo(m + 5, m - 5); g.lineTo(m - 5, m + 5); g.stroke();
      }
    }
  });
}
/** Gruppo di punti: riquadro con il numero; un tratto verde in basso se dentro c'è almeno un confermato. */
function gruppo(quanti, conConfermati) {
  const testo = String(quanti);
  return immagine(30, (g, l) => {
    g.fillStyle = colore('--pieno'); g.fillRect(2, 2, l - 4, l - 4);
    g.strokeStyle = colore('--testo'); g.lineWidth = 1; g.strokeRect(2.5, 2.5, l - 5, l - 5);
    if (conConfermati) { g.fillStyle = colore('--verde'); g.fillRect(3, l - 6, l - 6, 3); }
    g.fillStyle = colore('--testo'); g.font = `500 ${testo.length > 2 ? 11 : 13}px Fraunces, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(testo, l / 2, l / 2 - (conConfermati ? 1 : 0) + 0.5);
  });
}

/**
 * @param contenitore elemento che ospita la mappa
 * @param eventi      () => eventi visibili (già filtrati)
 * @param alClic      (id) quando si tocca un punto
 * @param alGruppo    (ids) quando si tocca un gruppo che non si può più aprire con lo zoom
 */
export async function creaGlobo({ contenitore, eventi, alClic, alGruppo }) {
  const [maplibregl] = await Promise.all([caricaMapLibre(), caricaLuoghi(), document.fonts.ready]);
  const tinte = () => ({ mare: colore('--globo-mare'), terra: colore('--globo-terra'), confine: colore('--globo-confine') });
  let t = tinte();
  // vista d'insieme: il globo riempie la scena (diametro in px circa 163 x 2^zoom) e lascia posto al cartellino in basso
  const largo = () => window.matchMedia('(min-width: 1280px)').matches;
  const zoomInsieme = () => Math.max(0.6, Math.log2(Math.min(contenitore.clientWidth * 1.12, contenitore.clientHeight * (largo() ? 0.8 : 1.25)) / 163));
  const margini = () => ({ top: 0, left: 0, right: 0, bottom: largo() ? Math.round(contenitore.clientHeight * 0.14) : 0 });
  const map = new maplibregl.Map({
    container: contenitore,
    attributionControl: false,
    renderWorldCopies: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0,
    minZoom: 0.6, maxZoom: 9,
    center: [12, 34], zoom: zoomInsieme(),
    style: {
      version: 8,
      projection: { type: 'globe' },
      sources: {
        terra: { type: 'geojson', data: 'data/geo/terra.geojson' },
        paesi: { type: 'geojson', data: 'data/geo/paesi.geojson' },
        eventi: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 34, clusterMaxZoom: 8,
          clusterProperties: { confermati: ['+', ['case', ['==', ['get', 'stato'], 'Confermato'], 1, 0]] } },
      },
      layers: [
        { id: 'mare', type: 'background', paint: { 'background-color': t.mare } },
        { id: 'terra', type: 'fill', source: 'terra', paint: { 'fill-color': t.terra } },
        { id: 'paesi', type: 'fill', source: 'paesi', paint: { 'fill-color': t.terra, 'fill-outline-color': t.confine } },
        { id: 'confini', type: 'line', source: 'paesi', paint: { 'line-color': t.confine, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1] } },
        { id: 'gruppi', type: 'symbol', source: 'eventi', filter: ['has', 'point_count'],
          layout: { 'icon-image': ['concat', 'g-', ['to-string', ['get', 'point_count']], ['case', ['>', ['get', 'confermati'], 0], '-c', '']], 'icon-allow-overlap': true } },
        { id: 'punti', type: 'symbol', source: 'eventi', filter: ['!', ['has', 'point_count']],
          layout: { 'icon-image': ['get', 'icona'], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'ordine'] },
          paint: { 'icon-opacity': ['case', ['==', ['get', 'precisione'], 'paese'], 0.6, 1] } },
      ],
    },
  });
  map.setPadding(margini());
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.getCanvas().setAttribute('aria-label', 'Globo con gli eventi. Gli stessi eventi sono nell’elenco accanto.');

  const gruppiDisegnati = new Set();
  map.on('styleimagemissing', (e) => {
    const m = /^g-(\d+)(-c)?$/.exec(e.id);
    if (!m || map.hasImage(e.id)) return;
    map.addImage(e.id, gruppo(m[1], Boolean(m[2])), { pixelRatio: 2 });
    gruppiDisegnati.add(e.id);
  });
  await new Promise((ok) => (map.loaded() ? ok() : map.once('load', ok)));
  for (const [stato, id] of Object.entries(ICONA)) map.addImage(id, punto(stato), { pixelRatio: 2 });

  const segnaposto = new maplibregl.Marker({ element: h('div', { class: 'segnaposto', 'aria-hidden': 'true' }, h('i')) });
  let posizioni = new Map();
  let scelto = null;

  function aggiorna() {
    posizioni = new Map();
    const features = [];
    for (const ev of eventi()) {
      const p = posizioneDi(ev);
      if (!p) continue;
      posizioni.set(ev.id, p);
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        properties: { id: ev.id, stato: ev.stato, icona: ICONA[ev.stato], precisione: p.precisione, ordine: ev.stato === 'Confermato' ? 2 : ev.stato === 'Da decidere' ? 1 : 0 } });
    }
    map.getSource('eventi').setData({ type: 'FeatureCollection', features });
    if (scelto && !posizioni.has(scelto)) segnaposto.remove();
  }

  /* ---------- oscillazione lenta finché nessuno tocca il globo: gli eventi restano sempre in vista ---------- */
  let ruota = !FERMO.matches;
  let partenza = 0;
  const giro = (ora) => {
    if (!ruota) return;
    partenza ||= ora;
    if (!document.hidden && !map.isMoving()) map.setCenter([12 + 24 * Math.sin((ora - partenza) / 9000), 34]);
    requestAnimationFrame(giro);
  };
  const fermaGiro = () => { ruota = false; };
  for (const tipo of ['pointerdown', 'wheel', 'keydown']) contenitore.addEventListener(tipo, fermaGiro, { passive: true });
  requestAnimationFrame(giro);

  /* ---------- gesti ---------- */
  map.on('click', 'punti', (e) => alClic(e.features[0].properties.id));
  map.on('click', 'gruppi', async (e) => {
    const f = e.features[0];
    const sorgente = map.getSource('eventi');
    const zoom = await sorgente.getClusterExpansionZoom(f.properties.cluster_id);
    if (zoom > 8.5 || zoom <= map.getZoom() + 0.05) {
      const foglie = await sorgente.getClusterLeaves(f.properties.cluster_id, 60, 0);
      alGruppo(foglie.map((x) => x.properties.id));
    } else map.easeTo({ center: f.geometry.coordinates, zoom: zoom + 0.2, duration: 700 });
  });
  for (const strato of ['punti', 'gruppi']) {
    map.on('mouseenter', strato, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', strato, () => { map.getCanvas().style.cursor = ''; });
  }

  const cambiaTema = new MutationObserver(() => {
    t = tinte();
    map.setPaintProperty('mare', 'background-color', t.mare);
    map.setPaintProperty('terra', 'fill-color', t.terra);
    map.setPaintProperty('paesi', 'fill-color', t.terra);
    map.setPaintProperty('paesi', 'fill-outline-color', t.confine);
    map.setPaintProperty('confini', 'line-color', t.confine);
    for (const [stato, id] of Object.entries(ICONA)) map.updateImage(id, punto(stato));
    for (const id of gruppiDisegnati) { const m = /^g-(\d+)(-c)?$/.exec(id); map.updateImage(id, gruppo(m[1], Boolean(m[2]))); }
  });
  cambiaTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  new ResizeObserver(() => { map.resize(); if (!scelto) { map.setPadding(margini()); map.setZoom(zoomInsieme()); } }).observe(contenitore);

  aggiorna();
  return {
    aggiorna,
    posizione: (id) => posizioni.get(id) ?? null,
    /** Vola sull'evento e lo segna. Con la sola posizione del paese inquadra tutto il paese. */
    mostra(id) {
      scelto = id;
      const p = id && posizioni.get(id);
      if (!p) { segnaposto.remove(); return false; }
      fermaGiro();
      segnaposto.setLngLat([p.lon, p.lat]).addTo(map);
      segnaposto.getElement().dataset.precisione = p.precisione;
      const durata = FERMO.matches ? 0 : 1500;
      if (p.precisione === 'paese' && p.riquadro) {
        const [x0, y0, x1, y1] = p.riquadro;
        const ampiezza = Math.max(x1 - x0, (y1 - y0) * 1.4);
        map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(1.6, Math.min(5, Math.log2(300 / Math.max(ampiezza, 0.5)))), duration: durata, essential: true });
      } else {
        // avvicinamento deciso: almeno a scala di regione (zoom 5,5, circa 600 km di lato), e sempre più vicino di com'era
        const zoom = Math.min(8, Math.max(5.5, map.getZoom() + 1.5));
        map.flyTo({ center: [p.lon, p.lat], zoom, duration: durata, essential: true });
      }
      return true;
    },
    /** + e −: un passo di zoom, con la stessa curva del resto. */
    zoom(passo) {
      fermaGiro();
      map.easeTo({ zoom: Math.min(9, Math.max(0.6, map.getZoom() + passo)), duration: FERMO.matches ? 0 : 400, essential: true });
    },
    /** Esegue fa() quando il globo ha finito di muoversi (subito se è fermo). */
    dopoVolo(fa) { if (map.isMoving()) map.once('moveend', () => fa()); else fa(); },
    /** Torna alla vista d'insieme. */
    insieme() { scelto = null; segnaposto.remove(); map.flyTo({ center: [12, 34], zoom: zoomInsieme(), padding: margini(), duration: FERMO.matches ? 0 : 1200, essential: true }); },
    senzaPunto: () => eventi().filter((e) => !posizioni.has(e.id)).length,
  };
}
