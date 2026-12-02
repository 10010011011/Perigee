import * as THREE from 'three';

export interface HexWarpPortal {
  group: THREE.Group;
  isOpen: boolean;
  engaged: boolean;
  openProgress: number;
  destinationId: string | null;
  worldPos: THREE.Vector3;
  radius: number;
  openAt: (pos: THREE.Vector3, lookAtPos: THREE.Vector3, destinationId: string, accentHex: string) => void;
  close: () => void;
  update: (dt: number, time: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
}

const PORTAL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PORTAL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpen;
uniform float uEngaged;
uniform vec3 uAccent;
varying vec2 vUv;

const vec2 HR = vec2(1.0, 1.7320508);

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(float x, float s) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash21(vec2(i, s)), hash21(vec2(i + 1.0, s)), f);
}
float hexD(vec2 p) {
  p = abs(p);
  return max(dot(p, vec2(0.5, 0.8660254)), p.x);
}
vec4 hexCell(vec2 p) {
  vec2 h = HR * 0.5;
  vec2 a = mod(p, HR) - h;
  vec2 b = mod(p - h, HR) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  return vec4(gv, p - gv);
}

void main() {
  vec2 p = vUv * 3.2;
  float rQuad = length(vUv);
  vec4 hc = hexCell(p);
  vec2 gv = hc.xy;
  vec2 id = hc.zw;
  float ring = floor(hexD(id) + 0.5);
  float rnd = hash21(id + 3.7);
  float alive = ring < 0.5 ? 1.0 : (ring < 2.5 ? step(0.16 + 0.11 * ring, rnd) : 0.0);

  float tOpen = ring * 0.20 + rnd * 0.22;
  float c = clamp((uOpen * 1.75 - tOpen) * 2.4, 0.0, 1.0) * alive;
  float flick = 0.80 + 0.20 * sin(uTime * (5.0 + rnd * 7.0) + rnd * 40.0);

  float hd = hexD(gv) / 0.5;
  float edge = exp(-abs(hd - 0.93) * 40.0);
  float halo = exp(-abs(hd - 0.93) * 6.5) * 0.32;
  float inside = 1.0 - smoothstep(0.90, 0.99, hd);

  vec3 gold = vec3(1.0, 0.80, 0.22);
  vec3 white = vec3(1.0, 0.96, 0.82);
  vec3 cyan = mix(vec3(0.18, 0.84, 1.0), uAccent, 0.22);

  vec3 col = vec3(0.0);
  float k = c * flick;

  col += (gold * edge * 2.1 + white * edge * edge * 0.8 + gold * halo * 1.3) * k;

  vec4 sc = hexCell(gv * 9.0);
  float dots = smoothstep(0.30, 0.18, length(sc.xy));
  vec2 tp = gv * 7.0;
  float l1 = abs(fract(tp.x) - 0.5);
  float l2 = abs(fract(dot(tp, vec2(0.5, 0.866))) - 0.5);
  float l3 = abs(fract(dot(tp, vec2(-0.5, 0.866))) - 0.5);
  float grid = smoothstep(0.055, 0.0, min(l1, min(l2, l3)));
  float meshAmt = ring < 0.5 ? 0.0 : 1.0;
  col += cyan * (dots * 0.62 * meshAmt + grid * 0.16) * inside * k;
  col += cyan * 0.07 * inside * k * meshAmt;

  if (ring < 0.5) {
    float rings = 0.5 + 0.5 * sin(hd * 17.0 - uTime * 4.2);
    float swirl = 0.5 + 0.5 * sin(atan(gv.y, gv.x) * 6.0 + hd * 9.0 - uTime * 2.6);
    vec3 core = mix(cyan * 0.85, white * 1.25, smoothstep(0.95, 0.0, hd));
    col += core * (0.55 + 0.6 * rings + 0.3 * swirl) * inside * k;
    col += (white * 1.9 + gold * 0.6) * uEngaged * smoothstep(1.0, 0.0, hd) * inside * c;
  }

  float arcSeed = hash21(id + floor(uTime * 8.0 + rnd * 3.0));
  float on = step(0.80, arcSeed);
  float ang = atan(gv.y, gv.x);
  float jit = (vnoise(ang * 7.0 + uTime * 26.0 + rnd * 50.0, rnd) - 0.5) * 0.07;
  float arc = exp(-abs(hd - 0.93 + jit) * 150.0) * on;
  col += (gold * 1.7 + white * 1.2) * arc * c;

  vec2 q = vUv;
  float theta = atan(q.y, q.x);
  float r = length(q);
  float bolts = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float seed = floor(uTime * 3.5 + fi * 1.7);
    float a0 = hash21(vec2(seed, fi + 2.0)) * 6.2831853;
    float d = theta - a0;
    d = atan(sin(d), cos(d));
    float jag = (vnoise(r * 22.0 + uTime * 40.0 + fi * 9.0, fi) - 0.5) * 0.07;
    float lat = abs(d * r + jag * (0.3 + r));
    float vis = step(0.45, hash21(vec2(seed, fi + 9.0)));
    bolts += exp(-lat * 150.0) * smoothstep(0.30, 0.62, r) * (1.0 - smoothstep(0.80, 0.98, r)) * vis;
  }
  col += (gold * 1.5 + white) * bolts * smoothstep(0.1, 0.9, uOpen);

  col *= 1.0 - smoothstep(0.86, 1.0, rQuad);
  float master = smoothstep(0.0, 0.12, uOpen);
  col *= master;
  gl_FragColor = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
}
`;

export function createHexWarpPortal(): HexWarpPortal {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 5;

  const APERTURE = 72;
  const QUAD_HALF = APERTURE * 6.4;

  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: PORTAL_VERT,
    fragmentShader: PORTAL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uEngaged: { value: 0 },
      uAccent: { value: new THREE.Color(0x56dcff) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  group.add(mesh);

  const worldPos = new THREE.Vector3();
  const state: HexWarpPortal = {
    group,
    isOpen: false,
    engaged: false,
    openProgress: 0,
    destinationId: null,
    worldPos,
    radius: APERTURE,

    openAt(pos: THREE.Vector3, _lookAtPos: THREE.Vector3, destinationId: string, accentHex: string) {
      worldPos.copy(pos);
      state.destinationId = destinationId;
      state.isOpen = true;
      state.engaged = false;
      state.openProgress = 0;
      group.visible = true;
      mat.uniforms.uAccent.value.set(accentHex);
    },

    close() {
      state.isOpen = false;
      state.engaged = false;
      state.destinationId = null;
    },

    update(dt: number, time: number, camPos: THREE.Vector3) {
      const target = state.isOpen ? 1 : 0;
      const rate = state.isOpen ? 1.15 : 5.0;
      state.openProgress += (target - state.openProgress) * (1 - Math.exp(-rate * dt));
      if (state.isOpen) state.openProgress = Math.min(1, state.openProgress + dt * 0.12);

      if (state.openProgress < 0.01 && !state.isOpen) {
        group.visible = false;
        return;
      }
      group.visible = true;
      group.position.copy(worldPos).sub(camPos);
      const dist = group.position.length();
      const visScale = Math.max(1, dist / 1800);
      group.scale.setScalar(QUAD_HALF * visScale);
      group.lookAt(0, 0, 0);

      mat.uniforms.uTime.value = time;
      mat.uniforms.uOpen.value = state.openProgress;
      const e = mat.uniforms.uEngaged;
      e.value += ((state.engaged ? 1 : 0) - e.value) * (1 - Math.exp(-3 * dt));
    },

    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };

  return state;
}
