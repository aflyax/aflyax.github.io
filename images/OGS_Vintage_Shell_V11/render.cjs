const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),sharp=require('sharp');
const out=__dirname;
const specs=JSON.parse(fs.readFileSync(path.join(out,'variants.json')));
const textures=new Map();
const N=1536,R=N*480/512/2,C=(N-1)/2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
const light=unit([-0.50,-0.65,1.10]);
const half=unit([light[0],light[1],light[2]+1]);
const linear=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};
const srgb=v=>Math.round(255*clamp(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055));
const decode=Array.from({length:256},(_,i)=>linear(i));
// One orthographic oblate lens, radius 11 mm and half-thickness 4 mm.
// Every material uses precisely the same surface normals, light and silhouette.
const alpha=Buffer.alloc(N*N),diffuse=new Float32Array(N*N),specular=new Float32Array(N*N);
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const i=y*N+x,nx=(x-C)/R,ny=(y-C)/R,r2=nx*nx+ny*ny;
 if(r2>=1)continue;
 alpha[i]=255;
 const nz=Math.sqrt(1-r2),n=unit([nx*4/11,ny*4/11,nz]);
 const nl=Math.max(0,n[0]*light[0]+n[1]*light[1]+n[2]*light[2]);
 const nh=Math.max(0,n[0]*half[0]+n[1]*half[1]+n[2]*half[2]);
 diffuse[i]=.25+.30*n[2]+.45*nl;
 specular[i]=.20*Math.pow(nh,70)+.016*Math.pow(nh,12);
}
async function render(spec){
 const tex=textures.get(spec.material),raw=Buffer.alloc(N*N*4),co=Math.cos(spec.angle),si=Math.sin(spec.angle);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const p=y*N+x,i=p*4;if(!alpha[p])continue;
  const px=(x-C)/R,py=(y-C)/R;
  const u=clamp((px*co-py*si)*spec.spanX/2+.5+spec.offsetX)*(tex.info.width-1);
  const v=clamp((px*si+py*co)*spec.spanY/2+.5+spec.offsetY)*(tex.info.height-1);
  const ix=Math.min(tex.info.width-2,Math.floor(u)),iy=Math.min(tex.info.height-2,Math.floor(v)),fx=u-ix,fy=v-iy;
  const a=(iy*tex.info.width+ix)*3,b=a+tex.info.width*3;
  for(let c=0;c<3;c++){
   const color=(decode[tex.data[a+c]]*(1-fx)+decode[tex.data[a+3+c]]*fx)*(1-fy)+(decode[tex.data[b+c]]*(1-fx)+decode[tex.data[b+3+c]]*fx)*fy;
   raw[i+c]=srgb(color*diffuse[p]+specular[p]);
  }
  raw[i+3]=alpha[p];
 }
 await sharp(raw,{raw:{width:N,height:N,channels:4}}).resize(512,512).png().toFile(path.join(out,'white',spec.file));
}
async function main(){
 fs.mkdirSync(path.join(out,'white'),{recursive:true});
 for(const id of new Set(specs.map(s=>s.material)))textures.set(id,await sharp(path.join(out,'materials','material_'+id+'.png')).removeAlpha().raw().toBuffer({resolveWithObject:true}));
 for(let i=0;i<specs.length;i++){await render(specs[i]);if((i+1)%30===0)console.log('Rendered '+(i+1)+' / '+specs.length);}
}
main().catch(e=>{console.error(e);process.exit(1)});
