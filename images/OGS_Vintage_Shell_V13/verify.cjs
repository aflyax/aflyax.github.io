const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = __dirname;
const previous = path.resolve(root, '../OGS_Vintage_Shell_V12');
const base = 'https://raw.githubusercontent.com/aflyax/aflyax.github.io/master/images/OGS_Vintage_Shell_V13/white/';
const urls = fs.readFileSync(path.join(root, 'OGS_white_URLs.txt'), 'utf8').trim().split(/\r?\n/);
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = fs.readdirSync(path.join(root,'white')).filter(f => f.endsWith('.png')).sort();

async function verify() {
  assert.equal(files.length, 180);
  assert.equal(urls.length, 180);
  assert.equal(page.match(/<textarea[^>]*>([^<]*)<\/textarea>/)[1].trim(), urls.join('\n'));
  for (const [i, file] of files.entries()) {
    assert.equal(file, 'white_' + String(i + 1).padStart(3, '0') + '.png');
    assert.equal(urls[i], base + file);
    const a = sharp(path.join(previous, 'white', file));
    const b = sharp(path.join(root,'white', file));
    const meta = await b.metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.channels], ['png', 512, 512, 4], file);
    const alpha = img => img.clone().extractChannel('alpha').raw().toBuffer();
    assert.ok((await alpha(a)).equals(await alpha(b)), 'Transparency differs for ' + file);
    assert.ok(!(await a.raw().toBuffer()).equals(await b.raw().toBuffer()), 'Unchanged V12 file: ' + file);
  }
  console.log('All 180 renders have V12 transparency, new RGB data and matching V13 links in the text list and copy page.');
}
verify().catch(e => { console.error(e); process.exitCode = 1; });
