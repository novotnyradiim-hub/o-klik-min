import { readFile, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

// Extract the .shp file from the Natural Earth 1:10m Land v5.1.1 dataset (public domain).
// https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip
// ZIP SHA-256: e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc
// node scripts/build-globe-texture.mjs ne_10m_land.shp
const [landPath] = process.argv.slice(2);
if (!landPath) throw new Error('Provide the Natural Earth Land shapefile.');

const width = 8192;
const height = width / 2;
const unitsPerPixel = 16;
const radius = 8;

function* readShapes(data) {
  if (data.readInt32BE(0) !== 9994 || data.readInt32LE(32) !== 5) {
    throw new Error('Unexpected shapefile header.');
  }
  for (let record = 100; record < data.length;) {
    const shape = record + 8;
    record = shape + data.readInt32BE(record + 4) * 2;
    if (data.readInt32LE(shape) === 0) continue;
    // Omit Natural Earth's cartographic placeholder for invalid (0°, 0°) coordinates.
    if ([4, 12, 20, 28].every((offset) => Math.abs(data.readDoubleLE(shape + offset)) < 0.005)) continue;
    const parts = data.readInt32LE(shape + 36);
    const points = data.readInt32LE(shape + 40);
    const coordinates = shape + 44 + 4 * parts;
    const rings = [];
    for (let part = 0; part < parts; part++) {
      const start = data.readInt32LE(shape + 44 + 4 * part);
      const end = part + 1 === parts ? points : data.readInt32LE(shape + 48 + 4 * part);
      const ring = [];
      for (let point = start; point < end; point++) {
        const lon = data.readDoubleLE(coordinates + 16 * point);
        const lat = data.readDoubleLE(coordinates + 16 * point + 8);
        // Integer raster coordinates identify texel centers.
        ring.push([(lon + 180) * width / 360 - 0.5, (90 - lat) * height / 180 - 0.5]);
      }
      rings.push(ring);
    }
    yield rings;
  }
}

function rasterizeLand(shapes) {
  const land = new Uint8Array(width * height);
  for (const rings of shapes) {
    const rows = new Map();
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1];
        const [bx, by] = ring[i];
        if (ay === by) continue;
        const first = Math.max(0, Math.ceil(Math.min(ay, by)));
        const last = Math.min(height, Math.ceil(Math.max(ay, by)));
        for (let y = first; y < last; y++) {
          const x = ax + (bx - ax) * (y - ay) / (by - ay);
          if (!rows.has(y)) rows.set(y, []);
          rows.get(y).push(x);
        }
      }
    }
    for (const [y, crossings] of rows) {
      crossings.sort((a, b) => a - b);
      for (let i = 1; i < crossings.length; i += 2) {
        const left = Math.max(0, Math.ceil(crossings[i - 1]));
        const right = Math.min(width, Math.ceil(crossings[i]));
        land.fill(1, y * width + left, y * width + right);
      }
    }
  }
  return land;
}

function coastlineDistances(shapes) {
  const distances = new Float32Array(width * height).fill(radius ** 2);
  const atAntimeridian = (x) => Math.min(Math.abs(x + 0.5), Math.abs(x - width + 0.5)) < 1e-6;
  const atSouthPole = (y) => Math.abs(y - height + 0.5) < 1e-6;
  for (const rings of shapes) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1];
        const [nextX, by] = ring[i];
        // Skip polygon closures along the projection boundary.
        if ((atAntimeridian(ax) && atAntimeridian(nextX)) || (atSouthPole(ay) && atSouthPole(by))) continue;
        // Unwrap short segments across the antimeridian.
        const bx = nextX - Math.round((nextX - ax) / width) * width;
        const dx = bx - ax;
        const dy = by - ay;
        const lengthSquared = dx * dx + dy * dy;
        if (!lengthSquared) continue;
        const left = Math.ceil(Math.min(ax, bx) - radius);
        const right = Math.floor(Math.max(ax, bx) + radius);
        const top = Math.max(0, Math.ceil(Math.min(ay, by) - radius));
        const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by) + radius));
        for (let y = top; y <= bottom; y++) {
          const yOffset = y - ay;
          for (let x = left; x <= right; x++) {
            const xOffset = x - ax;
            const fraction = Math.max(0, Math.min(1, (xOffset * dx + yOffset * dy) / lengthSquared));
            const vx = xOffset - fraction * dx;
            const vy = yOffset - fraction * dy;
            const square = vx * vx + vy * vy;
            const index = y * width + ((x + width) % width);
            if (square < distances[index]) distances[index] = square;
          }
        }
      }
    }
  }
  return distances;
}

function chunk(name, data = Buffer.alloc(0)) {
  const output = Buffer.alloc(data.length + 12);
  output.writeUInt32BE(data.length, 0);
  output.write(name, 4, 'ascii');
  data.copy(output, 8);
  output.writeUInt32BE(crc32(output.subarray(4, -4)), output.length - 4);
  return output;
}

const shapes = [...readShapes(await readFile(landPath))];
const land = rasterizeLand(shapes);
const distances = coastlineDistances(shapes);
const rows = Buffer.alloc((width + 1) * height);
const previous = new Uint8Array(width);
for (let y = 0; y < height; y++) {
  const row = y * (width + 1);
  rows[row] = 2; // PNG Up filter exploits similarity between successive rows.
  for (let x = 0; x < width; x++) {
    const index = y * width + x;
    const distance = Math.sqrt(distances[index]) * (land[index] ? 1 : -1);
    const value = Math.min(255, Math.round(128 + distance * unitsPerPixel));
    rows[row + x + 1] = value - previous[x];
    previous[x] = value;
  }
}

const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(height, 4);
header[8] = 8;
const texture = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(rows, { level: 9 })),
  chunk('IEND'),
]);
await writeFile(new URL('../public/globe-coast-distance.png', import.meta.url), texture);
console.log(`Wrote ${width} × ${height} coast distance texture (${texture.length} bytes).`);
