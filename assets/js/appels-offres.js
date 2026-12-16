// The official deadline stays visible alongside the relative time.
(() => {
  // Mark the exact closing instant, including a 23:59 deadline on the last day.
  function calendar({ id, title, source, details, deadline }, now = new Date()) {
    const start = new Date(deadline);
    const end = new Date(start.getTime() + 60000);
    const stamp = date => date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const google = new URLSearchParams({
      action: 'TEMPLATE', text: title, details, dates: stamp(start) + '/' + stamp(end)
    });
    const outlook = new URLSearchParams({
      path: '/calendar/action/compose', rru: 'addevent', subject: title, body: details,
      startdt: start.toISOString(), enddt: end.toISOString()
    });

    // RFC 5545 folds lines at 75 octets, counting the continuation space.
    const encoder = new TextEncoder();
    function fold(line) {
      let result = '', length = 0;
      for (const ch of line) {
        const size = encoder.encode(ch).length;
        if (length + size > 75) {
          result += '\r\n ';
          length = 1;
        }
        result += ch;
        length += size;
      }
      return result;
    }
    const escape = value => value.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UMR-S 1144//Appels//FR',
      'BEGIN:VEVENT', 'UID:appel-' + id + '@umrs1144.fr', 'DTSTAMP:' + stamp(now),
      'DTSTART:' + stamp(start), 'DTEND:' + stamp(end), 'TRANSP:TRANSPARENT',
      'SUMMARY:' + escape(title), 'DESCRIPTION:' + escape(details), 'URL:' + source,
      'END:VEVENT', 'END:VCALENDAR', ''
    ].map(fold).join('\r\n');
    return {
      google: 'https://calendar.google.com/calendar/render?' + google,
      outlook: 'https://outlook.office.com/calendar/0/deeplink/compose?' + outlook,
      ics
    };
  }

  if (typeof document === 'undefined') {
    module.exports = { calendar };
    return;
  }
  const english = document.documentElement.lang === 'en';
  const rows = document.querySelectorAll('[data-appel]');
  const empty = document.querySelector('[data-appels-vide]');
  const dialog = document.querySelector('.appel-agenda');
  const template = document.getElementById('appel-ajout');
  let activeRow;

  function openAgenda(row) {
    const time = row.querySelector('time');
    if (Date.parse(time.dateTime) <= Date.now()) return;
    const name = row.querySelector('h2').textContent;
    const funding = row.querySelector('.appel-organisme').textContent;
    const source = row.querySelector('.appel-source').href;
    const stage = row.querySelector('.appel-echeance strong').textContent;
    const date = time.textContent + (english ? ' (Paris time)' : ' (heure de Paris)');
    const event = calendar({
      id: row.id, deadline: time.dateTime, title: (english ? 'Deadline · ' : 'Échéance · ') + name, source,
      details: [funding, stage, date, '', row.querySelector('.appel-texte p:last-of-type').textContent, '', source].join('\n')
    });
    dialog.querySelector('#agenda-appel').textContent = funding + ' · ' + name;
    dialog.querySelector('#agenda-date').textContent = date;
    dialog.querySelector('[data-google]').href = event.google;
    dialog.querySelector('[data-outlook]').href = event.outlook;
    const link = dialog.querySelector('[data-ics]');
    link.download = row.id + '.ics';
    link.href = URL.createObjectURL(new Blob([event.ics], {type: 'text/calendar;charset=utf-8'}));
    activeRow = row;
    dialog.showModal();
  }

  if (dialog && dialog.showModal && template) {
    dialog.addEventListener('close', () => {
      URL.revokeObjectURL(dialog.querySelector('[data-ics]').href);
      activeRow = null;
    });
    for (const row of rows) {
      const button = template.content.firstElementChild.cloneNode(true);
      button.setAttribute('aria-label', (english ? 'Add to my calendar — ' : 'Ajouter à mon agenda — ') + row.querySelector('h2').textContent);
      button.addEventListener('click', () => openAgenda(row));
      row.querySelector('.appel-echeance').append(button);
    }
  }

  const search = document.getElementById('call-search');
  const month = document.getElementById('call-month');
  const count = document.getElementById('call-count');
  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const months = new Map();
  const index = [...rows].map(row => {
    const time = row.querySelector('time').dateTime;
    const key = time.slice(0, 7);
    months.set(key, row.querySelector('.appel-feuillet span').textContent + ' ' + time.slice(0, 4));
    const text = [...row.querySelectorAll('.appel-texte h2, .appel-texte p')].map(e => e.textContent).join(' ');
    return {row, key, deadline: Date.parse(time), text: fold(text)};
  });
  for (const [key, label] of months) month.add(new Option(label, key));
  let timer;
  function refresh() {
    clearTimeout(timer);
    const words = fold(search.value).split(/\s+/).filter(Boolean);
    const now = Date.now();
    let open = 0, shown = 0;
    for (const {row, key, deadline, text} of index) {
      const minutes = Math.ceil((deadline - now) / 60000);
      if (minutes > 0) open++;
      row.hidden = minutes <= 0 || (month.value && month.value !== key) || !words.every(word => text.includes(word));
      if (row.hidden && activeRow === row) dialog.close();
      if (row.hidden) continue;
      shown++;
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor(minutes % 1440 / 60);
      const remaining = days ? days + (english ? (days === 1 ? ' day' : ' days') : (days === 1 ? ' jour' : ' jours')) + ' ' + hours + ' h'
        : hours ? hours + ' h ' + minutes % 60 + ' min' : minutes + ' min';
      const label = row.querySelector('[data-decompte]');
      label.textContent = english ? remaining + ' left' : 'Encore ' + remaining;
      label.hidden = false;
    }
    count.textContent = english ? shown + ' of ' + open + ' calls' : shown + ' sur ' + open + ' appels';
    empty.hidden = shown > 0;
    if (open) timer = window.setTimeout(refresh, 60000 - Date.now() % 60000);
  }
  search.addEventListener('input', refresh);
  month.addEventListener('change', refresh);
  refresh();
})();
