const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sharp=require('sharp');
const out=__dirname,hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const specs=JSON.parse(fs.readFileSync(path.join(out,'variants.json')));
 const urls=fs.readFileSync(path.join(out,'OGS_white_URLs.txt'),'utf8').trim().split(/\r?\n/);
 assert.equal(specs.length,180);assert.equal(urls.length,180);assert.equal(new Set(urls).size,180);
 const alphas=new Set(),pixels=new Set(),counts={},checks=[];
 for(let n=0;n<180;n++){
  const s=specs[n],file=path.join(out,'white',s.file);
  assert.equal(s.file,`white_${String(n+1).padStart(3,'0')}.png`);
  assert.equal(urls[n],`https://raw.githubusercontent.com/aflyax/aflyax.github.io/master/images/OGS_Vintage_Shell_V11/white/${s.file}`);
  const {data,info}=await sharp(file).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,512);assert.equal(info.height,512);assert.equal(info.channels,4);
  const a=Buffer.alloc(512*512);let minX=512,maxX=0,minY=512,maxY=0;
  for(let p=0;p<a.length;p++){a[p]=data[p*4+3];if(a[p]>=128){const x=p%512,y=Math.floor(p/512);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
  assert.deepEqual([minX,minY,maxX,maxY],[16,16,495,495]);
  for(const p of [0,511,511*512,512*512-1])assert.equal(a[p],0);
  const alphaSha256=hash(a),pixelSha256=hash(data);alphas.add(alphaSha256);pixels.add(pixelSha256);counts[s.material]=(counts[s.material]||0)+1;
  const phone=await sharp(file).resize(20,20).removeAlpha().raw().toBuffer();
  const lum=[];for(let y=0;y<20;y++)for(let x=0;x<20;x++){if(Math.hypot(x-9.5,y-9.5)>7.5)continue;const i=(y*20+x)*3;lum.push(.2126*phone[i]+.7152*phone[i+1]+.0722*phone[i+2]);}lum.sort((a,b)=>a-b);
  const phoneContrast=lum[Math.floor(lum.length*.9)]-lum[Math.floor(lum.length*.1)];
  checks.push({file:s.file,material:s.material,pixelSha256,phoneContrast:Math.round(phoneContrast*100)/100});
 }
 assert.equal(alphas.size,1,'All alpha masks must match');assert.equal(pixels.size,180,'Every rendered stone must be distinct');
 assert.equal(Object.keys(counts).length,18);for(const count of Object.values(counts))assert.equal(count,10);
 const report={count:180,width:512,height:512,visibleDiameter:480,padding:16,sourceMaterials:18,variantsPerMaterial:10,uniquePixelHashes:pixels.size,alphaSha256:[...alphas][0],identicalAlphaMasks:true,urlListValid:true,minimumPhoneContrast:Math.min(...checks.map(x=>x.phoneContrast)),checks};
 fs.writeFileSync(path.join(out,'QA.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({...report,checks:undefined}));
}
main().catch(e=>{console.error(e);process.exit(1)});
