const vertexSource = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));

void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}
`;

const fragmentSource = `#version 300 es
precision highp float;

uniform sampler2D u_coast;
uniform vec2 u_size;
uniform float u_turn;
out vec4 color;

const float pi = 3.141592653589793;
const float tilt = radians(-12.0);
const float latitude = radians(18.0);

float bell(float value) {
  return exp(-value * value);
}

void main() {
  // Keep the projection in sync with projectCzechia in globe-render.js.
  float radius = 0.398 * min(u_size.x, u_size.y);
  vec2 p = (gl_FragCoord.xy - u_size * vec2(0.5, 0.52)) / radius;
  float distanceFromCenter = length(p);
  if (distanceFromCenter > 1.25) {
    color = vec4(0.0);
    return;
  }

  float edgeWidth = clamp(0.55 * fwidth(distanceFromCenter), 0.00001, 0.05);
  float coverage = 1.0 - smoothstep(1.0 - edgeWidth, 1.0 + edgeWidth, distanceFromCenter);
  float z = sqrt(max(0.0, 1.0 - dot(p, p)));
  vec3 normal = vec3(p, z);
  float localX = p.x * cos(tilt) + p.y * sin(tilt);
  float localY = -p.x * sin(tilt) + p.y * cos(tilt);
  float north = asin(clamp(localY * cos(latitude) + z * sin(latitude), -1.0, 1.0));
  float geoZ = z * cos(latitude) - localY * sin(latitude);
  float east = atan(localX, geoZ);

  // R8 stores the signed distance with byte 128 on the shoreline.
  vec2 mapUV = vec2(east / (2.0 * pi) + 0.5 + u_turn, 0.5 - north / pi);
  float signedDistance = texture(u_coast, mapUV).r - (128.0 / 255.0);
  float coastWidth = clamp(0.54 * fwidth(signedDistance), 0.65 / 255.0, 0.26);
  float land = smoothstep(-coastWidth, coastWidth, signedDistance);

  float violetLight = pow(max(dot(normal, normalize(vec3(0.43, 0.58, 0.69))), 0.0), 4.0);
  float copperLight = pow(max(dot(normal, normalize(vec3(-0.74, -0.60, 0.25))), 0.0), 5.0);
  float sweepX = p.x - 0.19;
  float coolSweep = bell((p.y - (0.72 - sweepX * sweepX * 0.47)) / 0.16)
    * smoothstep(-0.49, 0.67, p.x);
  float warmX = p.x + 0.17;
  float warmSweep = bell((p.y - (-0.68 + warmX * warmX * 0.39)) / 0.074)
    * (1.0 - smoothstep(-0.32, 0.81, p.x));

  vec3 ocean = vec3(0.048, 0.038, 0.092) + violetLight * vec3(0.092, 0.049, 0.230);
  vec3 ground = vec3(0.151, 0.110, 0.279) + violetLight * vec3(0.134, 0.079, 0.289);
  float shading = smoothstep(0.0, 0.55, z);
  vec3 surface = mix(ocean, ground, land) * mix(0.73, 1.0, shading)
    + copperLight * vec3(0.205, 0.071, 0.044)
    + coolSweep * vec3(0.026, 0.017, 0.078)
    + warmSweep * vec3(0.119, 0.039, 0.014);

  float rimTone = smoothstep(0.13, 0.83, 0.49 + p.y * 0.62 + p.x * 0.22);
  vec3 rimColor = mix(vec3(1.0, 0.42, 0.21), vec3(0.56, 0.24, 1.0), rimTone);
  float rimLight = 0.32 + 0.68 * smoothstep(0.13, 0.92, abs(p.y * 0.82 + p.x * 0.34));
  surface += rimColor * rimLight * bell((distanceFromCenter - 0.994) / 0.0085);

  float outside = max(0.0, distanceFromCenter - 1.0);
  float air = (1.0 - coverage) * rimLight
    * (0.35 * bell(outside / 0.020) + 0.055 * bell(outside / 0.082));
  float opacity = coverage + air;
  color = vec4((surface * coverage + rimColor * air) / max(opacity, 0.00001), opacity);
}
`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Globe shader allocation failed.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(`Globe shader compilation failed. ${message || ''}`);
}

function textureSource(image, maxSize) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height || !maxSize) throw new Error('Globe texture is unavailable.');
  const scale = maxSize / Math.max(width, height);
  if (scale >= 1) return image;

  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.floor(width * scale));
  copy.height = Math.max(1, Math.floor(height * scale));
  const context = copy.getContext('2d', { alpha: false });
  if (!context) throw new Error('Globe texture resize failed.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, copy.width, copy.height);
  return copy;
}

export function createGlobeWebGL(canvas, image) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
  });
  if (!gl) throw new Error('WebGL 2 is unavailable.');

  const program = gl.createProgram();
  if (!program) throw new Error('Globe program allocation failed.');
  let vertex;
  let fragment;
  let coast;
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    gl.useProgram(null);
    if (coast) gl.deleteTexture(coast);
    gl.deleteProgram(program);
  }

  try {
    vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Globe program link failed. ${gl.getProgramInfoLog(program) || ''}`);
    }

    coast = gl.createTexture();
    if (!coast) throw new Error('Globe texture allocation failed.');
    const source = textureSource(image, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, coast);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Globe texture upload failed.');

    const size = gl.getUniformLocation(program, 'u_size');
    const turn = gl.getUniformLocation(program, 'u_turn');
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'u_coast'), 0);

    return {
      draw(longitude) {
        if (disposed || gl.isContextLost()) throw new Error('Globe WebGL context is unavailable.');
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        gl.viewport(0, 0, width, height);
        gl.uniform2f(size, width, height);
        gl.uniform1f(turn, (longitude % 360) / 360);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  } finally {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
}
