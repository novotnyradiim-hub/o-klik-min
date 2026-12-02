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
