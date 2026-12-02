import * as THREE from 'three';
import type { OrbitalBodyState } from './physics';
import { RS } from './planets';

// Petrova-line stream intentionally off per Round 3 decision
const ENABLE_PETROVA = false;
const STATION_PLANET = 'aurelia';
const STREAM_PLANET = 'adrian';
const STREAM_COUNT = 2800;
const DEBRIS_COUNT = 64;
const MODULES = 12;
const RING_R = 230;

export interface StationState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

export interface SpaceDetails {
  group: THREE.Group;
  station: StationState;
  update: (time: number, camPos: THREE.Vector3, bodies: OrbitalBodyState[]) => void;
  dispose: () => void;
}

function softSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

function compress(rel: THREE.Vector3): number {
  const d = rel.length();
  if (d <= 1e6) return 1;
  return (1e6 * (1 + 0.25 * Math.log(d / 1e6))) / d;
}

export function createSpaceDetails(): SpaceDetails {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const sprite = softSprite();
  disposables.push(sprite);

  const seeds = new Float32Array(STREAM_COUNT * 4);
  for (let i = 0; i < STREAM_COUNT; i++) {
    seeds[i * 4] = Math.random();
    const r = Math.sqrt(-2 * Math.log(Math.random() + 1e-6));
    const a = Math.random() * Math.PI * 2;
    seeds[i * 4 + 1] = Math.cos(a) * r;
    seeds[i * 4 + 2] = Math.sin(a) * r;
    seeds[i * 4 + 3] = 0.012 + Math.random() * 0.02;
  }
  const streamPos = new Float32Array(STREAM_COUNT * 3);
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
  const streamMat = new THREE.PointsMaterial({
    color: 0xff4f78,
    size: 2.6,
    sizeAttenuation: false,
    map: sprite,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stream = new THREE.Points(streamGeo, streamMat);
  stream.frustumCulled = false;
  stream.renderOrder = 1;
  group.add(stream);

  const haloMat = new THREE.PointsMaterial({
    color: 0xff3d6a,
    size: 14,
    sizeAttenuation: false,
    map: sprite,
    transparent: true,
    opacity: 0.028,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Points(streamGeo, haloMat);
  halo.frustumCulled = false;
  halo.renderOrder = 1;
  group.add(halo);
  disposables.push(streamGeo, streamMat, haloMat);

  // Endurance-style ring station
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a919b, metalness: 0.85, roughness: 0.46 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x555b63, metalness: 0.7, roughness: 0.55 });
  const windows = new THREE.MeshStandardMaterial({
    color: 0x2a2f36,
    emissive: 0xffc47a,
    emissiveIntensity: 1.6,
    metalness: 0.2,
    roughness: 0.6,
  });
  disposables.push(metal, dark, windows);

  const station = new THREE.Group();
  const ring = new THREE.Group();
  const modGeo = new THREE.BoxGeometry(46, 26, 58);
  const winGeo = new THREE.BoxGeometry(47, 3, 44);
  const spokeGeo = new THREE.BoxGeometry(5, RING_R - 40, 5);
  disposables.push(modGeo, winGeo, spokeGeo);
  for (let i = 0; i < MODULES; i++) {
    const a = (i / MODULES) * Math.PI * 2;
    const m = new THREE.Group();
    m.position.set(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0);
    m.rotation.z = a + Math.PI / 2;
    const body = new THREE.Mesh(modGeo, metal);
    const win = new THREE.Mesh(winGeo, windows);
    win.position.y = 5;
    m.add(body, win);
    ring.add(m);
    const spoke = new THREE.Mesh(spokeGeo, dark);
    spoke.position.set(Math.cos(a) * (RING_R / 2 + 12), Math.sin(a) * (RING_R / 2 + 12), 0);
    spoke.rotation.z = a - Math.PI / 2;
    ring.add(spoke);
  }
  station.add(ring);

  const hubGeo = new THREE.CylinderGeometry(26, 30, 210, 16);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, metal);
  const engGeo = new THREE.CylinderGeometry(20, 12, 54, 12);
  engGeo.rotateX(Math.PI / 2);
  const engines = new THREE.Mesh(engGeo, dark);
  engines.position.z = 128;
  const dockGeo = new THREE.CylinderGeometry(9, 9, 36, 10);
  dockGeo.rotateX(Math.PI / 2);
  const dock = new THREE.Mesh(dockGeo, dark);
  dock.position.z = -122;
  station.add(hub, engines, dock);
  disposables.push(hubGeo, engGeo, dockGeo);
  group.add(station);

  const beaconGeo = new THREE.BufferGeometry();
  beaconGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const beaconMat = new THREE.PointsMaterial({
    color: 0x7be8ff,
    size: 7,
    sizeAttenuation: false,
    map: sprite,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beacon = new THREE.Points(beaconGeo, beaconMat);
  beacon.frustumCulled = false;
  beacon.renderOrder = 4;
  group.add(beacon);
  disposables.push(beaconGeo, beaconMat);

  const debGeo = new THREE.BoxGeometry(9, 4, 14);
  const debMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.8, roughness: 0.5 });
  const debris = new THREE.InstancedMesh(debGeo, debMat, DEBRIS_COUNT);
  debris.frustumCulled = false;
  const dseed: number[] = [];
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    dseed.push(
      300 + Math.random() * 2300,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 700,
      0.01 + Math.random() * 0.035,
      Math.random() * 1.4 + 0.2,
      0.4 + Math.random() * 2.2,
    );
  }
  group.add(debris);
  disposables.push(debGeo, debMat);

  const state: StationState = { pos: new THREE.Vector3(), vel: new THREE.Vector3() };
  const _rel = new THREE.Vector3();
  const _to = new THREE.Vector3();
  const _perp1 = new THREE.Vector3();
  const _perp2 = new THREE.Vector3();
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const _p = new THREE.Vector3();

  return {
    group,
    station: state,
    update(time, camPos, bodies) {
      const aur = bodies.find((b) => b.def.id === STATION_PLANET);
      const adr = bodies.find((b) => b.def.id === STREAM_PLANET);

      if (aur) {
        const r = aur.def.radius * 2.7;
        const omega = Math.sqrt(aur.gm / (r * r * r));
        const ang = 0.6 + omega * time;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        state.pos.set(aur.pos.x + c * r, aur.pos.y, aur.pos.z + s * r);
        state.vel.set(aur.vel.x - s * r * omega, aur.vel.y, aur.vel.z + c * r * omega);
        _rel.copy(state.pos).sub(camPos);
        const dist = _rel.length();
        const k = compress(_rel);
        const vis = Math.min(14, Math.max(1, dist / 6500));
        station.visible = debris.visible = dist < 4e6;
        group.position.set(0, 0, 0);
        station.position.copy(_rel).multiplyScalar(k);
        station.scale.setScalar(vis * k);
        station.rotation.set(0.35, ang + 0.6, 0.1);
        ring.rotation.z = time * 0.16;

        const bp = beaconGeo.attributes.position as THREE.BufferAttribute;
        bp.setXYZ(0, station.position.x, station.position.y, station.position.z);
        bp.needsUpdate = true;
        beacon.visible = dist > 3000;

        debris.position.copy(station.position);
        debris.scale.setScalar(vis * k);
        for (let i = 0; i < DEBRIS_COUNT; i++) {
          const o = i * 6;
          const a = dseed[o + 1] + time * dseed[o + 3];
          _p.set(Math.cos(a) * dseed[o], dseed[o + 2], Math.sin(a) * dseed[o]);
          _e.set(time * dseed[o + 4], time * dseed[o + 4] * 0.7 + i, i * 0.37);
          _q.setFromEuler(_e);
          _s.setScalar(dseed[o + 5]);
          _m.compose(_p, _q, _s);
          debris.setMatrixAt(i, _m);
        }
        debris.instanceMatrix.needsUpdate = true;
      }

      stream.visible = ENABLE_PETROVA;
      halo.visible = ENABLE_PETROVA;
      if (adr && ENABLE_PETROVA) {
        _to.set(adr.pos.x, adr.pos.y, adr.pos.z);
        const len = _to.length();
        const dir = _to.clone().divideScalar(len);
        _perp1.set(0, 1, 0).cross(dir).normalize();
        _perp2.copy(dir).cross(_perp1).normalize();
        const start = RS * 15;
        const span = Math.max(len - start - adr.def.radius * 6, 1);
        for (let i = 0; i < STREAM_COUNT; i++) {
          const o = i * 4;
          let t = (seeds[o] + time * seeds[o + 3] * 0.05) % 1;
          if (t < 0) t += 1;
          const sig = 4.5e5 * (0.5 + 2.2 * t * (1 - t) * 2);
          const d = start + t * span;
          _p.copy(dir)
            .multiplyScalar(d)
            .addScaledVector(_perp1, seeds[o + 1] * sig)
            .addScaledVector(_perp2, seeds[o + 2] * sig);
          _rel.copy(_p).sub(camPos);
          const k = compress(_rel);
          streamPos[i * 3] = _rel.x * k;
          streamPos[i * 3 + 1] = _rel.y * k;
          streamPos[i * 3 + 2] = _rel.z * k;
        }
        (streamGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
