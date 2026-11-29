import { coverRect, DEFAULT_FOCUS, type Focus } from '../../lib/focus';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './shaders';

export interface GlassFrame {
  width: number; // css px
  height: number;
  originX: number; // viewport css px
  originY: number;
  radius: number;
  refraction: number;
  rgbSplit: number;
  blur: number;
  pointerX: number; // 0..1
  pointerY: number;
  intensity: number; // 0..1
}

const UNIFORMS = [
  'u_tex',
  'u_size',
  'u_origin',
  'u_imgOffset',
  'u_imgSize',
  'u_radius',
  'u_refraction',
  'u_rgb',
  'u_blur',
  'u_pointer',
  'u_intensity',
] as const;

type UniformName = (typeof UNIFORMS)[number];

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile failed: ${log}`);
  }
  return sh;
}

/**
 * Renders the refracted backdrop for one glass surface into its own canvas.
 * The backdrop is an image drawn full-screen with `object-fit: cover`.
 */
export class GlassRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private buffer: WebGLBuffer;
  private texture: WebGLTexture;
  private loc = {} as Record<UniformName, WebGLUniformLocation | null>;
  private imgW = 0;
  private imgH = 0;
  private hasImage = false;
  private focus: Focus = DEFAULT_FOCUS;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program link failed: ${gl.getProgramInfoLog(program)}`);
    }
    this.program = program;
    gl.useProgram(program);

    this.buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    for (const name of UNIFORMS) this.loc[name] = gl.getUniformLocation(program, name);

    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(this.loc.u_tex, 0);
  }

  get ready(): boolean {
    return this.hasImage;
  }

  /** Uploads the backdrop. Large photos are downscaled to fit GPU limits. */
  setImage(img: HTMLImageElement): void {
    const gl = this.gl;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return;

    const maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, 2560);
    const scale = Math.min(1, maxTex / Math.max(w, h));
    let source: TexImageSource = img;
    if (scale < 1) {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      source = c;
    }

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.imgW = w;
    this.imgH = h;
    this.hasImage = true;
  }

  /** Where the backdrop's cover-crop sits (must match the Backdrop's object-position). */
  setFocus(focus: Focus): void {
    this.focus = focus;
  }

  render(f: GlassFrame): void {
    if (!this.hasImage || f.width < 1 || f.height < 1) return;
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(f.width * dpr);
    const ph = Math.round(f.height * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    gl.viewport(0, 0, pw, ph);

    // Same math as the Backdrop's CSS `object-fit: cover` + per-photo `object-position`.
    const img = coverRect(this.imgW, this.imgH, window.innerWidth, window.innerHeight, this.focus);

    const L = this.loc;
    gl.uniform2f(L.u_size, f.width, f.height);
    gl.uniform2f(L.u_origin, f.originX, f.originY);
    gl.uniform2f(L.u_imgOffset, img.x, img.y);
    gl.uniform2f(L.u_imgSize, img.w, img.h);
    gl.uniform1f(L.u_radius, f.radius);
    gl.uniform1f(L.u_refraction, f.refraction);
    gl.uniform1f(L.u_rgb, f.rgbSplit);
    gl.uniform1f(L.u_blur, f.blur);
    gl.uniform2f(L.u_pointer, f.pointerX, f.pointerY);
    gl.uniform1f(L.u_intensity, f.intensity);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.texture);
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
    this.hasImage = false;
    // The context itself is released by the browser together with the canvas
    // (calling loseContext() would break React StrictMode's remount on the same canvas).
  }
}
