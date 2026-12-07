// File .ics (iCalendar, RFC 5545) da aprire in Google Calendar, Outlook o Calendario di Apple.
// Sostituisce il link «+ Google Calendar» del file Excel: l'app non chiama servizi esterni, crea il file sul dispositivo.

import { h } from './dom.js';

const testo = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const giorno = (iso) => iso.replaceAll('-', '');
const dopo = (iso) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
// righe oltre 75 caratteri si spezzano con uno spazio a capo, come chiede lo standard
const piega = (riga) => { const pezzi = []; for (let i = 0; i < riga.length; i += 73) pezzi.push((i ? ' ' : '') + riga.slice(i, i + 73)); return pezzi.join('\r\n'); };

export function creaIcs(eventi) {
  const adesso = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Totem Automobili//Totem Eventi//IT', 'CALSCALE:GREGORIAN'];
  for (const ev of eventi.filter((e) => e.inizio)) {
    righe.push('BEGIN:VEVENT', `UID:${ev.id}@totem-eventi`, `DTSTAMP:${adesso}`,
      `DTSTART;VALUE=DATE:${giorno(ev.inizio)}`, `DTEND;VALUE=DATE:${giorno(dopo(ev.fine || ev.inizio))}`,
      `SUMMARY:${testo(ev.nome)}`);
    const dove = [ev.luogo, ev.citta, ev.paese].filter(Boolean).join(', ');
    if (dove) righe.push(`LOCATION:${testo(dove)}`);
    righe.push(`DESCRIPTION:${testo([`Stato: ${ev.stato}`, ev.sito].filter(Boolean).join('\n'))}`);
    if (ev.sito) righe.push(`URL:${ev.sito}`);
    righe.push('END:VEVENT');
  }
  righe.push('END:VCALENDAR');
  return righe.map(piega).join('\r\n') + '\r\n';
}

export function scaricaIcs(eventi, nome) {
  const url = URL.createObjectURL(new Blob([creaIcs(eventi)], { type: 'text/calendar' }));
  h('a', { href: url, download: `${nome.replace(/[\\/:*?"<>|]/g, '')}.ics` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
