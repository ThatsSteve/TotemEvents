// Dove sta un evento sul globo. Nessuna coordinata è inventata:
//   «esatta»  l'evento ha le sue coordinate (verificate sul sito dell'organizzatore, fase 4)
//   «città»   la città è nell'elenco di Natural Earth: il punto è il centro della città
//   «paese»   si conosce solo il paese: il punto è indicativo e il globo inquadra tutto il paese
// Se non c'è nemmeno il paese l'evento non ha punto.

let dati = null;
let perCitta = null;
let perPaese = null;

const norma = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Nomi usati nel calendario che Natural Earth scrive in altro modo. */
const ALTRI_NOMI = { usa: 'united states of america', 'stati uniti': 'united states of america', 'emirati arabi': 'united arab emirates', monaco: 'monaco', uk: 'united kingdom', inghilterra: 'united kingdom' };

export async function caricaLuoghi() {
  if (dati) return dati;
  const r = await fetch('data/geo/luoghi.json');
  if (!r.ok) throw new Error('Elenco dei luoghi non disponibile');
  dati = await r.json();
  perPaese = new Map();
  for (const p of dati.paesi) for (const n of [p.it, p.en, p.esteso]) if (n) perPaese.set(norma(n), p);
  perCitta = new Map();
  for (const c of dati.citta) {
    const paese = norma(c[3]);
    for (const n of new Set([c[0], c[1], c[2]].map(norma).filter(Boolean))) {
      const chiave = `${n}|${paese}`;
      if (!perCitta.has(chiave)) perCitta.set(chiave, c);
      perCitta.set(n, perCitta.has(n) && perCitta.get(n) !== c ? null : c);   // senza paese vale solo se il nome è unico
    }
  }
  return dati;
}

function paeseDi(nome) {
  const n = norma(nome);
  if (!n) return null;
  return perPaese.get(ALTRI_NOMI[n] ?? n) ?? null;
}

/** @returns {{ lon, lat, precisione: 'esatta'|'città'|'paese', riquadro?: number[] } | null} */
export function posizioneDi(ev) {
  if (typeof ev.lat === 'number' && typeof ev.lon === 'number') return { lon: ev.lon, lat: ev.lat, precisione: 'esatta' };
  if (!dati) return null;
  const paese = paeseDi(ev.paese);
  // «Brescia – Roma», «Milano – Monza»: vale la prima città
  const citta = norma(String(ev.citta ?? '').split(/\s[–-]\s/)[0]);
  if (citta) {
    const c = paese ? perCitta.get(`${citta}|${norma(paese.en)}`) ?? perCitta.get(`${citta}|${norma(paese.esteso)}`) : perCitta.get(citta);
    if (c) return { lon: c[4], lat: c[5], precisione: 'città' };
  }
  if (paese && Number.isFinite(paese.punto[0])) return { lon: paese.punto[0], lat: paese.punto[1], precisione: 'paese', riquadro: paese.riquadro };
  return null;
}

export const NOTA_PRECISIONE = {
  esatta: '',
  'città': 'Posizione al centro della città',
  paese: 'Posizione indicativa: si conosce solo il paese',
};
