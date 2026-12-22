import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildArena, type BuiltArena } from './arena';
import { SoundEngine } from './audio';
import {
  createHeroModel,
  createTargetModel,
  createViewModelWeapon,
  type HeroModelRig,
  type TargetModelRig,
} from './models';
import { createArenaTextures, type ArenaTextures } from './textures';
import {
  ARENA_HALF_L,
  ARENA_HALF_W,
  GRAVITY,
  HERO_DEFS,
  HERO_ORDER,
  MATCH_DURATION_SEC,
  SCORE_LIMIT,
  loadSavedRecord,
  saveMatchRecord,
  type CameraMode,
  type Difficulty,
  type GamePhase,
  type HeroId,
  type HudSnapshot,
  type KillFeedEntry,
  type MatchStats,
  type SavedRecord,
  type Team,
} from './types';

interface HeroActor {
  slotIndex: number;
  team: Team;
  heroId: HeroId;
  rig: HeroModelRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  respawnTimer: number;
  grounded: boolean;
  ammo: number;
  fireCooldown: number;
  reloadTimer: number;
  abilityCooldown: number;
  abilityActive: number;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  stridePhase: number;
  aiThinkTimer: number;
  aiStrafeDir: number;
  aiGoalX: number;
  aiGoalZ: number;
  recoilKick: number;
  isPlayer: boolean;
}

interface TargetObjective {
  id: string;
  label: string;
  team: Team;
  kind: 'shield' | 'main';
  x: number;
  z: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlashTimer: number;
  rig: TargetModelRig;
}

interface Projectile {
  active: boolean;
  mesh: THREE.Mesh;
  team: Team;
  owner: HeroActor;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  damage: number;
  splashRadius: number;
  life: number;
  maxLife: number;
  color: number;
}

interface Particle {
  active: boolean;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

// Reusable module-scope math temporaries (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _crowdDummy = new THREE.Object3D();

const BLUE_SPAWNS: [number, number][] = [
  [-6.5, 31],
  [0, 34.5],
  [6.5, 31],
  [0, 28],
];
const RED_SPAWNS: [number, number][] = [
  [-6.5, -31],
  [0, -34.5],
  [6.5, -31],
  [0, -28],
];

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class BlitzGameEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ArenaTextures;
  private arena!: BuiltArena;
  private sound = new SoundEngine();

  private actors: HeroActor[] = [];
  private targets: TargetObjective[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private viewModels = new Map<HeroId, { group: THREE.Group; muzzleFlash: THREE.Mesh; dispose: () => void }>();

  private sharedProjGeo = new THREE.BoxGeometry(0.28, 0.28, 0.92);
  private sharedSphereGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
  private sharedPartGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);

  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'tps';
  private autoFire = true;
  private difficulty: Difficulty = 'veteran';
  private pointerLocked = false;
  private webglLost = false;

  private blueScore = 0;
  private redScore = 0;
  private timeRemaining = MATCH_DURATION_SEC;
  private activePlayerSlot = 0;
  private elapsedTime = 0;
  private titleOrbitAngle = 0.65;

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private hitFlash = 0;
  private damageFlash = 0;
  private elimBanner = '';
  private elimBannerTimer = 0;
  private hudEmitTimer = 0;
  private killSeq = 1;
  private killFeed: KillFeedEntry[] = [];
  private stats: MatchStats = { eliminations: 0, deaths: 0, damageDealt: 0, targetsDestroyed: 0 };
  private savedRecord: SavedRecord = loadSavedRecord();
  private isTargetLocked = false;
  private targetFov = 68;
  private currentFov = 68;
  private camBobPhase = 0;
  private playerJumpBuffer = 0;

  // Input state (separated continuous held vs touch joystick)
  private heldKeys = new Set<string>();
  private mouseFireHeld = false;
  private touchFireHeld = false;
  private mouseDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;

  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void
  ) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    this.initScene();
    this.initEntities();
    this.initPools();
    this.bindEvents();
    this.handleResize();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader pre-warm issues on edge GPUs
      }
    }

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private initScene(): void {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd2ff);
    this.scene.fog = new THREE.Fog(0x9bd2ff, 68, 215);

    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.15, 360);
    this.scene.add(this.camera);

    // Studio environment reflection via RoomEnvironment (keeps glossy plastic & metal bright!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point sunlit outdoor rig
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0xdfc296, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.85);
    sun.position.set(42, 68, 34);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 165;
    sun.shadow.camera.left = -46;
    sun.shadow.camera.right = 46;
    sun.shadow.camera.top = 56;
    sun.shadow.camera.bottom = -56;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.58);
    rim.position.set(-40, 26, -42);
    this.scene.add(rim);

    // Procedural textures & sunlit coastal stadium arena
    this.textures = createArenaTextures(this.renderer);
    this.arena = buildArena(this.textures);
    this.scene.add(this.arena.group);

    // Create FPS view-model weapons attached to camera (hidden in TPS)
    HERO_ORDER.forEach((heroId) => {
      const vm = createViewModelWeapon(heroId, 'blue');
      vm.group.visible = false;
      this.camera.add(vm.group);
      this.viewModels.set(heroId, vm);
    });
  }

  private initEntities(): void {
    // Clean previous if any
    this.actors.forEach((a) => {
      this.scene.remove(a.rig.root);
      a.rig.dispose();
    });
    this.targets.forEach((t) => {
      this.scene.remove(t.rig.root);
      t.rig.dispose();
    });
    this.actors = [];
    this.targets = [];

    // 4 Blue Squad Heroes (slot 0 controlled initially by player)
    HERO_ORDER.forEach((heroId, idx) => {
      const def = HERO_DEFS[heroId];
      const rig = createHeroModel(heroId, 'blue', this.textures.contactShadow);
      const [sx, sz] = BLUE_SPAWNS[idx];
      this.scene.add(rig.root);
      this.actors.push({
        slotIndex: idx,
        team: 'blue',
        heroId,
        rig,
        x: sx,
        y: 0,
        z: sz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0, // facing -Z toward enemy base
        pitch: 0,
        hp: def.maxHp,
        maxHp: def.maxHp,
        shield: 0,
        alive: true,
        respawnTimer: 0,
        grounded: true,
        ammo: def.magSize,
        fireCooldown: 0,
        reloadTimer: 0,
        abilityCooldown: 0,
        abilityActive: 0,
        hitFlashTimer: 0,
        muzzleFlashTimer: 0,
        stridePhase: idx * 1.3,
        aiThinkTimer: 0.2 + idx * 0.15,
        aiStrafeDir: idx % 2 === 0 ? 1 : -1,
        aiGoalX: (idx - 1.5) * 9,
        aiGoalZ: -8,
        recoilKick: 0,
        isPlayer: idx === this.activePlayerSlot,
      });
    });

    // 4 Red Rival Squad Heroes
    HERO_ORDER.forEach((heroId, idx) => {
      const def = HERO_DEFS[heroId];
      const rig = createHeroModel(heroId, 'red', this.textures.contactShadow);
      const [sx, sz] = RED_SPAWNS[idx];
      this.scene.add(rig.root);
      this.actors.push({
        slotIndex: idx,
        team: 'red',
        heroId,
        rig,
        x: sx,
        y: 0,
        z: sz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI, // facing +Z toward blue base
        pitch: 0,
        hp: def.maxHp,
        maxHp: def.maxHp,
        shield: 0,
        alive: true,
        respawnTimer: 0,
        grounded: true,
        ammo: def.magSize,
        fireCooldown: 0,
        reloadTimer: 0,
        abilityCooldown: 0,
        abilityActive: 0,
        hitFlashTimer: 0,
        muzzleFlashTimer: 0,
        stridePhase: idx * 1.1,
        aiThinkTimer: 0.2 + idx * 0.18,
        aiStrafeDir: idx % 2 === 0 ? -1 : 1,
        aiGoalX: (idx - 1.5) * 9,
        aiGoalZ: 8,
        recoilKick: 0,
        isPlayer: false,
      });
    });

    // 6 Objective Base Target Beacons (2 Flank Shields + 1 Main Core per team)
    const targetSpecs: Array<{
      id: string;
      label: string;
      team: Team;
      kind: 'shield' | 'main';
      x: number;
      z: number;
      hp: number;
    }> = [
      { id: 'red-a', label: 'A', team: 'red', kind: 'shield', x: -14.8, z: -26.2, hp: 500 },
      { id: 'red-b', label: 'B', team: 'red', kind: 'shield', x: 14.8, z: -26.2, hp: 500 },
      { id: 'red-main', label: 'CORE', team: 'red', kind: 'main', x: 0, z: -32.2, hp: 900 },
      { id: 'blue-a', label: 'A', team: 'blue', kind: 'shield', x: -14.8, z: 26.2, hp: 500 },
      { id: 'blue-b', label: 'B', team: 'blue', kind: 'shield', x: 14.8, z: 26.2, hp: 500 },
      { id: 'blue-main', label: 'CORE', team: 'blue', kind: 'main', x: 0, z: 32.2, hp: 900 },
    ];

    targetSpecs.forEach((spec) => {
      const rig = createTargetModel(spec.team, spec.kind, this.textures.contactShadow);
      rig.root.position.set(spec.x, 0, spec.z);
      this.scene.add(rig.root);
      this.targets.push({
        id: spec.id,
        label: spec.label,
        team: spec.team,
        kind: spec.kind,
        x: spec.x,
        z: spec.z,
        radius: spec.kind === 'main' ? 2.6 : 2.0,
        height: spec.kind === 'main' ? 5.6 : 4.2,
        hp: spec.hp,
        maxHp: spec.hp,
        alive: true,
        hitFlashTimer: 0,
        rig,
      });
    });
  }

  private initPools(): void {
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const mesh = new THREE.Mesh(this.sharedProjGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false,
        mesh,
        team: 'blue',
        owner: this.actors[0],
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        damage: 0,
        splashRadius: 0,
        life: 0,
        maxLife: 1,
        color: 0xfef08a,
      });
    }

    for (let i = 0; i < 140; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new THREE.Mesh(this.sharedPartGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        active: false,
        mesh,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        size: 1,
        gravity: 16,
      });
    }

    for (let i = 0; i < 40; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vy: 3.0,
        text: '',
        color: '#ffffff',
        life: 0,
        maxLife: 0.7,
        scale: 1,
      });
    }
  }

  // === PUBLIC CONTROLS FOR REACT SHELL & ANDROID TOUCH ===

  public startMatch(difficulty?: Difficulty): void {
    this.sound.unlock();
    if (difficulty) this.difficulty = difficulty;
    this.resetMatchState();
    this.phase = 'playing';
    this.emitHud();
  }

  public setPhasePaused(paused: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    if (paused) {
      this.clearInputs();
      this.exitPointerLock();
    }
    this.emitHud();
  }

  public returnToTitle(): void {
    this.clearInputs();
    this.exitPointerLock();
    this.resetMatchState();
    this.phase = 'title';
    this.emitHud();
  }

  public setDifficulty(d: Difficulty): void {
    this.difficulty = d;
    this.emitHud();
  }

  public toggleCameraMode(): void {
    this.sound.unlock();
    this.cameraMode = this.cameraMode === 'tps' ? 'fps' : 'tps';
    this.sound.playSwitch();
    this.emitHud();
  }

  public toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud();
  }

  public switchHero(slotIndex: number): void {
    if (this.phase !== 'playing') return;
    if (slotIndex < 0 || slotIndex >= 4) return;
    if (slotIndex === this.activePlayerSlot) return;
    const target = this.actors[slotIndex];
    if (!target || !target.alive) return;

    const prev = this.actors[this.activePlayerSlot];
    if (prev) prev.isPlayer = false;
    this.activePlayerSlot = slotIndex;
    target.isPlayer = true;
    target.pitch = THREE.MathUtils.clamp(target.pitch, -0.5, 0.5);
    this.sound.playSwitch();
    this.spawnBurst(target.x, target.y + 1.4, target.z, 0x38bdf8, 12, 6);
    this.emitHud();
  }

  public cycleHero(): void {
    for (let step = 1; step <= 4; step++) {
      const idx = (this.activePlayerSlot + step) % 4;
      if (this.actors[idx]?.alive) {
        this.switchHero(idx);
        return;
      }
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const p = this.actors[this.activePlayerSlot];
    if (!p) return;
    const sens = this.pointerLocked ? 0.0023 : 0.0052;
    p.yaw -= dx * sens;
    p.pitch = THREE.MathUtils.clamp(p.pitch - dy * sens, -0.72, 0.62);
  }

  public setTouchFire(active: boolean): void {
    this.sound.unlock();
    this.touchFireHeld = active;
  }

  public triggerJump(): void {
    this.sound.unlock();
    this.playerJumpBuffer = 0.14;
  }

  public triggerAbility(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    const p = this.actors[this.activePlayerSlot];
    if (p && p.alive) this.activateAbility(p);
  }

  public triggerReload(): void {
    if (this.phase !== 'playing') return;
    const p = this.actors[this.activePlayerSlot];
    if (p && p.alive) this.startReload(p);
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing') return;
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Fallback drag aim stays active smoothly
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  private resetMatchState(): void {
    this.blueScore = 0;
    this.redScore = 0;
    this.timeRemaining = MATCH_DURATION_SEC;
    this.activePlayerSlot = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hitMarkerTimer = 0;
    this.hitFlash = 0;
    this.damageFlash = 0;
    this.elimBanner = '';
    this.elimBannerTimer = 0;
    this.killFeed = [];
    this.stats = { eliminations: 0, deaths: 0, damageDealt: 0, targetsDestroyed: 0 };

    // Clear pools
    this.projectiles.forEach((p) => {
      p.active = false;
      p.mesh.visible = false;
    });
    this.particles.forEach((pt) => {
      pt.active = false;
      pt.mesh.visible = false;
    });
    this.floatingTexts.forEach((ft) => (ft.active = false));

    // Reset actors
    this.actors.forEach((a) => {
      const def = HERO_DEFS[a.heroId];
      const sp = a.team === 'blue' ? BLUE_SPAWNS[a.slotIndex] : RED_SPAWNS[a.slotIndex];
      a.x = sp[0];
      a.y = 0;
      a.z = sp[1];
      a.vx = 0;
      a.vy = 0;
      a.vz = 0;
      a.yaw = a.team === 'blue' ? 0 : Math.PI;
      a.pitch = 0;
      a.hp = def.maxHp;
      a.maxHp = def.maxHp;
      a.shield = 0;
      a.alive = true;
      a.respawnTimer = 0;
      a.ammo = def.magSize;
      a.fireCooldown = 0;
      a.reloadTimer = 0;
      a.abilityCooldown = 0;
      a.abilityActive = 0;
      a.hitFlashTimer = 0;
      a.muzzleFlashTimer = 0;
      a.recoilKick = 0;
      a.isPlayer = a.team === 'blue' && a.slotIndex === 0;
      a.rig.root.visible = true;
      a.rig.shieldDome.visible = false;
    });

    // Reset targets
    this.targets.forEach((t) => {
      t.hp = t.maxHp;
      t.alive = true;
      t.hitFlashTimer = 0;
      t.rig.root.visible = true;
      t.rig.coreMesh.visible = true;
      t.rig.beaconLightMesh.visible = true;
      t.rig.ringA.visible = true;
      t.rig.ringB.visible = true;
    });

    // Reset health pickups
    this.arena.pickups.forEach((pk) => {
      pk.active = true;
      pk.respawnTimer = 0;
      pk.group.visible = true;
    });
  }

  private clearInputs(): void {
    this.heldKeys.clear();
    this.mouseFireHeld = false;
    this.touchFireHeld = false;
    this.mouseDragging = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  }

  // === EVENT BINDING ===
  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') this.startMatch();
      return;
    }
    if (this.phase === 'victory' || this.phase === 'defeat') {
      if (e.code === 'Enter' || e.code === 'Space') this.startMatch();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.setPhasePaused(true);
      else if (this.phase === 'paused') this.setPhasePaused(false);
      return;
    }
    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (this.phase !== 'playing') return;

    this.heldKeys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Space') this.playerJumpBuffer = 0.14;
    else if (e.code === 'KeyE') this.triggerAbility();
    else if (e.code === 'KeyR') this.triggerReload();
    else if (e.code === 'KeyV') this.toggleCameraMode();
    else if (e.code === 'KeyF') this.toggleAutoFire();
    else if (e.code === 'KeyQ') this.cycleHero();
    else if (e.code === 'Digit1') this.switchHero(0);
    else if (e.code === 'Digit2') this.switchHero(1);
    else if (e.code === 'Digit3') this.switchHero(2);
    else if (e.code === 'Digit4') this.switchHero(3);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();
    if (e.button === 2) {
      this.triggerAbility();
      return;
    }
    if (e.button === 0) {
      this.mouseFireHeld = true;
      this.mouseDragging = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
    }
  };

  private onMouseUp = () => {
    this.mouseFireHeld = false;
    this.mouseDragging = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX, e.movementY);
    } else if (this.mouseDragging) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.addLookDelta(dx * 1.15, dy * 1.15);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.clearInputs();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.webglLost = true;
  };

  private onContextRestored = () => {
    this.webglLost = false;
  };

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.overlayCanvas.width = Math.floor(w * dpr);
    this.overlayCanvas.height = Math.floor(h * dpr);
    this.overlayCanvas.style.width = `${w}px`;
    this.overlayCanvas.style.height = `${h}px`;
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // === MAIN SIMULATION LOOP ===
  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback if fenceSync unavailable
    }
    this.frameId = window.setTimeout(cb, 85);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.webglLost) {
      if (this.phase === 'title') {
        this.elapsedTime += dt;
        this.updateEnvironment(dt);
        this.updateActors(dt, true);
        this.updateProjectiles(dt);
        this.updateParticles(dt);
        this.updateTitleCamera(dt);
        this.renderer.render(this.scene, this.camera);
        this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      } else if (this.phase === 'playing') {
        this.elapsedTime += dt;
        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        } else {
          this.updateMatchTimers(dt);
          this.updateEnvironment(dt);
          this.updateActors(dt, false);
          this.updateProjectiles(dt);
          this.updateParticles(dt);
          this.updateFloatingTexts(dt);
        }
        this.updateGameplayCamera(dt);
        this.renderer.render(this.scene, this.camera);
        this.renderOverlay2D();
      } else {
        // paused / victory / defeat
        this.updateEnvironment(dt * 0.25);
        this.renderer.render(this.scene, this.camera);
        if (this.phase === 'paused') this.renderOverlay2D();
        else this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      }
    }

    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0 && this.phase === 'playing') {
      this.hudEmitTimer = 0.075;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateMatchTimers(dt: number): void {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);
    if (this.elimBannerTimer > 0) {
      this.elimBannerTimer = Math.max(0, this.elimBannerTimer - dt);
      if (this.elimBannerTimer === 0) this.elimBanner = '';
    }
    if (this.playerJumpBuffer > 0) this.playerJumpBuffer = Math.max(0, this.playerJumpBuffer - dt);

    // Prune kill feed older than 4.2s
    const cutoff = this.elapsedTime - 4.2;
    if (this.killFeed.length > 0 && this.killFeed[this.killFeed.length - 1].createdAt < cutoff) {
      this.killFeed = this.killFeed.filter((k) => k.createdAt >= cutoff);
    }

    if (this.timeRemaining <= 0) {
      this.finishMatch(this.blueScore >= this.redScore);
    }
  }

  private updateEnvironment(dt: number): void {
    // Animate ocean texture scroll
    this.textures.waterNormal.offset.x = (this.elapsedTime * 0.028) % 1;
    this.textures.waterNormal.offset.y = (this.elapsedTime * 0.015) % 1;

    // Flutter stadium banners
    this.arena.banners.forEach((b, i) => {
      b.rotation.y = Math.sin(this.elapsedTime * 2.8 + i * 1.4) * 0.14;
    });

    // Cheering stadium crowd bobbing animation (zero GC, fast instanced update)
    const crowd = this.arena.crowdMesh;
    const baseYs = this.arena.crowdBaseY;
    const posArr = this.arena.crowdPositions;
    const t = this.elapsedTime;
    for (let i = 0; i < posArr.length; i++) {
      const p = posArr[i];
      const hop = Math.max(0, Math.sin(t * 4.2 + i * 1.37)) * 0.42;
      _crowdDummy.position.set(p[0], baseYs[i] + hop, p[2]);
      _crowdDummy.rotation.set(0, p[0] > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      const sc = 0.88 + (i % 4) * 0.09;
      _crowdDummy.scale.set(sc, sc, sc);
      _crowdDummy.updateMatrix();
      crowd.setMatrixAt(i, _crowdDummy.matrix);
    }
    crowd.instanceMatrix.needsUpdate = true;

    // Pulse jump pad rings
    this.arena.jumpPads.forEach((pad, i) => {
      const cyc = (this.elapsedTime * 1.8 + i * 0.5) % 1;
      pad.ring.position.y = 0.25 + cyc * 1.45;
      const sc = 0.88 + cyc * 0.24;
      pad.ring.scale.set(sc, sc, 1);
      (pad.ring.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.85;
    });

    // Health pickups spin + bob + respawn
    this.arena.pickups.forEach((pk) => {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.group.visible = true;
        }
        return;
      }
      pk.group.rotation.y += dt * 2.2;
      pk.group.position.y = pk.y + 1.15 + Math.sin(this.elapsedTime * 3.4 + pk.x) * 0.16;
    });

    // Animate base target beacons
    const blueShieldsAlive = this.targets.some((t) => t.team === 'blue' && t.kind === 'shield' && t.alive);
    const redShieldsAlive = this.targets.some((t) => t.team === 'red' && t.kind === 'shield' && t.alive);

    this.targets.forEach((t) => {
      if (!t.alive) return;
      t.rig.coreMesh.rotation.y += dt * 1.25;
      t.rig.coreMesh.rotation.x += dt * 0.65;
      t.rig.ringA.rotation.z += dt * 1.5;
      t.rig.ringB.rotation.y -= dt * 1.8;

      if (t.kind === 'main') {
        t.rig.shieldBubble.visible = t.team === 'blue' ? blueShieldsAlive : redShieldsAlive;
      }

      if (t.hitFlashTimer > 0) {
        t.hitFlashTimer -= dt;
        const glow = t.hitFlashTimer > 0 ? 2.6 : 0;
        t.rig.flashMaterials.forEach((m, idx) => {
          m.emissive.setHex(idx === 0 ? (t.team === 'blue' ? 0x38bdf8 : 0xfb7185) : 0xffffff);
          m.emissiveIntensity = idx === 0 ? (glow > 0 ? 2.8 : 1.15) : glow * 0.4;
        });
      }
    });
  }

  private updateActors(dt: number, titleDemo: boolean): void {
    const player = this.actors[this.activePlayerSlot];

    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (!a.alive) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) {
          this.respawnActor(a);
        }
        continue;
      }

      a.fireCooldown = Math.max(0, a.fireCooldown - dt);
      a.abilityCooldown = Math.max(0, a.abilityCooldown - dt);
      a.abilityActive = Math.max(0, a.abilityActive - dt);
      a.hitFlashTimer = Math.max(0, a.hitFlashTimer - dt);
      a.muzzleFlashTimer = Math.max(0, a.muzzleFlashTimer - dt);
      a.recoilKick = THREE.MathUtils.damp(a.recoilKick, 0, 14, dt);

      if (a.abilityActive <= 0 && a.shield > 0) {
        a.shield = Math.max(0, a.shield - dt * 50);
      }

      // Reload logic
      const def = HERO_DEFS[a.heroId];
      if (a.reloadTimer > 0) {
        a.reloadTimer -= dt;
        if (a.reloadTimer <= 0) {
          a.reloadTimer = 0;
          a.ammo = def.magSize;
        }
      }

      // Control logic
      if (a.isPlayer && !titleDemo) {
        this.updatePlayerControl(a, dt);
      } else {
        this.updateAiControl(a, dt, titleDemo);
      }

      // Apply gravity & integrate position
      a.vy -= GRAVITY * dt;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.y += a.vy * dt;

      // Resolve arena boundary & cover collisions
      this.resolveActorCollisions(a);

      // Jump pads
      for (let j = 0; j < this.arena.jumpPads.length; j++) {
        const pad = this.arena.jumpPads[j];
        if (a.y < 1.2 && Math.hypot(a.x - pad.x, a.z - pad.z) < pad.radius) {
          a.vy = pad.vy;
          a.vx = pad.vx;
          a.vz = pad.vz;
          a.grounded = false;
          if (a.isPlayer && !titleDemo) {
            this.sound.playJumpPad();
            this.targetFov = 78;
          }
          this.spawnBurst(pad.x, 0.5, pad.z, 0x38bdf8, 8, 5);
        }
      }

      // Health pickups
      for (let k = 0; k < this.arena.pickups.length; k++) {
        const pk = this.arena.pickups[k];
        if (!pk.active || a.hp >= a.maxHp) continue;
        if (Math.hypot(a.x - pk.x, a.z - pk.z) < 2.1 && Math.abs(a.y - pk.y) < 2.2) {
          a.hp = Math.min(a.maxHp, a.hp + 95);
          pk.active = false;
          pk.respawnTimer = 10;
          pk.group.visible = false;
          this.spawnBurst(pk.x, pk.y + 1.0, pk.z, 0x22c55e, 10, 5);
          if (a.isPlayer && !titleDemo) {
            this.sound.playPickup();
            this.spawnFloatingText(a.x, a.y + 2.9, a.z, '+95 HP', '#4ade80', 1.15);
          }
        }
      }

      // Update visual rig transform + blocky run/stride animation
      this.updateActorVisuals(a, dt, titleDemo);
    }

    // If player hero died and wait elapsed, keep camera on corpse or auto-swap after 1.1s
    if (!titleDemo && player && !player.alive && player.respawnTimer < 2.6) {
      for (let step = 1; step <= 4; step++) {
        const idx = (this.activePlayerSlot + step) % 4;
        if (this.actors[idx]?.alive) {
          this.switchHero(idx);
          break;
        }
      }
    }
  }

  private updatePlayerControl(a: HeroActor, dt: number): void {
    const def = HERO_DEFS[a.heroId];
    const speedMult = a.abilityActive > 0 && (a.heroId === 'nooby' || a.heroId === 'guest') ? 1.48 : 1.0;

    let forwardInput = -this.touchMoveY;
    let rightInput = this.touchMoveX;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forwardInput += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forwardInput -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) rightInput += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) rightInput -= 1;

    const len = Math.hypot(forwardInput, rightInput);
    if (len > 1) {
      forwardInput /= len;
      rightInput /= len;
    }

    const sinY = Math.sin(a.yaw);
    const cosY = Math.cos(a.yaw);
    const wishX = (-sinY * forwardInput + cosY * rightInput) * def.speed * speedMult;
    const wishZ = (-cosY * forwardInput - sinY * rightInput) * def.speed * speedMult;

    const accel = a.grounded ? 14 : 5.5;
    a.vx = THREE.MathUtils.damp(a.vx, wishX, accel, dt);
    a.vz = THREE.MathUtils.damp(a.vz, wishZ, accel, dt);

    if (a.grounded && this.playerJumpBuffer > 0) {
      a.vy = def.jumpForce;
      a.grounded = false;
      this.playerJumpBuffer = 0;
    }

    // Dynamic FOV cue
    this.targetFov = speedMult > 1.1 || !a.grounded ? 75 : 68;

    // Check auto-fire aim lock
    this.isTargetLocked = this.checkCrosshairLockOn(a);
    const manualFire = this.mouseFireHeld || this.touchFireHeld;
    if (manualFire || (this.autoFire && this.isTargetLocked)) {
      this.tryFire(a, true);
    }
  }

  private checkCrosshairLockOn(a: HeroActor): boolean {
    const def = HERO_DEFS[a.heroId];
    const originX = a.x;
    const originY = a.y + 2.05;
    const originZ = a.z;
    const dirX = -Math.sin(a.yaw) * Math.cos(a.pitch);
    const dirY = Math.sin(a.pitch);
    const dirZ = -Math.cos(a.yaw) * Math.cos(a.pitch);

    // Check rival heroes
    for (let i = 0; i < this.actors.length; i++) {
      const other = this.actors[i];
      if (other.team === a.team || !other.alive) continue;
      const tx = other.x - originX;
      const ty = other.y + 1.45 - originY;
      const tz = other.z - originZ;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > def.range || dist < 0.5) continue;
      const dot = (tx * dirX + ty * dirY + tz * dirZ) / dist;
      if (dot > 0.968) return true;
    }

    // Check rival targets
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (t.team === a.team || !t.alive || this.isTargetShielded(t)) continue;
      const tx = t.x - originX;
      const ty = 2.4 - originY;
      const tz = t.z - originZ;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > def.range) continue;
      const dot = (tx * dirX + ty * dirY + tz * dirZ) / dist;
      if (dot > 0.96) return true;
    }
    return false;
  }

  private updateAiControl(a: HeroActor, dt: number, titleDemo: boolean): void {
    const def = HERO_DEFS[a.heroId];
    const enemyBaseZ = a.team === 'blue' ? -30 : 30;
    const diffScale =
      this.difficulty === 'rookie' ? 0.62 : this.difficulty === 'ace' ? 1.1 : 0.85;

    a.aiThinkTimer -= dt;
    if (a.aiThinkTimer <= 0) {
      a.aiThinkTimer = 0.65 + Math.random() * 0.65;
      if (Math.random() < 0.45) a.aiStrafeDir *= -1;
      a.aiGoalX = (Math.random() - 0.5) * 36;
      a.aiGoalZ = enemyBaseZ * (0.35 + Math.random() * 0.5);
    }

    // Find nearest visible enemy hero or destructible target
    let bestHero: HeroActor | null = null;
    let bestHeroDist = 999;
    for (let i = 0; i < this.actors.length; i++) {
      const other = this.actors[i];
      if (other.team === a.team || !other.alive) continue;
      const d = Math.hypot(other.x - a.x, other.z - a.z);
      if (d < bestHeroDist) {
        bestHeroDist = d;
        bestHero = other;
      }
    }

    let bestTarget: TargetObjective | null = null;
    let bestTargetDist = 999;
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (t.team === a.team || !t.alive || this.isTargetShielded(t)) continue;
      const d = Math.hypot(t.x - a.x, t.z - a.z);
      if (d < bestTargetDist) {
        bestTargetDist = d;
        bestTarget = t;
      }
    }

    const preferTarget = bestTarget && bestTargetDist < Math.min(bestHeroDist * 1.15, 36);
    const goalX = preferTarget ? bestTarget!.x : bestHero ? bestHero.x : a.aiGoalX;
    const goalZ = preferTarget ? bestTarget!.z : bestHero ? bestHero.z : a.aiGoalZ;
    const goalY = preferTarget ? 2.5 : bestHero ? bestHero.y + 1.45 : 1.5;

    const dx = goalX - a.x;
    const dz = goalZ - a.z;
    const dist = Math.hypot(dx, dz) || 1;
    const desiredYaw = Math.atan2(-dx, -dz);

    // Smooth yaw turn
    let deltaYaw = desiredYaw - a.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    a.yaw += deltaYaw * Math.min(1, dt * 6.5);
    a.pitch = THREE.MathUtils.clamp(Math.atan2(goalY - (a.y + 1.9), dist), -0.35, 0.35);

    // Tactical spacing & strafing
    const idealDist = a.heroId === 'bacon' ? 11 : a.heroId === 'guest' ? 28 : 19;
    const fwdFactor = dist > idealDist + 3 ? 1 : dist < idealDist - 4 ? -0.5 : 0.05;
    const strafeFactor = dist < 34 ? a.aiStrafeDir * 0.72 : 0;

    const nx = dx / dist;
    const nz = dz / dist;
    const rx = -nz;
    const rz = nx;

    const spd = def.speed * (a.team === 'red' ? 0.72 + diffScale * 0.2 : 0.88);
    const wishX = (nx * fwdFactor + rx * strafeFactor) * spd;
    const wishZ = (nz * fwdFactor + rz * strafeFactor) * spd;
    a.vx = THREE.MathUtils.damp(a.vx, wishX, 7, dt);
    a.vz = THREE.MathUtils.damp(a.vz, wishZ, 7, dt);

    // Hop occasionally when close to walls or combat
    if (a.grounded && Math.random() < dt * 0.22) {
      a.vy = def.jumpForce * 0.92;
      a.grounded = false;
    }

    // Fire when aligned
    const inRange = dist < Math.min(def.range, 44);
    if (inRange && Math.abs(deltaYaw) < 0.28) {
      const fireChance = titleDemo ? 0.7 : a.team === 'red' ? 0.45 * diffScale : 0.65;
      if (Math.random() < dt * 8 * fireChance) {
        this.tryFire(a, false);
      }
      if (a.abilityCooldown <= 0 && Math.random() < dt * 0.25) {
        this.activateAbility(a);
      }
    }
  }

  private resolveActorCollisions(a: HeroActor): void {
    const r = 0.68;
    const h = 2.55;

    // Arena perimeter clamp
    a.x = THREE.MathUtils.clamp(a.x, -ARENA_HALF_W + r, ARENA_HALF_W - r);
    a.z = THREE.MathUtils.clamp(a.z, -ARENA_HALF_L + r, ARENA_HALF_L - r);

    // Push out of solid wall boxes if intersecting horizontally below box top
    for (let i = 0; i < this.arena.colliders.length; i++) {
      const c = this.arena.colliders[i];
      if (a.y >= c.maxY - 0.55 || a.y + h <= c.minY) continue;
      if (a.x + r > c.minX && a.x - r < c.maxX && a.z + r > c.minZ && a.z - r < c.maxZ) {
        const penL = a.x + r - c.minX;
        const penR = c.maxX - (a.x - r);
        const penF = a.z + r - c.minZ;
        const penB = c.maxZ - (a.z - r);
        const minP = Math.min(penL, penR, penF, penB);
        if (minP === penL) {
          a.x = c.minX - r;
          a.vx = Math.min(0, a.vx);
        } else if (minP === penR) {
          a.x = c.maxX + r;
          a.vx = Math.max(0, a.vx);
        } else if (minP === penF) {
          a.z = c.minZ - r;
          a.vz = Math.min(0, a.vz);
        } else {
          a.z = c.maxZ + r;
          a.vz = Math.max(0, a.vz);
        }
      }
    }

    // Push gently out of living target pedestals
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (!t.alive) continue;
      const dx = a.x - t.x;
      const dz = a.z - t.z;
      const minD = t.radius + r;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < minD) {
        const push = (minD - d) / d;
        a.x += dx * push;
        a.z += dz * push;
      }
    }

    // Vertical ground/bridge/ramp landing
    const gH = this.arena.groundHeightAt(a.x, a.z, a.y);
    if (a.y <= gH) {
      a.y = gH;
      a.vy = 0;
      a.grounded = true;
    } else if (a.y > gH + 0.14) {
      a.grounded = false;
    }
  }

  private updateActorVisuals(a: HeroActor, dt: number, titleDemo: boolean): void {
    a.rig.root.position.set(a.x, a.y, a.z);
    a.rig.root.rotation.y = a.yaw;

    // Hide own full body only in FPS mode
    a.rig.root.visible = !(a.isPlayer && !titleDemo && this.cameraMode === 'fps');

    // Energetic blocky Roblox run stride!
    const hSpeed = Math.hypot(a.vx, a.vz);
    if (a.grounded && hSpeed > 0.8) {
      a.stridePhase += dt * hSpeed * 1.1;
      const swing = Math.sin(a.stridePhase) * 0.72;
      a.rig.leftLeg.rotation.x = swing;
      a.rig.rightLeg.rotation.x = -swing;
      a.rig.leftArm.rotation.x = -swing * 0.7;
      a.rig.bodyGroup.position.y = Math.abs(Math.cos(a.stridePhase)) * 0.08;
    } else if (!a.grounded) {
      a.rig.leftLeg.rotation.x = -0.35;
      a.rig.rightLeg.rotation.x = 0.28;
      a.rig.leftArm.rotation.x = -0.5;
      a.rig.bodyGroup.position.y = 0;
    } else {
      a.rig.leftLeg.rotation.x = THREE.MathUtils.damp(a.rig.leftLeg.rotation.x, 0, 12, dt);
      a.rig.rightLeg.rotation.x = THREE.MathUtils.damp(a.rig.rightLeg.rotation.x, 0, 12, dt);
      a.rig.leftArm.rotation.x = THREE.MathUtils.damp(a.rig.leftArm.rotation.x, 0, 12, dt);
      a.rig.bodyGroup.position.y = Math.sin(this.elapsedTime * 2.5 + a.slotIndex) * 0.03;
    }

    // Recoil tilt on right arm holding weapon
    a.rig.rightArm.rotation.x = a.pitch * 0.55 + a.recoilKick * 0.28;
    a.rig.headGroup.rotation.x = a.pitch * 0.35;

    // Muzzle flash
    const fMat = a.rig.muzzleFlash.material as THREE.MeshBasicMaterial;
    fMat.opacity = a.muzzleFlashTimer > 0 ? 1 : 0;
    if (a.muzzleFlashTimer > 0) {
      const s = 0.75 + Math.random() * 0.65;
      a.rig.muzzleFlash.scale.set(s, s, s);
      a.rig.muzzleFlash.rotation.z += dt * 20;
    }

    // Jetpack glow when airborne or dashing
    const jMat = a.rig.jetGlow.material as THREE.MeshBasicMaterial;
    const boost = !a.grounded || a.abilityActive > 0;
    jMat.opacity = boost ? 0.75 : 0;
    if (boost) a.rig.jetGlow.scale.y = 0.75 + Math.random() * 0.6;

    // Shield dome visual
    a.rig.shieldDome.visible = a.shield > 1 || (a.heroId === 'bacon' && a.abilityActive > 0);
    if (a.rig.shieldDome.visible) {
      a.rig.shieldDome.rotation.y += dt * 1.4;
    }

    // Hit flash emissive pop
    const flashOn = a.hitFlashTimer > 0;
    a.rig.flashMaterials.forEach((m, idx) => {
      if (flashOn) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 1.6;
      } else {
        m.emissive.setHex(a.team === 'blue' ? 0x2563eb : 0xef4444);
        m.emissiveIntensity = a.rig.baseEmissive[idx];
      }
    });
  }

  private tryFire(a: HeroActor, isPlayerInput: boolean): void {
    if (a.fireCooldown > 0 || a.reloadTimer > 0 || !a.alive) return;
    if (a.ammo <= 0) {
      this.startReload(a);
      return;
    }

    const def = HERO_DEFS[a.heroId];
    const rateMult = a.abilityActive > 0 && a.heroId === 'nooby' ? 1.65 : 1.0;
    a.fireCooldown = 1 / (def.fireRate * rateMult);
    a.ammo -= 1;
    a.muzzleFlashTimer = 0.055;
    a.recoilKick = Math.min(1, a.recoilKick + (a.heroId === 'bacon' ? 0.95 : a.heroId === 'builder' ? 1.0 : 0.42));

    if (isPlayerInput) {
      this.shakeIntensity = Math.min(
        0.55,
        this.shakeIntensity + (a.heroId === 'bacon' ? 0.14 : a.heroId === 'builder' ? 0.18 : 0.04)
      );
      this.sound.playShoot(a.heroId, true);
    } else if (this.phase === 'playing' && Math.hypot(a.x - this.camera.position.x, a.z - this.camera.position.z) < 28) {
      this.sound.playShoot(a.heroId, false);
    }

    // Muzzle world origin
    a.rig.root.updateMatrixWorld(true);
    if (isPlayerInput && this.cameraMode === 'fps') {
      _vecA.copy(this.camera.position);
      _vecB.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      _vecA.addScaledVector(_vecB, 0.95);
      _vecA.y -= 0.12;
    } else {
      a.rig.muzzlePoint.getWorldPosition(_vecA);
      _vecB.set(
        -Math.sin(a.yaw) * Math.cos(a.pitch),
        Math.sin(a.pitch),
        -Math.cos(a.yaw) * Math.cos(a.pitch)
      ).normalize();
    }

    const projColor = a.team === 'blue' ? def.visorColor : 0xfb7185;
    const grav = a.heroId === 'builder' ? 19.5 : 0;

    for (let i = 0; i < def.pellets; i++) {
      const sx = (Math.random() - 0.5) * def.spread;
      const sy = (Math.random() - 0.5) * def.spread;
      const sz = (Math.random() - 0.5) * def.spread;
      _vecC.copy(_vecB);
      _vecC.x += sx;
      _vecC.y += sy + (a.heroId === 'builder' ? 0.22 : 0);
      _vecC.z += sz;
      _vecC.normalize();

      this.spawnProjectile(
        a,
        _vecA.x,
        _vecA.y,
        _vecA.z,
        _vecC.x * def.projectileSpeed,
        _vecC.y * def.projectileSpeed,
        _vecC.z * def.projectileSpeed,
        grav,
        def.damage,
        def.splashRadius,
        def.range / def.projectileSpeed,
        projColor,
        a.heroId === 'builder'
      );
    }

    if (a.ammo <= 0) this.startReload(a);
  }

  private startReload(a: HeroActor): void {
    const def = HERO_DEFS[a.heroId];
    if (a.reloadTimer > 0 || a.ammo >= def.magSize) return;
    a.reloadTimer = def.reloadTime;
    if (a.isPlayer && this.phase === 'playing') this.sound.playReload();
  }

  private activateAbility(a: HeroActor): void {
    if (a.abilityCooldown > 0 || !a.alive) return;
    const def = HERO_DEFS[a.heroId];
    a.abilityCooldown = def.abilityCooldown;
    a.abilityActive = def.abilityDuration;
    if (a.isPlayer && this.phase === 'playing') this.sound.playAbility();

    if (a.heroId === 'nooby') {
      // Overdrive: speed & fire rate surge
      this.spawnBurst(a.x, a.y + 1.4, a.z, 0xfacc15, 16, 7);
    } else if (a.heroId === 'bacon') {
      // Aegis Pulse: strong shield + knockback shockwave
      a.shield = 165;
      this.spawnBurst(a.x, a.y + 1.3, a.z, 0xfb7185, 22, 10);
      this.actors.forEach((other) => {
        if (other.team === a.team || !other.alive) return;
        const dx = other.x - a.x;
        const dz = other.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 9.5 && d > 0.1) {
          other.vx += (dx / d) * 20;
          other.vz += (dz / d) * 20;
          other.vy = 8;
          other.grounded = false;
          this.applyDamageToActor(other, 45, a);
        }
      });
    } else if (a.heroId === 'guest') {
      // Phase Dash: burst forward + brief shield
      a.shield = 70;
      const dx = -Math.sin(a.yaw);
      const dz = -Math.cos(a.yaw);
      a.vx = dx * 34;
      a.vz = dz * 34;
      a.vy = 6.5;
      a.grounded = false;
      this.spawnBurst(a.x, a.y + 1.2, a.z, 0x2dd4bf, 16, 8);
    } else {
      // Builder Cluster Barrage: fires 3 arcing rockets!
      a.rig.muzzlePoint.getWorldPosition(_vecA);
      for (let i = -1; i <= 1; i++) {
        const yaw = a.yaw + i * 0.16;
        const vx = -Math.sin(yaw) * 38;
        const vz = -Math.cos(yaw) * 38;
        this.spawnProjectile(a, _vecA.x, _vecA.y + 0.35, _vecA.z, vx, 11.5, vz, 20, 68, 7.2, 2.2, 0xfbbf24, true);
      }
      if (a.isPlayer) this.shakeIntensity = Math.min(0.6, this.shakeIntensity + 0.25);
    }
  }

  private spawnProjectile(
    owner: HeroActor,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    gravity: number,
    damage: number,
    splashRadius: number,
    maxLife: number,
    color: number,
    isMortar: boolean
  ): void {
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    p.active = true;
    p.owner = owner;
    p.team = owner.team;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.damage = damage;
    p.splashRadius = splashRadius;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.mesh.geometry = isMortar ? this.sharedSphereGeo : this.sharedProjGeo;
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    p.mesh.position.set(x, y, z);
    p.mesh.scale.set(isMortar ? 1.2 : 0.9, isMortar ? 1.2 : 0.9, isMortar ? 1.2 : 1.55);
    p.mesh.lookAt(x + vx, y + vy, z + vz);
    p.mesh.visible = true;
  }

  private updateProjectiles(dt: number): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.retireProjectile(p, p.splashRadius > 0);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);

      // Floor hit
      const gH = this.arena.groundHeightAt(p.x, p.z, p.y);
      if (p.y <= gH + 0.1) {
        p.y = gH + 0.1;
        this.retireProjectile(p, p.splashRadius > 0);
        continue;
      }

      // Arena bounds / wall hit
      if (Math.abs(p.x) > ARENA_HALF_W || Math.abs(p.z) > ARENA_HALF_L || this.hitAnyCollider(p.x, p.y, p.z)) {
        this.retireProjectile(p, p.splashRadius > 0);
        continue;
      }

      // Check hero hits
      let hit = false;
      for (let j = 0; j < this.actors.length; j++) {
        const a = this.actors[j];
        if (a.team === p.team || !a.alive) continue;
        if (Math.hypot(p.x - a.x, p.z - a.z) < 0.95 && p.y >= a.y && p.y <= a.y + 2.75) {
          if (p.splashRadius > 0) {
            this.explodeAt(p.x, p.y, p.z, p.splashRadius, p.damage, p.owner);
          } else {
            this.applyDamageToActor(a, p.damage, p.owner);
          }
          hit = true;
          break;
        }
      }
      if (hit) {
        this.retireProjectile(p, false);
        continue;
      }

      // Check base target hits
      for (let j = 0; j < this.targets.length; j++) {
        const t = this.targets[j];
        if (t.team === p.team || !t.alive) continue;
        if (Math.hypot(p.x - t.x, p.z - t.z) < t.radius + 0.4 && p.y >= 0 && p.y <= t.height) {
          if (p.splashRadius > 0) {
            this.explodeAt(p.x, p.y, p.z, p.splashRadius, p.damage, p.owner);
          } else {
            this.applyDamageToTarget(t, p.damage, p.owner);
          }
          hit = true;
          break;
        }
      }
      if (hit) {
        this.retireProjectile(p, false);
      }
    }
  }

  private hitAnyCollider(x: number, y: number, z: number): boolean {
    for (let i = 0; i < this.arena.colliders.length; i++) {
      const c = this.arena.colliders[i];
      if (x >= c.minX && x <= c.maxX && y >= c.minY && y <= c.maxY && z >= c.minZ && z <= c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private retireProjectile(p: Projectile, explode: boolean): void {
    p.active = false;
    p.mesh.visible = false;
    if (explode) {
      this.explodeAt(p.x, p.y, p.z, p.splashRadius, p.damage, p.owner);
    } else {
      this.spawnBurst(p.x, p.y, p.z, p.color, 4, 4);
    }
  }

  private explodeAt(x: number, y: number, z: number, radius: number, damage: number, owner: HeroActor): void {
    this.spawnBurst(x, y, z, 0xfbbf24, 18, 12);
    this.spawnBurst(x, y, z, 0xef4444, 10, 9);
    if (this.phase === 'playing') {
      const dCam = Math.hypot(x - this.camera.position.x, z - this.camera.position.z);
      this.sound.playExplosion(dCam < 28);
      if (dCam < 18) this.shakeIntensity = Math.min(0.65, this.shakeIntensity + (1 - dCam / 18) * 0.35);
    }

    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.team === owner.team || !a.alive) continue;
      const d = Math.hypot(a.x - x, a.y + 1.2 - y, a.z - z);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.55;
        this.applyDamageToActor(a, Math.round(damage * falloff), owner);
      }
    }
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (t.team === owner.team || !t.alive) continue;
      const d = Math.hypot(t.x - x, z - t.z);
      if (d <= radius + t.radius) {
        this.applyDamageToTarget(t, Math.round(damage * 0.85), owner);
      }
    }
  }

  private isTargetShielded(t: TargetObjective): boolean {
    if (t.kind !== 'main') return false;
    return this.targets.some((o) => o.team === t.team && o.kind === 'shield' && o.alive);
  }

  private applyDamageToActor(victim: HeroActor, amount: number, attacker: HeroActor): void {
    if (!victim.alive) return;
    let remaining = amount;
    if (victim.shield > 0) {
      const absorbed = Math.min(victim.shield, remaining);
      victim.shield -= absorbed;
      remaining -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - remaining);
    victim.hitFlashTimer = 0.09;

    if (this.phase === 'playing') {
      if (attacker.isPlayer) {
        this.stats.damageDealt += amount;
        this.hitMarkerTimer = 0.14;
        this.hitMarkerKill = victim.hp <= 0;
        this.sound.playHitMarker(victim.hp <= 0);
        this.spawnFloatingText(victim.x, victim.y + 2.9, victim.z, `${amount}`, victim.hp <= 0 ? '#fde047' : '#ffffff', victim.hp <= 0 ? 1.35 : 1.0);
      }
      if (victim.isPlayer) {
        this.damageFlash = 0.55;
        this.shakeIntensity = Math.min(0.5, this.shakeIntensity + 0.14);
      }
    }

    if (victim.hp <= 0) {
      victim.alive = false;
      victim.respawnTimer = 4.2;
      victim.rig.root.visible = false;
      this.spawnBurst(victim.x, victim.y + 1.4, victim.z, victim.team === 'blue' ? 0x3b82f6 : 0xef4444, 24, 10);
      this.spawnBurst(victim.x, victim.y + 1.8, victim.z, 0xfacc15, 10, 8);

      if (this.phase === 'playing') {
        if (attacker.team === 'blue') this.blueScore += 100;
        else this.redScore += 100;

        if (attacker.isPlayer) {
          this.stats.eliminations += 1;
          this.hitstopTimer = 0.045;
          this.hitFlash = 0.35;
          this.elimBanner = `ELIMINATED ${HERO_DEFS[victim.heroId].name}! +100`;
          this.elimBannerTimer = 1.8;
          this.sound.playElimination();
        }
        if (victim.isPlayer) this.stats.deaths += 1;

        this.pushKillFeed({
          id: this.killSeq++,
          killerName: HERO_DEFS[attacker.heroId].name,
          killerTeam: attacker.team,
          victimName: HERO_DEFS[victim.heroId].name,
          victimTeam: victim.team,
          createdAt: this.elapsedTime,
        });

        this.checkWinCondition();
      }
    }
  }

  private applyDamageToTarget(t: TargetObjective, amount: number, attacker: HeroActor): void {
    if (!t.alive || this.isTargetShielded(t)) {
      if (attacker.isPlayer && this.phase === 'playing') {
        this.spawnFloatingText(t.x, 4.6, t.z, 'SHIELDED', '#93c5fd', 0.95);
      }
      return;
    }

    t.hp = Math.max(0, t.hp - amount);
    t.hitFlashTimer = 0.09;

    if (this.phase === 'playing' && attacker.isPlayer) {
      this.stats.damageDealt += amount;
      this.hitMarkerTimer = 0.14;
      this.hitMarkerKill = t.hp <= 0;
      this.sound.playHitMarker(t.hp <= 0);
      this.spawnFloatingText(t.x, t.height + 0.5, t.z, `${amount}`, '#fbbf24', 1.05);
    }

    if (t.hp <= 0) {
      t.alive = false;
      t.rig.coreMesh.visible = false;
      t.rig.beaconLightMesh.visible = false;
      t.rig.ringA.visible = false;
      t.rig.ringB.visible = false;
      t.rig.shieldBubble.visible = false;
      this.spawnBurst(t.x, 2.8, t.z, t.team === 'blue' ? 0x38bdf8 : 0xfb7185, 36, 14);
      this.spawnBurst(t.x, 3.2, t.z, 0xfef08a, 18, 12);

      if (this.phase === 'playing') {
        const pts = t.kind === 'main' ? 500 : 250;
        if (attacker.team === 'blue') this.blueScore += pts;
        else this.redScore += pts;

        if (attacker.team === 'blue') {
          this.stats.targetsDestroyed += 1;
          this.elimBanner = `${t.kind === 'main' ? 'CORE' : 'SHIELD ' + t.label} DESTROYED! +${pts}`;
          this.elimBannerTimer = 2.4;
          this.hitstopTimer = 0.065;
          this.hitFlash = 0.5;
        }
        this.shakeIntensity = Math.min(0.75, this.shakeIntensity + 0.45);
        this.sound.playTargetDestroyed();

        this.pushKillFeed({
          id: this.killSeq++,
          killerName: HERO_DEFS[attacker.heroId].name,
          killerTeam: attacker.team,
          victimName: `${t.team.toUpperCase()} ${t.kind === 'main' ? 'CORE' : 'SHIELD ' + t.label}`,
          victimTeam: t.team,
          isTarget: true,
          createdAt: this.elapsedTime,
        });

        if (t.kind === 'main') {
          this.finishMatch(t.team === 'red');
          return;
        }
        this.checkWinCondition();
      } else {
        // Title screen demo respawn target after delay
        window.setTimeout(() => {
          if (!this.disposed && this.phase === 'title') {
            t.hp = t.maxHp;
            t.alive = true;
            t.rig.coreMesh.visible = true;
            t.rig.beaconLightMesh.visible = true;
            t.rig.ringA.visible = true;
            t.rig.ringB.visible = true;
          }
        }, 5000);
      }
    }
  }

  private respawnActor(a: HeroActor): void {
    const def = HERO_DEFS[a.heroId];
    const sp = a.team === 'blue' ? BLUE_SPAWNS[a.slotIndex] : RED_SPAWNS[a.slotIndex];
    a.x = sp[0];
    a.y = 0;
    a.z = sp[1];
    a.vx = 0;
    a.vy = 0;
    a.vz = 0;
    a.hp = def.maxHp;
    a.shield = 60;
    a.ammo = def.magSize;
    a.reloadTimer = 0;
    a.alive = true;
    a.rig.root.visible = true;
    this.spawnBurst(a.x, 1.3, a.z, a.team === 'blue' ? 0x38bdf8 : 0xfb7185, 12, 6);
  }

  private pushKillFeed(entry: KillFeedEntry): void {
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 3) this.killFeed.length = 3;
  }

  private checkWinCondition(): void {
    if (this.blueScore >= SCORE_LIMIT) {
      this.finishMatch(true);
    } else if (this.redScore >= SCORE_LIMIT) {
      this.finishMatch(false);
    }
  }

  private finishMatch(won: boolean): void {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.clearInputs();
    this.exitPointerLock();
    this.phase = won ? 'victory' : 'defeat';
    this.savedRecord = saveMatchRecord(this.blueScore, won);
    this.sound.playMatchEnd(won);
    this.emitHud();
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number, speed: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const pt = this.particles[i];
      if (pt.active) continue;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.z = z;
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.15) * Math.PI * 0.7;
      const s = speed * (0.45 + Math.random() * 0.75);
      pt.vx = Math.cos(a) * Math.cos(el) * s;
      pt.vy = Math.abs(Math.sin(el)) * s + 2.5;
      pt.vz = Math.sin(a) * Math.cos(el) * s;
      pt.life = 0.28 + Math.random() * 0.34;
      pt.maxLife = pt.life;
      pt.size = 0.6 + Math.random() * 1.1;
      pt.gravity = 18;
      (pt.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      pt.mesh.position.set(x, y, z);
      pt.mesh.scale.setScalar(pt.size);
      pt.mesh.visible = true;
      spawned++;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      pt.mesh.position.set(pt.x, pt.y, pt.z);
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 5;
      pt.mesh.scale.setScalar(pt.size * t);
    }
  }

  private spawnFloatingText(x: number, y: number, z: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts.find((f) => !f.active);
    if (!ft) return;
    ft.active = true;
    ft.x = x + (Math.random() - 0.5) * 0.6;
    ft.y = y;
    ft.z = z;
    ft.vy = 2.8;
    ft.text = text;
    ft.color = color;
    ft.life = 0.72;
    ft.maxLife = 0.72;
    ft.scale = scale;
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) ft.active = false;
    }
  }

  // === CAMERAS ===
  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.13;
    const rad = 28;
    const cx = Math.sin(this.titleOrbitAngle) * rad;
    const cz = Math.cos(this.titleOrbitAngle) * (rad * 1.15);
    this.camera.position.set(cx, 13.5 + Math.sin(this.elapsedTime * 0.45) * 1.2, cz);
    this.camera.lookAt(0, 4.2, -4);
    this.viewModels.forEach((vm) => (vm.group.visible = false));
  }

  private updateGameplayCamera(dt: number): void {
    const p = this.actors[this.activePlayerSlot];
    if (!p) return;

    this.currentFov = THREE.MathUtils.damp(this.currentFov, this.targetFov, 8, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const cosP = Math.cos(p.pitch);
    const sinP = Math.sin(p.pitch);

    if (this.cameraMode === 'fps') {
      const hSpeed = Math.hypot(p.vx, p.vz);
      if (p.grounded && hSpeed > 1) this.camBobPhase += dt * hSpeed * 0.9;
      const bobY = p.grounded ? Math.sin(this.camBobPhase) * 0.065 : 0;

      this.camera.position.set(p.x + sx * 0.3, p.y + 2.28 + bobY + sy * 0.3, p.z);
      _vecA.set(
        this.camera.position.x - sinY * cosP * 20,
        this.camera.position.y + sinP * 20,
        this.camera.position.z - cosY * cosP * 20
      );
      this.camera.lookAt(_vecA);

      // Update active FPS view-model weapon
      this.viewModels.forEach((vm, id) => {
        const active = id === p.heroId && p.alive;
        vm.group.visible = active;
        if (active) {
          const reloadTilt = p.reloadTimer > 0 ? 0.55 : 0;
          vm.group.position.set(0.38, -0.32 + bobY * 0.3 - reloadTilt * 0.14, -0.58 + p.recoilKick * 0.16);
          vm.group.rotation.x = p.recoilKick * 0.18 - reloadTilt * 0.6;
          (vm.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = p.muzzleFlashTimer > 0 ? 1 : 0;
        }
      });
    } else {
      // Crisp Over-the-Shoulder Third-Person Shooter (TPS) camera!
      this.viewModels.forEach((vm) => (vm.group.visible = false));
      const shoulderOffset = 1.45;
      const backDist = 6.2;
      const eyeY = p.y + 2.65;
      let camX = p.x + cosY * shoulderOffset + sinY * cosP * backDist;
      let camZ = p.z - sinY * shoulderOffset + cosY * cosP * backDist;
      let camY = eyeY - sinP * backDist * 0.55 + 0.9;

      camX = THREE.MathUtils.clamp(camX, -ARENA_HALF_W + 0.8, ARENA_HALF_W - 0.8);
      camZ = THREE.MathUtils.clamp(camZ, -ARENA_HALF_L + 0.8, ARENA_HALF_L - 0.8);
      camY = Math.max(1.4, camY);

      this.camera.position.lerp(_vecB.set(camX + sx, camY + sy, camZ), Math.min(1, dt * 16));
      _vecA.set(
        p.x + cosY * 0.35 - sinY * cosP * 26,
        p.y + 2.0 + sinP * 26,
        p.z - sinY * 0.35 - cosY * cosP * 26
      );
      this.camera.lookAt(_vecA);
    }
  }

  // === 2D HIGH-FPS CANVAS OVERLAY (Crosshair, World Health Bars, Damage Numbers, Minimap) ===
  private renderOverlay2D(): void {
    const ctx = this.overlayCtx;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const player = this.actors[this.activePlayerSlot];
    if (!player) return;

    // 1. World-projected Health Bars & Names for rival heroes & teammates
    ctx.textAlign = 'center';
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (!a.alive || a.isPlayer) continue;
      _proj.set(a.x, a.y + 3.15, a.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      const dist = Math.hypot(a.x - this.camera.position.x, a.z - this.camera.position.z);
      if (dist > 68) continue;

      const barW = Math.max(34, Math.min(62, 1600 / Math.max(12, dist)));
      const barH = 6;
      const pct = Math.max(0, Math.min(1, a.hp / a.maxHp));

      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(sx - barW / 2 - 1, sy - 1, barW + 2, barH + 2);
      ctx.fillStyle = a.team === 'blue' ? '#38bdf8' : '#ef4444';
      ctx.fillRect(sx - barW / 2, sy, barW * pct, barH);

      ctx.font = '700 10px "Chakra Petch", sans-serif';
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillText(HERO_DEFS[a.heroId].name, sx + 1, sy - 3);
      ctx.fillStyle = a.team === 'blue' ? '#bae6fd' : '#fecaca';
      ctx.fillText(HERO_DEFS[a.heroId].name, sx, sy - 4);
    }

    // 2. World-projected Base Target Beacons
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (!t.alive) continue;
      _proj.set(t.x, t.height + 1.15, t.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < 18 || sx > w - 18 || sy < 18 || sy > h - 18) continue;

      const barW = t.kind === 'main' ? 56 : 40;
      const shielded = this.isTargetShielded(t);
      const pct = Math.max(0, Math.min(1, t.hp / t.maxHp));

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(sx - barW / 2 - 1, sy - 1, barW + 2, 8);
      ctx.fillStyle = shielded ? '#94a3b8' : t.team === 'blue' ? '#3b82f6' : '#f43f5e';
      ctx.fillRect(sx - barW / 2, sy, barW * pct, 6);

      ctx.font = '700 10px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(shielded ? 'LOCKED' : t.label, sx, sy - 4);
    }

    // 3. Floating Damage Numbers
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      _proj.set(ft.x, ft.y, ft.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(16 * ft.scale)}px "Chakra Petch", sans-serif`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(ft.text, sx + 1.5, sy + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }

    // 4. Dynamic Center Crosshair & Hit Marker
    const cx = w / 2;
    const cy = h / 2;
    const gap = 7 + player.recoilKick * 8;
    const arm = 8;
    const chCol = this.isTargetLocked ? '#ef4444' : '#ffffff';

    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.lineWidth = 4;
    this.drawCrosshairLines(ctx, cx, cy, gap, arm);
    ctx.strokeStyle = chCol;
    ctx.lineWidth = 2;
    this.drawCrosshairLines(ctx, cx, cy, gap, arm);

    ctx.fillStyle = chCol;
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fill();

    // Hit marker X flash
    if (this.hitMarkerTimer > 0) {
      ctx.strokeStyle = this.hitMarkerKill ? '#facc15' : '#ffffff';
      ctx.lineWidth = this.hitMarkerKill ? 3 : 2;
      const r1 = 5;
      const r2 = this.hitMarkerKill ? 14 : 11;
      ctx.beginPath();
      ctx.moveTo(cx - r2, cy - r2);
      ctx.lineTo(cx - r1, cy - r1);
      ctx.moveTo(cx + r2, cy - r2);
      ctx.lineTo(cx + r1, cy - r1);
      ctx.moveTo(cx - r2, cy + r2);
      ctx.lineTo(cx - r1, cy + r1);
      ctx.moveTo(cx + r2, cy + r2);
      ctx.lineTo(cx + r1, cy + r1);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Compact Tactical Minimap (Top-Left corner)
    this.renderMinimap(ctx, player, 16, 16);
  }

  private drawCrosshairLines(ctx: CanvasRenderingContext2D, cx: number, cy: number, gap: number, arm: number): void {
    ctx.beginPath();
    ctx.moveTo(cx - gap - arm, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + gap + arm, cy);
    ctx.moveTo(cx, cy - gap - arm);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + gap + arm);
    ctx.stroke();
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, player: HeroActor, ox: number, oy: number): void {
    const mw = 84;
    const mh = 128;
    const mapX = (wx: number) => ox + ((wx + ARENA_HALF_W) / (ARENA_HALF_W * 2)) * mw;
    const mapZ = (wz: number) => oy + ((wz + ARENA_HALF_L) / (ARENA_HALF_L * 2)) * mh;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(ox, oy, mw, mh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, mw, mh);

    // Center sky-bridge strip
    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.fillRect(mapX(-11), mapZ(-5), ((22) / (ARENA_HALF_W * 2)) * mw, ((10) / (ARENA_HALF_L * 2)) * mh);

    // Targets
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (!t.alive) continue;
      ctx.fillStyle = t.team === 'blue' ? '#60a5fa' : '#f87171';
      const s = t.kind === 'main' ? 7 : 5;
      ctx.fillRect(mapX(t.x) - s / 2, mapZ(t.z) - s / 2, s, s);
    }

    // Actors
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (!a.alive) continue;
      ctx.fillStyle = a.isPlayer ? '#facc15' : a.team === 'blue' ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.arc(mapX(a.x), mapZ(a.z), a.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player look direction arrow
    const px = mapX(player.x);
    const py = mapZ(player.z);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.sin(player.yaw) * 10, py - Math.cos(player.yaw) * 10);
    ctx.stroke();

    ctx.restore();
  }

  private emitHud(): void {
    const p = this.actors[this.activePlayerSlot];
    const def = p ? HERO_DEFS[p.heroId] : HERO_DEFS.nooby;
    this.onHudUpdate({
      phase: this.phase,
      cameraMode: this.cameraMode,
      autoFire: this.autoFire,
      muted: this.sound.muted,
      pointerLocked: this.pointerLocked,
      difficulty: this.difficulty,
      blueScore: this.blueScore,
      redScore: this.redScore,
      timeRemaining: this.timeRemaining,
      activeHero: p ? p.heroId : 'nooby',
      activeHp: p ? Math.ceil(p.hp) : 0,
      activeMaxHp: p ? p.maxHp : def.maxHp,
      activeShield: p ? Math.ceil(p.shield) : 0,
      activeAmmo: p ? p.ammo : 0,
      activeMagSize: def.magSize,
      activeReloadProgress: p && p.reloadTimer > 0 ? 1 - p.reloadTimer / def.reloadTime : 0,
      abilityCooldownLeft: p ? p.abilityCooldown : 0,
      abilityCooldownMax: def.abilityCooldown,
      abilityActiveLeft: p ? p.abilityActive : 0,
      respawnWait: p && !p.alive ? p.respawnTimer : 0,
      hitFlash: this.hitFlash,
      damageFlash: this.damageFlash,
      elimBanner: this.elimBanner,
      targets: this.targets.map((t) => ({
        id: t.id,
        label: t.label,
        kind: t.kind,
        team: t.team,
        hp: t.hp,
        maxHp: t.maxHp,
        alive: t.alive,
      })),
      squad: this.actors
        .filter((a) => a.team === 'blue')
        .map((a) => ({
          index: a.slotIndex,
          heroId: a.heroId,
          name: HERO_DEFS[a.heroId].name,
          role: HERO_DEFS[a.heroId].role,
          accentHex: HERO_DEFS[a.heroId].accentHex,
          hp: Math.ceil(a.hp),
          maxHp: a.maxHp,
          alive: a.alive,
          respawnTimer: a.respawnTimer,
          isActive: a.slotIndex === this.activePlayerSlot,
        })),
      killFeed: [...this.killFeed],
      stats: { ...this.stats },
      savedRecord: { ...this.savedRecord },
      isTargetLocked: this.isTargetLocked,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.exitPointerLock();
    this.sound.dispose();
    this.actors.forEach((a) => a.rig.dispose());
    this.targets.forEach((t) => t.rig.dispose());
    this.viewModels.forEach((vm) => vm.dispose());
    this.arena.dispose();
    this.textures.dispose();
    this.sharedProjGeo.dispose();
    this.sharedSphereGeo.dispose();
    this.sharedPartGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
