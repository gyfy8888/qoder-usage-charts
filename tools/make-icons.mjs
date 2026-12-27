// 生成插件图标（纯 Node，无依赖）：绿色圆角底 + 白色柱状图。
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function draw(size) {
  const img = Buffer.alloc(size * size * 4);
  const pad = Math.round(size * 0.14);
  const r = size * 0.22;
  const areaW = size - pad * 2;
  const areaH = size - pad * 2;
  const bars = [
    { x: 0.00, w: 0.24, h: 0.42 },
    { x: 0.33, w: 0.24, h: 0.68 },
    { x: 0.66, w: 0.24, h: 1.00 }
  ];

  const inBar = (x, y) => {
    for (const b of bars) {
      const bx = pad + b.x * areaW;
      const bw = b.w * areaW;
      const bh = Math.max(2, b.h * areaH);
      const by = size - pad - bh;
      if (x >= bx && x < bx + bw && y >= by && y < size - pad) return true;
    }
    return false;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // 圆角遮罩
      let dx = 0, dy = 0;
      if (x < r) dx = r - x; else if (x > size - 1 - r) dx = x - (size - 1 - r);
      if (y < r) dy = r - y; else if (y > size - 1 - r) dy = y - (size - 1 - r);
      if (Math.hypot(dx, dy) > r) continue; // 透明

      const white = inBar(x, y);
      if (white) { img[i] = 255; img[i + 1] = 255; img[i + 2] = 255; img[i + 3] = 255; }
      else {
        const t = y / size;
        img[i] = Math.round(0x22 + (0x0e - 0x22) * t);
        img[i + 1] = Math.round(0xa0 + (0x8f - 0xa0) * t);
        img[i + 2] = Math.round(0x6b + (0x5b - 0x6b) * t);
        img[i + 3] = 255;
      }
    }
  }
  return encodePng(size, img);
}

const outDir = path.join(process.cwd(), 'icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [16, 48, 128]) {
  const buf = draw(size);
  fs.writeFileSync(path.join(outDir, 'icon' + size + '.png'), buf);
  console.log('icons/icon' + size + '.png', buf.length, 'bytes');
}
