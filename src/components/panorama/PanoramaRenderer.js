// WebGL engine: draws the panorama on the inside of a sphere.
// Layers, back to front: small preview, 4096px base, then full-resolution
// tiles, which are only loaded for the part of the sphere on screen.

import { panoramaUrl } from '../../lib/panorama';

const VERT = `
attribute vec2 uv;
uniform vec4 rect;            // u0, v0, u1, v1 of this patch in the panorama
uniform vec3 right, up, fwd;
uniform vec2 tanFov;
varying vec2 st;
const float PI = 3.141592653589793;
void main() {
  vec2 p = mix(rect.xy, rect.zw, uv);
  float yaw = (p.x - 0.5) * 2.0 * PI, pitch = (0.5 - p.y) * PI;
  vec3 d = vec3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
  st = uv;
  gl_Position = vec4(dot(right, d) / tanFov.x, dot(up, d) / tanFov.y, 0.0, dot(fwd, d));
}`;

const FRAG = `
precision mediump float;
uniform sampler2D image;
varying vec2 st;
void main() {
  // the drone shot is dusk-dark: open the shadows a little, leave highlights alone
  vec3 c = texture2D(image, st).rgb;
  c = 1.0 - pow(1.0 - c, vec3(1.28));
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.1);
  gl_FragColor = vec4(c, 1.0);
}`;

const RAD = Math.PI / 180;
const FULL = [0, 0, 1, 1];
const GRID = 64;              // patch subdivisions
const MAX_TILES = 20;         // tiles kept on the GPU
const MAX_LOADS = 4;          // parallel tile downloads

export const LIMITS = { minFov: 12, maxFov: 110 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

export class PanoramaRenderer {
  constructor(canvas, { src, cols, rows, view, onView, onReady, onError }) {
    Object.assign(this, { canvas, src, cols, rows, onView, onReady, onError });
    this.view = { ...view };
    this.target = null;       // view being eased towards
    this.velocity = { yaw: 0, pitch: 0 };
    this.spin = 0;            // auto-rotate, degrees per second
    this.abort = new AbortController();
    this.frame = 0;
    this.last = 0;

    const { signal } = this.abort;
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal });
    canvas.addEventListener('webglcontextrestored', () => this.start(), { signal });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.start();
  }

  start() {
    const gl = (this.gl =
      this.canvas.getContext('webgl2', { antialias: false, alpha: false }));
    this.tiles = new Map();   // "row_col" -> { texture, state, used }
    this.loads = 0;
    this.layers = [];
    if (!gl) return this.onError?.('This browser has WebGL turned off, so the 360° view cannot be shown.');

    const program = (this.program = gl.createProgram());
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    this.u = Object.fromEntries(
      ['rect', 'right', 'up', 'fwd', 'tanFov'].map((n) => [n, gl.getUniformLocation(program, n)]),
    );

    const points = [];
    const index = [];
    for (let y = 0; y <= GRID; y++)
      for (let x = 0; x <= GRID; x++) {
        points.push(x / GRID, y / GRID);
        if (x < GRID && y < GRID) {
          const a = y * (GRID + 1) + x, b = a + GRID + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    this.count = index.length;
    this.buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'uv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.resize();
    this.loadLayers();
  }

  async loadLayers() {
    // The preview is optional: if it fails the base still appears.
    const preview = this.loadTexture(panoramaUrl(this.src, 'preview.jpg'))
      .then((t) => { if (!this.layers[1]) { this.layers[0] = t; this.draw(); } })
      .catch(() => {});
    try {
      this.layers[1] = await this.loadTexture(panoramaUrl(this.src, 'base.jpg'));
      await preview;
      this.onReady?.();
      this.draw();
    } catch (e) {
      if (!this.abort.signal.aborted) this.onError?.('The panorama could not be loaded. Check your connection and reload.');
    }
  }

  async loadTexture(url) {
    const { gl } = this;
    const { signal } = this.abort;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const bitmap = await createImageBitmap(await res.blob());
    if (signal.aborted) { bitmap.close(); throw new Error('aborted'); }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bitmap.close();
    return texture;
  }

  resize() {
    const { canvas } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    this.render();
  }

  // Camera basis and half-angle tangents. `fov` spans the longer screen side,
  // so phones in portrait and wide monitors both get a natural view.
  camera(view = this.view) {
    const { width: w, height: h } = this.canvas;
    const y = view.yaw * RAD, p = view.pitch * RAD;
    const t = Math.tan((view.fov * RAD) / 2), side = Math.max(w, h);
    return {
      right: [Math.cos(y), 0, Math.sin(y)],
      up: [-Math.sin(p) * Math.sin(y), Math.cos(p), Math.sin(p) * Math.cos(y)],
      fwd: [Math.cos(p) * Math.sin(y), Math.sin(p), -Math.cos(p) * Math.cos(y)],
      tan: [(t * w) / side, (t * h) / side],
    };
  }

  /* directions ↔ CSS pixels on the canvas, for anything drawn over the photo */
  projector() {
    const { right, up, fwd, tan } = this.camera();
    const w = this.canvas.clientWidth / 2, h = this.canvas.clientHeight / 2;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return {
      focal: w / tan[0],      // pixels covered by one metre, one metre away
      toCamera: (d) => [dot(right, d), dot(up, d), dot(fwd, d)],
      toScreen: ([x, y, z]) => [w + (x / z / tan[0]) * w, h - (y / z / tan[1]) * h],
    };
  }

  unproject(px, py) {
    const { right, up, fwd, tan } = this.camera();
    const x = ((px / this.canvas.clientWidth) * 2 - 1) * tan[0];
    const y = (1 - (py / this.canvas.clientHeight) * 2) * tan[1];
    const d = fwd.map((f, i) => f + right[i] * x + up[i] * y);
    const l = Math.hypot(...d);
    return d.map((v) => v / l);
  }

  degreesPerPixel() {
    const side = Math.max(this.canvas.clientWidth, this.canvas.clientHeight, 1);
    return (2 * Math.tan((this.view.fov * RAD) / 2)) / side / RAD;
  }

  // ---- movement -------------------------------------------------------

  setView(next) {
    const v = { ...this.view, ...next };
    this.view = {
      yaw: wrap(v.yaw),
      pitch: clamp(v.pitch, -90, 90),
      fov: clamp(v.fov, LIMITS.minFov, LIMITS.maxFov),
    };
    this.draw();
  }

  dragBy(dx, dy) {
    const k = this.degreesPerPixel();
    const yaw = (-dx * k) / Math.max(0.25, Math.cos(this.view.pitch * RAD));
    this.target = null;
    this.setView({ yaw: this.view.yaw + yaw, pitch: this.view.pitch + dy * k });
    return { yaw, pitch: dy * k };
  }

  fling(yaw, pitch) { this.velocity = { yaw, pitch }; this.draw(); }

  stop() { this.velocity = { yaw: 0, pitch: 0 }; this.target = null; }

  easeTo(next) {
    const from = this.target ?? this.view;
    this.velocity = { yaw: 0, pitch: 0 };
    this.target = { ...from, ...next };
    this.target.pitch = clamp(this.target.pitch, -90, 90);
    this.target.fov = clamp(this.target.fov, LIMITS.minFov, LIMITS.maxFov);
    this.draw();
  }

  zoomBy(factor) { this.easeTo({ fov: (this.target ?? this.view).fov * factor }); }

  setSpin(degreesPerSecond) { this.spin = degreesPerSecond; this.draw(); }

  // ---- drawing --------------------------------------------------------

  draw() {
    if (!this.frame) this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  tick(now) {
    this.frame = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    const v = this.view;
    let moving = false;

    if (this.target) {
      const k = 1 - Math.exp(-9 * dt), t = this.target;
      const d = [wrap(t.yaw - v.yaw), t.pitch - v.pitch, t.fov - v.fov];
      moving = d.some((x) => Math.abs(x) > 0.02);
      const s = moving ? k : 1;
      this.setView({ yaw: v.yaw + d[0] * s, pitch: v.pitch + d[1] * s, fov: v.fov + d[2] * s });
      if (!moving) this.target = null;
    } else if (Math.hypot(this.velocity.yaw, this.velocity.pitch) > 0.3) {
      const { yaw, pitch } = this.velocity, decay = Math.exp(-4 * dt);
      this.setView({ yaw: v.yaw + yaw * dt, pitch: v.pitch + pitch * dt });
      this.velocity = { yaw: yaw * decay, pitch: pitch * decay };
      moving = true;
    } else if (this.spin) {
      this.setView({ yaw: v.yaw + this.spin * dt });
      moving = true;
    }

    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.render();
    this.last = moving ? now : 0;
    if (moving) this.draw();
  }

  render() {
    const { gl, u, canvas } = this;
    if (!gl || gl.isContextLost()) return;
    const cam = this.camera();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform3fv(u.right, cam.right);
    gl.uniform3fv(u.up, cam.up);
    gl.uniform3fv(u.fwd, cam.fwd);
    gl.uniform2fv(u.tanFov, cam.tan);

    const patch = (texture, rect) => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4fv(u.rect, rect);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    };
    const back = this.layers[1] ?? this.layers[0];
    if (back) patch(back, FULL);

    if (this.layers[1]) {
      const visible = this.visibleTiles(cam);
      for (const id of visible) {
        const tile = this.tiles.get(id);
        if (tile?.texture) {
          const [r, c] = id.split('_').map(Number);
          patch(tile.texture, [c / this.cols, r / this.rows, (c + 1) / this.cols, (r + 1) / this.rows]);
        }
      }
      this.requestTiles(visible);
    }
    this.onView?.(this.view, this);
  }

  // Cast a grid of rays through the screen and note which tiles they hit,
  // centre first. Returns nothing while the base image is sharp enough.
  visibleTiles({ right, up, fwd, tan }) {
    const pxPerDeg = (Math.max(this.canvas.width, this.canvas.height) / (2 * Math.tan((this.view.fov * RAD) / 2))) * RAD;
    if (pxPerDeg < (4096 / 360) * 1.1) return [];
    const N = 12, hits = new Map();
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const x = (i / N) * 2 - 1, y = (j / N) * 2 - 1;
        const d = fwd.map((f, k) => f + right[k] * x * tan[0] + up[k] * y * tan[1]);
        const yaw = Math.atan2(d[0], -d[2]), pitch = Math.asin(d[1] / Math.hypot(...d));
        const c = Math.min(this.cols - 1, Math.floor((yaw / (2 * Math.PI) + 0.5) * this.cols));
        const r = Math.min(this.rows - 1, Math.floor((0.5 - pitch / Math.PI) * this.rows));
        const id = `${r}_${c}`;
        hits.set(id, Math.min(hits.get(id) ?? Infinity, x * x + y * y));
      }
    return [...hits].sort((a, b) => a[1] - b[1]).map(([id]) => id).slice(0, MAX_TILES);
  }

  requestTiles(visible) {
    const now = performance.now();
    for (const id of visible) {
      const tile = this.tiles.get(id);
      if (tile) { tile.used = now; continue; }
      if (this.loads >= MAX_LOADS) continue;
      const entry = { texture: null, used: now };
      const { tiles } = this;
      tiles.set(id, entry);
      this.loads++;
      this.loadTexture(panoramaUrl(this.src, `tiles/${id}.jpg`))
        .then((texture) => { entry.texture = texture; })
        .catch(() => {})      // the base image stays visible underneath
        .finally(() => {
          if (tiles !== this.tiles || this.abort.signal.aborted) return;
          this.loads--;
          this.evict();
          this.draw();
        });
    }
  }

  evict() {
    const loaded = [...this.tiles].filter(([, t]) => t.texture).sort((a, b) => a[1].used - b[1].used);
    while (loaded.length > MAX_TILES) {
      const [id, tile] = loaded.shift();
      this.gl.deleteTexture(tile.texture);
      this.tiles.delete(id);
    }
  }

  destroy() {
    this.abort.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    const { gl } = this;
    if (!gl) return;
    for (const t of [...this.layers, ...[...this.tiles.values()].map((x) => x.texture)]) if (t) gl.deleteTexture(t);
    this.buffers.forEach((b) => gl.deleteBuffer(b));
    gl.deleteProgram(this.program);
  }
}
