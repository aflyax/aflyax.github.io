const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const v11 = path.resolve(__dirname, '../OGS_Vintage_Shell_V11');
const specs = JSON.parse(fs.readFileSync(path.join(v11, 'variants.json')));
const out = path.join(__dirname, 'white');
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const unit = v => v.map(x => x / Math.hypot(...v));
const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const srgb = v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));

// Resolve the shell layers and fine grain separately, so the finest lines
// stay visible where the amber pigment builds up.
async function material(id) {
  const file = path.join(v11, 'materials', 'material_' + id + '.png');
  const source = sharp(file).removeAlpha();
  const {data, info} = await source.clone().raw().toBuffer({resolveWithObject:true});
  const fine = await source.clone().blur(3.5).raw().toBuffer();
  const ground = await source.clone().blur(27).raw().toBuffer();
  const tex = new Float32Array(info.width * info.height);
  for (let p = 0; p < tex.length; p++) {
    const i = p * 3 + 1;
    // Green in the original texture resolves individual lamellae where
    // the blue channel bottoms out. Preserve fine, lighter lines too.
    const pigment = clamp((208 - fine[i]) / 151);
    const line = Math.tanh((ground[i] - fine[i]) / 44);
    const grain = Math.tanh((fine[i] - data[i]) / 23);
    tex[p] = .64 * pigment ** 1.45 + (line > 0 ? .32 : .135) * line + .15 * grain;
  }
  return {tex, width:info.width, height:info.height};
}

// Keep the stain patchy within a growth layer. The seed is tied to the
// stone number so each placement has a reproducible wear pattern.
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

// The V11 projection, surface normals, directional light and supersampling.
const N = 1536, R = N * 480 / 512 / 2, C = (N - 1) / 2;
const light = unit([-.50, -.65, 1.10]);
const half = unit([light[0], light[1], light[2] + 1]);
const diffuse = new Float32Array(N*N), specular = new Float32Array(N*N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y*N+x, nx = (x-C)/R, ny = (y-C)/R, r2 = nx*nx+ny*ny;
  if (r2 >= 1) continue;
  const nz = Math.sqrt(1-r2), n = unit([nx*4/11, ny*4/11, nz]);
  const nl = Math.max(0, n[0]*light[0]+n[1]*light[1]+n[2]*light[2]);
  const nh = Math.max(0, n[0]*half[0]+n[1]*half[1]+n[2]*half[2]);
  diffuse[i] = .25+.30*n[2]+.45*nl;
  specular[i] = .20*Math.pow(nh,70)+.016*Math.pow(nh,12);
}

async function render(spec, {tex, width, height}) {
  const seed = Number(spec.file.slice(6,9));
  const noise = wearField(seed * 773);
  const phi = seed * 2.399963;
  const dx = Math.cos(phi), dy = Math.sin(phi);
  // Burnished honey, option 10. The base tint varies with handling.
  const ivory = [254,226,181], amber = [211,133,49], tint = [4,17,23];
  const gain = 0.97, edge = 0.31, mottling = 0.24, highlights = 0.26;
  const absorption = ivory.map((v,c) => v - amber[c]);
  const raw = Buffer.alloc(N*N*4);
  const co = Math.cos(spec.angle), si = Math.sin(spec.angle);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = y*N+x, i = p*4;
    if (!diffuse[p]) continue;
    const px = (x-C)/R, py = (y-C)/R;
    const u = clamp((px*co-py*si)*spec.spanX/2+.5+spec.offsetX)*(width-1);
    const v = clamp((px*si+py*co)*spec.spanY/2+.5+spec.offsetY)*(height-1);
    const ix = Math.min(width-2,Math.floor(u)), iy = Math.min(height-2,Math.floor(v));
    const fx = u-ix, fy = v-iy;
    const a = iy*width+ix, b = a+width;
    const pattern = (tex[a]*(1-fx)+tex[a+1]*fx)*(1-fy)
                  + (tex[b]*(1-fx)+tex[b+1]*fx)*fy;
    const weather = noise(4+px*1.8, 4+py*1.8)
                  + .44 * noise(10+px*5, 10+py*5)
                  + .17 * noise(16+px*15, 16+py*15);
    // Handling wears the center. A little extra warmth remains near
    // one side of the rim, without drawing a ring around the stone.
    const radius2 = px*px+py*py;
    const rim = radius2 * radius2 * (.5+.5*(px*dx+py*dy));
    const wear = noise(29,29);
    const density = .065 + .045*wear + mottling*weather + edge*(.5*rim+.5*radius2*radius2);
    const detail = pattern > 0 ? pattern + highlights * pattern*(1-pattern) : pattern;
    const depth = density + detail * gain * (1 + .77*weather + .13*rim + .24*wear);
    // Roll off the densest deposits gradually to retain the fine striations.
    const stain = depth > .72 ? 1 - .28 * Math.exp((.72-depth)/.28) : Math.max(0,depth);
    const pearl = 3.5 * (noise(8+px*7,8+py*7) + weather);
    const warmth = clamp(.4 + .72*weather + .7*rim + .05*wear);
    for (let c=0; c<3; c++) {
      const pigment = ivory[c] + pearl - absorption[c]*stain - tint[c]*warmth;
      raw[i+c] = srgb(linear(Math.min(255,pigment))*diffuse[p]+specular[p]);
    }
    raw[i+3] = 255;
  }
  await sharp(raw, {raw:{width:N,height:N,channels:4}}).resize(512,512).png().toFile(path.join(out,spec.file));
}

async function main() {
  fs.mkdirSync(out, {recursive:true});
  for (const id of new Set(specs.map(s => s.material))) {
    const shell = await material(id);
    for (const spec of specs.filter(s => s.material === id)) await render(spec, shell);
  }
  console.log('Rendered', specs.length, 'shell stones');
}
main().catch(e => {console.error(e); process.exitCode = 1;});
