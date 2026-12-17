// OGS matte slate, V16. Match the selected matte preview at 5% extra diffuse light.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const [file, microFile] = process.argv.slice(2);
const sites = [
 [811,1564,75, .082], [970,1570,74,.094], [1042,1720,74,.158],
 [731,1696,72,.06], [886,1708,72,.13], [795,1852,72,.13],[954,1857,73,.09]
];
// Retain the warm slate body, worn texture and soft reflection of the wood.
const base = [30,30,26], rim = .85;
const rough = 1.03, lightness = -3, diffuseGain = 1.05;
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
    // Limit the lighting slope near the edge while preserving the full outline.
    const rho=Math.sqrt(q), start=.61, distance=.245;
    const litRadius=rho<=start?rho:start+distance*Math.tanh((rho-start)/distance);
    const tilt=rho===0?1:litRadius/rho;
    const uq=litRadius*litRadius, uz=Math.sqrt(1-uq);
    const tu=u*tilt, tv=v*tilt;
    const diffuse=(.44+.56*uz)*(.98-.23*tu);
    const tint=face*(.2+.8*diffuse);
    const right=bell((tu-.57)/.4)*bell((tv-.53)/.39);
    const wood=clamp(.42+.52*tu-.24*tv)*uq*uq*(.57+.43*uz)*rim;
    // A diffuse window lights the upper-left face. Grain and ambient levels stay fixed.
    const lean=.115*Math.sin(id*2.1599)+.054*mineral/8;
    const lateral=.062*Math.sin(id*1.292);
    const U=u*Math.cos(lean)+v*Math.sin(lean);
    const V=v*Math.cos(lean)-u*Math.sin(lean);
    const lit=clamp(.5-.49*tu);
    const field=lit*lit*(3-2*lit);
    const drift=.86+.15*k+.12*Math.cos(2.78*id);
    const softRelief=.0025*rough*(pores+fleck*.45);
    const near = Math.sqrt(Math.max(.025,1-.665*q));
    const glancing=(U/near+.99+lateral+softRelief);
    const cross=(V/near-.095*k+softRelief*.42);
    const broadWindow = Math.pow(1+(glancing/.32)**2+(cross/.94)**2,-1.38);
    const haze = bell((U+.72)/.70)*bell(V/.95);
    const diffuseLight=3+30*field+16*haze+drift*9*broadWindow;
    const grain=(.33+.012*diffuseLight)*(.83+.17*z)*rough*(.35*hills+.6*fleck+.53*mineral+pores*1.28);
    const floor=clamp((uq-.12)/.85)*(.44+.56*tu)*bell((tv+.29)/.89)*bell((uq-.84)/.31);
    const returnLight=bell((tu-.29)/.44)*bell((tv-.67)/.31);
    const fill=(floor*.61+returnLight*.39)*rim*(.95+mineral*.012);
    const pos=(j*N+i)*4;
    const scatter=3.5*Math.max(0,tu+.35)*(.4+.6*uq);
    for(let ch=0;ch<3;ch++){
      const light=diffuseLight*diffuseGain*[.97,.985,1.02][ch];
      const bounce=wood*[17,9,5][ch]+right*rim*[4,4.1,4.4][ch]+fill*[19,15,13][ch];
      const l=(base[ch]+lightness)*tint+bounce+scatter+grain+light;
      pix[pos+ch]=Math.round(clamp(l,3,255));
    }
    pix[pos+3]=255;
  }
  return sharp(pix,{raw:{width:N,height:N,channels:4}});
}
async function main(start=0, stride=1) {
  if (!file || !microFile) throw Error('Usage: node render.cjs <slate-photo> <fine-grain-map>');
  await load();
  const out=path.join(__dirname,'black');
  fs.mkdirSync(out,{recursive:true});
  for(let seed=start;seed<150;seed+=stride){
    const name='black_'+String(seed+1).padStart(3,'0')+'.png';
    await render(seed).resize(512,512).png().toFile(path.join(out,name));
    if ((seed+1)%25===0) console.log('Rendered stone',seed+1);
  }
}
module.exports={main};
if(require.main===module)main().catch(e=>{ console.error(e); process.exitCode=1; });
