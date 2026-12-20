const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const rootDir = process.cwd();
const libDir = path.join(rootDir, 'www', 'lib');
const threeBuildDir = path.join(rootDir, 'node_modules', 'three', 'build');

fs.mkdirSync(libDir, { recursive: true });

if (fs.existsSync(threeBuildDir)) {
  const candidates = fs.readdirSync(threeBuildDir).filter((name) => /^three\.(module|core)\.min\.js$/.test(name));
  for (const file of candidates) {
    fs.copyFileSync(path.join(threeBuildDir, file), path.join(libDir, file));
  }
  console.log('Copied Three.js engine files:', candidates.join(', '));
} else {
  console.warn('Warning: node_modules/three/build not found');
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateDefaultIcon(outPath) {
  const size = 512;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = rowStart + 1 + x * 4;

      let r = 7;
      let g = 11;
      let b = 22;
      const a = 255;

      const glow = Math.max(0, 1 - dist / 240);
      r += Math.round(glow * 18);
      g += Math.round(glow * 24);
      b += Math.round(glow * 48);

      if (Math.abs(dist - 164) < 10) {
        r = 124; g = 58; b = 237;
      }
      if (Math.abs(dist - 110) < 8) {
        r = 0; g = 229; b = 255;
      }
      if (dist < 22) {
        r = 0; g = 229; b = 255;
      }
      if ((Math.abs(dx) < 7 && Math.abs(dy) > 46 && Math.abs(dy) < 192) ||
          (Math.abs(dy) < 7 && Math.abs(dx) > 46 && Math.abs(dx) < 192)) {
        r = 225; g = 248; b = 255;
      }

      raw[idx] = Math.min(255, r);
      raw[idx + 1] = Math.min(255, g);
      raw[idx + 2] = Math.min(255, b);
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

const iconPath = path.join(rootDir, 'resources', 'icon.png');
if (!fs.existsSync(iconPath)) {
  generateDefaultIcon(iconPath);
  console.log('Generated default resources/icon.png');
} else {
  console.log('Using existing resources/icon.png');
}
