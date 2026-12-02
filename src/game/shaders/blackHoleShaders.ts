export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const NOISE_BAKE_FRAG = /* glsl */ `
varying vec2 vUv;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(mod(i, per));
  float b = hash(mod(i + vec2(1.0, 0.0), per));
  float c = hash(mod(i + vec2(0.0, 1.0), per));
  float d = hash(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 uv, vec2 freq, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int o = 0; o < 7; o++) {
    if (o >= oct) break;
    s += a * vnoise(uv * freq, freq);
    n += a;
    a *= 0.5;
    freq *= 2.0;
  }
  return s / n;
}
void main() {
  vec2 uv = vUv;
  vec2 w = vec2(fbm(uv, vec2(2.0, 5.0), 3), fbm(uv + 0.37, vec2(3.0, 4.0), 3)) - 0.5;
  vec2 q = uv + vec2(w.x * 0.14, w.y * 0.06);
  gl_FragColor = vec4(
    fbm(q, vec2(2.0, 16.0), 4),
    fbm(q + 0.21, vec2(5.0, 10.0), 3),
    fbm(uv + 0.63, vec2(2.0, 3.0), 3),
    fbm(q + 0.81, vec2(6.0, 28.0), 3)
  );
}
`;

export const BLACKHOLE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999999, 1.0);
}
`;

export const BLACKHOLE_FRAG = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uCamPos;
uniform mat3 uCamRot;
uniform mat3 uDiskToWorld;
uniform float uFovTan, uGStatic, uTime, uStep, uDoppler, uExposure, uPixAng, uStars, uDetail;
uniform float uAtmoDim; // 0 in space -> 1 deep inside planet atmosphere (dims space stars)
uniform float uWarpFlash; // 0..1 hexagonal slipstream flash intensity
uniform int uMaxIter;
uniform sampler2D uNoise;
varying vec2 vUv;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;
const float R_IN = 1.75;
const float R_OUT = 13.5;
const float U_T = 0.08;
const float B_ANA = 8.0;

vec3 gE1, gE2, gCol, gCamP;
float gT, gIncl, gLam, gGcam;

vec3 blackbody(float t) {
  vec3 c = mix(vec3(0.95, 0.22, 0.03), vec3(1.0, 0.56, 0.18), smoothstep(0.1, 0.55, t));
  c = mix(c, vec3(1.0, 0.84, 0.58), smoothstep(0.5, 0.98, t));
  return mix(c, vec3(0.95, 0.97, 1.0), smoothstep(1.05, 1.9, t));
}

float h13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

vec3 starLayer(vec3 d, float pa, float N, float th, float boost) {
  vec3 p = d * N;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = h13(id);
  if (h <= th) return vec3(0.0);
  vec3 o = (vec3(h13(id + 3.1), h13(id + 5.7), h13(id + 9.3)) - 0.5) * 0.78;
  vec3 q = f - o;
  float dd = dot(q, d);
  float r2 = dot(q, q) - dd * dd;
  float w = max(pa * N * 0.45, 0.018);
  float mag = (h - th) / (1.0 - th);
  float pk = min(1.0, pow(0.055 / w, 2.0));
  vec3 tint = mix(vec3(1.0, 0.82, 0.65), vec3(0.75, 0.88, 1.0), h13(id + 11.0));
  return tint * exp(-r2 / (w * w)) * pk * mag * mag * boost;
}

vec3 starsOnly(vec3 d, float pa) {
  vec3 rd = mat3(0.788, -0.474, 0.393, 0.553, 0.823, -0.129, -0.263, 0.313, 0.911) * d;
  vec3 s = starLayer(rd, pa, 56.0, 0.955, 2.6);
  s += starLayer(rd.yzx, pa, 118.0, 0.968, 1.5);
  return s;
}

vec3 nebulaOnly(vec3 d) {
  vec3 rd = mat3(0.788, -0.474, 0.393, 0.553, 0.823, -0.129, -0.263, 0.313, 0.911) * d;
  float gal = exp(-pow(rd.y * 4.2, 2.0));
  float dust = textureLod(uNoise, vec2(atan(rd.z, rd.x) / TAU + 0.5, rd.y * 1.4 + 0.5), 2.5).g;
  return vec3(0.035, 0.048, 0.075) * gal * (0.35 + 0.85 * dust);
}

float uA(float psi, float b) {
  float s = sin(psi), c = cos(psi);
  return s / b + (1.0 + c * c) / (2.0 * b * b);
}

float wA(float psi, float b) {
  float s = sin(psi), c = cos(psi);
  return c / b - s * c / (b * b);
}

float fitPsi(float u, float w, float b) {
  float s0 = u * b, c0 = w * b;
  return atan(s0 - (1.0 + c0 * c0) / (2.0 * b), c0 / (1.0 - u));
}

void diskHit(float u, float w, float phi, float k) {
  if (u <= 1.0 / R_OUT || u >= 1.0 / R_IN || gT < 0.01) return;
  float r = 1.0 / u;
  vec3 P = (cos(phi) * gE1 + sin(phi) * gE2) * r;
  float sinInc = max(gIncl * u * inversesqrt(w * w + u * u), 0.016);
  float x = r / R_IN;
  float F = max(pow(x, -2.75) * (1.0 - inversesqrt(x)) * 16.0, 0.0);
  float fade = (1.0 - smoothstep(6.8, R_OUT, r)) * smoothstep(R_IN, R_IN * 1.15, r);
  float ang = atan(P.z, P.x);
  float om = 2.2 * pow(r, -1.5);
  const float CYC = 16.0;
  float t0 = fract(uTime / CYC);
  float t1 = fract(uTime / CYC + 0.5);
  float bl = abs(2.0 * t0 - 1.0);
  float v = log(r) * 0.72;
  float D = length(P - gCamP);
  float lod = clamp(log2(max(uPixAng * D * 300.0 * u * inversesqrt(sinInc), 1.0)) + 1.15 + k * 1.4, 0.8, 7.0);
  vec2 c0 = vec2((ang + om * (t0 - 0.5) * CYC) / TAU, v);
  vec2 c1 = vec2((ang + om * (t1 - 0.5) * CYC) / TAU + 0.5, v + 0.31);
  vec4 n = mix(textureLod(uNoise, c0, lod), textureLod(uNoise, c1, lod), bl);
  float dens = smoothstep(0.08, 0.92, 0.25 * n.r + 0.45 * n.g + 0.30 * n.b);
  float cl = uDetail * (1.0 - smoothstep(1.2, 3.2, lod));
  if (cl > 0.01) {
    vec4 nd = textureLod(uNoise, vec2(c0.x * 4.0, c0.y * 3.1 + n.g * 0.12), max(lod - 1.5, 0.0));
    dens = clamp(dens * (1.0 + cl * 0.9 * (nd.r + 0.6 * nd.g - 0.8)), 0.0, 1.0);
  }
  float emis = (0.48 + 1.25 * dens) * (0.85 + 0.3 * n.a);
  float beta = min(sqrt(0.5 / max(r - 1.0, 0.3)), 0.78);
  float cosT = clamp(gLam * sqrt(1.0 - u) * u, -1.0, 1.0);
  float gd = sqrt(1.0 - u) * sqrt(1.0 - beta * beta) / (1.0 - beta * cosT);
  float g = pow(gd, uDoppler) * gGcam;
  vec3 S = blackbody(1.04 * pow(F, 0.3) * g) * pow(F, 0.46) * pow(g, 2.0) * emis * fade * 6.0;
  float a = 1.0 - exp(-(0.32 + 1.45 * dens) * fade / sinInc);
  gCol += gT * S * a;
  gT *= 1.0 - a;
}

void main() {
  vec2 q = (vUv * 2.0 - 1.0) * (uRes / min(uRes.x, uRes.y)) * uFovTan;
  vec3 l = normalize(uCamRot * vec3(q, -1.0));
  gGcam = clamp(uGStatic, 0.2, 4.5);

  float rc = length(uCamPos);
  float u0 = 1.0 / rc;
  vec3 e1 = uCamPos / rc;
  float ca = dot(l, e1);
  vec3 pr = l - ca * e1;
  float sa = length(pr);
  vec3 e2 = sa > 1e-6 ? pr / sa : normalize(cross(e1, vec3(0.31, 0.83, 0.47)));
  sa = max(sa, 1e-6);

  float sq = sqrt(max(1.0 - u0, 1e-4));
  float b = rc * sa / sq;
  float w0 = -u0 * sq * ca / sa;
  gE1 = e1;
  gE2 = e2;
  gCamP = uCamPos;
  gIncl = sqrt(e1.y * e1.y + e2.y * e2.y);
  gLam = -b * cross(e1, e2).y;
  gCol = vec3(0.0);
  gT = 1.0;

  float phi0 = atan(-e1.y, e2.y);
  float phiInf = 0.0;
  float psiInf = PI + asin(min(1.0 / b, 1.0));
  bool escaped = false;
  bool passed = w0 > 0.0 || u0 > 0.45;

  if (u0 < U_T && w0 <= 0.0) {
    float th = atan(sa, ca);
    phiInf = th + (1.0 - ca) / max(b, 1e-3);
    escaped = true;
  } else if (u0 < U_T && b >= B_ANA) {
    float psi0 = fitPsi(u0, w0, b);
    float phiEnd = psiInf - psi0;
    float px = mod(phi0, PI);
    if (px < 1e-4) px += PI;
    for (int k = 0; k < 3; k++) {
      if (px >= phiEnd) break;
      float ps = psi0 + px;
      diskHit(uA(ps, b), wA(ps, b), px, float(k));
      px += PI;
    }
    escaped = true;
    phiInf = phiEnd;
  } else {
    float phi = 0.0, u = u0, w = w0;
    if (u0 < U_T) {
      float psi0 = fitPsi(u0, w0, b);
      float bu = b * U_T;
      float psiT = asin(clamp(bu - (2.0 - bu * bu) / (2.0 * b), -1.0, 1.0));
      phi = max(psiT - psi0, 0.0);
      u = U_T;
      w = sqrt(max(1.0 / (b * b) - U_T * U_T * (1.0 - U_T), 0.0));
    }
    float phiX = phi + mod(phi0 - phi, PI);
    if (phiX - phi < 1e-4) phiX += PI;
    float kx = 0.0;
    for (int i = 0; i < 120; i++) {
      if (i >= uMaxIter) break;
      if (u >= 1.0) break;
      if (w < 0.0 && u < U_T) {
        escaped = true;
        break;
      }
      float h = uStep * mix(2.4, 1.0, smoothstep(0.12, 0.5, u));
      h = min(h, 0.12 / max(abs(w), 1e-3));
      bool land = false;
      if (phi + h >= phiX) {
        h = phiX - phi;
        land = true;
      }
      h = max(h, 1e-4);
      float k1u = w, k1w = -u + 1.5 * u * u, uu = u + 0.5 * h * k1u;
      float k2u = w + 0.5 * h * k1w, k2w = -uu + 1.5 * uu * uu;
      uu = u + 0.5 * h * k2u;
      float k3u = w + 0.5 * h * k2w, k3w = -uu + 1.5 * uu * uu;
      uu = u + h * k3u;
      float k4u = w + h * k3w, k4w = -uu + 1.5 * uu * uu;
      u += h * (k1u + 2.0 * (k2u + k3u) + k4u) / 6.0;
      w += h * (k1w + 2.0 * (k2w + k3w) + k4w) / 6.0;
      phi += h;
      if (land) {
        if (u < 1.0 && kx < 4.0) diskHit(u, w, phi, kx);
        kx += 1.0;
        phiX += PI;
        if (gT < 0.01) break;
      }
    }
    if (escaped) {
      float th = atan(u, -w);
      phiInf = phi + th + (1.0 - cos(th)) / max(b, 1e-3);
    }
  }

  float ringW = max(0.035, rc * uPixAng * 1.2);
  gCol += gT * vec3(1.0, 0.8, 0.56) * 1.3 * (0.035 / ringW) * exp(-pow((b - 2.598) / ringW, 2.0)) * step(0.0, w0);

  vec3 toHole = -e1;
  float cosHole = dot(l, toHole);
  vec3 camRight = uCamRot[0];
  vec3 camUp = uCamRot[1];
  float streakY = abs(dot(l - toHole * cosHole, camUp));
  float streakX = abs(dot(l - toHole * cosHole, camRight));
  float farFactor = smoothstep(30.0, 90.0, rc);
  float anamorphic = exp(-streakY * 60.0) * exp(-streakX * 7.0) * smoothstep(0.7, 0.995, cosHole);
  vec3 solarGlow = vec3(0.85, 0.90, 1.0) * anamorphic * 0.22 * farFactor;

  vec3 dirOut = cos(phiInf) * e1 + sin(phiInf) * e2;
  float stretch = passed ? exp(-abs(b - 2.598) * 2.5) : 0.0;
  float starVis = uStars * (1.0 - uAtmoDim * 0.92);
  vec3 gShift = clamp(vec3(gGcam, gGcam * gGcam, gGcam * gGcam * gGcam), 0.0, 8.0);
  vec3 dirW = uDiskToWorld * dirOut;
  vec3 sky = starsOnly(dirW, uPixAng * (1.0 + 6.0 * stretch)) * starVis * gShift;
  vec3 neb = nebulaOnly(dirW) * starVis * gShift;

  vec3 col = (gCol + solarGlow + (escaped ? 1.0 : 0.0) * (gT * sky + neb)) * uExposure;
  col += vec3(0.95, 0.68, 0.25) * uWarpFlash * 1.4;
  float L = dot(col, vec3(0.3, 0.5, 0.2));
  float Lb = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(Lb), clamp(Lb * 0.28, 0.0, 0.74));
  vec3 x = col * 0.8;
  vec3 mapped = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  gl_FragColor = vec4(mapped, 1.0 - exp(-max(L - 0.28, 0.0) * 1.2));
}
`;

export const POST_BLOOM_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime, uBloom, uWarpFlash;
uniform float uHeat;        // 0..1 atmospheric-entry plasma
uniform vec3 uHeatCol;
uniform vec4 uVeil;         // rgb = cloud colour, a = whiteout amount
uniform float uStormStatic; // 0..1 Arrakis Kagomite dust storm interference
uniform float uDamageFlash; // 0..1 red hull impact flash
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  if (uWarpFlash > 0.01) {
    vec3 accum = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float f = float(i) / 6.0;
      vec2 sampleUv = 0.5 + centered * (1.0 - f * 0.14 * uWarpFlash);
      accum += texture2D(uTex, sampleUv).rgb;
    }
    vec3 warped = accum / 6.0;
    warped += vec3(1.0, 0.72, 0.28) * uWarpFlash * 0.55;
    gl_FragColor = vec4(warped, 1.0);
    #include <colorspace_fragment>
    return;
  }

  vec3 base = texture2D(uTex, uv).rgb;
  vec3 b1 = textureLod(uTex, uv, 1.0).rgb;
  base = max(base + (base - b1) * 0.24, 0.0);

  vec4 m2 = textureLod(uTex, uv, 2.2);
  vec4 m3 = textureLod(uTex, uv, 3.4);
  vec4 m4 = textureLod(uTex, uv, 4.8);
  vec4 m5 = textureLod(uTex, uv, 6.0);
  vec3 bloom = (m2.rgb * m2.a * 0.28 + m3.rgb * m3.a * 0.36 + m4.rgb * m4.a * 0.46 + m5.rgb * m5.a * 0.58)
    * vec3(1.0, 0.90, 0.78) * uBloom;

  vec3 col = base + bloom * (1.0 - base * 0.48);

  vec2 c = uv - 0.5;
  c.x *= uRes.x / uRes.y;
  col *= 1.0 - 0.52 * smoothstep(0.25, 1.25, dot(c, c) * 1.45);

  if (uHeat > 0.01) {
    float r = length(c);
    float ang = atan(c.y, c.x);
    float a1 = sin(ang * 13.0 + uTime * 6.0 + r * 8.0) * 0.5 + 0.5;
    float a2 = sin(ang * 37.0 - uTime * 10.0 - r * 13.0 + a1 * 2.0) * 0.5 + 0.5;
    float a3 = sin(ang * 5.0 + uTime * 1.7) * 0.5 + 0.5;
    float streak = 0.25 + pow(a1 * a2, 1.4) * 1.5 * (0.5 + a3);
    float flick = 0.8 + 0.2 * sin(uTime * 29.0 + ang * 3.0);
    float edge = smoothstep(0.34, 1.10, r);
    col += uHeatCol * uHeat * (edge * edge * 0.95 * streak * flick + edge * 0.22);
  }
  if (uVeil.a > 0.005) {
    float wisp = 0.86 + 0.14 * sin(uv.x * 6.3 + uTime * 1.3) * sin(uv.y * 4.7 - uTime * 0.9);
    float billow = 0.5 + 0.5 * sin(uv.x * 3.1 + uTime * 0.7) * sin(uv.y * 2.3 - uTime * 0.5);
    col = mix(col, uVeil.rgb * (0.85 + 0.3 * billow), clamp(uVeil.a * wisp, 0.0, 0.96));
  }
  // Arrakis Kagomite dust storm: golden sand haze + sensor static snow
  if (uStormStatic > 0.01) {
    float grain = hash(uv * uRes * 0.5 + fract(uTime * 19.7) * 251.0);
    float band = sin(uv.y * 140.0 + uTime * 28.0) * 0.5 + 0.5;
    vec3 dustTint = vec3(0.86, 0.56, 0.22);
    col = mix(col, dustTint * (0.55 + 0.45 * grain), uStormStatic * 0.18);
    col += vec3(0.95, 0.72, 0.32) * (grain - 0.5) * uStormStatic * (0.10 + 0.06 * band);
  }
  // Peripheral red impact pulse on hull hit
  if (uDamageFlash > 0.01) {
    float edge = smoothstep(0.32, 1.05, length(c));
    col += vec3(0.95, 0.16, 0.12) * edge * uDamageFlash * 0.55;
  }

  col += (hash(uv * uRes + fract(uTime * 7.31) * 113.0) - 0.5) * 0.008;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
}
`;
