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

// Each row is the source green value followed by the new sRGB shell color.
// On the original ochre maps, green follows the fine bands even where blue is clipped.
const ramp = [
  [0, 185, 100, 26],
  [50, 210, 130, 36],
  [80, 222, 146, 47],
  [110, 232, 162, 66],
  [140, 239, 179, 93],
  [170, 245, 193, 125],
  [205, 248, 206, 158],
  [255, 255, 255, 255]
];

function rampAt(g) {
  const i = Math.max(1, ramp.findIndex(row => row[0] >= g));
  const a = ramp[i - 1], b = ramp[i];
  const t = (g - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((c, k) => c + (b[k + 1] - c) * t);
}
const palette = Array.from({length: 256}, (_, i) => rampAt(i));
const smooth = t => (t = clamp(t)) * t * (3 - 2 * t);

// Shade the source pigment, never the finished pixel. The same light then
// falls on both the amber lines and the untouched ivory portions of the shell.
async function material(id) {
  const file = path.join(v11, 'materials', 'material_' + id + '.png');
  const source = sharp(file).removeAlpha();
  const {data, info} = await source.clone().raw().toBuffer({resolveWithObject:true});
  // Separate the local ground color from the striations. Map only the ground
  // and reapply the fine variations so a caramel band keeps its inner lines.
  const base = await source.blur(4).raw().toBuffer();
  const tex = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 3) {
    const r = base[i], g = base[i+1], b = base[i+2];
    const weight = smooth((207 - data[i+1]) / 53) * smooth((166 - data[i+2]) / 75);
    const target = palette[g];
    const warmth = clamp((r - g - 73) * .23, -7, 6);
    const tint = clamp((b - Math.max(9, g - 101)) * .36, -6, 12);
    // Limit the residual across sharp boundaries to avoid dark halos.
    const detail = (c, delta) => 12 * Math.tanh((data[i+c] - base[i+c]) / 24) + .5 * delta;
    const pigment = (c, color) => {
      const value = color + detail(c, data[i+c] - base[i+c]);
      return linear(clamp(data[i+c] + (value - data[i+c]) * weight, 0, 255));
    };
    tex[i]   = pigment(0, target[0] + warmth);
    tex[i+1] = pigment(1, target[1]);
    tex[i+2] = pigment(2, target[2] + tint);
  }
  return {tex, width:info.width, height:info.height};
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
    const a = (iy*width+ix)*3, b = a+width*3;
    for (let c = 0; c < 3; c++) {
      const color = (tex[a+c]*(1-fx)+tex[a+3+c]*fx)*(1-fy)
                  + (tex[b+c]*(1-fx)+tex[b+3+c]*fx)*fy;
      raw[i+c] = srgb(color*diffuse[p]+specular[p]);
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
