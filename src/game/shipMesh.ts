import * as THREE from 'three';

export interface StarshipRig {
  group: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  wingTipLights: THREE.Mesh[];
  muzzleOffsets: [THREE.Vector3, THREE.Vector3];
  updateVisuals: (
    time: number,
    thrust: number,
    boost: boolean,
    bankAngle: number,
    hitFlash?: number,
    muzzleFlash?: number,
  ) => void;
  dispose: () => void;
}

/**
 * Composite 12-part procedural Guardians-inspired starship with twin under-wing pulse cannon pods.
 */
export function createGuardiansStarship(isSoftwareGl: boolean): StarshipRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const hullBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26486b,
      roughness: 0.42,
      metalness: 0.62,
      emissive: 0x000000,
      emissiveIntensity: 0,
    }),
  );
  const hullSlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b222c,
      roughness: 0.68,
      metalness: 0.38,
    }),
  );
  const liveryOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd96828,
      roughness: 0.56,
      metalness: 0.22,
    }),
  );
  const brushedAlloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa8b8,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1a28,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.72 : 0.82,
      emissive: 0x143850,
      emissiveIntensity: 0.35,
    }),
  );
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x4ddbff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const navLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
  const muzzleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  // 1. Primary sculpted fuselage
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 4.6);
  hullShape.lineTo(1.35, 1.4);
  hullShape.lineTo(1.65, -2.2);
  hullShape.lineTo(0.95, -4.1);
  hullShape.lineTo(-0.95, -4.1);
  hullShape.lineTo(-1.65, -2.2);
  hullShape.lineTo(-1.35, 1.4);
  hullShape.closePath();

  const hullGeo = trackGeo(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.22,
      bevelSegments: 2,
    }),
  );
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.translate(0, -0.35, 0);
  group.add(new THREE.Mesh(hullGeo, hullBlueMat));

  // 2. Forward nose prow
  const noseGeo = trackGeo(new THREE.ConeGeometry(0.92, 3.6, 6));
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.15, 0.52, 1.0);
  const nose = new THREE.Mesh(noseGeo, liveryOrangeMat);
  nose.position.set(0, -0.05, -4.45);
  group.add(nose);

  // 3. Dorsal armored spine
  const spineGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.56, 4.4));
  const spine = new THREE.Mesh(spineGeo, hullSlateMat);
  spine.position.set(0, 0.48, 0.8);
  group.add(spine);

  // 4. Reflective bubble cockpit canopy
  const canopyGeo = trackGeo(new THREE.SphereGeometry(1.05, 18, 12));
  canopyGeo.scale(0.92, 0.52, 2.05);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.54, -1.55);
  group.add(canopy);

  // 5. Metallic cockpit framing hoop
  const hoopGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.075, 8, 20, Math.PI));
  const hoop = new THREE.Mesh(hoopGeo, brushedAlloyMat);
  hoop.position.set(0, 0.34, -0.75);
  hoop.rotation.x = 0.25;
  group.add(hoop);

  // 6-8. Multi-blade feathered wings
  const makeFeatherWing = (length: number, chord: number, thickness: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(length, -chord * 0.45);
    s.lineTo(length * 0.92, -chord);
    s.lineTo(0, -chord * 0.82);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    return trackGeo(g);
  };

  const primaryBladeGeo = makeFeatherWing(5.6, 1.45, 0.14);
  const midBladeGeo = makeFeatherWing(4.4, 1.05, 0.12);
  const rearBladeGeo = makeFeatherWing(3.2, 0.82, 0.10);

  const wingTipLights: THREE.Mesh[] = [];
  const tipGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.45));
  const cannonGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 2.4, 8));
  cannonGeo.rotateX(Math.PI / 2);
  const muzzleGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 8));
  const muzzleMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const wingRoot = new THREE.Group();
    wingRoot.position.set(side * 1.25, 0.0, 0.35);

    const b1 = new THREE.Mesh(primaryBladeGeo, hullBlueMat);
    b1.scale.x = side;
    b1.rotation.z = side * 0.08;
    b1.rotation.y = side * -0.18;
    b1.position.set(0, 0.12, -0.8);
    wingRoot.add(b1);

    const b2 = new THREE.Mesh(midBladeGeo, liveryOrangeMat);
    b2.scale.x = side;
    b2.rotation.z = side * -0.10;
    b2.rotation.y = side * -0.04;
    b2.position.set(side * 0.2, -0.05, 0.45);
    wingRoot.add(b2);

    const b3 = new THREE.Mesh(rearBladeGeo, hullSlateMat);
    b3.scale.x = side;
    b3.rotation.z = side * 0.19;
    b3.rotation.y = side * 0.12;
    b3.position.set(side * 0.15, 0.24, 1.45);
    wingRoot.add(b3);

    const tip = new THREE.Mesh(tipGeo, navLightMat);
    tip.position.set(side * 5.2, 0.48, -1.7);
    wingRoot.add(tip);
    wingTipLights.push(tip);

    // 12. Twin under-wing pulse cannon barrels
    const cannon = new THREE.Mesh(cannonGeo, brushedAlloyMat);
    cannon.position.set(side * 1.75, -0.28, -2.55);
    group.add(cannon);

    const muzzle = new THREE.Mesh(muzzleGeo, muzzleMat);
    muzzle.position.set(side * 1.75, -0.28, -3.85);
    group.add(muzzle);
    muzzleMeshes.push(muzzle);

    group.add(wingRoot);
  }

  // 9. Twin brushed-titanium engine nacelles
  const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.72, 3.1, 14));
  nacelleGeo.rotateX(Math.PI / 2);
  const ringLipGeo = trackGeo(new THREE.TorusGeometry(0.54, 0.09, 8, 16));

  const thrusterFlames: THREE.Mesh[] = [];
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.46, 3.2, 12, 1, true));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 1.6);

  const coreGeo = trackGeo(new THREE.ConeGeometry(0.24, 2.0, 10, 1, true));
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.translate(0, 0, 1.0);

  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(nacelleGeo, brushedAlloyMat);
    nacelle.position.set(side * 1.18, 0.05, 2.55);
    group.add(nacelle);

    const lip = new THREE.Mesh(ringLipGeo, hullSlateMat);
    lip.position.set(side * 1.18, 0.05, 4.08);
    group.add(lip);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 1.18, 0.05, 4.05);
    group.add(flame);
    thrusterFlames.push(flame);

    const core = new THREE.Mesh(coreGeo, flameCoreMat);
    core.position.set(side * 1.18, 0.05, 4.05);
    group.add(core);
    thrusterFlames.push(core);
  }

  // 10. Twin angled dorsal tail fins
  const finGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.35, 1.85));
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, liveryOrangeMat);
    fin.position.set(side * 1.25, 0.82, 2.85);
    fin.rotation.z = side * -0.34;
    fin.rotation.x = -0.22;
    group.add(fin);
  }

  // 11. Center ventral scoop / Kagomite salvage pod
  const podGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.45, 2.4, 8));
  podGeo.rotateX(Math.PI / 2);
  const pod = new THREE.Mesh(podGeo, hullSlateMat);
  pod.position.set(0, -0.58, -0.4);
  group.add(pod);

  const visualContainer = new THREE.Group();
  visualContainer.add(group);

  const muzzleOffsets: [THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(-1.75, -0.28, -4.0),
    new THREE.Vector3(1.75, -0.28, -4.0),
  ];

  const updateVisuals = (
    time: number,
    thrust: number,
    boost: boolean,
    bankAngle: number,
    hitFlash = 0,
    muzzleFlash = 0,
  ): void => {
    group.rotation.z = bankAngle;
    const flicker = 0.92 + 0.08 * Math.sin(time * 48.0) * Math.cos(time * 31.0);
    const lengthScale = (0.35 + thrust * 1.15 + (boost ? 1.45 : 0)) * flicker;
    const widthScale = (0.75 + thrust * 0.25 + (boost ? 0.35 : 0)) * flicker;

    for (let i = 0; i < thrusterFlames.length; i++) {
      const f = thrusterFlames[i];
      f.scale.set(widthScale, widthScale, lengthScale);
    }
    flameMat.color.setHex(boost ? 0xffaa44 : 0x4ddbff);

    if (hitFlash > 0.01) {
      hullBlueMat.emissive.setHex(0xff3b2f);
      hullBlueMat.emissiveIntensity = hitFlash * 1.6;
    } else {
      hullBlueMat.emissiveIntensity = 0;
    }

    muzzleMat.opacity = muzzleFlash;
    for (let i = 0; i < muzzleMeshes.length; i++) {
      muzzleMeshes[i].visible = muzzleFlash > 0.02;
      muzzleMeshes[i].scale.setScalar(0.6 + muzzleFlash * 0.9);
    }
  };

  const dispose = (): void => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group: visualContainer,
    thrusterFlames,
    wingTipLights,
    muzzleOffsets,
    updateVisuals,
    dispose,
  };
}
