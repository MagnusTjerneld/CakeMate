const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const site = path.join(__dirname, '../site'), read = f => fs.readFileSync(path.join(site, f), 'utf8');

test('the offline copy holds every script the game loads', () => {
  const sw = read('sw.js'), has = f => assert.ok(sw.includes(f), `${f} is missing from sw.js`);
  const map = JSON.parse(read('index.html').match(/importmap">(.*?)<\/script>/)[1]).imports;
  const base = sw.match(/const THREE = '(.*?)'/)[1];
  has(map.three.slice(base.length)); assert.ok(map.three.startsWith(base) && map['three/addons/'].startsWith(base), 'sw.js and index.html use different versions of Three.js');
  for (const f of ['game.js', 'models.js', 'audio.js']) {
    has(`'${f}'`);
    for (const [, from] of read(f).matchAll(/from '(.*?)'/g)) if (from.startsWith('./')) has(`'${from.slice(2)}'`); else if (from !== 'three') has(from.replace('three/addons/', 'examples/jsm/'));
  }
  for (const f of sw.match(/const OWN = \[(.*?)\]/)[1].match(/'(.*?)'/g)) assert.ok(fs.existsSync(path.join(site, f.slice(1, -1))), `${f} does not exist, so the install would fail`);
});
test('the manifest icons exist in the sizes they claim', () => {
  for (const i of JSON.parse(read('manifest.webmanifest')).icons) { const b = fs.readFileSync(path.join(site, i.src)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes); }
});
