import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SIZE = 256;

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}

function roundedRectSdf(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function samplePixel(x, y) {
  // Normalized -1..1 coordinates
  const nx = (x / SIZE) * 2 - 1;
  const ny = (y / SIZE) * 2 - 1;

  // Rounded square badge
  const rectDist = roundedRectSdf(nx, ny, 0.92, 0.92, 0.36);
  if (rectDist > 0) return [0, 0, 0, 0];

  // Deep carbon gradient background
  let r = 10 + (1 - (ny + 1) * 0.5) * 10;
  let g = 13 + (1 - (ny + 1) * 0.5) * 12;
  let b = 20 + (1 - (ny + 1) * 0.5) * 16;

  // Subtle crimson top-left ambient glow
  const glowDist = Math.hypot(nx + 0.35, ny + 0.45);
  const glow = Math.max(0, 1 - glowDist / 1.35) * 0.22;
  r += 255 * glow * 0.45;
  g += 59 * glow * 0.25;
  b += 48 * glow * 0.2;

  // Crisp 1px anodized border
  if (rectDist > -0.042) {
    r = 39;
    g = 49;
    b = 70;
  }

  // Tachometer arc centered at (0, 0.08), radius 0.56
  const cx = 0;
  const cy = 0.08;
  const dx = nx - cx;
  const dy = ny - cy;
  const rad = Math.hypot(dx, dy);
  let angle = Math.atan2(dy, dx); // -PI..PI; 0=right, PI/2=down, -PI/2=up
  // Convert to clockwise from left-bottom (145 deg -> 35 deg)
  let deg = (angle * 180) / Math.PI; // -180..180
  if (deg < 0) deg += 360; // 0..360 (0=right, 90=down, 180=left, 270=top)

  // Arc covers 145 deg -> 360 -> 35 deg (250 deg sweep)
  const inArcSweep = deg >= 140 || deg <= 40;
  const arcHalfThick = 0.088;
  const ringDist = Math.abs(rad - 0.56);

  // Rounded arc caps
  const startAngle = (140 * Math.PI) / 180;
  const endAngle = (40 * Math.PI) / 180;
  const activeEndAngle = (325 * Math.PI) / 180;
  const capStartDist = Math.hypot(dx - 0.56 * Math.cos(startAngle), dy - 0.56 * Math.sin(startAngle));
  const capEndDist = Math.hypot(dx - 0.56 * Math.cos(endAngle), dy - 0.56 * Math.sin(endAngle));
  const capActiveDist = Math.hypot(
    dx - 0.56 * Math.cos(activeEndAngle),
    dy - 0.56 * Math.sin(activeEndAngle)
  );

  // Background track
  if ((inArcSweep && ringDist <= arcHalfThick) || capStartDist <= arcHalfThick || capEndDist <= arcHalfThick) {
    r = 34;
    g = 43;
    b = 62;
  }

  // Active crimson ember sweep (140 deg -> 325 deg)
  const inActiveSweep = deg >= 140 && deg <= 325;
  if (
    (inActiveSweep && ringDist <= arcHalfThick) ||
    capStartDist <= arcHalfThick ||
    capActiveDist <= arcHalfThick
  ) {
    const t = Math.max(0, Math.min(1, (deg - 140) / 185));
    // Gradient from amber-red to racing crimson
    r = 255;
    g = Math.round(135 - t * 80);
    b = Math.round(45 + t * 5);
  }

  // Needle from center (0, 0.08) to (0.37, -0.29)
  const needleDist = distToSegment(nx, ny, cx, cy, 0.36, -0.28);
  if (needleDist <= 0.05) {
    r = 248;
    g = 250;
    b = 252;
  }

  // Center pivot cap
  if (rad <= 0.125) {
    r = 255;
    g = 59;
    b = 48;
  }
  if (rad <= 0.055) {
    r = 248;
    g = 250;
    b = 252;
  }

  // Spotify emerald signal dot at bottom-right
  const dotDist = Math.hypot(nx - 0.48, ny - 0.46);
  if (dotDist <= 0.16) {
    r = 29;
    g = 185;
    b = 84;
  } else if (dotDist <= 0.21) {
    // subtle ring contrast
    r = 12;
    g = 16;
    b = 24;
  }

  return [
    Math.max(0, Math.min(255, Math.round(r))),
    Math.max(0, Math.min(255, Math.round(g))),
    Math.max(0, Math.min(255, Math.round(b))),
    255
  ];
}

// 4x4 supersampling for razor-sharp anti-aliased edges
const rgba = Buffer.alloc(SIZE * SIZE * 4);
const SS = 4;
const invSS2 = 1 / (SS * SS);

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sa = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const [r, g, b, a] = samplePixel(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        sr += r * a;
        sg += g * a;
        sb += b * a;
        sa += a;
      }
    }
    const idx = (y * SIZE + x) * 4;
    const outA = Math.round(sa * invSS2);
    if (outA > 0) {
      rgba[idx] = Math.round(sr / sa);
      rgba[idx + 1] = Math.round(sg / sa);
      rgba[idx + 2] = Math.round(sb / sa);
      rgba[idx + 3] = outA;
    }
  }
}

const pngBuf = encodePng(SIZE, SIZE, rgba);

// Wrap 256x256 PNG inside a valid Windows .ICO container (modern Vista+/Win10/Win11 format)
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0); // reserved
icoHeader.writeUInt16LE(1, 2); // type: 1 = icon
icoHeader.writeUInt16LE(1, 4); // count: 1 image

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0; // width 0 => 256
icoEntry[1] = 0; // height 0 => 256
icoEntry[2] = 0; // color palette
icoEntry[3] = 0; // reserved
icoEntry.writeUInt16LE(1, 4); // color planes
icoEntry.writeUInt16LE(32, 6); // bpp
icoEntry.writeUInt32LE(pngBuf.length, 8); // image bytes
icoEntry.writeUInt32LE(22, 12); // offset = 6 + 16

const icoBuf = Buffer.concat([icoHeader, icoEntry, pngBuf]);

const buildDir = path.resolve('build');
fs.mkdirSync(buildDir, { recursive: true });
fs.writeFileSync(path.join(buildDir, 'icon.png'), pngBuf);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);
console.log(`Generated build/icon.png (${pngBuf.length}B) and build/icon.ico (${icoBuf.length}B)`);
