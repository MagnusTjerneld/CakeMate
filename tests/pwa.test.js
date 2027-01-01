const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const site = path.join(__dirname, '../site'), read = f => fs.readFileSync(path.join(site, f), 'utf8'), page = read('index.html');
const list = (text, name) => text.match(new RegExp(`${name} = \\[([^\\]]*)\\]`))[1].match(/'.*?'/g).map(s => s.slice(1, -1));

test('the game needs no other server', () => {
  for (const [, url] of page.matchAll(/(?:src|href)="(https?:[^"]*)"|url\((https?:[^)]*)\)/g)) assert.fail(`index.html loads ${url}`);
  assert.doesNotMatch(page.match(/importmap">(.*?)<\/script>/)[1], /https?:/);
});
test('the offline copy and the repair step hold every script the game loads', () => {
  const map = JSON.parse(page.match(/importmap">(.*?)<\/script>/)[1]).imports, needed = new Set(['./', 'chess.js']), queue = ['game.js'];
  for (const f of queue) {
    if (needed.has(f)) continue; needed.add(f);
    for (const [, from] of read(f).matchAll(/from\s*['"]([^'"]+)['"]/g)) queue.push(path.posix.normalize(from === 'three' ? map.three : from.startsWith('three/addons/') ? map['three/addons/'] + from.slice(13) : path.posix.join(path.posix.dirname(f), from)));
  }
  const saved = list(read('sw.js'), 'FILES'), repaired = list(page, 'FILES');
  for (const f of needed) { assert.ok(saved.includes(f), `${f} is missing from sw.js`); assert.ok(repaired.includes(f), `${f} is missing from the repair list in index.html`); }
  for (const f of saved) assert.ok(fs.existsSync(path.join(site, f)), `${f} does not exist, so the install would fail`);
});
test('the manifest icons exist in the sizes they claim', () => {
  for (const i of JSON.parse(read('manifest.webmanifest')).icons) { const b = fs.readFileSync(path.join(site, i.src)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes); }
});
