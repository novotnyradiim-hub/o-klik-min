const turn = Math.PI * 2;
const radians = Math.PI / 180;
const latitude = 18 * Math.PI / 180;
const tilt = -12 * Math.PI / 180;
const latitudeCos = Math.cos(latitude);
const latitudeSin = Math.sin(latitude);
const tiltCos = Math.cos(tilt);
const tiltSin = Math.sin(tilt);
const globeRadius = 0.398;
const globeCenterY = 0.48;

export const initialLongitude = 16;

const limit = (value) => Math.max(0, Math.min(1, value));
const bell = (value) => Math.exp(-value * value);

function smooth(from, to, value) {
  const amount = limit((value - from) / (to - from));
  return amount * amount * (3 - 2 * amount);
}

export function projectCzechia(longitude = initialLongitude) {
  const markerLatitude = 49.8 * radians;
  const relativeLongitude = (15.5 - longitude) * radians;
  const localX = Math.cos(markerLatitude) * Math.sin(relativeLongitude);
  const geoY = Math.sin(markerLatitude);
  const geoZ = Math.cos(markerLatitude) * Math.cos(relativeLongitude);
  const localY = geoY * latitudeCos - geoZ * latitudeSin;
  const depth = geoY * latitudeSin + geoZ * latitudeCos;

  return {
    x: .5 + globeRadius * (localX * tiltCos - localY * tiltSin),
    y: globeCenterY - globeRadius * (localX * tiltSin + localY * tiltCos),
    opacity: smooth(.12, .32, depth),
  };
}

function mapValue(map, channel, upper, upperNext, lower, lowerNext, horizontal, vertical) {
  const top = map[upper + channel] + (map[upperNext + channel] - map[upper + channel]) * horizontal;
  const bottom = map[lower + channel] + (map[lowerNext + channel] - map[lower + channel]) * horizontal;
  return (top + (bottom - top) * vertical) / 255;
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
  const upperRow = new Int32Array(size * size);
  const lowerRow = new Int32Array(size * size);
  const rowFraction = new Float32Array(size * size);
  const mapColumn = new Float32Array(size * size);
  const landLight = new Uint8Array(size * size);
  const coastLight = new Uint8Array(size * size);
  const radius = size * globeRadius;
  const centerY = size * globeCenterY;
  const mapStride = mapWidth * 4;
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
      const vertical = Math.max(0, Math.min(mapHeight - 1, (0.5 - north / Math.PI) * mapHeight - 0.5));
      const upper = Math.floor(vertical);
      mapColumn[visiblePixels] = longitude * mapWidth - 0.5;
      upperRow[visiblePixels] = upper * mapStride;
      lowerRow[visiblePixels] = Math.min(upper + 1, mapHeight - 1) * mapStride;
      rowFraction[visiblePixels] = vertical - upper;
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
      coastLight[visiblePixels] = 62 + z * 104 + edge * 25;
      visiblePixels++;
    }
  }

  return function render(longitude = initialLongitude, destination = pixels) {
    if (destination !== pixels) destination.set(pixels);
    const shift = (((longitude % 360) + 360) % 360) / 360 * mapWidth;
    for (let point = 0; point < visiblePixels; point++) {
      const index = sphere[point];
      let coordinate = mapColumn[point] + shift;
      if (coordinate < 0) coordinate += mapWidth;
      else if (coordinate >= mapWidth) coordinate -= mapWidth;
      const start = Math.floor(coordinate);
      const horizontal = coordinate - start;
      const vertical = rowFraction[point];
      const first = start * 4;
      const next = start === mapWidth - 1 ? 0 : first + 4;
      const upper = upperRow[point];
      const lower = lowerRow[point];
      const land = mapValue(map, 0, upper + first, upper + next, lower + first, lower + next, horizontal, vertical);
      const shore = mapValue(map, 1, upper + first, upper + next, lower + first, lower + next, horizontal, vertical);
      const detail = mapValue(map, 2, upper + first, upper + next, lower + first, lower + next, horizontal, vertical);
      const landColor = land * landLight[point] / 255;
      const shoreColor = shore * coastLight[point] / 255;
      const glow = landColor * detail;
      const amber = Math.max(0, lighting[index] - lighting[index + 2]) * .60 * shore;
      destination[index] = lighting[index] + 45 * landColor + 25 * glow + 70 * shoreColor + amber;
      destination[index + 1] = lighting[index + 1] + 32 * landColor + 30 * glow + 64 * shoreColor + amber * .38;
      destination[index + 2] = lighting[index + 2] + 83 * landColor + 38 * glow + 96 * shoreColor;
    }
    return destination;
  };
}
