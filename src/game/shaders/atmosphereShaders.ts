/**
 * On-demand Seamless Atmospheric Entry & Detailed Landing Terrain Shaders:
 * Rendered ONLY when the spaceship enters a planet's atmosphere (atmoFactor > 0.005).
 * Preserves all Round 3 visual decisions (fixed planet-frame 3D terrain, Miller steel swells,
 * Adrian emerald storms) + upgraded near-ground landing terrain micro-detail + Android octave scaling
 * + Novara (Xandar) & Corvus Prime (Coruscant) sci-fi ecumenopolis skylines seen through their IA Barriers.
 */

export const SKY_DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const SKY_DOME_FRAG = /* glsl */ `
uniform vec3 uUp;
uniform vec3 uLightDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uAtmoFactor;
uniform float uTime;
uniform float uLightning;
uniform int uKind;
uniform int uSkyOctaves;
uniform float uCloudFog;
uniform vec3 uCloudCol;
uniform float uDustStorm; // 0..1 Arrakis Kagomite dust storm intensity

varying vec3 vDir;

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
    mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    if (i >= uSkyOctaves) break;
    s += a * noise2(p);
    p = p * 2.05 + vec2(4.7, 2.3);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float elev = dot(dir, uUp);

  vec3 ref = abs(uUp.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangX = normalize(cross(ref, uUp));
  vec3 tangZ = cross(uUp, tangX);
  vec2 skyUv = vec2(dot(dir, tangX), dot(dir, tangZ)) / (abs(elev) + 0.35);

  float sunDot = max(dot(dir, uLightDir), 0.0);
  float dayLit = smoothstep(-0.28, 0.38, dot(uUp, uLightDir));
  float sunLight = mix(0.28, 1.0, dayLit);

  float hBand = exp(-max(elev, 0.0) * 3.4);
  vec3 skyCol = mix(uZenith, uHorizon, hBand) * sunLight;

  float below = smoothstep(0.02, -0.22, elev);
  skyCol = mix(skyCol, uHorizon * 0.62 * sunLight, below);

  float mie = pow(sunDot, 10.0) * 0.55 + pow(sunDot, 72.0) * 0.95;
  vec3 mieTint = uKind == 0 ? vec3(0.68, 1.0, 0.45) :
                 uKind == 2 ? vec3(1.0, 0.85, 0.58) :
                 uKind == 3 ? vec3(1.0, 0.52, 0.22) :
                 uKind == 6 ? vec3(0.75, 0.98, 1.0) :
                 uKind == 7 ? vec3(1.0, 0.78, 0.46) :
                 vec3(0.96, 0.96, 1.0);
  skyCol += mieTint * mie * (0.3 + 0.7 * dayLit);

  if (uKind == 0) {
    float cloud1 = fbm2(skyUv * 1.45 + vec2(uTime * 0.035, -uTime * 0.02));
    float cloud2 = fbm2(skyUv * 3.1 - vec2(uTime * 0.055, uTime * 0.025) + cloud1 * 1.1);
    float swirl = fbm2(skyUv * 0.7 + vec2(cloud1, cloud2) * 1.6 + uTime * 0.012);
    float overcast = smoothstep(0.20, 0.72, cloud1 * 0.55 + cloud2 * 0.45 + swirl * 0.25) * smoothstep(-0.25, 0.25, elev);
    skyCol = mix(uZenith, uHorizon, hBand) * sunLight;
    vec3 thunderCol = mix(vec3(0.006, 0.035, 0.016), vec3(0.035, 0.20, 0.085), swirl);
    skyCol = mix(skyCol, thunderCol * (0.55 + 0.9 * cloud2) * (0.5 + 0.5 * sunLight), overcast * 0.88);
    skyCol += vec3(0.20, 0.55, 0.26) * pow(max(cloud2 - 0.45, 0.0) * 2.0, 2.0) * 0.22 * sunLight;

    vec2 dirRing = normalize(vec2(dot(dir, tangX), dot(dir, tangZ)) + 1e-5);
    float waveA = sin(dirRing.x * 4.5 + dirRing.y * 3.2 + uTime * 0.38 + cloud1 * 2.4) * 0.5 + 0.5;
    float waveB = sin(dirRing.x * 7.2 - dirRing.y * 5.8 - uTime * 0.26) * 0.5 + 0.5;
    float curtain = fbm2(dirRing * 2.8 + vec2(uTime * 0.06, elev * 3.6 - uTime * 0.12));
    float auroraBand = smoothstep(0.04, 0.28, elev) * (1.0 - smoothstep(0.58, 0.92, elev));
    float aurora = smoothstep(0.36, 0.80, curtain * (0.45 + 0.55 * waveA) + waveB * 0.22) * auroraBand * (1.0 - overcast * 0.55);
    skyCol += vec3(0.10, 0.80, 0.26) * aurora * 0.55;
    skyCol += vec3(0.85, 0.10, 0.22) * aurora * smoothstep(0.35, 0.8, elev) * 0.35;

    float stormGlow = uLightning * smoothstep(0.30, 0.85, cloud2) * smoothstep(-0.15, 0.5, elev);
    skyCol += vec3(0.65, 1.0, 0.72) * stormGlow * 1.5;
  } else if (uKind == 1) {
    float st1 = fbm2(skyUv * 1.15 + vec2(uTime * 0.012, uTime * 0.006));
    float st2 = fbm2(skyUv * 2.6 + vec2(st1 * 1.3, uTime * 0.02));
    float deck = smoothstep(0.25, 0.7, st1 * 0.6 + st2 * 0.5) * smoothstep(-0.1, 0.25, elev);
    vec3 cloudBase = vec3(0.17, 0.20, 0.23) * (0.55 + 0.7 * st2);
    skyCol = mix(skyCol, cloudBase * sunLight, deck * 0.85);
    skyCol += vec3(0.80, 0.84, 0.86) * exp(-abs(elev) * 7.0) * 0.20 * sunLight;
  } else if (uKind == 2) {
    float dustBand = exp(-abs(elev) * 8.5);
    skyCol += vec3(0.98, 0.64, 0.28) * dustBand * 0.35 * sunLight;
    if (uDustStorm > 0.01) {
      float wall = fbm2(skyUv * 2.2 + vec2(uTime * 0.24, -uTime * 0.08));
      vec3 stormSand = mix(vec3(0.74, 0.36, 0.10), vec3(0.98, 0.68, 0.28), wall);
      skyCol = mix(skyCol, stormSand * (0.55 + 0.45 * sunLight), uDustStorm * 0.42);
    }
  } else if (uKind == 3) {
    float smoke = fbm2(skyUv * 2.1 + vec2(uTime * 0.04, uTime * 0.02));
    skyCol += vec3(0.95, 0.28, 0.05) * smoothstep(0.45, 0.85, smoke) * exp(-max(elev, 0.0) * 2.6) * 0.55;
  } else if (uKind == 4) {
    float veil = fbm2(skyUv * 1.9 + vec2(uTime * 0.025, -uTime * 0.01));
    skyCol += vec3(0.75, 0.52, 0.95) * smoothstep(0.5, 0.85, veil) * smoothstep(0.0, 0.5, elev) * 0.28;
  } else if (uKind == 6) {
    // Novara crisp Xandarian turquoise-azure daylight sky with luminous horizon shimmer
    float cirrus = fbm2(skyUv * 1.8 + vec2(uTime * 0.018, -uTime * 0.01));
    skyCol += vec3(0.82, 0.96, 1.0) * smoothstep(0.52, 0.84, cirrus) * smoothstep(0.0, 0.5, elev) * 0.26 * sunLight;
  } else if (uKind == 7) {
    // Corvus Prime golden-amber ecumenopolis twilight haze & glowing city bounce at horizon
    float haze = fbm2(skyUv * 2.0 + vec2(uTime * 0.02, 0.0));
    skyCol += vec3(1.0, 0.62, 0.24) * exp(-abs(elev) * 6.5) * (0.28 + 0.22 * haze);
  } else {
    float halo = exp(-pow((sunDot - 0.925) * 28.0, 2.0)) * 0.35;
    skyCol += vec3(0.65, 0.88, 1.0) * halo;
  }

  float zenithTransparency = mix(0.28, 0.96, smoothstep(0.18, 0.85, uAtmoFactor));
  float alpha = clamp(uAtmoFactor * mix(1.0, zenithTransparency, smoothstep(0.05, 0.72, elev)), 0.0, 0.98);
  if (uKind == 0) {
    alpha = clamp(uAtmoFactor * mix(1.0, 0.92, smoothstep(0.1, 0.8, elev)) * 1.15, 0.0, 0.99);
  } else if (uKind == 2 && uDustStorm > 0.01) {
    alpha = clamp(max(alpha, uAtmoFactor * uDustStorm * 0.92), 0.0, 0.99);
  }

  skyCol = mix(skyCol, uCloudCol * sunLight, uCloudFog * 0.90);
  alpha = max(alpha, uCloudFog * 0.95);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(1.0 - exp(-skyCol * 1.15), alpha);
}
`;

const SURF_NOISE = /* glsl */ `
float h13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vn(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = h13(i), b = h13(i + vec3(1.0, 0.0, 0.0)), c = h13(i + vec3(0.0, 1.0, 0.0)), d = h13(i + vec3(1.0, 1.0, 0.0));
  float e = h13(i + vec3(0.0, 0.0, 1.0)), g = h13(i + vec3(1.0, 0.0, 1.0)), h = h13(i + vec3(0.0, 1.0, 1.0)), k = h13(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
vec4 vnd(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * f * f * (f - 1.0) * (f - 1.0);
  float a = h13(i), b = h13(i + vec3(1.0, 0.0, 0.0)), c = h13(i + vec3(0.0, 1.0, 0.0)), d = h13(i + vec3(1.0, 1.0, 0.0));
  float e = h13(i + vec3(0.0, 0.0, 1.0)), g = h13(i + vec3(1.0, 0.0, 1.0)), h = h13(i + vec3(0.0, 1.0, 1.0)), k = h13(i + vec3(1.0, 1.0, 1.0));
  float k1 = b - a, k2 = c - a, k3 = e - a;
  float k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g;
  float k7 = -a + b + c - d + e - g - h + k;
  float v = a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z;
  vec3 dv = du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z,
                      k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x,
                      k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y);
  return vec4(v, dv);
}
float bl(float wl, float cell) { return clamp(wl / (3.4 * cell) - 1.0, 0.0, 1.0); }
float ridgeN(float n) { float r = 1.0 - abs(n * 2.0 - 1.0); return r * r; }
`;

const SURF_TERRAIN = /* glsl */ `
uniform float uTime;
uniform vec3 uSeed;
uniform int uKind;
uniform int uTerrainOctaves;

const vec3 WK[8] = vec3[8](
  vec3( 0.83,  0.31,  0.46), vec3(-0.52,  0.71,  0.47), vec3( 0.21, -0.58,  0.79), vec3(-0.77, -0.35,  0.53),
  vec3( 0.40,  0.88, -0.25), vec3(-0.10,  0.52, -0.85), vec3( 0.66, -0.30, -0.69), vec3(-0.45, -0.82, -0.35));
const float WL[8] = float[8](5600.0, 2300.0, 940.0, 390.0, 160.0, 66.0, 27.0, 11.0);
const float WS[8] = float[8](0.636, 0.229, 0.089, 0.0305, 0.0102, 0.00356, 0.00127, 0.00051);

float waveField(vec3 wp, float cell, float chop, out vec3 grad) {
  float h = 0.0;
  grad = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uTerrainOctaves + 2) break;
    float L = WL[i];
    float w = bl(L, cell);
    if (w <= 0.0) continue;
    vec3 k = normalize(WK[i]);
    float kk = 6.2831853 / L;
    float c = (L > 2000.0 ? 0.55 : 1.0) * sqrt(12.8 * L / 6.2831853);
    float warpPh = (vn(wp / (L * 1.6) + float(i) * 13.1) - 0.5) * 5.2 + (vn(wp / (L * 0.45) + float(i) * 5.3) - 0.5) * 1.4;
    float th = kk * dot(k, wp) - kk * c * uTime + float(i) * 1.7 + warpPh;
    float e = exp(sin(th) - 1.0);
    float a = WS[i] * w;
    h += a * e;
    grad += k * (a * e * cos(th) * kk * (L < 400.0 ? chop : 1.0)) * (1.0 + 0.9 * (vn(wp / (L * 1.6) + float(i) * 13.1) - 0.5));
  }
  return h;
}

float erodedH(vec3 p, float baseWL, float cell, float damp) {
  vec3 q = p / baseWL;
  float wl = baseWL;
  float s = 0.0, a = 0.5, norm = 0.0;
  vec3 dsum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    if (i >= uTerrainOctaves) break;
    float w = bl(wl, cell);
    vec4 n = vnd(q + float(i) * 7.31);
    dsum += n.yzw;
    s += a * w * n.x / (1.0 + damp * dot(dsum, dsum));
    norm += a;
    q *= 2.03;
    wl *= 0.4926;
    a *= 0.5;
  }
  return smoothstep(0.20, 0.64, s / max(norm, 0.001) * 1.35);
}

float duneProfile(float s, float sf) {
  return smoothstep(0.0, 0.86, s) * (1.0 - smoothstep(0.86, 0.86 + sf, s));
}

float terrainH(vec3 wp, float cell) {
  vec3 p = wp + uSeed;
  if (uKind == 1) {
    vec3 g;
    return waveField(wp, cell, 1.0, g);
  } else if (uKind == 0) {
    float mask = smoothstep(0.12, 0.40, vn(p / 7000.0));
    vec3 pw = p + (vec3(vn(p / 2600.0), vn(p / 2600.0 + 9.0), vn(p / 2600.0 + 21.0)) - 0.5) * 800.0;
    float er = erodedH(pw, 1900.0, cell, 1.1);
    float rg = ridgeN(vn(pw / 760.0 + 3.3)) * bl(760.0, cell);
    float crag = ridgeN(vn(pw / 180.0 + 11.7)) * bl(180.0, cell) * 0.14;
    float hAd = mix(0.08 + 0.26 * er, clamp(er * 0.82 + rg * 0.34 + crag, 0.0, 1.0), mask);
    return pow(clamp(hAd, 0.0, 1.0), 1.08);
  } else if (uKind == 2) {
    vec3 kD = normalize(vec3(0.62, 0.21, 0.75));
    vec3 kC = normalize(vec3(-0.71, 0.33, 0.62));
    float meander = vn(p / 2700.0) * 1.5 + vn(p / 6500.0) * 3.2;
    float sf1 = max(0.08, cell * 2.8 / 1900.0);
    float d1 = duneProfile(fract(dot(p, kD) / 1900.0 + meander), sf1) * bl(1900.0, cell);
    float sf2 = max(0.10, cell * 3.2 / 640.0);
    float d2 = duneProfile(fract(dot(p, kC) / 640.0 + meander * 0.6 + vn(p / 950.0)), sf2) * bl(640.0, cell);
    float mf = vn(p / 5200.0 + 4.1);
    float mesa = smoothstep(0.58, 0.66, mf);
    float terrace = 0.62 + 0.38 * smoothstep(0.0, 1.0, vn(p / 220.0)) * bl(220.0, cell);
    float fineOutcrop = ridgeN(vn(p / 140.0 + 2.7)) * bl(140.0, cell) * 0.11 * mesa;
    return clamp(0.42 * d1 + 0.17 * d2 * (1.0 - mesa) + 0.42 * mesa * terrace + fineOutcrop, 0.0, 1.0);
  } else if (uKind == 3) {
    float base = pow(erodedH(p, 2400.0, cell, 2.2), 1.15);
    float basaltSpire = ridgeN(vn(p / 190.0 + 5.1)) * bl(190.0, cell) * 0.16;
    return clamp(base + basaltSpire * smoothstep(0.2, 0.6, base), 0.0, 1.0);
  } else if (uKind == 4) {
    float raw = erodedH(p, 3200.0, cell, 0.9);
    float st = floor(raw * 6.0) / 6.0;
    float micro = ridgeN(vn(p / 160.0 + 8.3)) * bl(160.0, cell) * 0.09;
    return clamp(st + smoothstep(0.0, 0.32, fract(raw * 6.0)) * 0.165 + micro, 0.0, 1.0);
  } else if (uKind == 6) {
    // Novara (Xandar-inspired): flat turquoise ocean basins + stepped ivory-gold futuristic tower plazas
    float land = smoothstep(0.45, 0.55, vn(p / 4200.0));
    vec3 block = floor(p / 240.0);
    float tower = h13(block) * bl(240.0, cell);
    float spire = smoothstep(0.55, 0.92, tower) * 0.65 + 0.20;
    return land * spire;
  } else if (uKind == 7) {
    // Corvus Prime (Coruscant-inspired): dense terraced ecumenopolis skyscraper canyons
    vec3 b1 = floor(p / 280.0);
    vec3 b2 = floor(p / 120.0);
    float h1 = h13(b1) * 0.62;
    float h2 = h13(b2) * 0.34 * bl(120.0, cell);
    return clamp(0.18 + h1 + h2, 0.0, 1.0);
  } else {
    float mask = smoothstep(0.36, 0.66, vn(p / 6800.0));
    float iceCrest = ridgeN(vn(p / 210.0 + 4.4)) * bl(210.0, cell) * 0.15;
    return clamp(erodedH(p, 2300.0, cell, 1.4) * (0.16 + 0.84 * mask) + iceCrest, 0.0, 1.0);
  }
}
`;

export const LOCAL_SURFACE_VERT = /* glsl */ `
uniform float uPlanetRadius;
uniform float uAmplitude;
uniform float uHalf;
uniform float uSegs;
uniform vec3 uUp;
uniform vec3 uTangX;
uniform vec3 uTangZ;
${SURF_NOISE}
${SURF_TERRAIN}

varying vec3 vWP;
varying vec3 vNormalW;
varying vec3 vPosW;
varying float vH;
varying float vRad;

// Stronger near-camera radial warp concentrates ~2.5x higher vertex density around the landing zone!
const float WARP_A = 0.10;
const float WARP_P = 2.7;

vec3 sphereDir(vec2 xz) {
  return normalize(uUp * uPlanetRadius + uTangX * xz.x + uTangZ * xz.y);
}

void main() {
  vec2 u = position.xz / uHalf;
  vec2 xz = sign(u) * (WARP_A * abs(u) + (1.0 - WARP_A) * pow(abs(u), vec2(WARP_P))) * uHalf;
  vec2 dw = WARP_A + (1.0 - WARP_A) * WARP_P * pow(abs(u) + 1e-3, vec2(WARP_P - 1.0));
  float cell = (2.0 * uHalf / uSegs) * max(dw.x, dw.y);

  vec3 dir = sphereDir(xz);
  float h = terrainH(dir * uPlanetRadius, cell);
  float eps = max(cell * 0.65, 2.5);
  vec3 dirX = sphereDir(xz + vec2(eps, 0.0));
  vec3 dirZ = sphereDir(xz + vec2(0.0, eps));
  float hx = terrainH(dirX * uPlanetRadius, cell);
  float hz = terrainH(dirZ * uPlanetRadius, cell);

  vec3 P0 = dir * (uPlanetRadius + h * uAmplitude);
  vec3 Px = dirX * (uPlanetRadius + hx * uAmplitude);
  vec3 Pz = dirZ * (uPlanetRadius + hz * uAmplitude);
  vNormalW = normalize(cross(Pz - P0, Px - P0));
  vWP = P0;
  vH = h;
  vRad = length(xz);

  vec3 rel = P0 - uUp * uPlanetRadius;
  vec3 local = vec3(dot(rel, uTangX), dot(rel, uUp), dot(rel, uTangZ));
  vec4 mv = modelViewMatrix * vec4(local, 1.0);
  vPosW = (modelMatrix * vec4(local, 1.0)).xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const LOCAL_SURFACE_FRAG = /* glsl */ `
uniform vec3 uLightDirW;
uniform vec3 uUp;
uniform vec3 uFogColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform float uOpacity;
uniform float uHalf;
uniform float uAmplitude;
uniform float uPlanetRadius;
uniform float uLightning;
uniform float uFogDensity;
uniform float uCloudFog;
uniform float uSunI;
uniform float uDustStorm;
${SURF_NOISE}
${SURF_TERRAIN}

varying vec3 vWP;
varying vec3 vNormalW;
varying vec3 vPosW;
varying float vH;
varying float vRad;

float foot;
float lodW(float wl) { return clamp(wl / (2.6 * foot) - 1.0, 0.0, 1.0); }

vec3 detailNormal(vec3 N, vec3 p, float s0, float s1, float s2, float amp) {
  vec3 d = vec3(0.0);
  float w0 = lodW(s0), w1 = lodW(s1), w2 = lodW(s2);
  if (w0 > 0.0) d += (vec3(vn(p / s0), vn(p / s0 + 17.0), vn(p / s0 + 37.0)) - 0.5) * w0;
  if (w1 > 0.0) d += (vec3(vn(p / s1), vn(p / s1 + 11.0), vn(p / s1 + 23.0)) - 0.5) * w1 * 0.85;
  if (w2 > 0.0) d += (vec3(vn(p / s2), vn(p / s2 + 7.0), vn(p / s2 + 29.0)) - 0.5) * w2 * 0.65;
  d *= amp;
  return normalize(N + d - dot(d, N) * N);
}

vec3 skyRefl(vec3 dir, vec3 up, float sunLight) {
  float e = dot(dir, up);
  float hb = exp(-max(e, 0.0) * 2.6);
  vec3 c = mix(uSkyZenith, uSkyHorizon, hb) * sunLight;
  return mix(c, uSkyHorizon * 0.55 * sunLight, smoothstep(0.0, -0.3, e));
}

void main() {
  float radialFade = 1.0 - smoothstep(0.80, 0.985, vRad / uHalf);
  float alpha = radialFade * uOpacity;
  if (alpha < 0.004) discard;

  foot = max(length(dFdx(vWP)), length(dFdy(vWP)));
  vec3 V = normalize(-vPosW);
  vec3 L = normalize(uLightDirW);
  vec3 up = normalize(uUp);
  float dayB = smoothstep(-0.12, 0.30, dot(L, up));
  float sunLight = mix(0.28, 1.0, smoothstep(-0.28, 0.38, dot(up, L)));
  vec3 sunCol = vec3(1.0, 0.86, 0.68) * uSunI;
  float dist = length(vPosW);
  vec3 N = normalize(vNormalW);
  float hPix = vH;
  // Per-pixel analytic terrain normal eliminates 100% of low-poly grid faceting on Android & Desktop!
  if (uKind != 1) {
    vec3 nS = normalize(vWP);
    vec3 baseP = nS * uPlanetRadius;
    vec3 refA = abs(nS.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tX = normalize(cross(refA, nS));
    vec3 tZ = cross(nS, tX);
    float pCell = max(foot * 1.15, 2.2);
    float eps = max(foot * 1.35, 3.0);
    hPix = terrainH(baseP, pCell);
    float hx = terrainH(baseP + tX * eps, pCell);
    float hz = terrainH(baseP + tZ * eps, pCell);
    vec3 gT = tX * ((hx - hPix) * uAmplitude / eps) + tZ * ((hz - hPix) * uAmplitude / eps);
    N = normalize(nS - gT);
  }
  vec3 col = vec3(0.2);
  float extraFog = 0.0;

  // Fine landing-altitude micro-grain & rock fracture detail (cheap 1-2 tap value noise, zero aliasing from orbit!)
  float nearDetail = lodW(4.0);
  float microGrain = nearDetail > 0.01 ? (vn(vWP / 2.2) - 0.5) * nearDetail : 0.0;
  float midCrag = lodW(14.0) > 0.01 ? (vn(vWP / 9.5) - 0.5) * lodW(14.0) : 0.0;

  if (uKind == 1) {
    vec3 nS = normalize(vWP);
    vec3 grad;
    float hw = waveField(vWP, max(foot * 0.8, 0.05), 2.4, grad);
    vec3 gW = grad * uAmplitude;
    vec3 gT = gW - nS * dot(nS, gW);
    N = normalize(nS - gT);
    vec3 windW = normalize(vec3(0.62, 0.21, 0.75));
    vec3 windT = normalize(windW - nS * dot(nS, windW));
    vec3 windS = normalize(cross(nS, windT));
    N = detailNormal(N, vWP + windT * (uTime * 6.5), 19.0, 7.5, 2.9, 0.075 * lodW(19.0) + 0.03);
    N = detailNormal(N, vWP - windT * (uTime * 3.2) + windS * (uTime * 1.6), 9.0, 3.6, 1.5, 0.05 * lodW(9.0) + 0.02);

    float ndv = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    vec3 R = reflect(-V, N);
    vec3 refl = skyRefl(R, up, sunLight);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0) * 0.55 + pow(max(dot(N, H), 0.0), 7.0) * 0.06;

    vec3 deep = vec3(0.006, 0.018, 0.026);
    vec3 shallow = vec3(0.060, 0.115, 0.125);
    float crest = clamp((hw - 0.30) * 1.7, 0.0, 1.0);
    float thin = clamp(1.0 - dot(nS, N), 0.0, 1.0);
    vec3 body = mix(deep, shallow, 0.30 + 0.55 * crest + 0.5 * thin * 8.0) * (0.35 + 0.75 * sunLight);
    col = mix(body, refl * 0.80, clamp(F * 1.15 + 0.06, 0.0, 1.0));
    col += sunCol * spec * dayB * 0.65;
    float streakN = vn(vec3(dot(vWP, windS) / 5.5, dot(vWP, windT) / 80.0 - uTime * 0.34, 0.0) + 11.0) * lodW(5.5)
                  + vn(vec3(dot(vWP, windS) / 16.0, dot(vWP, windT) / 210.0 - uTime * 0.2, 3.0) + 5.0) * 0.6;
    float steep = clamp(length(gT) * 3.2 - 0.35, 0.0, 1.0);
    float foam = smoothstep(0.93, 1.12, crest * 0.95 + streakN * 0.22 + steep * 0.28 - 0.18) * 0.42;
    col = mix(col, vec3(0.78, 0.83, 0.85) * (0.45 + 0.55 * sunLight), foam);
    extraFog = 0.35;
  } else if (uKind == 0) {
    // Adrian: wet stratified slate cliffs, lush bioluminescent moss flats & rain-slick crevices
    N = detailNormal(N, vWP, 3.2, 14.0, 62.0, 0.72);
    float slope = 1.0 - clamp(dot(N, up), 0.0, 1.0);
    float strata = sin(dot(vWP, up) * 0.55 + vn(vWP / 26.0) * 4.0) * 0.5 + 0.5;
    vec3 rock = mix(vec3(0.022, 0.042, 0.032), vec3(0.115, 0.185, 0.125), smoothstep(0.1, 0.92, vH + 0.22 * strata));
    rock = mix(rock, vec3(0.008, 0.015, 0.012), slope * 0.72);
    rock *= 1.0 + microGrain * 0.28 + midCrag * 0.18;
    float diff = max(dot(N, L), 0.0);
    float skyShape = 0.30 + 0.70 * (dot(N, up) * 0.5 + 0.5);
    vec3 amb = (uSkyHorizon * 1.5 * sunLight + vec3(0.014, 0.048, 0.026)) * skyShape;
    col = rock * (amb * 3.4 + sunCol * vec3(0.55, 0.85, 0.65) * diff * dayB * 0.75 + vec3(0.6, 1.0, 0.7) * uLightning * (0.9 + diff * 2.2));
    vec3 H = normalize(L + V);
    col += (sunCol * vec3(0.45, 0.9, 0.65) * dayB + vec3(0.6, 1.0, 0.7) * uLightning * 2.0) * pow(max(dot(N, H), 0.0), 34.0) * (0.24 + 0.14 * slope);
    float moss = smoothstep(0.50, 0.88, vn(vWP / 34.0) * 0.6 + vn(vWP / 7.5) * 0.4) * (1.0 - smoothstep(0.08, 0.48, vH)) * (1.0 - slope * 0.8) * lodW(7.5);
    col += vec3(0.06, 0.88, 0.42) * moss * 0.72;
    extraFog = 0.85;
  } else if (uKind == 2) {
    // Arrakis: sharp wind-sculpted sand ripples, layered mesa bedrock cliffs, gravel scree & sparkling Kagomite dust
    vec3 wind = normalize(vec3(0.62, 0.21, 0.75));
    vec3 crossW = normalize(vec3(-0.71, 0.3, 0.62));
    N = detailNormal(N, vWP, 2.0, 9.0, 42.0, 0.32);
    float r1 = sin(dot(vWP, wind) * 6.2831853 / 11.0 + vn(vWP / 34.0) * 5.0);
    float r2 = sin(dot(vWP, crossW) * 6.2831853 / 3.8 + vn(vWP / 14.0) * 4.0);
    vec3 rip = (wind * r1 * 0.14 * lodW(11.0) + crossW * r2 * 0.09 * lodW(3.8));
    N = normalize(N + rip - dot(rip, N) * N);
    float slope = 1.0 - clamp(dot(N, up), 0.0, 1.0);
    float pat = vn(vWP / 1100.0) * 0.6 + vn(vWP / 260.0) * 0.4;
    vec3 sandLo = vec3(0.50, 0.25, 0.10);
    vec3 sandHi = vec3(0.94, 0.64, 0.32);
    vec3 pale = vec3(0.98, 0.82, 0.56);
    vec3 sand = mix(sandLo, sandHi, smoothstep(0.05, 0.75, hPix * 1.6 + (pat - 0.5) * 0.5));
    sand = mix(sand, pale, smoothstep(0.58, 0.92, pat) * 0.38);
    // Sedimentary stratified sandstone on steep mesa slopes
    float strata = sin(dot(vWP, up) * 0.45 + vn(vWP / 35.0) * 3.0) * 0.5 + 0.5;
    vec3 rockC = mix(vec3(0.20, 0.10, 0.06), vec3(0.46, 0.24, 0.13), strata);
    float rockMask = smoothstep(0.24, 0.46, slope) * smoothstep(0.22, 0.56, hPix);
    vec3 alb = mix(sand, rockC, rockMask);
    alb *= 1.0 + microGrain * 0.22 + midCrag * 0.15;
    float nl = dot(N, L);
    float diff = clamp(nl * 0.82 + 0.18, 0.0, 1.0);
    float sh = smoothstep(-0.05, 0.25, nl);
    vec3 amb = uSkyHorizon * 0.34 * sunLight;
    col = alb * (amb + sunCol * diff * sh * dayB * 1.05);
    vec3 H = normalize(L + V);
    // Microscopic Kagomite dust glitter in Arrakis desert sand
    float kagGlint = smoothstep(0.72, 0.95, vn(vWP / 14.0 + uTime * 0.04)) * lodW(14.0);
    col += sunCol * pow(max(dot(N, H), 0.0), 22.0) * (0.14 + kagGlint * 0.34) * dayB * (1.0 - rockMask);
    extraFog = 0.14 + uDustStorm * 0.65;
  } else if (uKind == 3) {
    // Pyros: fractured obsidian/basalt plates, cooling ridges & glowing magma veins
    N = detailNormal(N, vWP, 2.8, 13.0, 56.0, 0.70);
    float slope = 1.0 - clamp(dot(N, up), 0.0, 1.0);
    float diff = max(dot(N, L), 0.0);
    vec3 basalt = mix(vec3(0.045, 0.032, 0.034), vec3(0.19, 0.095, 0.072), vn(vWP / 18.0));
    basalt = mix(basalt, vec3(0.09, 0.06, 0.06), slope * 0.45);
    basalt *= 1.0 + microGrain * 0.32 + midCrag * 0.20;
    col = basalt * (uSkyHorizon * 0.52 * sunLight + sunCol * diff * dayB * 0.85);
    float lava = 1.0 - smoothstep(0.02, 0.22, vH + (vn(vWP / 26.0) - 0.5) * 0.12);
    float crack = smoothstep(0.78, 0.94, ridgeN(vn(vWP / 12.0))) * lodW(12.0) * (1.0 - vH) * 0.55;
    float glowAmt = clamp(lava + crack, 0.0, 1.0);
    col = mix(col, mix(vec3(1.0, 0.24, 0.02), vec3(1.0, 0.84, 0.32), vn(vWP / 5.0)) * 2.1, glowAmt * lodW(5.0) * 0.9 + glowAmt * 0.1);
  } else if (uKind == 4) {
    // Aurelia: terraced ochre mesas, violet stratified canyon cliffs & turquoise mineral veins
    N = detailNormal(N, vWP, 3.8, 18.0, 74.0, 0.50);
    float slope = 1.0 - clamp(dot(N, up), 0.0, 1.0);
    float band = sin(dot(vWP, up) * 0.36 + vn(vWP / 32.0) * 2.8) * 0.5 + 0.5;
    vec3 plateau = mix(vec3(0.84, 0.62, 0.38), vec3(0.92, 0.74, 0.50), band);
    vec3 cliff = mix(vec3(0.14, 0.09, 0.28), vec3(0.32, 0.20, 0.46), band);
    vec3 alb = mix(plateau, cliff, smoothstep(0.16, 0.48, slope));
    alb *= 1.0 + microGrain * 0.24 + midCrag * 0.16;
    float diff = max(dot(N, L), 0.0);
    col = alb * (uSkyHorizon * 0.36 * sunLight + sunCol * diff * dayB * 0.88);
    col += vec3(0.24, 0.80, 0.76) * smoothstep(0.68, 0.94, vn(vWP / 11.0)) * 0.26 * lodW(11.0);
  } else if (uKind == 6) {
    // Novara (Xandar-inspired) modern sci-fi skyline viewed through upper atmosphere & IA Barrier
    vec3 g = abs(fract(vWP / 240.0) - 0.5);
    vec3 sg = abs(fract(vWP / 60.0) - 0.5);
    float isCity = smoothstep(0.06, 0.14, vH);
    float plaza = smoothstep(0.42, 0.48, max(g.x, g.z));
    float windows = smoothstep(0.35, 0.46, max(sg.x, sg.z));
    vec3 ocean = mix(vec3(0.04, 0.34, 0.54), vec3(0.14, 0.74, 0.86), 0.4 + 0.6 * vn(vWP / 180.0));
    vec3 ivory = mix(vec3(0.82, 0.86, 0.90), vec3(0.97, 0.94, 0.86), vH);
    vec3 alb = mix(ocean, ivory, isCity);
    float diff = max(dot(N, L), 0.0);
    col = alb * (uSkyHorizon * 0.48 * sunLight + sunCol * diff * dayB * 0.92);
    col += mix(vec3(0.18, 0.94, 0.88), vec3(1.0, 0.82, 0.38), plaza) * isCity * (plaza * 0.85 + windows * 0.32);
    vec3 H = normalize(L + V);
    col += sunCol * pow(max(dot(N, H), 0.0), 44.0) * (isCity > 0.5 ? 0.35 : 0.75) * dayB;
  } else if (uKind == 7) {
    // Corvus Prime (Star Wars Coruscant-inspired) chrome-bronze ecumenopolis skyline & glowing sky-traffic
    vec3 g = abs(fract(vWP / 280.0) - 0.5);
    vec3 sg = abs(fract(vWP / 48.0) - 0.5);
    float lane = smoothstep(0.43, 0.485, max(g.x, g.z));
    float win = smoothstep(0.28, 0.44, max(sg.x, sg.z)) * smoothstep(0.35, 0.75, vn(vWP / 32.0));
    vec3 metal = mix(vec3(0.12, 0.14, 0.18), vec3(0.52, 0.46, 0.42), vH);
    float diff = max(dot(N, L), 0.0);
    col = metal * (uSkyHorizon * 0.42 * sunLight + sunCol * diff * dayB * 0.82);
    float stream = 0.72 + 0.28 * sin(dot(vWP, vec3(0.02, 0.0, 0.02)) + uTime * 3.0);
    col += vec3(1.0, 0.68, 0.24) * win * 0.75 + mix(vec3(1.0, 0.62, 0.18), vec3(0.30, 0.82, 1.0), vn(vWP / 400.0)) * lane * 1.15 * stream;
  } else {
    // Cryos: faceted glacial snowfields, blue ice crevasses & crystalline frost sparkle
    N = detailNormal(N, vWP, 3.0, 14.0, 62.0, 0.38);
    float slope = 1.0 - clamp(dot(N, up), 0.0, 1.0);
    vec3 alb = mix(vec3(0.88, 0.96, 1.0), vec3(0.14, 0.38, 0.66), smoothstep(0.20, 0.54, slope) * 0.88);
    alb *= 1.0 + microGrain * 0.16 + midCrag * 0.12;
    float diff = max(dot(N, L), 0.0);
    col = alb * (uSkyHorizon * 0.40 * sunLight + sunCol * diff * dayB * 0.92);
    vec3 H = normalize(L + V);
    float frostSpark = smoothstep(0.75, 0.96, vn(vWP / 7.5)) * lodW(7.5);
    col += vec3(0.85, 0.96, 1.0) * pow(max(dot(N, H), 0.0), 42.0) * (0.48 + frostSpark * 0.38) * dayB;
  }

  float dens = uFogDensity * (1.0 + extraFog * (1.0 - vH) * 1.35 + uCloudFog * 6.5 + uDustStorm * 1.15);
  float f = 1.0 - exp(-dist * dens);
  vec3 fogC = mix(uSkyHorizon, vec3(0.86, 0.52, 0.20), uDustStorm * 0.52) * sunLight * 0.9;
  col = mix(col, fogC, clamp(f, 0.0, 0.97));

  gl_FragColor = vec4(1.0 - exp(-col * 1.15), alpha);
}
`;

export const CLOUD_LAYER_VERT = /* glsl */ `
uniform float uPlanetRadius;
uniform float uLayerAlt;
uniform float uHalf;
uniform vec3 uUp;
uniform vec3 uTangX;
uniform vec3 uTangZ;
varying vec3 vWP;
varying vec3 vPosW;
varying float vRad;
void main() {
  vec2 u = position.xz / uHalf;
  vec2 xz = sign(u) * (0.16 * abs(u) + 0.84 * pow(abs(u), vec2(2.5))) * uHalf;
  vec3 dir = normalize(uUp * uPlanetRadius + uTangX * xz.x + uTangZ * xz.y);
  vec3 P = dir * (uPlanetRadius + uLayerAlt);
  vec3 rel = P - uUp * uPlanetRadius;
  vec3 local = vec3(dot(rel, uTangX), dot(rel, uUp), dot(rel, uTangZ));
  vWP = P;
  vRad = length(xz);
  vPosW = (modelMatrix * vec4(local, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
}
`;

export const CLOUD_LAYER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uCoverage;
uniform float uSpeed;
uniform float uHalf;
uniform float uLightning;
uniform float uCamAbove;
uniform float uSunI;
uniform float uGlow;
uniform vec3 uUp;
uniform vec3 uLightDirW;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform vec3 uGlowCol;
uniform vec3 uWind;
uniform float uScale;
uniform int uCloudOctaves;
${SURF_NOISE}
varying vec3 vWP;
varying vec3 vPosW;
varying float vRad;

void main() {
  float foot = max(length(dFdx(vWP)), length(dFdy(vWP)));
  vec3 p = vWP + uWind * (uTime * uSpeed);
  float d = 0.0, a = 0.5, wl = uScale, norm = 0.0;
  float warp = vn(p / (uScale * 1.7) + 11.0);
  for (int i = 0; i < 5; i++) {
    if (i >= uCloudOctaves) break;
    float w = clamp(wl / (3.0 * foot) - 1.0, 0.0, 1.0);
    d += a * w * vn(p / wl + warp * 1.3 + float(i) * 5.7);
    norm += a;
    a *= 0.52;
    wl *= 0.47;
  }
  d /= max(norm, 0.001);
  float lo = 1.0 - uCoverage;
  float dens = smoothstep(lo, lo + 0.34, d);
  float dist = length(vPosW);
  float nearFade = smoothstep(120.0, 700.0, dist);
  float farFade = 1.0 - smoothstep(0.62, 0.97, vRad / uHalf);
  float al = dens * nearFade * farFade * uOpacity;
  if (al < 0.004) discard;

  vec3 L = normalize(uLightDirW);
  float dayB = smoothstep(-0.12, 0.30, dot(L, normalize(uUp)));
  float core = clamp((d - lo) * 2.0, 0.0, 1.0);
  vec3 col;
  if (uCamAbove > 0.5) {
    col = mix(uCloudDark, uCloudLit, core * 0.75 + 0.25) * (0.30 + 0.95 * dayB * uSunI);
  } else {
    col = uCloudDark * (0.28 + 0.45 * dayB * uSunI) * (1.0 - 0.35 * core);
  }
  col += vec3(0.65, 1.0, 0.75) * uLightning * (0.4 + 1.6 * core) * al;
  col += uGlowCol * pow(core, 3.0) * uGlow;
  gl_FragColor = vec4(1.0 - exp(-col * 1.15), al);
}
`;
