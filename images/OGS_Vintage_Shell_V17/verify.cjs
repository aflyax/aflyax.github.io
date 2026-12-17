const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');

const previous = path.resolve(__dirname, '../OGS_Vintage_Shell_V14');
const files = fs.readdirSync(path.join(__dirname, 'white')).filter(f => f.endsWith('.png')).sort();
async function verify() {
  assert.equal(files.length, 180);
  const hashes = new Set();
  const alpha = img => img.clone().extractChannel('alpha').raw().toBuffer();
  for (const [i, file] of files.entries()) {
    assert.equal(file, 'white_' + String(i+1).padStart(3, '0') + '.png');
    const a = sharp(path.join(previous, 'white', file));
    const b = sharp(path.join(__dirname, 'white', file));
    const meta = await b.metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.channels], ['png', 512, 512, 4], file);
    assert.ok((await alpha(a)).equals(await alpha(b)), 'Transparency differs for ' + file);
    const pixels = await b.removeAlpha().raw().toBuffer();
    const hash = crypto.createHash('sha256').update(pixels).digest('hex');
    assert.ok(!hashes.has(hash), 'Duplicate pattern in ' + file);
    hashes.add(hash);
  }
  console.log('180 distinct 512 × 512 RGBA PNGs. Every alpha mask matches V14.');
  if (process.argv.includes('--preview')) return;
  const base = 'https://raw.githubusercontent.com/aflyax/aflyax.github.io/master/images/OGS_Vintage_Shell_V17/white/';
  const urls = fs.readFileSync(path.join(__dirname, 'OGS_white_URLs.txt'), 'utf8').trim().split(/\r?\n/);
  const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.deepEqual(urls, files.map(f => base + f));
  assert.equal(page.match(/<textarea[^>]*>([^<]*)<\/textarea>/)[1].trim(), urls.join('\n'));
  console.log('180 matching V17 URLs in both the plain-text list and the copy page.');
}
verify().catch(e => { console.error(e); process.exitCode = 1; });
