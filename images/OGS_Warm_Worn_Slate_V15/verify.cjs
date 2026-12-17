const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { createHash } = require('node:crypto');
const base = 'https://raw.githubusercontent.com/aflyax/aflyax.github.io/master/images/OGS_Warm_Worn_Slate_V15/black/';
const root = __dirname;
const ref = path.resolve(root, '../OGS_Vintage_Shell_V14/white/white_001.png');
const text = fs.readFileSync(path.join(root, 'OGS_black_URLs.txt'), 'utf8').trim();
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dir = path.join(root,'black');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort();

async function verify() {
  assert.equal(files.length,150);
  assert.equal(page.match(/<textarea[^>]*>([^<]*)<\/textarea>/)[1].trim(),text);
  assert.equal(text,files.map(f=>base+f).join('\n'));
  const mask=await sharp(ref).extractChannel(3).raw().toBuffer();
  const unique=new Set();
  for (const [index,filename] of files.entries()) {
    assert.equal(filename,'black_'+String(index+1).padStart(3,'0')+'.png');
    const im=sharp(path.join(dir, filename));
    const meta=await im.metadata();
    assert.deepEqual([meta.format,meta.width,meta.height,meta.channels],['png',512,512,4],filename);
    const alpha=await im.clone().extractChannel(3).raw().toBuffer();
    assert.ok(alpha.equals(mask),'Silhouette mismatch for '+filename);
    const rgb=await im.removeAlpha().raw().toBuffer();
    unique.add(createHash('sha256').update(rgb).digest('hex'));
    const q=[0,0,0,0];
    for(let y=70;y<442;y++)for(let x=70;x<442;x++){
      const i=y*512+x;
      if(mask[i]===255)q[Number(x>=256)+2*Number(y>=256)] += rgb[3*i+1];
    }
    assert.ok(q[0]>Math.max(...q.slice(1)), 'Light direction differs for '+filename);
  }
  assert.equal(unique.size,files.length);
  console.log('All 150 stones are distinct RGBA PNGs matching V14 geometry and upper-left lighting. Both lists match the files.');
}
verify().catch(e=>{ console.error(e); process.exitCode=1; });
