import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HERO_DEFS, type HeroId, type Team } from './types';

export interface HeroModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  weaponGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  shieldDome: THREE.Mesh;
  teamRing: THREE.Mesh;
  jetGlow: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissive: number[];
  dispose: () => void;
}

export interface TargetModelRig {
  root: THREE.Group;
  coreMesh: THREE.Mesh;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  shieldBubble: THREE.Mesh;
  beaconLightMesh: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

/**
 * Creates the iconic softly-beveled Roblox R15 Head using LatheGeometry
 * so it catches realistic studio specular highlights instead of sharp cylinder edges.
 */
function createRobloxR15HeadGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.015),
    new THREE.Vector2(0.355, 0.09),
    new THREE.Vector2(0.375, 0.2),
    new THREE.Vector2(0.378, 0.32),
    new THREE.Vector2(0.375, 0.44),
    new THREE.Vector2(0.355, 0.55),
    new THREE.Vector2(0.285, 0.625),
    new THREE.Vector2(0.18, 0.648),
    new THREE.Vector2(0.0, 0.652),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-resolution 512x256 HD Roblox-style expressive face CanvasTexture
 * with glossy shaded eyes, catchlights, brows, subtle cheek warmth, and crisp mouth shading.
 */
function createHdRobloxFaceTexture(heroId: HeroId, skinHex: number, team: Team): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const baseCol = new THREE.Color(skinHex);
  ctx.fillStyle = '#' + baseCol.getHexString();
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle top/bottom ambient occlusion gradient for 3D realism
  const ao = ctx.createLinearGradient(0, 0, 0, c.height);
  ao.addColorStop(0, 'rgba(0,0,0,0.12)');
  ao.addColorStop(0.2, 'rgba(255,255,255,0.08)');
  ao.addColorStop(0.75, 'rgba(0,0,0,0.0)');
  ao.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, 0, c.width, c.height);

  // LatheGeometry wraps UV x=0.5 directly to +X/+Z seam; we rotate headMesh to align cx=256 on -Z front!
  const cx = 256;
  const teamAccent = team === 'blue' ? '#38bdf8' : '#fb7185';

  // Soft warm cheek blush for life-like HD figurine feel
  const blush = (x: number, y: number) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 24);
    g.addColorStop(0, 'rgba(244, 63, 94, 0.22)');
    g.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
  };
  blush(cx - 58, 138);
  blush(cx + 58, 138);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawGlossyEye = (ex: number, ey: number, rx: number, ry: number, irisCol: string) => {
    // Soft eye socket shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, rx + 4, ry + 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp sclera white
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Rich iris gradient
    const ig = ctx.createRadialGradient(ex, ey + 2, 1, ex, ey, ry * 0.72);
    ig.addColorStop(0, irisCol);
    ig.addColorStop(1, '#0f172a');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, rx * 0.72, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dark pupil
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, ey + 2, rx * 0.36, 0, Math.PI * 2);
    ctx.fill();
    // Dual glossy studio catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - rx * 0.25, ey - ry * 0.28, rx * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + rx * 0.22, ey + ry * 0.22, rx * 0.12, 0, Math.PI * 2);
    ctx.fill();
  };

  if (heroId === 'nooby') {
    drawGlossyEye(cx - 34, 108, 16, 20, '#0ea5e9');
    drawGlossyEye(cx + 34, 108, 16, 20, '#0ea5e9');
    // Expressive cheerful eyebrows
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 52, 78);
    ctx.quadraticCurveTo(cx - 34, 68, cx - 18, 79);
    ctx.moveTo(cx + 18, 79);
    ctx.quadraticCurveTo(cx + 34, 68, cx + 52, 78);
    ctx.stroke();
    // Wide joyful open grin with glossy teeth
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, 144, 34, 0.08, Math.PI - 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 26, 147, 52, 11);
  } else if (heroId === 'bacon') {
    drawGlossyEye(cx - 34, 112, 15, 16, '#92400e');
    drawGlossyEye(cx + 34, 112, 15, 16, '#92400e');
    // Confident angled brown brows
    ctx.strokeStyle = '#3b2314';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 54, 84);
    ctx.lineTo(cx - 16, 94);
    ctx.moveTo(cx + 16, 92);
    ctx.lineTo(cx + 54, 78);
    ctx.stroke();
    // Smirk grin with subtle teeth glint
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 28, 164);
    ctx.quadraticCurveTo(cx + 12, 182, cx + 40, 148);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, 166);
    ctx.quadraticCurveTo(cx + 12, 174, cx + 28, 158);
    ctx.stroke();
  } else if (heroId === 'guest') {
    drawGlossyEye(cx - 34, 112, 16, 15, teamAccent);
    drawGlossyEye(cx + 34, 112, 16, 15, teamAccent);
    // Fierce determined brows
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 54, 86);
    ctx.lineTo(cx - 16, 99);
    ctx.moveTo(cx + 54, 86);
    ctx.lineTo(cx + 16, 99);
    ctx.stroke();
    // Sleek focused smirk
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 24, 162);
    ctx.quadraticCurveTo(cx + 4, 168, cx + 30, 154);
    ctx.stroke();
  } else {
    // Builder: Realistic glossy reflective sunglasses + confident grin
    const drawLens = (x: number, y: number, w: number, h: number) => {
      const lg = ctx.createLinearGradient(x, y, x + w, y + h);
      lg.addColorStop(0, '#020617');
      lg.addColorStop(0.5, '#1e293b');
      lg.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = lg;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
      // Sky specular streak
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 6);
      ctx.lineTo(x + 22, y + 6);
      ctx.lineTo(x + 12, y + h - 6);
      ctx.lineTo(x + 4, y + h - 6);
      ctx.closePath();
      ctx.fill();
    };
    drawLens(cx - 60, 88, 52, 36);
    drawLens(cx + 8, 88, 52, 36);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx - 9, 98, 18, 9);
    // Bold smile with clean teeth
    ctx.fillStyle = '#7c2d12';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, 146, 30, 0.08, Math.PI - 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 22, 149, 44, 10);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail 256x256 stylized fabric/armor shirt texture with folds, seams, and shading.
 */
function createHdShirtTexture(heroId: HeroId, team: Team): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const teamCol = team === 'blue' ? '#2563eb' : '#dc2626';
  const teamLight = team === 'blue' ? '#38bdf8' : '#fb7185';

  if (heroId === 'nooby') {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, team === 'blue' ? '#0284c7' : '#dc2626');
    g.addColorStop(1, team === 'blue' ? '#1d4ed8' : '#991b1b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    // Sporty angled yellow stripe
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, 102);
    ctx.lineTo(256, 68);
    ctx.lineTo(256, 114);
    ctx.lineTo(0, 148);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 160, 256, 14);
    // Metallic N emblem badge
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(80, 74, 96, 98, 16);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'italic 900 68px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 128, 126);
  } else if (heroId === 'bacon') {
    // Open leather/varsity jacket over team shirt
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = teamCol;
    ctx.fillRect(68, 0, 120, 256);
    // Jacket lapels & silver zippers
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 70, 256);
    ctx.fillRect(186, 0, 70, 256);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(64, 0, 6, 256);
    ctx.fillRect(186, 0, 6, 256);
    // Flame/racing chest stripe
    ctx.fillStyle = '#f97316';
    ctx.fillRect(108, 42, 40, 120);
    // Heavy leather tactical belt
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 206, 256, 50);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(96, 212, 64, 34);
  } else if (heroId === 'guest') {
    // Sleek matte black tech hoodie with neon seam piping
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = teamCol;
    ctx.fillRect(0, 0, 256, 36);
    // Diagonal tech armor panels
    ctx.strokeStyle = teamLight;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(54, 62, 148, 118, 18);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 84px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('G', 128, 124);
    // Drawstrings
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(90, 0, 8, 72);
    ctx.fillRect(158, 0, 8, 72);
  } else {
    // High-vis tactical builder vest over slate flannel
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(16, 0, 224, 256);
    ctx.fillStyle = teamCol;
    ctx.fillRect(94, 0, 68, 256);
    // Silver/yellow reflective safety bands
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 146, 256, 28);
    ctx.fillRect(32, 0, 24, 256);
    ctx.fillRect(200, 0, 24, 256);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 154, 256, 12);
    ctx.fillRect(39, 0, 10, 256);
    ctx.fillRect(207, 0, 10, 256);
    // Tool belt & pouches
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 206, 256, 50);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(22, 198, 44, 42);
    ctx.fillRect(190, 198, 44, 42);
  }

  // Subtle fabric weave & bottom AO
  const shadow = ctx.createLinearGradient(0, 0, 0, 256);
  shadow.addColorStop(0, 'rgba(255,255,255,0.12)');
  shadow.addColorStop(0.5, 'rgba(0,0,0,0)');
  shadow.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWeaponMesh(heroId: HeroId, teamColor: number, accentColor: number, metalColor: number): {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: metalColor,
    roughness: 0.28,
    metalness: 0.78,
    clearcoat: 0.4,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.3,
    metalness: 0.22,
    clearcoat: 0.65,
  });
  const teamMat = new THREE.MeshPhysicalMaterial({
    color: teamColor,
    roughness: 0.26,
    metalness: 0.25,
    clearcoat: 0.7,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.1,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
  });

  let muzzleZ = -1.05;

  if (heroId === 'nooby') {
    const receiver = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.28, 0.82, 3, 0.04), bodyMat);
    receiver.position.set(0, 0, -0.2);
    const shroud = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.14, 0.56, 3, 0.03), teamMat);
    shroud.position.set(0, 0.16, -0.34);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.62, 14), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.74);
    const cell = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 0.24, 2, 0.03), glowMat);
    cell.position.set(0, -0.14, -0.22);
    const optic = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.12, 0.2, 2, 0.02), trimMat);
    optic.position.set(0, 0.26, -0.2);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 12), lensMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0, 0.26, -0.3);
    group.add(receiver, shroud, barrel, cell, optic, glass);
    muzzleZ = -1.08;
  } else if (heroId === 'bacon') {
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.3, 0.72, 3, 0.05), bodyMat);
    chassis.position.set(0, 0, -0.18);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.62, 14), bodyMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.1, 0.05, -0.66);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.1;
    const clamp = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.18, 0.22, 3, 0.03), trimMat);
    clamp.position.set(0, 0.05, -0.6);
    const teamStrip = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.1, 0.38, 2, 0.02), teamMat);
    teamStrip.position.set(0, 0.18, -0.16);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 12), glowMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0, -0.14, -0.36);
    group.add(chassis, barrelL, barrelR, clamp, teamStrip, coil);
    muzzleZ = -1.02;
  } else if (heroId === 'guest') {
    const stock = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.24, 0.84, 3, 0.03), bodyMat);
    stock.position.set(0, 0, -0.18);
    const railTop = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.08, 0.98, 2, 0.02), teamMat);
    railTop.position.set(0, 0.09, -0.88);
    const railBot = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.08, 0.98, 2, 0.02), bodyMat);
    railBot.position.set(0, -0.06, -0.88);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.9), glowMat);
    core.position.set(0, 0.015, -0.86);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.42, 14), trimMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.22, -0.28);
    const scopeGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), lensMat);
    scopeGlass.rotation.x = Math.PI / 2;
    scopeGlass.position.set(0, 0.22, -0.49);
    group.add(stock, railTop, railBot, core, scope, scopeGlass);
    muzzleZ = -1.42;
  } else {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 16), trimMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, -0.02, -0.24);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.84, 16), bodyMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.08, -0.54);
    const muzzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 10, 20), teamMat);
    muzzleRim.position.set(0, 0.08, -0.95);
    const glowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12), glowMat);
    glowCap.rotation.x = Math.PI / 2;
    glowCap.position.set(0, 0.08, -0.93);
    group.add(drum, tube, muzzleRim, glowCap);
    muzzleZ = -1.04;
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = false;
    }
  });

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.04, muzzleZ);
  group.add(muzzlePoint);

  const flashGeo = new THREE.OctahedronGeometry(0.28, 0);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfff7c2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.copy(muzzlePoint.position);
  group.add(muzzleFlash);

  return { group, muzzlePoint, muzzleFlash };
}

export function createViewModelWeapon(heroId: HeroId, team: Team): {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  dispose: () => void;
} {
  const def = HERO_DEFS[heroId];
  const teamColor = team === 'blue' ? 0x2563eb : 0xdc2626;
  const built = buildWeaponMesh(heroId, teamColor, def.visorColor, def.weaponColor);
  built.group.scale.setScalar(0.95);
  built.group.position.set(0.38, -0.32, -0.58);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: def.skinColor,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const hand = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.24, 0.34, 3, 0.05), skinMat);
  hand.position.set(0, -0.14, 0.1);
  built.group.add(hand);

  built.group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = false;
  });
  return {
    group: built.group,
    muzzleFlash: built.muzzleFlash,
    dispose: () => disposeGroup(built.group),
  };
}

/**
 * Builds a high-detail HD 3D Roblox R15-style character using RoundedBoxGeometry,
 * LatheGeometry smoothly rounded head, MeshPhysicalMaterial clearcoat plastic/armor sheen,
 * articulated knee/elbow/sneaker sub-parts, and 512px procedural HD faces & shirts.
 */
export function createHeroModel(heroId: HeroId, team: Team, shadowTex: THREE.Texture): HeroModelRig {
  const def = HERO_DEFS[heroId];
  const teamHex = team === 'blue' ? 0x2563eb : 0xef4444;
  const teamBright = team === 'blue' ? 0x60a5fa : 0xf87171;
  const scale = heroId === 'bacon' ? 1.07 : heroId === 'guest' ? 0.99 : 1.0;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(scale);
  root.add(bodyGroup);

  // HD Glossy Vinyl / Clearcoat Toy-Plastic & Fabric PBR materials
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: def.skinColor,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
  });
  const shirtTex = createHdShirtTexture(heroId, team);
  const torsoBaseMat = new THREE.MeshPhysicalMaterial({
    color: team === 'blue' ? def.torsoColor : mixColor(def.torsoColor, 0xdc2626, 0.42),
    roughness: 0.46,
    metalness: 0.08,
    clearcoat: 0.22,
  });
  const torsoFrontMat = new THREE.MeshPhysicalMaterial({
    map: shirtTex,
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.25,
  });
  const legsMat = new THREE.MeshPhysicalMaterial({
    color: heroId === 'nooby' && team === 'red' ? 0x4d7c0f : def.legsColor,
    roughness: 0.48,
    metalness: 0.05,
    clearcoat: 0.18,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.05,
  });
  const darkGearMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.58,
  });
  const teamTrimMat = new THREE.MeshPhysicalMaterial({
    color: teamHex,
    emissive: teamHex,
    emissiveIntensity: 0.22,
    roughness: 0.25,
    metalness: 0.22,
    clearcoat: 0.68,
  });
  const hairBrownMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2314,
    roughness: 0.38,
    metalness: 0.05,
    clearcoat: 0.35,
  });
  const hairHighlightMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f4024,
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 0.38,
  });

  const faceTex = createHdRobloxFaceTexture(heroId, def.skinColor, team);
  const headFaceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    roughness: 0.22,
    metalness: 0.03,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
  });

  const flashMaterials = [skinMat, torsoBaseMat, torsoFrontMat, legsMat, teamTrimMat];
  const baseEmissive = flashMaterials.map((m) => m.emissiveIntensity);

  // Soft grounded contact shadow blob
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9 * scale, 1.9 * scale),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.58, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Glowing team ring beneath feet
  const teamRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76 * scale, 0.94 * scale, 28),
    new THREE.MeshBasicMaterial({
      color: teamBright,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.06;
  root.add(teamRing);

  // Articulated Sculpted R15 Legs with Knee Pads & Detailed Chunky Sneakers (pivot at hip y=0.98)
  const buildHdLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.26, 0.98, 0);

    const thigh = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.48, 0.44, 3, 0.07), legsMat);
    thigh.position.y = -0.22;

    const kneePad = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.16, 0.12, 2, 0.03), darkGearMat);
    kneePad.position.set(0, -0.45, -0.22);

    const shin = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.36, 0.42, 3, 0.06), legsMat);
    shin.position.y = -0.6;

    // Detailed multi-part athletic sneaker / boot
    const bootUpper = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.22, 0.54, 3, 0.05), teamTrimMat);
    bootUpper.position.set(0, -0.82, -0.05);
    const bootSole = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.09, 0.58, 2, 0.03), shoeSoleMat);
    bootSole.position.set(0, -0.935, -0.05);

    leg.add(thigh, kneePad, shin, bootUpper, bootSole);
    return leg;
  };
  const leftLeg = buildHdLeg(-1);
  const rightLeg = buildHdLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Sculpted R15 Lower Waist + Rounded Upper Torso + Tactical Collar/Belt
  const waist = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.26, 0.48, 3, 0.05), legsMat);
  waist.position.y = 1.06;

  const torso = new THREE.Mesh(
    new RoundedBoxGeometry(1.02, 0.82, 0.54, 4, 0.08),
    [torsoBaseMat, torsoBaseMat, torsoBaseMat, torsoBaseMat, torsoBaseMat, torsoFrontMat]
  );
  torso.position.y = 1.5;

  // Front crisp graphic plate slightly raised so RoundedBox UV curvature never distorts emblem!
  const chestGraphic = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.72), torsoFrontMat);
  chestGraphic.position.set(0, 1.5, -0.275);
  chestGraphic.rotation.y = Math.PI;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 20), darkGearMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.92;

  const belt = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.14, 0.56, 2, 0.03), darkGearMat);
  belt.position.y = 1.13;
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.1, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.85 }));
  buckle.position.set(0, 1.13, -0.27);

  bodyGroup.add(waist, torso, chestGraphic, collar, belt, buckle);

  // Sculpted Dual-Thruster Jetpack Backpack
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.58, 0.28, 3, 0.06), teamTrimMat);
  pack.position.set(0, 1.54, 0.36);
  const thrL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 12), darkGearMat);
  thrL.position.set(-0.18, 1.24, 0.42);
  const thrR = thrL.clone();
  thrR.position.x = 0.18;
  const jetGlow = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.52, 10),
    new THREE.MeshBasicMaterial({ color: teamBright, transparent: true, opacity: 0.0 })
  );
  jetGlow.rotation.x = Math.PI;
  jetGlow.position.set(0, 0.98, 0.42);
  bodyGroup.add(pack, thrL, thrR, jetGlow);

  // Smooth Lathe-Sculpted HD Roblox R15 Head!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.93, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 16), skinMat);
  neck.position.y = 0.02;
  const headGeo = createRobloxR15HeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, headFaceMat);
  // LatheGeometry puts u=0.5 (face center cx=256) directly on -Z forward when rotation.y = 0!
  headMesh.rotation.y = 0;
  headGroup.add(neck, headMesh);

  // High-Detail Iconic Roblox Accessories per Hero!
  if (heroId === 'nooby') {
    // Sleek glossy sports headphones + yellow sculpted hair tuft + backward visor
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 10, 22, Math.PI), darkGearMat);
    band.position.set(0, 0.38, 0.02);
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), teamTrimMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.4, 0.32, 0);
    const earR = earL.clone();
    earR.position.x = 0.4;
    const capDome = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.2, 0.66, 3, 0.06), teamTrimMat);
    capDome.position.set(0, 0.6, 0.03);
    const visorBill = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.06, 0.34, 2, 0.02), new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.25, clearcoat: 0.7 }));
    visorBill.position.set(0, 0.54, -0.34);
    headGroup.add(band, earL, earR, capDome, visorBill);
  } else if (heroId === 'bacon') {
    // Sculpted HD multi-layered "Bacon Hair" — 9 glossy sweeping brown hair locks!
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.24, 0.82, 4, 0.08), hairBrownMat);
    crown.position.set(0, 0.6, 0.04);
    const backMass = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.52, 0.3, 4, 0.08), hairBrownMat);
    backMass.position.set(0, 0.38, 0.3);
    for (let i = 0; i < 6; i++) {
      const lock = new THREE.Mesh(
        new RoundedBoxGeometry(0.19, 0.15, 0.54, 3, 0.05),
        i % 2 === 0 ? hairHighlightMat : hairBrownMat
      );
      lock.position.set(-0.34 + i * 0.136, 0.66 + (i % 2) * 0.06, -0.18 - (i % 3) * 0.06);
      lock.rotation.x = 0.28;
      lock.rotation.y = (i - 2.5) * 0.14;
      lock.rotation.z = (i - 2.5) * -0.06;
      headGroup.add(lock);
    }
    const sideL = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.36, 0.36, 3, 0.05), hairBrownMat);
    sideL.position.set(-0.4, 0.44, 0.02);
    const sideR = sideL.clone();
    sideR.position.x = 0.4;
    headGroup.add(crown, backMass, sideL, sideR);
  } else if (heroId === 'guest') {
    // Sleek glossy curved tactical Baseball Cap + glowing visor emblem
    const capMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.35, clearcoat: 0.45 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    crown.position.set(0, 0.48, 0);
    crown.scale.set(1.0, 0.72, 1.05);
    const bill = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.07, 0.44, 3, 0.03), teamTrimMat);
    bill.position.set(0, 0.5, -0.38);
    bill.rotation.x = 0.08;
    const badge = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.15, 0.08, 2, 0.02), teamTrimMat);
    badge.position.set(0, 0.62, -0.38);
    // Hoodie collar sitting behind head
    const hoodFold = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.1, 10, 20), capMat);
    hoodFold.rotation.x = Math.PI / 2;
    hoodFold.position.set(0, 0.04, 0.14);
    headGroup.add(crown, bill, badge, hoodFold);
  } else {
    // Glossy Domed Hard Hat (Sphere hemisphere + wide curved brim + center ridge + glowing headlamp!)
    const hatMat = new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.18, metalness: 0.06, clearcoat: 0.92, clearcoatRoughness: 0.1 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    dome.position.set(0, 0.49, 0);
    dome.scale.set(1.0, 0.8, 1.04);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.06, 24), hatMat);
    brim.position.set(0, 0.5, -0.05);
    const ridge = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.78, 3, 0.04), new THREE.MeshPhysicalMaterial({ color: 0xfde047, roughness: 0.22, clearcoat: 0.8 }));
    ridge.position.set(0, 0.78, 0);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.5 }));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.65, -0.44);
    headGroup.add(dome, brim, ridge, lamp);
  }
  bodyGroup.add(headGroup);

  // Articulated Sculpted R15 Arms + Shoulder Armor Pauldrons
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.74, 1.8, 0);
  const pauldronL = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.28, 0.46, 3, 0.06), teamTrimMat);
  pauldronL.position.y = -0.04;
  const sleeveL = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 0.42, 3, 0.06), torsoBaseMat);
  sleeveL.position.y = -0.22;
  const forearmL = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.44, 0.38, 3, 0.07), skinMat);
  forearmL.position.y = -0.58;
  const cuffL = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.1, 0.42, 2, 0.02), darkGearMat);
  cuffL.position.y = -0.76;
  const handL = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.22, 0.34, 3, 0.06), skinMat);
  handL.position.y = -0.9;
  leftArm.add(pauldronL, sleeveL, forearmL, cuffL, handL);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.74, 1.8, 0);
  const pauldronR = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.28, 0.46, 3, 0.06), teamTrimMat);
  pauldronR.position.y = -0.04;
  const armRGroup = new THREE.Group();
  const sleeveR = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 0.42, 3, 0.06), torsoBaseMat);
  sleeveR.position.y = -0.2;
  const forearmR = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.48, 0.38, 3, 0.07), skinMat);
  forearmR.position.y = -0.58;
  armRGroup.add(sleeveR, forearmR);
  armRGroup.rotation.x = Math.PI / 2.08;
  armRGroup.position.set(0, -0.1, 0.04);

  const builtWeapon = buildWeaponMesh(heroId, teamHex, def.visorColor, def.weaponColor);
  builtWeapon.group.position.set(0, -0.12, -0.92);
  rightArm.add(pauldronR, armRGroup, builtWeapon.group);

  bodyGroup.add(leftArm, rightArm);

  bodyGroup.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== builtWeapon.muzzleFlash && c !== jetGlow) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  // Ability Aegis Shield Dome
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.78 * scale, 22, 16),
    new THREE.MeshBasicMaterial({
      color: team === 'blue' ? 0x38bdf8 : 0xfb7185,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldDome.position.y = 1.3;
  shieldDome.visible = false;
  root.add(shieldDome);

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    weaponGroup: builtWeapon.group,
    muzzlePoint: builtWeapon.muzzlePoint,
    muzzleFlash: builtWeapon.muzzleFlash,
    shieldDome,
    teamRing,
    jetGlow,
    flashMaterials,
    baseEmissive,
    dispose: () => {
      shirtTex.dispose();
      faceTex.dispose();
      disposeGroup(root);
    },
  };
}

export function createTargetModel(team: Team, kind: 'shield' | 'main', shadowTex: THREE.Texture): TargetModelRig {
  const isMain = kind === 'main';
  const s = isMain ? 1.35 : 0.98;
  const teamHex = team === 'blue' ? 0x2563eb : 0xef4444;
  const teamGlow = team === 'blue' ? 0x38bdf8 : 0xfb7185;

  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0 * s, 6.0 * s),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.58, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  root.add(shadow);

  const concreteMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.58, metalness: 0.08, clearcoat: 0.2 });
  const steelMat = new THREE.MeshPhysicalMaterial({ color: 0x334155, roughness: 0.26, metalness: 0.8, clearcoat: 0.4 });
  const teamMat = new THREE.MeshPhysicalMaterial({ color: teamHex, roughness: 0.28, metalness: 0.25, clearcoat: 0.7 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: teamGlow,
    emissive: teamGlow,
    emissiveIntensity: 1.35,
    roughness: 0.14,
    metalness: 0.28,
  });

  // Sleek FRAG-style beveled target pedestal
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * s, 2.5 * s, 0.78, 12), concreteMat);
  plinth.position.y = 0.39;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.65 * s, 1.95 * s, 0.65, 12), steelMat);
  collar.position.y = 1.05;
  const teamBand = new THREE.Mesh(new THREE.CylinderGeometry(1.8 * s, 1.8 * s, 0.28, 12), teamMat);
  teamBand.position.y = 0.86;
  root.add(plinth, collar, teamBand);

  // 4 Angled Sci-Fi Stadium Fins
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new RoundedBoxGeometry(0.46 * s, 2.6 * s, 0.9 * s, 3, 0.06), steelMat);
    fin.position.set(Math.cos(angle) * 1.48 * s, 2.2 * s, Math.sin(angle) * 1.48 * s);
    fin.rotation.y = -angle;
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.5 * s, 1.25 * s, 0.28 * s, 2, 0.04), teamMat);
    stripe.position.set(Math.cos(angle) * 1.66 * s, 2.2 * s, Math.sin(angle) * 1.66 * s);
    stripe.rotation.y = -angle;
    root.add(fin, stripe);
  }

  // Faceted glowing energy crystal target core
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.12 * s, 0), coreMat);
  coreMesh.position.y = 3.2 * s;
  root.add(coreMesh);

  // Rotating neon arena rings
  const ringMat = new THREE.MeshBasicMaterial({ color: teamGlow, transparent: true, opacity: 0.9 });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.68 * s, 0.095 * s, 10, 28), ringMat);
  ringA.position.y = 3.2 * s;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.36 * s, 0.075 * s, 10, 24), ringMat);
  ringB.position.y = 3.2 * s;
  ringB.rotation.x = Math.PI / 2.2;
  root.add(ringA, ringB);

  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.7 * s, 22, 16),
    new THREE.MeshBasicMaterial({
      color: teamGlow,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldBubble.position.y = 2.75 * s;
  shieldBubble.visible = false;
  root.add(shieldBubble);

  const beaconLightMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * s, 0.22 * s, isMain ? 18 : 12, 10),
    new THREE.MeshBasicMaterial({ color: teamGlow, transparent: true, opacity: 0.16, depthWrite: false })
  );
  beaconLightMesh.position.y = isMain ? 11 : 7.5;
  root.add(beaconLightMesh);

  root.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== shieldBubble && c !== beaconLightMesh && c !== shadow) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  return {
    root,
    coreMesh,
    ringA,
    ringB,
    shieldBubble,
    beaconLightMesh,
    flashMaterials: [coreMat, teamMat, concreteMat],
    dispose: () => disposeGroup(root),
  };
}

function mixColor(a: number, b: number, t: number): number {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  ca.lerp(cb, t);
  return ca.getHex();
}

export function disposeGroup(group: THREE.Group): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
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
}
