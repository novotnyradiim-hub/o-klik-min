const turn = Math.PI * 2;
const latitude = 18 * Math.PI / 180;
const tilt = -12 * Math.PI / 180;

export const initialLongitude = 16;

const limit = (value) => Math.max(0, Math.min(1, value));
const bell = (value) => Math.exp(-value * value);

function smooth(from, to, value) {
  const amount = limit((value - from) / (to - from));
  return amount * amount * (3 - 2 * amount);
}

function orbitalDust(x, y, cosine, sine, tiltScale, radius, count, phase) {
  const along = x * cosine + y * sine;
  const across = (-x * sine + y * cosine) / tiltScale;
  const distance = Math.hypot(along, across);
  const direction = Math.atan2(across, along);
  const path = bell((distance - radius) / 0.006);
  const dots = smooth(0.52, 0.99, Math.cos(direction * count + phase));
  const glint = 0.45 + 0.55 * Math.cos(direction + phase) ** 2;
  return path * dots * glint;
}

/** Prepare fixed optical lighting and the camera-to-geography projection once per canvas size. */
export function createGlobe(size, map, mapWidth, mapHeight) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  const lighting = new Uint8ClampedArray(pixels.length);
  const sphere = new Int32Array(size * size);
  const mapRow = new Int32Array(size * size);
  const mapColumn = new Float32Array(size * size);
  const landLight = new Uint8Array(size * size);
  const coastLight = new Uint8Array(size * size);
  const radius = size * 0.398;
  const centerY = size * 0.48;
  const tiltCos = Math.cos(tilt);
  const tiltSin = Math.sin(tilt);
  const latitudeCos = Math.cos(latitude);
  const latitudeSin = Math.sin(latitude);
  const orbitCos = Math.cos(0.29);
  const orbitSin = Math.sin(0.29);
  const secondCos = Math.cos(-0.49);
  const secondSin = Math.sin(-0.49);
  let visiblePixels = 0;

  for (let row = 0; row < size; row++) {
    const y = (centerY - row - 0.5) / radius;
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5 - size / 2) / radius;
      const index = (row * size + column) * 4;
      const distance = Math.hypot(x, y);
      const polar = limit(0.51 + y * 0.57 + x * 0.21);
      const arcLight = limit(Math.abs(y * .82 + x * .24));
      const atmosphere = bell((distance - 0.995) / 0.030) * (0.055 + arcLight * .19)
        + bell((distance - 1.012) / 0.083) * arcLight * .014;

      if (distance > 1.002) {
        const orbit = orbitalDust(x, y, orbitCos, orbitSin, 0.43, 1.19, 110, 0.4) * .31;
        const trailingOrbit = orbitalDust(x, y, secondCos, secondSin, 0.54, 1.095, 83, 1.1) * .14;
        const glow = atmosphere + orbit + trailingOrbit;
        if (glow >= .002) {
          const colorStrength = .20 + smooth(0, .20, glow) * .80;
          pixels[index] = (223 - polar * 62) * colorStrength;
          pixels[index + 1] = (111 - polar * 25) * colorStrength;
          pixels[index + 2] = (65 + polar * 190) * colorStrength;
          pixels[index + 3] = 245 * glow;
        }
        continue;
      }

      const z = Math.sqrt(Math.max(0, 1 - distance * distance));
      const localX = x * tiltCos + y * tiltSin;
      const localY = -x * tiltSin + y * tiltCos;
      const geoY = localY * latitudeCos + z * latitudeSin;
      const geoZ = z * latitudeCos - localY * latitudeSin;
      const longitude = Math.atan2(localX, geoZ) / turn + 0.5;
      const north = Math.asin(Math.max(-1, Math.min(1, geoY)));
      mapColumn[visiblePixels] = longitude * mapWidth;
      mapRow[visiblePixels] = Math.min(mapHeight - 1, Math.floor((0.5 - north / Math.PI) * mapHeight)) * mapWidth;
      sphere[visiblePixels] = index;

      const edge = bell((distance - 0.992) / 0.013) * (0.29 + 0.71 * arcLight);
      const purpleKey = Math.max(0, x * 0.43 + y * 0.51 + z * 0.26) ** 2;
      const warmKey = Math.max(0, x * -0.62 - y * .44 + z * .23) ** 3;
      const sheen = bell((y - (0.67 - (x - 0.23) ** 2 * .58)) / .20) * smooth(-0.89, .53, x);
      const silver = bell((y - (0.78 - (x - 0.18) ** 2 * .52)) / .027) * smooth(-.23, .70, x) * .74;
      const warmSheen = bell((y - (-0.68 + (x + .12) ** 2 * .44)) / .088) * (1 - smooth(-.37, .82, x));
      const grain = ((Math.imul(row + 121, 2789) ^ Math.imul(column + 17, 5693)) & 127) / 127 * .64;

      lighting[index] = 11 + purpleKey * 52 + warmKey * 63 + sheen * 21 + silver * 56 + warmSheen * 52 + edge * (238 - polar * 85) + grain * 2;
      lighting[index + 1] = 9 + purpleKey * 25 + warmKey * 27 + sheen * 18 + silver * 52 + warmSheen * 19 + edge * (127 - polar * 43) + grain * 2;
      lighting[index + 2] = 26 + purpleKey * 110 + warmKey * 14 + sheen * 66 + silver * 79 + warmSheen * 9 + edge * (63 + polar * 174) + grain * 4;
      pixels[index + 3] = Math.max(254 * (1 - smooth(.995, 1.004, distance)), 245 * atmosphere);
      landLight[visiblePixels] = 105 + z * 104 + purpleKey * 45;
      coastLight[visiblePixels] = 70 + z * 105 + edge * 35;
      visiblePixels++;
    }
  }

  return function render(longitude = initialLongitude, destination = pixels) {
    if (destination !== pixels) destination.set(pixels);
    const shift = (((longitude % 360) + 360) % 360) / 360 * mapWidth;
    for (let point = 0; point < visiblePixels; point++) {
      const index = sphere[point];
      const coordinate = mapColumn[point] + shift;
      const start = Math.floor(coordinate);
      const fraction = coordinate - start;
      const row = mapRow[point];
      const firstSample = (row + start % mapWidth) * 4;
      const nextSample = (row + (start + 1) % mapWidth) * 4;
      const land = (map[firstSample] + (map[nextSample] - map[firstSample]) * fraction) / 255;
      const shore = (map[firstSample + 1] + (map[nextSample + 1] - map[firstSample + 1]) * fraction) / 255;
      const detail = map[firstSample + 2] / 255;
      const landColor = land * landLight[point] / 255;
      const shoreColor = shore * coastLight[point] / 255;
      const glow = landColor * detail;
      const amber = Math.max(0, lighting[index] - lighting[index + 2]) * .60 * shore;
      destination[index] = lighting[index] + 45 * landColor + 25 * glow + 112 * shoreColor + amber;
      destination[index + 1] = lighting[index + 1] + 32 * landColor + 30 * glow + 103 * shoreColor + amber * .38;
      destination[index + 2] = lighting[index + 2] + 83 * landColor + 38 * glow + 144 * shoreColor;
    }
    return destination;
  };
}
