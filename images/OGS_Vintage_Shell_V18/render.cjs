// Worn honey V18. The two finish controls correspond to the 40/50 preview.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const out = path.join(__dirname, 'white');
const patinaDepth = 40 / 100;
const highlightStrength = 50 / 100;
const ivory = [255 - 32 * patinaDepth, 225 - 47 * patinaDepth, 174 - 69 * patinaDepth];
const honey = [208 - 24 * patinaDepth, 132 - 20 * patinaDepth, 41 - 6 * patinaDepth];
const N = 1536, C = (N - 1) / 2, R = N * 480 / 1024;
const trial = {166:[-.962, 1],61:[-.175,-1],136:[.335,1]};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const unit = v => v.map(x => x / Math.hypot(...v));
const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const srgb = v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));

const smooth = x => x*x*(3-2*x);
function wearField(seed) {
  const samples = new Float32Array(32*32);
  for (let i=0; i<samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 4294967296 - .5;
  }
  return (x,y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = iy*32+ix;
    const u = smooth(x-ix), v = smooth(y-iy);
    return (samples[a]*(1-u)+samples[a+1]*u)*(1-v)
         + (samples[a+32]*(1-u)+samples[a+33]*u)*v;
  };
}


// Model fine striations and uneven wear independently of the light direction.
const fall=(x)=>Math.exp(-x*x);
function speck(x,y,k){
  let q=Math.imul(x,42712337)^Math.imul(y,1606793)^Math.imul(k,123583);
  q=Math.imul(q^(q>>>16),0x7feb352d);
  q=Math.imul(q^(q>>>15),0x846ca68b);
  return ((q^(q>>>16))>>>0)/4294967296-.5;
}
function field(x,y,k) {
  const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
  return (1-v)*((1-u)*speck(i,j,k)+u*speck(i+1,j,k))+v*((1-u)*speck(i,j+1,k)+u*speck(i+1,j+1,k));
}
function grow(seed) {
  // Keep all three preview samples exact. Space the other grain directions
  // around the face to avoid clusters of identically aligned patterns.
  let state = (seed * 7853 + 9886) >>> 0;
  function rand() {state = Math.imul(state,1664525) + 1013904223 >>> 0; return state / 4294967296;}
  const angle = trial[seed]?.[0] ?? seed * 2.399963229728653;
  const m = Math.cos(angle), n = Math.sin(angle);
  const side = trial[seed]?.[1] ?? (rand() > .5 ? -1 : 1);
  const curve = .017 + rand() * .103;
  const angleSpread=(rand()-.5)*.10,shift=(rand()-.5)*.32;
  const focal = .19 + .24 * rand();
  rand(); // Keep the preview's shared random sequence.
  const bias=(rand()-.5)*.13;
  const wear=wearField(seed*773);
  const end=rand()<.5?-1:1;
  // Stochastic spacing and local deposition for each group of growth marks.
  const layers=[];
  const put=(p,r,a,tail,offset)=>layers.push([p,1/r,a,1/tail,offset]);
  let loc=-1.35;
  while(loc<1.55){
    const power=.30+rand()*.94;
    const spacing=.176*(.37+1.4*rand());
    const w=(.008+.022*rand())*1.14;
    const center=rand()*1.78-.89, length=.48+rand()*1.49;
    put(loc,w,power*.39,length,center);
    put(loc+spacing*.25,spacing*(.2+rand()*.32),power*.29,length,center);
    if(rand()<.68)put(loc+w*(1.25+rand()*3),w*.49,power*.28,length,center);
    if(rand()<.54)put(loc-w*.96,.008,-.081,length,center);
    loc+=spacing;
  }
  // Distribute deposits unevenly across the face, leaving translucent areas between them.
  put(focal,.109,.38,.81,-.56*end);put(focal-.095,.028,.33,1.16,-.23*end);
  put(.74+bias,.18,.29,1,end*.38);put(-.43+bias,.09,.13,1.3,.55*end);
  put(-.48+bias,.021,.23,1.2,end*.27);
  // Along a curved lamella, sample the taper well below a pixel at playing sizes.
  const cols=317, rows=5120, strip=new Float32Array(cols*rows);
  for(let c=0;c<cols;c++){
    const u=(c/(cols-1)-.5)*2.08;
    for(const [p,f,amp,len,off] of layers){
      const g=amp*(.14+.86*fall((u-off)*len)),s=(p+2)*1024;
      for(let r=Math.max(0,Math.floor(s-2950/f));r<=Math.min(rows-1,s+2950/f);r++)
        strip[c*rows+r]+=g*fall((r-s)*f/1024);
    }
  }
  return (x,y)=>{
    const r=x*x+y*y;
    const u=x*m+y*n,v=side*(y*m-x*n);
    const t=u-shift;
    let h=v+curve*t*t*(1+.15*v)+angleSpread*t*v;
    h+=.016*field(2*u,h*4,seed)+.006*field(u*5,h*7,seed+1)+.004*field(10*u,h*8,seed+2)
       +.0026*field(u*24,h*20,seed+3)+.0015*field(u*79,h*42,seed+4);
    const a=(u/2.08+.5)*(cols-1),c=Math.floor(a),f=a-c;
    const z=clamp((h+2)*1024,0,rows-2),p=Math.floor(z),v1=z-p;
    const j=rows*c+p,k=j+rows;
    const group=(strip[j]*(1-v1)+strip[j+1]*v1)*(1-f)+(strip[k]*(1-v1)+strip[k+1]*v1)*f;
    const fine=field(u*4,13*h,seed+5)+.63*field(u*8,9*h,seed+6);
    const veins=field(u*5,h*41,seed+7);
    const grain=.55*field(u*34,h*93,seed+10)+.7*field(123*u,h*231,seed+11)+.45*field(225*u,264*h,seed+12);
    const cloud=wear(26+u*2.1,23+v*2.6)+.43*wear(4+u*3.6,5+v*4.7);
    const fade=.91+.39*v+.26*end*u;
    const stain=.19*clamp(.26+.85*v+.48*u*end)+.125*r*r;
    const lines=.080*field(3*u,83*h,seed+13)+.065*field(7*u,160*h,seed+14)+.024*field(19*u,334*h,seed+15);
    const density=.031+bias*.24+stain+.125*cloud+.082*grain+(group+.144*fine+.12*veins+lines)*fade*(1.12+.64*cloud+.27*grain);
    const amber=density>.64?.64+.31*(1-Math.exp(-3.4*(density-.64))):Math.max(0,density);
    const pearl=2.7*cloud+2.7*veins+2.2*fine+1.5*wear(17+11*x,17+11*y)+grain*5.5;
    return [amber,pearl];
  };
}
function lightFields(px,py){
  const r=px*px+py*py;
  const n=unit([px*4/11,py*4/11,Math.sqrt(Math.max(0,1-r))]);
  const dot=l=>Math.max(0,n[0]*l[0]+n[1]*l[1]+n[2]*l[2]);
  const nl=dot(light),nh=dot(half);
  return [.25+.30*n[2]+.45*nl,.20*nh**70+.016*nh**12];
}
const light=unit([-.50,-.65,1.10]);
const half=unit([light[0],light[1],light[2]+1]);

const diffuse=new Float32Array(N*N), specular=new Float32Array(N*N);
function lens(){
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=(x-C)/R,v=(y-C)/R;
    if(u*u+v*v>=1)continue;
    const [d,h]=lightFields(u,v);
    diffuse[y*N+x]=d; specular[y*N+x]=h;
  }
}
async function render(seed) {
  const point=grow(seed);
  const buf=Buffer.alloc(N*N*4);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const p=y*N+x;
    if(!diffuse[p])continue;
    const [stain,pearl]=point((x-C)/R,(y-C)/R);
    const a=stain<.75 ? stain : .75+.25*(1-Math.exp(-4*(stain-.75)));
    for(let k=0;k<3;k++){
      const color=Math.min(255,ivory[k]+(honey[k]-ivory[k])*a+pearl);
      buf[p*4+k]=srgb(linear(color)*diffuse[p]+specular[p]*highlightStrength);
    }
    buf[p*4+3]=255;
  }
  const name='white_'+String(seed).padStart(3,'0')+'.png';
  await sharp(buf,{raw:{width:N,height:N,channels:4}}).resize(512,512).png().toFile(path.join(out,name));
}
async function main(seeds) {
  fs.mkdirSync(out,{recursive:true});
  lens();
  for(const seed of seeds) await render(seed);
}
module.exports={main};
if(require.main===module)main(Array.from({length:180},(_,i)=>i+1)).catch(e=>{console.error(e);process.exitCode=1;});
