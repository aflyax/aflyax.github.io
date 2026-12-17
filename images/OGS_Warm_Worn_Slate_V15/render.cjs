// OGS Go stones, sample the grain and response to light separately.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const [file, microFile] = process.argv.slice(2);
const sites = [
 [811,1564,75, .082], [970,1570,74,.094], [1042,1720,74,.158],
 [731,1696,72,.06], [886,1708,72,.13], [795,1852,72,.13],[954,1857,73,.09]
];
// Warm slate body and board reflection, with the grain and polish of Worn slate.
const base = [30,30,26], rim = .85;
const sky = 22, broad = 58, core = 48, size = 1.11, elong = 1, rough = 1.03, ratio = .29;
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(v,h));
const soft=(v,t)=>t*Math.tanh(v/t);
const bell=x=>Math.exp(-x*x);
const raw={};
async function load(){
  // Measurements are taken only within the stone faces.
  for(const [key,f,sigma] of [['photo',file,[.55,2.4,7]],['fine',microFile,[.5,5,17]]]){
    const input=sharp(f).removeAlpha().greyscale();
    const {width,height}=await input.metadata();
    const [w,h]=key==='photo'?[1542,2048]:[1254,1254];
    if (width!==w || height!==h) throw Error('Unexpected dimensions for '+key+' reference');
    const tiles=await Promise.all(sigma.map(s=>input.clone().blur(s).raw().toBuffer()));
    raw[key]=tiles.map(buf=>(x,y)=>{
      const u=x|0,v=y|0,i=v*width+u,a=x-u,b=y-v;
      return ((1-a)*buf[i]+a*buf[i+1])*(1-b)+((1-a)*buf[i+width]+a*buf[i+width+1])*b;
    });
  }
}
function render(seed, N=1536) {
  const [cx,cy,r,roll]=sites[seed % sites.length];
  const [sample,small,large]=raw.photo;
  const [structure,matte,plain]=raw.fine;
  const pix=Buffer.alloc(N*N*4);
  const R=N*480/1024,C=(N-1)/2;
  const id=seed+329; // Keep the surface placements from the approved sample.
  const k= Math.sin(1.72*id+.38);
  const face=1+.067*k;
  const shift=.06;
  const angle=.835+.017*Math.sin(id*5);
  const c=Math.cos(angle),s=Math.sin(angle);
  const phi=id*2.399963;
  const tx=620+142*Math.cos(phi*.62),ty=632+141*Math.sin(phi*.62);
  const co=Math.cos(phi),si=Math.sin(phi);
  const ca=Math.cos(roll),sa=Math.sin(roll);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=(i-C)/R,y=(j-C)/R,q=x*x+y*y;
    if(q>=1)continue;
    const z=Math.sqrt(1-q),u=x*c+y*s,v=y*c-x*s;
    // A slight radial compression keeps all the samples inside the photographed faces.
    const sc=r*(.92-.154*q*q);
    const fx=cx+sc*(u*ca+v*sa),fy=cy+sc*(v*ca-u*sa);
    const original=sample(fx,fy),low=small(fx,fy),mean=large(fx,fy);
    const f=(1+.085*q)*335;
    const a=tx+(x*co+y*si)*f,b=ty+(y*co-x*si)*f;
    const fine=structure(a,b),med=matte(a,b),slow=plain(a,b);
    const pores=soft((fine-med)*46/(med+9),10);
    const mineral=soft((med-slow)*48/(slow+4),9);
    const hills=soft((low-mean)*60/(mean+28),6.3);
    const fleck=soft((original-low)*57/(low+17),10);
    // Slopes of a biconvex lens, with the axis aimed at the upper-left window.
    const slope=1/Math.sqrt(1-.858*q);
    const su=u*slope,sv=v*slope;
    const h=.675+.04*k+shift,relief=rough*(.0053*pores+.0031*fleck);
    const offset=(su+h+.008*k+relief), tang=(sv-.026*k+.6*relief);
    const spread=size*(1+.038*Math.cos(id*3.15)+.017*rough*hills);
    const major=spread*elong;
    const d2=(offset/spread)**2+(tang/major)**2;
    const diffuse=(.44+.56*z)*(.98-.23*u);
    const broadShape=1/(1+4.55*d2);
    const pin=1/(1+62*d2)**1.27;
    const softbox=bell((su+.83)/1.08)*bell(sv/1.32);
    const right=bell((u-.57)/.4)*bell((v-.53)/.39);
    const wood=clamp(.42+.52*u-.24*v)*q*q*(.57+.43*z)*rim;
    const facing=1-.31*q*q;
    const reflection=(sky*softbox+broad*broadShape+core*pin)*facing;
    const tint=face*(.2+.8*diffuse);
    // Use the broad shape of the actual slate's changing reflectance at low gain.
    const photo=clamp((low-31)/153,-.08,1.18);
    const response=photo*(sky+broad+.70*core)*.89;
    const grazing=(1-.20*q)*ratio*(.25+.75*bell((u+.6)/.59)*bell(v/.78));
    const gloss=reflection*(1-grazing)+response*grazing;
    const surface=rough*(hills*.46+fleck*.68+mineral*.91+pores*1.21);
    const detail=surface*(.47+.0119*gloss)*(.69+.31*z);
    const floor=clamp((q-.12)/.85)*(.44+.56*u)*bell((v+.29)/.89)*bell((q-.84)/.31);
    const returnLight=bell((u-.29)/.44)*bell((v-.67)/.31);
    const fill=(floor*.61+returnLight*.39)*rim*(.95+mineral*.012);
    const pos=(j*N+i)*4;
    for(let ch=0;ch<3;ch++){
      const window=gloss*[.97,.985,1.02][ch];
      const bounce=wood*[17,9,5][ch]+right*rim*[4,4.1,4.4][ch]+fill*[19,15,13][ch];
      const l=base[ch]*tint+window+bounce+detail;
      pix[pos+ch]=Math.round(clamp(l,4,254));
    }
    pix[pos+3]=255;
  }
  return sharp(pix,{raw:{width:N,height:N,channels:4}});
}
async function main() {
  if (!file || !microFile) throw Error('Usage: node render.cjs <slate-photo> <fine-grain-map>');
  await load();
  const out=path.join(__dirname,'black');
  fs.mkdirSync(out,{recursive:true});
  for(let seed=0;seed<150;seed++){
    const name='black_'+String(seed+1).padStart(3,'0')+'.png';
    await render(seed).resize(512,512).png().toFile(path.join(out,name));
    if ((seed+1)%25===0) console.log('Rendered',seed+1,'of 150');
  }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
