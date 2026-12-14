const test = require('node:test');
const assert = require('node:assert/strict');
const { calendar } = require('../../assets/js/appels-offres.js');

const call = {
  id: 'test-2027', source: 'https://example.org/call?a=1&b=2',
  title: 'Échéance · Études, appels et réseaux',
  details: 'Dépôt ; équipe, axe A\\B\n' + 'Projets européens 🗓 '.repeat(8)
};

test('Google, Outlook et iCalendar conservent le même instant en hiver et en été', () => {
  for (const [deadline, start, end] of [
    ['2026-12-31T23:59:00+01:00', '20261231T225900Z', '20261231T230000Z'],
    ['2027-06-15T00:15:00+02:00', '20270614T221500Z', '20270614T221600Z']
  ]) {
    const event = calendar({ ...call, deadline });
    const google = new URL(event.google).searchParams;
    const outlook = new URL(event.outlook).searchParams;
    assert.equal(google.get('dates'), start + '/' + end);
    assert.equal(Date.parse(outlook.get('startdt')), Date.parse(deadline));
    assert.equal(Date.parse(outlook.get('enddt')), Date.parse(deadline) + 60000);
    assert.equal(google.get('details'), call.details);
    assert.equal(outlook.get('body'), call.details);
    assert.ok(event.ics.includes('DTSTART:' + start + '\r\nDTEND:' + end));
    assert.ok(event.ics.includes('UID:appel-test-2027@umrs1144.fr'));
  }
});

test('Le fichier .ics échappe le texte et limite chaque ligne à 75 octets UTF-8', () => {
  const { ics } = calendar({ ...call, deadline: '2027-02-16T16:00:00+01:00' });
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('DESCRIPTION:Dépôt \\; équipe\\, axe A\\\\B\\n' + 'Projets européens 🗓 '.repeat(8)));
  assert.ok(unfolded.includes('URL:' + call.source));
});
