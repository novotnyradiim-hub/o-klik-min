const vertexSource = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));

void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}
`;

const fragmentSource = `#version 300 es
precision highp float;

uniform sampler2D u_surface;
uniform sampler2D u_clouds;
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

  vec2 mapUV = vec2(east / (2.0 * pi) + 0.5 + u_turn, 0.5 - north / pi);
  vec3 earth = texture(u_surface, mapUV).rgb;
  float luma = dot(earth, vec3(0.28, 0.58, 0.14));
  float water = smoothstep(0.045, 0.22, earth.b - max(earth.r, earth.g));
  float daylight = smoothstep(-0.38, 0.94, dot(normal, normalize(vec3(-0.2, 0.66, 0.72))));
  float violet = pow(max(dot(normal, normalize(vec3(0.50, 0.80, 0.40))), 0.0), 3.0);
  float copper = pow(max(dot(normal, normalize(vec3(-0.54, -0.71, 0.23))), 0.0), 4.0);
  vec3 terrain = mix(earth, vec3(luma), 0.58);
  vec3 ground = vec3(0.024, 0.021, 0.034) + terrain * vec3(0.66, 0.60, 0.67);
  vec3 ocean = vec3(0.024, 0.022, 0.051) + luma * vec3(0.09, 0.10, 0.19);
  vec3 surface = mix(ground, ocean, water) * mix(0.23, 1.0, daylight);

  float cloud = smoothstep(0.16, 0.88, texture(u_clouds, mapUV).r);
  vec3 cloudLight = mix(vec3(0.11, 0.083, 0.16), vec3(0.62, 0.60, 0.69), daylight);
  surface = mix(surface, cloudLight, cloud * 0.66);
  surface *= mix(0.62, 1.0, smoothstep(0.0, 0.42, z));
  surface += violet * vec3(0.044, 0.019, 0.089) + copper * vec3(0.074, 0.027, 0.013);

  float rimTone = smoothstep(0.10, 0.78, 0.49 + p.y * 0.69 + p.x * 0.13);
  vec3 rimColor = mix(vec3(0.99, 0.45, 0.25), vec3(0.62, 0.32, 1.0), rimTone);
  float upperArc = pow(max(p.y + p.x * 0.27, 0.0), 0.9);
  float lowerArc = pow(max(-p.y - p.x * 0.43, 0.0), 0.9);
  float rimLight = clamp(0.19 + 0.65 * upperArc + 0.77 * lowerArc, 0.0, 1.0);
  surface += rimColor * rimLight * (0.75 * bell((distanceFromCenter - 0.994) / 0.0058)
    + 0.15 * bell((distanceFromCenter - 0.976) / 0.021));

  float outside = max(0.0, distanceFromCenter - 1.0);
  float air = (1.0 - coverage) * rimLight
    * (0.25 * bell(outside / 0.016) + 0.07 * bell(outside / 0.069));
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

export function createGlobeWebGL(canvas, { surface, clouds }) {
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
  const textures = [];
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    gl.useProgram(null);
    for (const texture of textures) gl.deleteTexture(texture);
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

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    function upload(image, unit, internalFormat, format) {
      const texture = gl.createTexture();
      if (!texture) throw new Error('Globe texture allocation failed.');
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, format, gl.UNSIGNED_BYTE, textureSource(image, maxSize));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Globe texture upload failed.');
    }

    upload(surface, 0, gl.RGB8, gl.RGB);
    upload(clouds, 1, gl.R8, gl.RED);

    const size = gl.getUniformLocation(program, 'u_size');
    const turn = gl.getUniformLocation(program, 'u_turn');
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'u_surface'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'u_clouds'), 1);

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
