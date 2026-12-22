import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ARENA_HALF_L, ARENA_HALF_W } from './types';
import type { ArenaTextures } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  walkableTop?: boolean;
}

export interface RampSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startHeight: number;
  endHeight: number;
}

export interface JumpPad {
  x: number;
  z: number;
  radius: number;
  vy: number;
  vx: number;
  vz: number;
  ring: THREE.Mesh;
}

export interface HealthPickup {
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  group: THREE.Group;
}

export interface BuiltArena {
  group: THREE.Group;
  colliders: ColliderBox[];
  ramps: RampSurface[];
  jumpPads: JumpPad[];
  pickups: HealthPickup[];
  banners: THREE.Mesh[];
  waterMesh: THREE.Mesh;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseY: number[];
  crowdPositions: [number, number, number][];
  groundHeightAt: (x: number, z: number, currentY?: number) => number;
  dispose: () => void;
}

export function buildArena(textures: ArenaTextures): BuiltArena {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const ramps: RampSurface[] = [];
  const jumpPads: JumpPad[] = [];
  const pickups: HealthPickup[] = [];
  const banners: THREE.Mesh[] = [];

  // Shared High-Craft PBR Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRoughness,
    bumpMap: textures.floorBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshPhysicalMaterial({
    map: textures.wallColor,
    roughness: 0.56,
    metalness: 0.1,
    clearcoat: 0.18,
  });
  const concreteDarkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.76,
    metalness: 0.18,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    map: textures.metalTrim,
    roughness: 0.24,
    metalness: 0.84,
    clearcoat: 0.35,
  });
  const orangeAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    roughness: 0.32,
    metalness: 0.18,
    clearcoat: 0.55,
  });
  const blueTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0x2563eb,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.65,
  });
  const redTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.65,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    map: textures.rampStripe,
    roughness: 0.52,
    metalness: 0.18,
  });
  const deckMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.48,
    metalness: 0.12,
    clearcoat: 0.25,
  });

  // Helper to add a beveled tactical stadium obstacle + collider
  const addBlock = (
    x: number,
    yBase: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    trimMat?: THREE.Material,
    walkableTop = true,
    beveled = true
  ) => {
    const geo = beveled
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.18, Math.min(w, h, d) * 0.12))
      : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yBase + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (trimMat) {
      const cap = new THREE.Mesh(new RoundedBoxGeometry(w + 0.18, 0.26, d + 0.18, 2, 0.06), trimMat);
      cap.position.set(x, yBase + h - 0.12, z);
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
    }

    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: yBase,
      maxY: yBase + h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      walkableTop,
    });
    return mesh;
  };

  // Vibrant Sunny Stadium Sky Dome
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(280, 28, 18),
    new THREE.MeshBasicMaterial({ map: textures.skyMap, side: THREE.BackSide, fog: false })
  );
  group.add(skyDome);

  // Sparkling Surrounding Water / Skyline Reflection Basin
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(540, 540),
    new THREE.MeshStandardMaterial({
      map: textures.waterNormal,
      color: 0x0ea5e9,
      roughness: 0.2,
      metalness: 0.35,
    })
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -5.5;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Massive Stadium Concrete Foundation Apron
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_HALF_W * 2 + 44, 5.6, ARENA_HALF_L * 2 + 44),
    concreteDarkMat
  );
  foundation.position.y = -2.81;
  foundation.receiveShadow = true;
  group.add(foundation);

  // Main Playable Competitive Stadium Court (52 x 80)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_HALF_W * 2, ARENA_HALF_L * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // === ICONIC FRAG STADIUM TIERED BLEACHERS & CHEERING CROWD ===
  const bleacherMat = new THREE.MeshStandardMaterial({
    map: textures.bleacherStripe,
    roughness: 0.65,
    metalness: 0.12,
  });
  const crowdPositions: [number, number, number][] = [];
  const crowdBaseY: number[] = [];

  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 5; tier++) {
      const tw = 3.2;
      const th = 2.0 + tier * 1.9;
      const bx = side * (ARENA_HALF_W + 2.8 + tier * 3.1);
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(tw, th, ARENA_HALF_L * 2 + 8),
        bleacherMat
      );
      stand.position.set(bx, th / 2, 0);
      stand.receiveShadow = true;
      stand.castShadow = false;
      group.add(stand);

      // Populate cheering spectator silhouettes along each tier
      for (let z = -ARENA_HALF_L + 2; z <= ARENA_HALF_L - 2; z += 4.2) {
        if ((Math.abs(Math.round(z)) + tier) % 3 === 0) continue; // realistic gaps
        crowdPositions.push([bx + (Math.sin(z + tier) * 0.4), th + 0.9, z]);
        crowdBaseY.push(th + 0.9);
      }
    }

    // Sleek Stadium Canopy Roof Overhanging the Bleachers
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.9, ARENA_HALF_L * 2 + 16),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2, clearcoat: 0.4 })
    );
    canopy.position.set(side * (ARENA_HALF_W + 10.5), 18.2, 0);
    canopy.rotation.z = side * 0.18;
    group.add(canopy);
    // Glowing canopy accent strip
    const rimStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, ARENA_HALF_L * 2 + 14),
      side < 0 ? blueTrimMat : redTrimMat
    );
    rimStrip.position.set(side * (ARENA_HALF_W + 2.0), 16.5, 0);
    group.add(rimStrip);
  }

  // Instanced Cheering Stadium Crowd (vibrant multi-colored sports fans!)
  const crowdGeo = new THREE.BoxGeometry(1.1, 1.8, 1.1);
  const crowdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05 });
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdPositions.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const fanPalette = [0x38bdf8, 0x2563eb, 0xfef08a, 0xf97316, 0xef4444, 0x22c55e, 0xf8fafc, 0xa855f7];
  crowdPositions.forEach(([cx, cy, cz], i) => {
    dummy.position.set(cx, cy, cz);
    dummy.rotation.set(0, cx > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    const sc = 0.88 + (i % 4) * 0.09;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(fanPalette[i % fanPalette.length]);
    crowdMesh.setColorAt(i, cTmp);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  crowdMesh.frustumCulled = false;
  group.add(crowdMesh);

  // Low Perimeter Glass-and-Metal Arena Side Walls
  const pH = 2.6;
  const pT = 1.6;
  addBlock(-(ARENA_HALF_W + pT / 2), 0, 0, pT, pH, ARENA_HALF_L * 2 + pT * 2, wallMat, metalMat, false, false);
  addBlock(ARENA_HALF_W + pT / 2, 0, 0, pT, pH, ARENA_HALF_L * 2 + pT * 2, wallMat, metalMat, false, false);
  addBlock(0, 0, -(ARENA_HALF_L + pT / 2), ARENA_HALF_W * 2, pH + 1.4, pT, wallMat, redTrimMat, false, false);
  addBlock(0, 0, ARENA_HALF_L + pT / 2, ARENA_HALF_W * 2, pH + 1.4, pT, wallMat, blueTrimMat, false, false);

  // === GIANT TEAM BASE GATEWAYS & OVERHEAD JUMBOTRON SCREENS ===
  const buildTeamEndStructure = (team: 'blue' | 'red') => {
    const dir = team === 'blue' ? 1 : -1;
    const zPos = dir * (ARENA_HALF_L + 1.2);
    const trim = team === 'blue' ? blueTrimMat : redTrimMat;
    const jumboTex = team === 'blue' ? textures.jumbotronBlue : textures.jumbotronRed;

    // Towering futuristic Base Spawn Archway
    for (const sx of [-9.5, 9.5]) {
      const pylon = new THREE.Mesh(new RoundedBoxGeometry(2.6, 13.5, 3.2, 2, 0.25), concreteDarkMat);
      pylon.position.set(sx, 6.75, zPos);
      pylon.castShadow = true;
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 11.2, 3.35), trim);
      glow.position.set(sx, 6.5, zPos);
      group.add(pylon, glow);
    }
    const header = new THREE.Mesh(new RoundedBoxGeometry(23, 2.2, 3.4, 2, 0.25), trim);
    header.position.set(0, 12.6, zPos);
    group.add(header);

    // Glowing holographic portal wall backdrop
    const portal = new THREE.Mesh(
      new THREE.PlaneGeometry(16.5, 9.5),
      new THREE.MeshBasicMaterial({
        color: team === 'blue' ? 0x38bdf8 : 0xfb7185,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    portal.position.set(0, 5.2, zPos - dir * 0.4);
    group.add(portal);

    // Giant Overhead Team Jumbotron Screen facing the arena center!
    const screenFrame = new THREE.Mesh(new RoundedBoxGeometry(22, 10.6, 1.4, 2, 0.25), concreteDarkMat);
    screenFrame.position.set(0, 20.5, zPos + dir * 2.2);
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(20.4, 9.2),
      new THREE.MeshBasicMaterial({ map: jumboTex, side: THREE.FrontSide })
    );
    screenFace.position.set(0, 20.5, zPos + dir * 2.2 - dir * 0.75);
    if (team === 'blue') screenFace.rotation.y = Math.PI;
    group.add(screenFrame, screenFace);
  };
  buildTeamEndStructure('blue');
  buildTeamEndStructure('red');

  // Sweeping Overhead Steel Stadium Truss Arches framing the bright blue sky!
  for (const zArch of [-22, 0, 22]) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_HALF_W + 7, 0.85, 8, 36, Math.PI),
      metalMat
    );
    arch.position.set(0, 12, zArch);
    arch.scale.set(1, 0.52, 1);
    group.add(arch);
  }

  // Tall Corner Stadium Floodlights & Fluttering Team Banners
  const corners: [number, number, number][] = [
    [-ARENA_HALF_W - 2.4, -ARENA_HALF_L - 2.4, 0xef4444],
    [ARENA_HALF_W + 2.4, -ARENA_HALF_L - 2.4, 0xef4444],
    [-ARENA_HALF_W - 2.4, ARENA_HALF_L + 2.4, 0x2563eb],
    [ARENA_HALF_W + 2.4, ARENA_HALF_L + 2.4, 0x2563eb],
  ];
  corners.forEach(([cx, cz, bannerCol]) => {
    const mast = new THREE.Group();
    mast.position.set(cx, 0, cz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 25, 10), metalMat);
    pole.position.y = 12.5;
    const head = new THREE.Mesh(new RoundedBoxGeometry(5.2, 1.8, 1.3, 2, 0.15), concreteDarkMat);
    head.position.set(0, 25, 0);
    head.lookAt(0, 10, 0);
    const bulb = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, side: THREE.DoubleSide })
    );
    bulb.position.set(0, 25, 0);
    bulb.lookAt(0, 8, 0);
    bulb.translateZ(0.7);

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 7.2, 3.0),
      new THREE.MeshStandardMaterial({ color: bannerCol, roughness: 0.55, metalness: 0.08 })
    );
    banner.position.set(cx > 0 ? -1.6 : 1.6, 14.5, cz > 0 ? -1.1 : 1.1);
    banners.push(banner);
    mast.add(pole, head, bulb, banner);
    group.add(mast);
  });

  // Distant Stylized City Skyline Silhouettes framing horizon beyond the stadium
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.25 });
  const skyline = new THREE.InstancedMesh(bldgGeo, bldgMat, 28);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const dist = 96 + (i % 4) * 20;
    const w = 10 + (i % 5) * 4;
    const h = 24 + (i % 7) * 10;
    dummy.position.set(Math.cos(a) * dist, h / 2 - 5, Math.sin(a) * dist * 1.15);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    skyline.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(i % 2 === 0 ? 0x64748b : 0x475569);
    skyline.setColorAt(i, cTmp);
  }
  skyline.computeBoundingSphere();
  if (skyline.instanceColor) skyline.instanceColor.needsUpdate = true;
  group.add(skyline);

  // === SYMMETRICAL FRAG ARENA TACTICAL GEOMETRY ===
  // 1. Elevated Central Stadium Deck / Sky-Bridge (Z in [-5, 5], X in [-11.5, 11.5], Height 3.4)
  addBlock(0, 0, 0, 23, 3.4, 10, deckMat, orangeAccentMat, true);

  // Smooth angled ramps leading straight up to the central deck
  const addRamp = (
    x: number,
    z: number,
    widthX: number,
    depthZ: number,
    startH: number,
    endH: number,
    axis: 'x' | 'z'
  ) => {
    const len = axis === 'x' ? widthX : depthZ;
    const heightDiff = Math.abs(endH - startH);
    const slopeLen = Math.hypot(len, heightDiff);
    const angle = Math.atan2(heightDiff, len);

    const rampMesh = new THREE.Mesh(
      axis === 'x'
        ? new THREE.BoxGeometry(slopeLen, 0.55, depthZ)
        : new THREE.BoxGeometry(widthX, 0.55, slopeLen),
      rampMat
    );
    rampMesh.position.set(x, (startH + endH) / 2 - 0.25, z);
    if (axis === 'x') rampMesh.rotation.z = endH > startH ? angle : -angle;
    else rampMesh.rotation.x = endH > startH ? -angle : angle;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);

    ramps.push({
      minX: x - widthX / 2,
      maxX: x + widthX / 2,
      minZ: z - depthZ / 2,
      maxZ: z + depthZ / 2,
      axis,
      startHeight: startH,
      endHeight: endH,
    });
  };

  addRamp(0, 9.2, 8.0, 8.4, 3.4, 0, 'z');
  addRamp(0, -9.2, 8.0, 8.4, 0, 3.4, 'z');

  // Low beveled railing barriers atop central deck
  addBlock(-7.8, 3.4, 4.5, 6.2, 1.15, 0.72, wallMat, blueTrimMat, true);
  addBlock(7.8, 3.4, 4.5, 6.2, 1.15, 0.72, wallMat, blueTrimMat, true);
  addBlock(-7.8, 3.4, -4.5, 6.2, 1.15, 0.72, wallMat, redTrimMat, true);
  addBlock(7.8, 3.4, -4.5, 6.2, 1.15, 0.72, wallMat, redTrimMat, true);

  // 2. Symmetrical Mid-Field Cover Bunkers & Base Shield Walls
  const addSymPair = (x: number, z: number, w: number, h: number, d: number) => {
    addBlock(x, 0, z, w, h, d, wallMat, blueTrimMat, true);
    if (x !== 0) addBlock(-x, 0, z, w, h, d, wallMat, blueTrimMat, true);
    addBlock(x, 0, -z, w, h, d, wallMat, redTrimMat, true);
    if (x !== 0) addBlock(-x, 0, -z, w, h, d, wallMat, redTrimMat, true);
  };

  addSymPair(10.5, 16.5, 6.4, 2.8, 2.0);
  addSymPair(19.0, 11.5, 4.4, 2.1, 2.2);
  addSymPair(14.5, 24.8, 6.6, 2.5, 1.8);
  addSymPair(0, 22.8, 7.8, 2.2, 1.6);

  // Center bridge sports gantry framing pillars
  for (const sx of [-11.3, 11.3]) {
    const col = new THREE.Mesh(new RoundedBoxGeometry(1.1, 9.6, 1.2, 2, 0.14), concreteDarkMat);
    col.position.set(sx, 4.8, 0);
    col.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 8.6, 1.26), orangeAccentMat);
    strip.position.set(sx, 4.8, 0);
    group.add(col, strip);
  }
  const crossBeam = new THREE.Mesh(new RoundedBoxGeometry(24, 1.0, 1.4, 2, 0.15), concreteDarkMat);
  crossBeam.position.set(0, 9.4, 0);
  crossBeam.castShadow = true;
  group.add(crossBeam);

  // 3. Twin Glowing Flank Jump Pads
  const padCoords: [number, number, number, number][] = [
    [-21.2, 2.2, 10.5, 0],
    [21.2, 2.2, -10.5, 0],
  ];
  padCoords.forEach(([px, pz, vx, vz]) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.4, 0.28, 24), metalMat);
    base.position.set(px, 0.14, pz);
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(1.88, 1.88, 0.3, 24),
      new THREE.MeshBasicMaterial({ map: textures.chevronPad })
    );
    face.position.set(px, 0.16, pz);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.13, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(px, 0.65, pz);
    group.add(base, face, ring);
    jumpPads.push({ x: px, z: pz, radius: 2.2, vy: 20.5, vx, vz, ring });
  });

  // 4. Health Pickup Pads
  const pickupCoords: [number, number, number][] = [
    [0, 3.4, 0],
    [-19.5, 0, -19.5],
    [19.5, 0, 19.5],
  ];
  pickupCoords.forEach(([px, py, pz]) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(px, py + 1.15, pz);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.0,
      roughness: 0.2,
      metalness: 0.15,
      clearcoat: 0.7,
    });
    const crossA = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.34, 0.34, 2, 0.05), mat);
    const crossB = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.98, 0.34, 2, 0.05), mat);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.06, 10, 22),
      new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = Math.PI / 2;
    pGroup.add(crossA, crossB, halo);
    group.add(pGroup);

    const pad = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.18, 22),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(px, py + 0.06, pz);
    group.add(pad);

    pickups.push({ x: px, y: py, z: pz, active: true, respawnTimer: 0, group: pGroup });
  });

  const groundHeightAt = (x: number, z: number, currentY = 0): number => {
    let best = 0;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.minX - 0.3 && x <= r.maxX + 0.3 && z >= r.minZ - 0.3 && z <= r.maxZ + 0.3) {
        const t =
          r.axis === 'x'
            ? THREE.MathUtils.clamp((x - r.minX) / (r.maxX - r.minX), 0, 1)
            : THREE.MathUtils.clamp((z - r.minZ) / (r.maxZ - r.minZ), 0, 1);
        const h = r.startHeight + (r.endHeight - r.startHeight) * t;
        if (h <= currentY + 1.4 && h > best) best = h;
      }
    }
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.walkableTop) continue;
      if (x >= c.minX - 0.4 && x <= c.maxX + 0.4 && z >= c.minZ - 0.4 && z <= c.maxZ + 0.4) {
        if (c.maxY <= currentY + 1.15 && c.maxY > best) best = c.maxY;
      }
    }
    return best;
  };

  return {
    group,
    colliders,
    ramps,
    jumpPads,
    pickups,
    banners,
    waterMesh,
    crowdMesh,
    crowdBaseY,
    crowdPositions,
    groundHeightAt,
    dispose: () => {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      group.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          geos.add(mesh.geometry);
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => mats.add(m));
          else if (mesh.material) mats.add(mesh.material);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
