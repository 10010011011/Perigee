export const PLANET_VERT = /* glsl */ `
varying vec3 vLocalN;
varying vec3 vWorldN;
varying vec3 vWorldPos;

void main() {
  vLocalN = normalize(normal);
  vWorldN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PLANET_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorAccent;
uniform vec3 uAtmoRim;
uniform vec3 uSkyHorizon;
uniform float uTime;
uniform float uIntensity;
uniform float uHaze;
uniform float uFlat;
uniform float uAtmoBlend;
uniform int uKind;
uniform int uOctaves;

varying vec3 vLocalN;
varying vec3 vWorldN;
varying vec3 vWorldPos;

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm(vec3 p, int maxOct) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= maxOct) break;
    s += a * noise3(p);
    p = p * 2.04 + vec3(7.1, 3.7, 5.3);
    a *= 0.5;
  }
  return s;
}

float ridgedFbm(vec3 p, int maxOct) {
  float s = 0.0;
  float a = 0.55;
  for (int i = 0; i < 5; i++) {
    if (i >= maxOct) break;
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    s += a * n * n;
    p = p * 2.12 + vec3(4.3, 8.1, 2.9);
    a *= 0.48;
  }
  return s;
}

void main() {
  vec3 nLocal = normalize(vLocalN);
  vec3 nWorld = normalize(vWorldN);
  vec3 V = normalize(-vWorldPos);
  float ndotl = dot(nWorld, uLightDir);
  float ndotv = max(dot(nWorld, V), 0.0);

  float dayMask = smoothstep(-0.08, 0.44, ndotl);
  float lit = mix(dayMask, 0.85, uFlat);
  float rim = pow(1.0 - ndotv, 3.0) * (1.0 - uFlat);
  float horizonScatter = pow(1.0 - ndotv, 1.45) * (1.0 - uFlat);

  vec3 albedo = vec3(0.2);
  vec3 emissive = vec3(0.0);
  float specMask = 0.0;
  float specPower = 36.0;

  if (uKind == 0) {
    vec3 drift = vec3(uTime * 0.008, uTime * 0.004, -uTime * 0.006);
    float w1 = fbm(nLocal * 3.1 + drift, uOctaves);
    float w2 = fbm(nLocal * 6.4 + vec3(w1 * 3.4, -w1 * 2.8, w1 * 2.4) - drift * 1.4, uOctaves);
    float swirl = fbm(nLocal * 10.5 + vec3(w2 * 3.8, w1 * 3.1, -w2 * 3.2), max(uOctaves - 1, 2));
    float curlFilaments = ridgedFbm(nLocal * 13.5 + vec3(w2 * 3.2, -w1 * 2.4, w2 * 1.9), max(uOctaves - 1, 2));

    vec3 deepAbyss = vec3(0.008, 0.065, 0.015);
    vec3 richEmerald = vec3(0.03, 0.34, 0.045);
    vec3 electricLime = vec3(0.36, 0.94, 0.08);
    albedo = mix(deepAbyss, richEmerald, smoothstep(0.24, 0.56, w2));
    albedo = mix(albedo, electricLime, smoothstep(0.52, 0.84, swirl * 0.6 + curlFilaments * 0.52));

    float bloomField = fbm(nLocal * 2.9 + vec3(1.4, -1.9, 2.7) + vec3(w1 * 1.6, -w2 * 1.1, w1 * 1.2), max(uOctaves - 1, 2));
    float amberPatch = smoothstep(0.49, 0.71, bloomField) * smoothstep(0.26, 0.72, swirl * 0.7 + w2 * 0.4);
    vec3 fieryAmber = vec3(0.98, 0.44, 0.04);
    vec3 goldCore = vec3(1.0, 0.68, 0.14);
    albedo = mix(albedo, mix(fieryAmber, goldCore, smoothstep(0.55, 0.85, curlFilaments)), amberPatch * 0.92);

    emissive = fieryAmber * amberPatch * 0.32 * (0.2 + 0.8 * lit)
             + vec3(0.08, 0.42, 0.04) * smoothstep(0.62, 0.90, curlFilaments) * 0.24 * lit;
  } else if (uKind == 1) {
    float oceanVar = fbm(nLocal * 3.2 + vec3(0.0, 0.0, uTime * 0.005), max(uOctaves - 1, 2));
    vec3 deepSea = uColorA;
    vec3 brightSea = uColorB;
    albedo = mix(deepSea, brightSea, smoothstep(0.25, 0.78, oceanVar));

    float cw = fbm(nLocal * 2.4 + vec3(uTime * 0.010, 0.0, 0.0), max(uOctaves - 1, 2));
    float clouds = fbm(nLocal * 4.8 + vec3(cw * 2.6, -cw * 1.8, cw * 1.5) + vec3(uTime * 0.012, 0.0, 0.0), uOctaves);
    float cloudMask = smoothstep(0.50, 0.78, clouds);
    albedo = mix(albedo, vec3(0.93, 0.96, 1.0), cloudMask * 0.86);

    specMask = (1.0 - cloudMask * 0.9) * 0.72;
    specPower = 48.0;
  } else if (uKind == 2) {
    float basin = fbm(nLocal * 2.5 + vec3(2.1, -0.7, 1.4), uOctaves);
    float ridges = ridgedFbm(nLocal * 6.4 + basin * 0.9, max(uOctaves - 1, 2));
    float dunes = fbm(nLocal * vec3(14.0, 6.0, 14.0) + basin * 1.5, max(uOctaves - 2, 2));

    vec3 ochre = uColorA;
    vec3 sunlitSand = uColorB;
    vec3 darkBasalt = uColorAccent;
    albedo = mix(ochre, sunlitSand, smoothstep(0.28, 0.74, basin * 0.7 + dunes * 0.35));
    float rockMask = smoothstep(0.58, 0.80, ridges) * smoothstep(0.32, 0.65, basin);
    albedo = mix(albedo, darkBasalt, rockMask * 0.78);
    float dustStreak = smoothstep(0.58, 0.86, fbm(nLocal * vec3(2.2, 7.5, 2.2) + vec3(uTime * 0.012, 0.0, 0.0), max(uOctaves - 2, 2)));
    albedo = mix(albedo, vec3(1.0, 0.86, 0.68), dustStreak * 0.34);
    specMask = 0.08;
  } else if (uKind == 3) {
    float plates = fbm(nLocal * 3.8 + vec3(1.3, 2.7, -0.9), uOctaves);
    float cracks = 1.0 - smoothstep(0.0, 0.055, abs(plates - 0.5));
    float fineCracks = 1.0 - smoothstep(0.0, 0.04, abs(fbm(nLocal * 8.5, max(uOctaves - 2, 2)) - 0.5));
    float magma = clamp(cracks + fineCracks * 0.45 * smoothstep(0.35, 0.65, plates), 0.0, 1.0);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.8 + plates * 16.0);
    albedo = mix(uColorA, uColorB, smoothstep(0.2, 0.8, plates));
    emissive = mix(vec3(0.95, 0.22, 0.02), vec3(1.0, 0.78, 0.25), magma) * magma * 1.85 * pulse;
    float ash = smoothstep(0.56, 0.82, fbm(nLocal * 4.2 + vec3(uTime * 0.014, 0.0, 0.0), max(uOctaves - 2, 2)));
    albedo = mix(albedo, vec3(0.16, 0.09, 0.07), ash * 0.55);
    emissive *= (1.0 - ash * 0.45);
  } else if (uKind == 4) {
    float warp = fbm(nLocal * vec3(2.8, 5.2, 2.8) + vec3(uTime * 0.008, 0.0, 0.0), uOctaves);
    float bands = sin(nLocal.y * 16.0 + warp * 5.2) * 0.5 + 0.5;
    float fineBand = fbm(nLocal * vec3(5.0, 11.0, 5.0) + warp * 1.8, max(uOctaves - 1, 2));
    albedo = mix(uColorA, uColorB, smoothstep(0.22, 0.78, bands * 0.68 + fineBand * 0.35));
    float vortex = smoothstep(0.68, 0.86, fbm(nLocal * 4.5 + vec3(warp * 2.4, 0.0, -warp * 2.0), max(uOctaves - 2, 2)));
    albedo = mix(albedo, uColorAccent, vortex * 0.65);
    emissive = uColorAccent * vortex * 0.08;
    specMask = 0.15;
  } else if (uKind == 5) {
    float ice = fbm(nLocal * 3.5 + vec3(4.2, -1.1, 2.3), uOctaves);
    float rifts = ridgedFbm(nLocal * 7.2 + ice * 0.7, max(uOctaves - 1, 2));
    albedo = mix(uColorA, uColorB, smoothstep(0.30, 0.76, ice));
    float crevasse = smoothstep(0.62, 0.86, rifts);
    albedo = mix(albedo, uColorAccent, crevasse * 0.78);
    specMask = (1.0 - crevasse * 0.6) * 0.52;
    specPower = 64.0;
  } else if (uKind == 6) {
    // NOVARA (Xandar-inspired): Turquoise coastal oceans + fine sunlit ivory-gold futuristic archipelago metropolises (seam-free 3D triplanar!)
    float cont = fbm(nLocal * 2.8 + vec3(1.7, -0.8, 2.4), uOctaves);
    float fineCoast = fbm(nLocal * 9.5 + vec3(-0.6, 1.9, -1.2), max(uOctaves - 1, 2));
    float landVal = cont * 0.82 + fineCoast * 0.18;
    float coast = smoothstep(0.47, 0.515, landVal);
    float shallow = smoothstep(0.37, 0.49, landVal) * (1.0 - coast);

    // Radiant Xandarian turquoise & deep sapphire ocean
    vec3 deepSea = vec3(0.025, 0.20, 0.44);
    vec3 reefSea = vec3(0.08, 0.72, 0.80);
    vec3 oceanCol = mix(deepSea, reefSea, shallow * 0.90 + 0.12);

    // Seamless 3D dominant-axis projection (zero atan seam or pole pinch!)
    vec3 an = abs(nLocal);
    vec2 uvCity = an.y > max(an.x, an.z) ? nLocal.xz : (an.x > an.z ? nLocal.zy : nLocal.xy);
    vec2 sph = uvCity * 38.0;
    vec2 macroGrid = abs(fract(sph * 0.25) - 0.5);
    vec2 blockCell = abs(fract(sph) - 0.5);
    vec2 microBlock = abs(fract(sph * 3.0) - 0.5);

    float sectorId = hash3(floor(nLocal * 9.5) + 2.1);
    float blockId = hash3(floor(nLocal * 38.0) + 5.7);
    float microId = hash3(floor(nLocal * 114.0) + 9.3);

    float mainAvenue = smoothstep(0.455, 0.49, max(macroGrid.x, macroGrid.y));
    float subStreet = smoothstep(0.43, 0.485, max(blockCell.x, blockCell.y));
    float ringDist = length(fract(sph * 0.25) - 0.5);
    float novaPlaza = smoothstep(0.16, 0.185, ringDist) * (1.0 - smoothstep(0.20, 0.23, ringDist)) * step(0.48, sectorId);
    float gardenPatch = smoothstep(0.56, 0.74, fbm(nLocal * 12.0 + 3.1, max(uOctaves - 2, 2)));

    vec3 pearlIvory = mix(vec3(0.76, 0.81, 0.85), vec3(0.96, 0.95, 0.90), blockId * 0.7 + microId * 0.3);
    vec3 brushedGold = vec3(0.95, 0.76, 0.34);
    vec3 xandarPark = vec3(0.12, 0.56, 0.42);
    vec3 cityAlbedo = mix(pearlIvory, xandarPark, gardenPatch * 0.38);
    cityAlbedo = mix(cityAlbedo, vec3(0.26, 0.36, 0.46), subStreet * 0.45);
    cityAlbedo = mix(cityAlbedo, brushedGold, (mainAvenue * 0.42 + novaPlaza * 0.85));

    albedo = mix(oceanCol, cityAlbedo, coast);

    // Light sunlit white atmospheric cloud wisps over Novara
    float cl = fbm(nLocal * 4.2 + vec3(uTime * 0.007, 0.0, -uTime * 0.004), max(uOctaves - 1, 2));
    float cloudMask = smoothstep(0.62, 0.84, cl);
    albedo = mix(albedo, vec3(0.96, 0.98, 1.0), cloudMask * 0.45);

    // Fine luminous teal-cyan & warm-gold transit conduits + sunlit tower spires visible day & night
    float towerGlint = smoothstep(0.55, 0.90, microId) * (1.0 - smoothstep(0.32, 0.48, max(microBlock.x, microBlock.y)));
    float conduit = (mainAvenue * 0.95 + novaPlaza * 1.25 + subStreet * 0.28) * coast;
    vec3 glowCol = mix(vec3(0.16, 0.94, 0.88), vec3(1.0, 0.82, 0.42), smoothstep(0.35, 0.75, sectorId));
    float lightWeight = mix(1.35, 0.45, lit);
    emissive = glowCol * (conduit * 0.65 + towerGlint * coast * 0.42) * lightWeight * (1.0 - cloudMask * 0.65);

    specMask = mix(0.78, 0.42, coast) * (1.0 - cloudMask * 0.85);
    specPower = mix(58.0, 32.0, coast);
  } else {
    // CORVUS PRIME (Star Wars Coruscant-inspired): Seamless full-planet layered metallic ecumenopolis with glowing amber/cyan skyways
    vec3 an = abs(nLocal);
    vec2 uvCity = an.y > max(an.x, an.z) ? nLocal.xz : (an.x > an.z ? nLocal.zy : nLocal.xy);
    vec2 sph = uvCity * 48.0;

    vec2 megaCell = abs(fract(sph * 0.14) - 0.5);
    vec2 distCell = abs(fract(sph * 0.5) - 0.5);
    vec2 towerCell = abs(fract(sph * 2.0) - 0.5);

    float macroDistrict = fbm(nLocal * 5.2 + vec3(2.3, -1.2, 0.9), max(uOctaves - 1, 2));
    float radialSpoke = fbm(nLocal * 13.5 + vec3(-1.4, 3.2, 0.7), max(uOctaves - 2, 2));
    float megaId = hash3(floor(nLocal * 6.8) + 3.1);
    float distId = hash3(floor(nLocal * 24.0) + 7.1);
    float towerId = hash3(floor(nLocal * 96.0) + 11.4);

    // Sleek titanium, gunmetal & bronze multi-tier ecumenopolis plating
    vec3 canyonShadow = vec3(0.055, 0.068, 0.095);
    vec3 titaniumHull = vec3(0.24, 0.27, 0.33);
    vec3 bronzeCitadel = vec3(0.46, 0.36, 0.26);
    albedo = mix(canyonShadow, titaniumHull, smoothstep(0.18, 0.78, distId * 0.55 + macroDistrict * 0.50));
    albedo = mix(albedo, bronzeCitadel, smoothstep(0.54, 0.82, macroDistrict) * 0.58);

    // Fine glowing Coruscant sky-lanes, Senate mega-domes, and dense shimmering skyscraper lights
    float megaSkyway = smoothstep(0.47, 0.494, max(megaCell.x, megaCell.y));
    float subArtery = smoothstep(0.455, 0.49, max(distCell.x, distCell.y)) * smoothstep(0.32, 0.72, radialSpoke);
    float domeDist = length(fract(sph * 0.14) - 0.5);
    float senateDome = (1.0 - smoothstep(0.11, 0.15, domeDist)) * step(0.68, megaId);
    float domeRing = smoothstep(0.16, 0.18, domeDist) * (1.0 - smoothstep(0.19, 0.215, domeDist)) * step(0.55, megaId);
    float citySparkle = smoothstep(0.42, 0.88, towerId) * (1.0 - smoothstep(0.34, 0.48, max(towerCell.x, towerCell.y)));
    float trafficFlow = 0.76 + 0.24 * sin(dot(nLocal, vec3(32.0, 24.0, 28.0)) + uTime * 2.0);

    albedo = mix(albedo, vec3(0.62, 0.56, 0.48), senateDome * 0.75);

    // Subtle warm golden Coruscant atmospheric haze bands
    float smog = fbm(nLocal * 3.6 + vec3(uTime * 0.008, 0.0, 0.0), max(uOctaves - 1, 2));
    float cloudBand = smoothstep(0.66, 0.88, smog) * 0.32;
    albedo = mix(albedo, vec3(0.84, 0.64, 0.46), cloudBand * (0.25 + 0.75 * lit));

    // Iconic Star Wars warm amber/gold city web with electric cyan express skyways
    vec3 warmAmber = vec3(1.0, 0.66, 0.20);
    vec3 moltenGold = vec3(1.0, 0.84, 0.46);
    vec3 cyanExpress = vec3(0.34, 0.84, 1.0);
    vec3 skywayCol = mix(warmAmber, cyanExpress, smoothstep(0.62, 0.88, megaId));
    float nightWeight = mix(1.48, 0.52, lit);

    emissive = (
      warmAmber * citySparkle * (0.34 + 0.55 * macroDistrict) +
      skywayCol * (megaSkyway * 0.92 + subArtery * 0.45) * trafficFlow +
      moltenGold * (domeRing * 1.15 + senateDome * 0.45)
    ) * nightWeight * (1.0 - cloudBand * 0.50);

    specMask = (0.38 + 0.40 * distId + senateDome * 0.3) * (1.0 - cloudBand);
    specPower = 48.0;
  }

  vec3 sunTint = vec3(1.0, 0.90, 0.76);
  vec3 H = normalize(uLightDir + V);
  float spec = pow(max(dot(nWorld, H), 0.0), specPower) * specMask * lit;

  vec3 dayAtmo = uAtmoRim * (rim * (0.22 + 1.85 * lit) + horizonScatter * 0.24 * lit) * uIntensity;
  float backLight = pow(max(dot(-V, uLightDir), 0.0), 4.0) * rim * 0.85;

  vec3 col = albedo * (sunTint * uIntensity * lit + vec3(0.015, 0.020, 0.032))
           + sunTint * spec * uIntensity * 0.9
           + emissive
           + dayAtmo
           + uAtmoRim * backLight * uIntensity;

  col = mix(col, uSkyHorizon * (0.35 + 0.65 * lit), uAtmoBlend * 0.82);
  col = mix(col, vec3(0.04, 0.06, 0.09) * (0.4 + 0.6 * uIntensity), uHaze);

  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  gl_FragColor = vec4(1.0 - exp(-col * 1.28), 1.0 - exp(-max(lum - 0.55, 0.0) * 1.1));
}
`;

export const ATMO_LIMB_VERT = /* glsl */ `
varying vec3 vWorldN;
varying vec3 vWorldPos;
void main() {
  vWorldN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ATMO_LIMB_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform vec3 uRimColor;
uniform float uIntensity;
uniform float uFade;

varying vec3 vWorldN;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldN);
  vec3 V = normalize(-vWorldPos);
  float viewDot = clamp(dot(-N, V), 0.0, 1.0);
  float limb = pow(viewDot, 2.6) * smoothstep(0.0, 0.32, viewDot);
  float lit = smoothstep(-0.22, 0.45, dot(N, uLightDir));
  float alpha = limb * (0.08 + 0.92 * lit) * uFade;
  if (alpha < 0.002) discard;
  vec3 col = uRimColor * uIntensity * (0.85 + 0.75 * lit) * alpha;
  gl_FragColor = vec4(col, alpha);
}
`;

export const RING_VERT = /* glsl */ `
varying vec2 vLocalXY;
varying vec3 vWorldPos;
varying vec3 vWorldN;

void main() {
  vLocalXY = position.xy;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RING_FRAG = /* glsl */ `
uniform vec3 uLightDir;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform float uInner;
uniform float uOuter;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uIntensity;

varying vec2 vLocalXY;
varying vec3 vWorldPos;
varying vec3 vWorldN;

float hh(float x) {
  return fract(sin(x * 127.1) * 43758.5453);
}

void main() {
  float r = length(vLocalXY);
  float t = clamp((r - uInner) / max(uOuter - uInner, 0.001), 0.0, 1.0);
  float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.92, 1.0, t));

  float gap = 1.0 - 0.85 * exp(-pow((t - 0.62) / 0.032, 2.0));
  float b1 = 0.58 + 0.42 * sin(t * 95.0 + sin(t * 23.0) * 2.2);
  float b2 = 0.65 + 0.35 * hh(floor(t * 180.0));
  float density = edge * gap * b1 * b2;
  if (density < 0.01) discard;

  vec3 rel = vWorldPos - uPlanetCenter;
  float proj = dot(rel, uLightDir);
  float shadow = 1.0;
  if (proj < 0.0) {
    vec3 perp = rel - uLightDir * proj;
    float dPerp = length(perp);
    shadow = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.04, dPerp);
  }

  float lit = (0.35 + 0.65 * abs(dot(normalize(vWorldN), uLightDir))) * (0.06 + 0.94 * shadow);
  vec3 tint = mix(uColorA, uColorB, smoothstep(0.15, 0.85, t + sin(t * 18.0) * 0.12));
  vec3 col = tint * lit * uIntensity * 1.15;
  float alpha = clamp(density * 0.82, 0.0, 0.92);
  gl_FragColor = vec4(1.0 - exp(-col * 1.25), alpha);
}
`;
