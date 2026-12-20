const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = process.cwd();
const libDir = path.join(root, 'www', 'lib');
const threeDir = path.join(root, 'node_modules', 'three', 'build');
fs.mkdirSync(libDir, { recursive: true });

if (fs.existsSync(threeDir)) {
  for (const f of fs.readdirSync(threeDir)) {
    if (/^three\.(module|core)\.min\.js$/.test(f)) {
      fs.copyFileSync(path.join(threeDir, f), path.join(libDir, f));
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(t, d) {
  const b = Buffer.alloc(4); b.writeUInt32BE(d.length, 0);
  const tb = Buffer.from(t, 'ascii');
  const cb = Buffer.alloc(4); cb.writeUInt32BE(crc32(Buffer.concat([tb, d])), 0);
  return Buffer.concat([b, tb, d, cb]);
}

function makeFallbackIcon(outPath) {
  const sz = 512, raw = Buffer.alloc(sz * (sz * 4 + 1)), c = sz / 2;
  for (let y = 0; y < sz; y++) {
    const rs = y * (sz * 4 + 1); raw[rs] = 0;
    for (let x = 0; x < sz; x++) {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), idx = rs + 1 + x * 4;
      let r = 248, g = 250, b = 255;
      const inRing = (Math.abs(d - 165) < 16) || (Math.abs(d - 110) < 14) || (Math.abs(d - 58) < 12);
      const onAxis = (Math.abs(dx) < 8 && Math.abs(dy) > 40 && Math.abs(dy) < 200) || (Math.abs(dy) < 8 && Math.abs(dx) > 40 && Math.abs(dx) < 200);
      const onArrow = Math.abs(dx + dy) < 14 && dx > -120 && dx < 175 && dy < 120 && dy > -175;
      if (d < 26) { r = 244; g = 63; b = 94; }
      else if (inRing || onAxis || onArrow) {
        const t = (x + (sz - y)) / (sz * 2);
        r = Math.round(14 + t * 12); g = Math.round(90 + t * 127); b = Math.round(215 + t * 40);
      }
      raw[idx] = r; raw[idx + 1] = g; raw[idx + 2] = b; raw[idx + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(sz, 0); ihdr.writeUInt32BE(sz, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(outPath, png);
}

const hasPng = fs.existsSync(path.join(root, 'resources', 'icon.png'));
const hasJpg = fs.existsSync(path.join(root, 'resources', 'icon.jpg'));
if (!hasPng && !hasJpg) makeFallbackIcon(path.join(root, 'resources', 'icon.png'));
