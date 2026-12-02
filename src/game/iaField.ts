import * as THREE from 'three';

/**
 * Isogonal Aegis (IA) Field System — powered by a salvaged Kagomite shard.
 * - Evangelion-style strict countdown timer (starts at 50s, upgrades up to 120s / 2:00).
 * - Cooldown on collapse or deactivation.
 * - Close-range neutralization of enemy / Arrakis creature IA Fields when flying inside their attack range.
 * - Temporary Signal Blocking (anti-lock / stealth) + 65% damage mitigation + Arrakis storm protection.
 */

export type IaFieldPhase = 'ready' | 'active' | 'cooldown';

export interface IaFieldState {
  phase: IaFieldPhase;
  timeRemaining: number;
  maxDuration: number;
  cooldownRemaining: number;
  maxCooldown: number;
  /** 0..1 visual intensity for the translucent hex shield dome */
  visualAlpha: number;
  /** 0..1 transient impact ripple flash */
  impactFlash: number;
}

const DURATION_BY_LEVEL = [50, 65, 82, 100, 120] as const;
const COOLDOWN_BY_LEVEL = [16, 14, 12, 10, 8] as const;

export function getIaMaxDuration(upgradeLevel: number): number {
  const idx = Math.max(0, Math.min(DURATION_BY_LEVEL.length - 1, Math.floor(upgradeLevel)));
  return DURATION_BY_LEVEL[idx];
}

export function getIaCooldownDuration(upgradeLevel: number): number {
  const idx = Math.max(0, Math.min(COOLDOWN_BY_LEVEL.length - 1, Math.floor(upgradeLevel)));
  return COOLDOWN_BY_LEVEL[idx];
}

export function createIaFieldState(upgradeLevel = 0): IaFieldState {
  const maxDuration = getIaMaxDuration(upgradeLevel);
  const maxCooldown = getIaCooldownDuration(upgradeLevel);
  return {
    phase: 'ready',
    timeRemaining: maxDuration,
    maxDuration,
    cooldownRemaining: 0,
    maxCooldown,
    visualAlpha: 0,
    impactFlash: 0,
  };
}

export function syncIaFieldUpgrades(state: IaFieldState, upgradeLevel: number): void {
  const nextMax = getIaMaxDuration(upgradeLevel);
  const nextCd = getIaCooldownDuration(upgradeLevel);
  state.maxDuration = nextMax;
  state.maxCooldown = nextCd;
  if (state.phase === 'ready') {
    state.timeRemaining = nextMax;
  } else if (state.timeRemaining > nextMax) {
    state.timeRemaining = nextMax;
  }
}

export function toggleIaField(
  state: IaFieldState,
): { changed: boolean; event: 'activated' | 'deactivated' | 'blocked_cooldown' } {
  if (state.phase === 'ready') {
    state.phase = 'active';
    state.timeRemaining = state.maxDuration;
    state.cooldownRemaining = 0;
    return { changed: true, event: 'activated' };
  }
  if (state.phase === 'active') {
    // Early tactical shutoff triggers a proportional cooldown (minimum 35% of full cooldown)
    const usedRatio = 1 - state.timeRemaining / Math.max(state.maxDuration, 1);
    state.phase = 'cooldown';
    state.cooldownRemaining = Math.max(state.maxCooldown * 0.35, state.maxCooldown * usedRatio);
    state.timeRemaining = 0;
    return { changed: true, event: 'deactivated' };
  }
  return { changed: false, event: 'blocked_cooldown' };
}

export function stepIaField(
  state: IaFieldState,
  dt: number,
): { collapsed: boolean; recharged: boolean } {
  let collapsed = false;
  let recharged = false;

  if (state.phase === 'active') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      state.phase = 'cooldown';
      state.cooldownRemaining = state.maxCooldown;
      collapsed = true;
    }
  } else if (state.phase === 'cooldown') {
    state.cooldownRemaining = Math.max(0, state.cooldownRemaining - dt);
    if (state.cooldownRemaining <= 0) {
      state.phase = 'ready';
      state.timeRemaining = state.maxDuration;
      recharged = true;
    }
  }

  const targetAlpha = state.phase === 'active' ? 1 : 0;
  state.visualAlpha += (targetAlpha - state.visualAlpha) * (1 - Math.exp(-8 * dt));
  state.impactFlash = Math.max(0, state.impactFlash - dt * 2.8);

  return { collapsed, recharged };
}

/**
 * Compute close-range IA Field neutralization rate (shield units per second, where enemy shield is 0..1).
 * Only erodes enemy shields when player IA Field is active AND player flies inside `neutralizeRange`.
 */
export function computeNeutralizationRate(
  distanceMeters: number,
  neutralizeRange: number,
  playerIaActive: boolean,
  iaUpgradeLevel: number,
): number {
  if (!playerIaActive || distanceMeters > neutralizeRange || neutralizeRange <= 0) {
    return 0;
  }
  const proximity = 1 - distanceMeters / neutralizeRange; // 0 at edge -> 1 point-blank
  const baseRate = 0.42 + iaUpgradeLevel * 0.08; // ~1.3s to 2.2s close-range breach
  return baseRate * (0.65 + 0.85 * proximity);
}

/** Whether enemy sensors / target locks are scrambled by player's active IA Field */
export function isSignalBlocked(state: IaFieldState): boolean {
  return state.phase === 'active' && state.timeRemaining > 0;
}

export function formatIaCountdown(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

// ---------------- Translucent Hexagonal Ship IA Field Dome Visual ----------------

const IA_DOME_VERT = /* glsl */ `
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vLocalPos = normalize(position);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const IA_DOME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uImpact;
uniform float uWarning; // 1 when < 10s remain (shifts amber -> Eva crimson alert)
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vLocalPos;

const vec2 HR = vec2(1.0, 1.7320508);

float hexEdge(vec2 p) {
  vec2 h = HR * 0.5;
  vec2 a = mod(p, HR) - h;
  vec2 b = mod(p - h, HR) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(gv);
  float d = max(dot(q, vec2(0.5, 0.8660254)), q.x) / 0.5;
  return smoothstep(0.84, 0.96, d);
}

void main() {
  if (uAlpha < 0.01) discard;
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewDir);
  float fresnel = pow(1.0 - abs(dot(n, v)), 2.2);

  // Spherical triplanar-like hex projection around the starship
  float theta = atan(vLocalPos.z, vLocalPos.x);
  float phi = acos(clamp(vLocalPos.y, -1.0, 1.0));
  vec2 uv = vec2(theta * 2.86, phi * 5.2);
  float hex = hexEdge(uv + vec2(0.0, uTime * 0.25));

  // Travelling Evangelion concentric octagon/hex harmonic pulse
  float wave = 0.5 + 0.5 * sin(vLocalPos.z * 9.0 - uTime * 5.5);
  float rim = fresnel * (0.65 + 0.35 * wave);

  vec3 warnCol = vec3(1.0, 0.22, 0.14);
  vec3 baseCol = mix(uColorA, warnCol, uWarning * (0.55 + 0.45 * sin(uTime * 14.0)));
  vec3 col = mix(baseCol, uColorB, hex * 0.65) * (0.7 + 1.2 * rim + uImpact * 1.4);

  float alpha = clamp((rim * 0.42 + hex * (0.14 + 0.38 * fresnel) + uImpact * 0.35) * uAlpha, 0.0, 0.85);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

export interface IaFieldVisual {
  mesh: THREE.Mesh;
  update: (time: number, state: IaFieldState, neutralizing: boolean) => void;
  dispose: () => void;
}

export function createIaFieldVisual(radius = 8.4, colorHex = 0xf59e0b, accentHex = 0xffe49e): IaFieldVisual {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: IA_DOME_VERT,
    fragmentShader: IA_DOME_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uImpact: { value: 0 },
      uWarning: { value: 0 },
      uColorA: { value: new THREE.Color(colorHex) },
      uColorB: { value: new THREE.Color(accentHex) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(time: number, state: IaFieldState, neutralizing: boolean) {
      mesh.visible = state.visualAlpha > 0.015;
      if (!mesh.visible) return;
      mat.uniforms.uTime.value = time;
      mat.uniforms.uAlpha.value = state.visualAlpha;
      mat.uniforms.uImpact.value = Math.min(1, state.impactFlash + (neutralizing ? 0.32 : 0));
      mat.uniforms.uWarning.value = state.phase === 'active' && state.timeRemaining < 10 ? 1 : 0;
      const pulse = 1 + (neutralizing ? 0.06 * Math.sin(time * 22) : 0.015 * Math.sin(time * 4));
      mesh.scale.setScalar(pulse);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
