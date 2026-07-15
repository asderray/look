import type { LUT3D } from './lookGenerator';

const VERTEX_SHADER_SOURCE = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;
out vec2 v_texCoord;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 v_texCoord;
out vec4 outColor;
uniform sampler2D u_image;
uniform sampler3D u_lut;
uniform vec3 u_domainMin;
uniform vec3 u_domainMax;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
void main() {
  vec4 texColor = texture(u_image, v_texCoord);
  vec3 color = texColor.rgb;
  color += u_brightness;
  color = (color - 0.5) * (1.0 + u_contrast) + 0.5;
  vec3 domainRange = max(u_domainMax - u_domainMin, vec3(0.000001));
  vec3 lutCoord = clamp((color - u_domainMin) / domainRange, 0.0, 1.0);
  vec3 lutColor = texture(u_lut, lutCoord).rgb;
  float luma = dot(lutColor, vec3(0.299, 0.587, 0.114));
  vec3 finalColor = mix(vec3(luma), lutColor, max(0.0, 1.0 + u_saturation));
  outColor = vec4(clamp(finalColor, 0.0, 1.0), texColor.a);
}`;

function createShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Shader-Erstellung fehlgeschlagen.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unbekannter Shader-Fehler';
    gl.deleteShader(shader);
    throw new Error(`Shader-Kompilierungsfehler: ${info}`);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vs: WebGLShader, fs: WebGLShader): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL-Programm-Erstellung fehlgeschlagen.');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Unbekannter Link-Fehler';
    gl.deleteProgram(program);
    throw new Error(`WebGL-Programm-Linkfehler: ${info}`);
  }
  return program;
}

function sourceSize(image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number }): [number, number] {
  const width = Number(image.naturalWidth || image.videoWidth || image.width || 0);
  const height = Number(image.naturalHeight || image.videoHeight || image.height || 0);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('Ungültige Bildabmessungen.');
  }
  return [Math.round(width), Math.round(height)];
}

function validateLut(lut: LUT3D): void {
  const expected = lut.size * lut.size * lut.size * 3;
  if (!Number.isInteger(lut.size) || lut.size < 2 || lut.data.length !== expected) {
    throw new Error('Ungültige oder unvollständige 3D-LUT.');
  }
}

function toRgbaFloatData(lut: LUT3D): Float32Array {
  const points = lut.size * lut.size * lut.size;
  const rgba = new Float32Array(points * 4);
  for (let i = 0, j = 0; i < points; i++, j += 4) {
    rgba[j] = lut.data[i * 3];
    rgba[j + 1] = lut.data[i * 3 + 1];
    rgba[j + 2] = lut.data[i * 3 + 2];
    rgba[j + 3] = 1;
  }
  return rgba;
}

export interface WebGLRenderOptions {
  canvas: HTMLCanvasElement;
  image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number };
  lut: LUT3D;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  scale?: number;
}

export interface WebGLCapabilities {
  supported: boolean;
  maxTextureSize: number;
  max3DTextureSize: number;
  floatLinear: boolean;
  reason?: string;
}

export function getWebGL2Capabilities(): WebGLCapabilities {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false });
  if (!gl) return { supported: false, maxTextureSize: 0, max3DTextureSize: 0, floatLinear: false, reason: 'WebGL2 nicht verfügbar.' };
  const result = {
    supported: true,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    max3DTextureSize: gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number,
    floatLinear: Boolean(gl.getExtension('OES_texture_float_linear')),
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return result;
}

/** GPU renderer using a native WebGL2 3D LUT texture. */
export function renderImageWebGL(options: WebGLRenderOptions): void {
  const { canvas, image, lut, brightness = 0, contrast = 0, saturation = 0, scale = 1 } = options;
  validateLut(lut);
  const [sourceWidth, sourceHeight] = sourceSize(image);
  const safeScale = Math.max(0.05, Math.min(1, Number.isFinite(scale) ? scale : 1));
  const width = Math.max(1, Math.round(sourceWidth * safeScale));
  const height = Math.max(1, Math.round(sourceHeight * safeScale));

  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('WebGL2 wird von diesem Browser nicht unterstützt.');

  const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const max3DTextureSize = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number;
  if (width > maxTextureSize || height > maxTextureSize) {
    throw new Error(`Bild ist für diese GPU zu groß (${width}×${height}). GPU-Limit: ${maxTextureSize}px.`);
  }
  if (lut.size > max3DTextureSize) {
    throw new Error(`LUT-Gitter ${lut.size} überschreitet das GPU-Limit ${max3DTextureSize}.`);
  }

  const vertexShader = createShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const program = createProgram(gl, vertexShader, fragmentShader);

  const positionLocation = gl.getAttribLocation(program, 'a_position');
  const texCoordLocation = gl.getAttribLocation(program, 'a_texCoord');
  const positionBuffer = gl.createBuffer();
  const texCoordBuffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  const imageTexture = gl.createTexture();
  const lutTexture = gl.createTexture();
  if (!positionBuffer || !texCoordBuffer || !vao || !imageTexture || !lutTexture) {
    throw new Error('WebGL-Ressourcen konnten nicht erstellt werden.');
  }

  try {
    gl.viewport(0, 0, width, height);
    gl.bindVertexArray(vao);

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,1, 1,1, 0,0, 0,0, 1,1, 1,0]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(texCoordLocation);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, imageTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image as TexImageSource);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, lutTexture);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    const floatLinear = Boolean(gl.getExtension('OES_texture_float_linear'));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, floatLinear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, floatLinear ? gl.LINEAR : gl.NEAREST);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA32F, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.FLOAT, toRgbaFloatData(lut));

    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'u_lut'), 1);
    gl.uniform3fv(gl.getUniformLocation(program, 'u_domainMin'), lut.domainMin);
    gl.uniform3fv(gl.getUniformLocation(program, 'u_domainMax'), lut.domainMax);
    gl.uniform1f(gl.getUniformLocation(program, 'u_brightness'), Math.max(-0.5, Math.min(0.5, brightness)));
    gl.uniform1f(gl.getUniformLocation(program, 'u_contrast'), Math.max(-0.5, Math.min(0.5, contrast)));
    gl.uniform1f(gl.getUniformLocation(program, 'u_saturation'), Math.max(-1, Math.min(1, saturation)));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.finish();

    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(`WebGL-Renderfehler: 0x${error.toString(16)}`);
  } finally {
    gl.deleteTexture(imageTexture);
    gl.deleteTexture(lutTexture);
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.deleteBuffer(positionBuffer);
    gl.deleteBuffer(texCoordBuffer);
    gl.deleteVertexArray(vao);
  }
}
