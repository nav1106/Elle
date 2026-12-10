/**
 * Elle in 3D, drawn as scanlines.
 *
 * Pass 1 ray-marches a round baby elephant (signed distance fields) into a
 * small grid: one texel per scanline cell, holding brightness, material,
 * ground shadow and coverage. Pass 2 draws that grid as horizontal lines on
 * the full-size canvas: lit cells become thick lines, shaded cells thin,
 * broken lines, so the volume reads the way the cat in inspo/animal.jpg does.
 */

const SCENE = /* glsl */ `
precision highp float;
uniform vec2 uGrid;   // cols, rows
uniform vec2 uCell;   // cell width, line pitch (device px)
uniform vec4 uView;   // W, H, S, px per world unit
uniform float uTime, uBlink, uEar, uBreath, uCamYaw;
uniform vec2 uHead;   // head yaw, head pitch

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float sdE(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdC(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

const vec3 PIV = vec3(-0.32, 0.16, 0.0);
const vec3 HC = vec3(-0.66, 0.32, 0.0);   // head centre
const vec3 HR = vec3(0.6, 0.6, 0.6);    // head radii
vec3 headSpace(vec3 p) {
  vec3 q = p - PIV;
  q.xz = rot(uHead.x) * q.xz;
  q.xy = rot(uHead.y) * q.xy;
  return q + PIV;
}

// x: distance, y: 1 skin, 2 ear
vec2 map(vec3 p) {
  vec3 bp = p - vec3(0.24, -0.16, 0.0);
  bp.y /= uBreath;
  float d = sdE(bp, vec3(0.66, 0.62, 0.62));

  float legs = sdC(p, vec3(-0.1, -0.5, 0.3), vec3(-0.1, -0.84, 0.31), 0.22, 0.21);
  legs = min(legs, sdC(p, vec3(-0.1, -0.5, -0.3), vec3(-0.1, -0.84, -0.31), 0.22, 0.21));
  legs = min(legs, sdC(p, vec3(0.6, -0.5, 0.3), vec3(0.6, -0.84, 0.31), 0.22, 0.21));
  legs = min(legs, sdC(p, vec3(0.6, -0.5, -0.3), vec3(0.6, -0.84, -0.31), 0.22, 0.21));
  d = smin(d, legs, 0.14);

  float wag = 0.08 * sin(uTime * 2.3);
  d = smin(d, sdC(p, vec3(0.88, -0.06, 0.0), vec3(1.02, -0.32, wag), 0.05, 0.035), 0.05);

  vec3 h = headSpace(p);
  float hd = sdE(h - HC, HR);
  float sw = 0.05 * sin(uTime * 1.25);
  float cu = 0.04 * sin(uTime * 0.9 + 1.0);
  vec3 t0 = vec3(-1.14, 0.08, 0.06), t1 = vec3(-1.32, -0.12, 0.1 + sw * 0.5);
  vec3 t2 = vec3(-1.35, -0.34, 0.12 + sw), t3 = vec3(-1.24, -0.47 + cu, 0.13 + sw), t4 = vec3(-1.12, -0.4 + cu * 1.5, 0.13 + sw * 0.8);
  float tr = sdC(h, t0, t1, 0.2, 0.16);
  tr = min(tr, sdC(h, t1, t2, 0.16, 0.135));
  tr = min(tr, sdC(h, t2, t3, 0.135, 0.115));
  tr = min(tr, sdC(h, t3, t4, 0.115, 0.1));
  hd = smin(hd, tr, 0.12);
  d = smin(d, hd, 0.18);
  vec2 res = vec2(d, 1.0);

  vec3 e = h - vec3(-0.42, 0.3, 0.0);
  e.z = abs(e.z) - 0.42;
  e.xz = rot(0.55 + uEar) * e.xz;
  float ear = sdE(e - vec3(0.0, 0.0, 0.3), vec3(0.06, 0.46, 0.42));
  if (ear < res.x) res = vec2(ear, 2.0);
  return res;
}

vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.0025;
  return normalize(k.xyy * map(p + k.xyy * h).x + k.yyx * map(p + k.yyx * h).x +
                   k.yxy * map(p + k.yxy * h).x + k.xxx * map(p + k.xxx * h).x);
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  float rowTop = uGrid.y - 1.0 - cell.y;
  float sx = (cell.x + 0.5) * uCell.x;
  float sy = (rowTop + 0.5) * uCell.y;
  float u = (sx - uView.x * 0.5) / uView.w;
  float v = ((uView.y - uView.z * 0.5) - sy) / uView.w;

  float cp = 0.2;
  vec3 cd = vec3(-sin(uCamYaw) * cos(cp), sin(cp), cos(uCamYaw) * cos(cp));
  vec3 f = -cd;
  vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(r, f);
  vec3 ro = vec3(0.14, -0.06, 0.0) + cd * 6.0 + r * u + up * v;
  vec3 rd = f;

  float t = 3.0, hit = 0.0, mat = 0.0;
  for (int i = 0; i < 90; i++) {
    vec2 m = map(ro + rd * t);
    if (m.x < 0.002) { hit = 1.0; mat = m.y; break; }
    t += m.x;
    if (t > 10.0) break;
  }

  if (hit < 0.5) {
    float tg = (-1.07 - ro.y) / rd.y;
    vec3 gp = ro + rd * tg;
    float s = 1.0 - length((gp.xz - vec2(0.3, 0.0)) / vec2(1.3, 0.62));
    gl_FragColor = vec4(0.0, 0.0, smoothstep(0.0, 0.7, s) * 0.9, 0.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n = normalAt(p);
  vec3 L = normalize(vec3(-0.6, 0.78, 0.55));
  float dif = clamp((dot(n, L) + 0.25) / 1.25, 0.0, 1.0);
  float ao = 1.0, sc = 1.0;
  for (int i = 1; i <= 4; i++) {
    float hh = 0.06 * float(i);
    ao -= (hh - map(p + n * hh).x) * sc;
    sc *= 0.7;
  }
  ao = clamp(ao, 0.0, 1.0);
  float facing = max(dot(n, -rd), 0.0);
  float b = 0.06 + 0.94 * dif * mix(0.55, 1.0, ao);
  b *= mix(0.5, 1.0, smoothstep(0.0, 0.4, facing));   // contours go thin
  b = clamp(b, 0.0, 1.0);

  // decals on the head, placed by direction from its centre: eyes, glints, cheeks (mirrored)
  vec3 hp = headSpace(p);
  hp.z = abs(hp.z);
  vec3 dir = normalize((hp - HC) / HR);
  float id = 0.0;
  vec3 ed = normalize(vec3(-0.78, 0.3, 0.55));
  vec3 de = dir - ed;
  de.y /= max(uBlink, 0.08);
  if (length(de) < 0.13) id = 2.0;
  if (uBlink > 0.6 && length(dir - normalize(ed + vec3(-0.02, 0.07, 0.03))) < 0.042) id = 3.0;
  if (id == 0.0 && length(dir - normalize(vec3(-0.72, -0.12, 0.7))) < 0.13) id = 4.0;
  if (mat == 2.0 && id == 0.0) b *= 0.92;

  gl_FragColor = vec4(b, id / 4.0, 0.0, 1.0);
}
`;

const LINES = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uGrid, uCell, uSize;
uniform float uIntro, uGhost, uBeam, uS;
uniform vec3 cInk, cMoon, cDecant;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec4 cellAt(float col, float row) {
  if (col < 0.0 || col >= uGrid.x || row < 0.0 || row >= uGrid.y) return vec4(0.0);
  return texture2D(uTex, vec2((col + 0.5) / uGrid.x, (uGrid.y - 1.0 - row + 0.5) / uGrid.y));
}

void main() {
  float P = uCell.y;
  float py = uSize.y - gl_FragCoord.y;
  float row = floor(py / P);
  float dy = abs(py - row * P - P * 0.5);

  // rows slide in from the right, top first, each with its own delay
  float rh = hash(vec2(row, 7.0));
  float pr = clamp((uIntro - (row / uGrid.y) * 0.55 - rh * 0.35) / 0.9, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - pr, 4.0);
  float x = gl_FragCoord.x - (1.0 - e) * uSize.x * (0.25 + 0.35 * rh);
  float col = floor(x / uCell.x);
  vec4 c = cellAt(col, row);

  vec3 color = cInk;
  float a = 0.0;
  if (c.a > 0.5) {
    float b = c.r;
    float id = floor(c.g * 4.0 + 0.5);
    if (id != 2.0) {
      float th = id == 3.0 ? P * 0.8 : P * (0.16 + 0.66 * b);
      if (id < 2.5 && b < 0.26 && hash(vec2(floor(col / 4.0), row)) > b * 3.0 + 0.15) th = 0.0;
      a = clamp(th * 0.5 - dy + 0.5, 0.0, 1.0);
      color = mix(cMoon, cInk, smoothstep(0.2, 0.85, b));
      color = mix(color, cDecant, 0.3 * smoothstep(0.3, 0.55, b) * (1.0 - smoothstep(0.6, 0.85, b)));
      if (id == 4.0) color = cDecant;
      if (id == 3.0) color = vec3(1.0);
    }
    a *= 0.96 * e;
    if (uBeam > -1.0) {
      if (abs(row * P - uBeam) < uS * 0.05) { color = cDecant; a = min(1.0, a * 1.6); }
      else a *= 0.5;
    }
  } else {
    if (uGhost > 0.5) {
      float gc = col - floor(uS * 0.09 / uCell.x);
      float gr = row + floor(uS * 0.06 / P);
      float ga = cellAt(gc, gr).a;
      if (ga < 0.5 && hash(vec2(gr, 3.0)) > 0.7) {
        for (int k = 1; k <= 14; k++) {
          if (cellAt(gc - float(k) * 3.0, gr).a > 0.5) { ga = 1.0 - float(k) / 15.0; break; }
        }
      }
      a = ga * clamp(P * 0.17 - dy + 0.5, 0.0, 1.0) * 0.3 * e;
      color = cMoon;
    }
    if (a < 0.01 && c.b > 0.02) {
      a = clamp(P * (0.06 + 0.22 * c.b) - dy + 0.5, 0.0, 1.0) * 0.6 * e;
      color = cMoon;
    }
  }
  gl_FragColor = vec4(color * a, a);
}
`;

const QUAD = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

export type Pose = {
  time: number;
  intro: number;       // seconds since the lines started assembling; large = settled
  headYaw: number;
  headPitch: number;
  blink: number;       // 1 open, 0 shut
  ear: number;
  breath: number;
  camYaw: number;
  beam: number;        // reading beam, px from the top; -2 = off
};

type Uniforms = Record<string, WebGLUniformLocation | null>;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

export function createElephant(canvas: HTMLCanvasElement, opts: { ghost: boolean }) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    return s;
  };
  const program = (frag: string, names: string[]) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, QUAD));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    const u: Uniforms = {};
    for (const n of names) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  };

  let scene: ReturnType<typeof program>, lines: ReturnType<typeof program>;
  try {
    scene = program(SCENE, ["uGrid", "uCell", "uView", "uTime", "uBlink", "uEar", "uBreath", "uCamYaw", "uHead"]);
    lines = program(LINES, ["uTex", "uGrid", "uCell", "uSize", "uIntro", "uGhost", "uBeam", "uS", "cInk", "cMoon", "cDecant"]);
  } catch {
    return null;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  let W = 1, H = 1, S = 1, P = 6, Q = 3, cols = 1, rows = 1;

  const resize = (w: number, h: number, dpr: number, pitchCss: number) => {
    W = Math.max(1, Math.round(w * dpr));
    H = Math.max(1, Math.round(h * dpr));
    canvas.width = W;
    canvas.height = H;
    S = Math.min(W, H);
    P = Math.max(3, Math.round(pitchCss * dpr));
    Q = Math.max(2, Math.round(P * 0.5));
    cols = Math.ceil(W / Q);
    rows = Math.ceil(H / P);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  const ink = rgb("#f0d9e4"), moon = rgb("#806c79"), decant = rgb("#c1a0ac");

  const draw = (pose: Pose) => {
    // pass 1: the elephant into the cell grid
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(scene.p);
    const su = scene.u;
    gl.uniform2f(su.uGrid, cols, rows);
    gl.uniform2f(su.uCell, Q, P);
    gl.uniform4f(su.uView, W, H, S, S / 2.85);
    gl.uniform1f(su.uTime, pose.time);
    gl.uniform1f(su.uBlink, pose.blink);
    gl.uniform1f(su.uEar, pose.ear);
    gl.uniform1f(su.uBreath, pose.breath);
    gl.uniform1f(su.uCamYaw, pose.camYaw);
    gl.uniform2f(su.uHead, pose.headYaw, pose.headPitch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // pass 2: the grid as scanlines
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(lines.p);
    const lu = lines.u;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(lu.uTex, 0);
    gl.uniform2f(lu.uGrid, cols, rows);
    gl.uniform2f(lu.uCell, Q, P);
    gl.uniform2f(lu.uSize, W, H);
    gl.uniform1f(lu.uIntro, pose.intro);
    gl.uniform1f(lu.uGhost, opts.ghost ? 1 : 0);
    gl.uniform1f(lu.uBeam, pose.beam);
    gl.uniform1f(lu.uS, S);
    gl.uniform3fv(lu.cInk, ink);
    gl.uniform3fv(lu.cMoon, moon);
    gl.uniform3fv(lu.cDecant, decant);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const destroy = () => {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    gl.deleteBuffer(buf);
    gl.deleteProgram(scene.p);
    gl.deleteProgram(lines.p);
  };

  return { resize, draw, destroy, size: () => ({ W, H, S }) };
}
