import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateIconPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const safeScale = maskable ? 0.62 : 0.76;
  const outerR = (size / 2) * safeScale;
  const innerR = outerR * 0.84;

  // Colors: Navy #1B365D, Darker Navy #132847, Gold Seal #D4A017, Crisp White #FFFFFF
  const navy = [27, 54, 93, 255];
  const deepNavy = [19, 40, 71, 255];
  const gold = [212, 160, 23, 255];
  const white = [255, 255, 255, 255];

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      let color = navy;

      // Subtle top gold accent bar (non-maskable)
      if (!maskable && y < Math.max(4, Math.floor(size * 0.04))) {
        color = gold;
      }

      // Outer gold seal ring
      if (dist <= outerR && dist >= innerR) {
        color = gold;
      } else if (dist < innerR) {
        color = deepNavy;
        // Minimalist document / shield bars in crisp white inside the seal
        const nx = dx / innerR;
        const ny = dy / innerR;
        const inDoc = Math.abs(nx) <= 0.42 && ny >= -0.48 && ny <= 0.48;
        const isLine1 = Math.abs(nx) <= 0.28 && ny >= -0.26 && ny <= -0.16;
        const isLine2 = Math.abs(nx) <= 0.28 && ny >= -0.04 && ny <= 0.06;
        const isLine3 = nx >= -0.28 && nx <= 0.12 && ny >= 0.18 && ny <= 0.28;
        const isBorder =
          inDoc &&
          (Math.abs(nx) >= 0.34 || ny <= -0.4 || ny >= 0.4);

        if (isBorder || isLine1 || isLine2 || isLine3) {
          color = white;
        }
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
      raw[px + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const t of targets) {
  const png = generateIconPng(t.size, t.maskable);
  fs.writeFileSync(path.join(outDir, t.file), png);
  console.log(`Generated public/icons/${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}
