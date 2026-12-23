const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {fold, search} = require('../../assets/js/explorer.js');
const catalogue = require('../../assets/data/recherche.json');
const guide = require('../../assets/data/pistes.json');

test('Accents, ligatures, sigles et filtres combinés', () => {
  assert.equal(fold('Épreuve d’Œuvre'), 'epreuve d oeuvre');
  const g = {sujets: [{id: 'mot', termes: ['avc', 'stroke'], titre: 'AVC', titre_en: 'Stroke'}]};
  const e = {u: 'equipe-1.html', t: 'Équipe 1', eq: ['1'], k: 'equipes', h: [], x: '', s: [], direct: ['mot']};
  const mot = {...e, lang: 'en', u: 'team-1.html'};
  const groupe = [{...e, lang: 'fr'}, mot];
  assert.equal(search(groupe, g, false, 'A.V.C.', 'equipes', '1')[0].url, 'equipe-1.html');
  assert.equal(search(groupe, g, true, 'AVC', '', '1')[0].url, 'team-1.html');
  assert.equal(search(groupe, g, false, 'stroke', 'membres', '').length, 0);
  assert.equal(search(groupe, g, false, 'AVC', '', '2').length, 0);
  assert.equal(search(groupe, g, true, '', 'equipes', '1').length, 1);
  assert.equal(search(groupe, g, false, '', '', '').length, 0);
  assert.equal(search(groupe, g, true, 'zzqz', '', '').length, 0);
});

test('Classement et navigation identiques dans le navigateur et en HTML sur OVH', () => {
  const php = '$_SERVER["REQUEST_URI"]=$argv[1];parse_str($argv[2],$_GET);require "services/recherche.php";';
  const ok = guide.filtres === 'oui';
  for (const [en, q, dans = '', equipe = '', page = 1] of [
    [false, 'lithium'], [true, 'stroke'], [false, 'A.V.C.'], [true, 'hearing'],
    [false, 'memoire'], [true, 'memory disorders'], [false, 'Alzheimer'], [true, 'Alzheimer’s disease'],
    [false, 'barrière hémato-encéphalique'], [true, 'blood brain barrier'], [false, 'Déclèves', 'membres'],
    [false, 'actigraphie', 'membres'], [true, 'addiction', ok ? 'publications' : '', ok ? '2' : '', 2],
    [true, 'BBB', 'pages'], [false, '', 'membres'], [false, '<img src=x>zzqz'],
  ]) {
    const params = new URLSearchParams({q, dans, equipe, page, mode: 'html'});
    const html = execFileSync('php', ['-r', php, en ? '/search.html' : '/recherche.html', params.toString()],
      {cwd: path.resolve(__dirname, '../..'), encoding: 'utf8'});
    assert.ok(!html.includes('<img src=x>'));
    const hits = search(catalogue, guide, en, q, dans, equipe);
    const size = Number(guide.taille), start = Math.max(0, Math.min(page, Math.ceil(hits.length / size)) - 1) * size;
    const block = html.match(/<ol class="search-results" start="\d+">([\s\S]*?)<\/ol>/)[1];
    const urls = Array.from(block.matchAll(/<li><a href="([^"]+)"/g), m => m[1].replace(/&amp;/g, '&'));
    assert.deepEqual(urls, hits.slice(start, start + size).map(hit => hit.url), q);
    assert.equal((block.match(/class="search-proof"/g) || []).length, urls.length);
    assert.ok(html.includes('class="tool-count">' + hits.length + ' '));
  }
});
