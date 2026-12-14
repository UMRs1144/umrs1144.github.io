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
    const date = time.textContent + ' (heure de Paris)';
    const event = calendar({
      id: row.id, deadline: time.dateTime, title: 'Échéance · ' + name, source,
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
      button.setAttribute('aria-label', 'Ajouter à mon agenda — ' + row.querySelector('h2').textContent);
      button.addEventListener('click', () => openAgenda(row));
      row.querySelector('.appel-echeance').append(button);
    }
  }

  function refresh() {
    const now = Date.now();
    let open = 0;
    for (const row of rows) {
      const deadline = Date.parse(row.querySelector('time').dateTime);
      const minutes = Math.ceil((deadline - now) / 60000);
      row.hidden = minutes <= 0;
      if (row.hidden && activeRow === row) dialog.close();
      if (row.hidden) continue;
      open++;
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor(minutes % 1440 / 60);
      const remaining = days ? days + (days === 1 ? ' jour' : ' jours') + ' ' + hours + ' h'
        : hours ? hours + ' h ' + minutes % 60 + ' min' : minutes + ' min';
      const label = row.querySelector('[data-decompte]');
      label.textContent = 'Encore ' + remaining;
      label.hidden = false;
    }
    empty.hidden = open > 0;
    if (open) window.setTimeout(refresh, 60000 - Date.now() % 60000);
  }
  refresh();
})();
