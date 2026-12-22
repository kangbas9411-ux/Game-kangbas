import * as THREE from 'three';

export interface ArenaTextures {
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  metalTrim: THREE.CanvasTexture;
  chevronPad: THREE.CanvasTexture;
  rampStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  jumbotronBlue: THREE.CanvasTexture;
  jumbotronRed: THREE.CanvasTexture;
  bleacherStripe: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createJumbotronTex(team: 'blue' | 'red'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  if (team === 'blue') {
    grad.addColorStop(0, '#0f2557');
    grad.addColorStop(0.5, '#1d4ed8');
    grad.addColorStop(1, '#0284c7');
  } else {
    grad.addColorStop(0, '#5f1218');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(1, '#ea580c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Diagonal dynamic sports stripes
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = -256; i < 768; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 28, 0);
    ctx.lineTo(i - 92, 256);
    ctx.lineTo(i - 120, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Border frame
  ctx.strokeStyle = team === 'blue' ? '#38bdf8' : '#fde047';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  // Big bold team label
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 76px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(team === 'blue' ? 'BLUE SQUAD' : 'RED SQUAD', 256, 112);

  ctx.fillStyle = team === 'blue' ? '#bae6fd' : '#fef08a';
  ctx.font = '700 28px "Chakra Petch", sans-serif';
  ctx.fillText('ARENA STADIUM · LIVE', 256, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArenaTextures(renderer: THREE.WebGLRenderer): ArenaTextures {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const all: THREE.Texture[] = [];

  const register = (tex: THREE.CanvasTexture, srgb: boolean, repeatX = 1, repeatY = 1) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    all.push(tex);
    return tex;
  };

  // 1. Vibrant FRAG-Style Competitive Stadium Court Floor (1024x1536)
  const [fc, fctx] = makeCanvas(1024, 1536);
  const rand = seededRandom(42);
  // Crisp sunlit athletic light-concrete / cool-gray base for high hero contrast
  fctx.fillStyle = '#d8e0e8';
  fctx.fillRect(0, 0, fc.width, fc.height);

  // Precision interlocking court tiles
  const tileW = 64;
  const tileH = 64;
  for (let y = 0; y < fc.height; y += tileH) {
    for (let x = 0; x < fc.width; x += tileW) {
      const shade = Math.floor((rand() - 0.5) * 10);
      fctx.fillStyle = `rgb(${216 + shade},${225 + shade},${234 + shade})`;
      fctx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);
    }
  }

  // Painted court micro-speckles
  for (let i = 0; i < 8000; i++) {
    const x = rand() * fc.width;
    const y = rand() * fc.height;
    const alpha = 0.03 + rand() * 0.05;
    fctx.fillStyle = rand() > 0.5 ? `rgba(30,41,59,${alpha})` : `rgba(255,255,255,${alpha})`;
    fctx.fillRect(x, y, 2, 2);
  }

  // Red/Coral Team Zone (top, -Z)
  const redGrad = fctx.createLinearGradient(0, 0, 0, 440);
  redGrad.addColorStop(0, 'rgba(239, 68, 68, 0.52)');
  redGrad.addColorStop(1, 'rgba(239, 68, 68, 0.14)');
  fctx.fillStyle = redGrad;
  fctx.fillRect(0, 0, fc.width, 440);
  // Bold diagonal chevrons in Red zone
  fctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = -128; x < fc.width + 128; x += 96) {
    fctx.beginPath();
    fctx.moveTo(x, 0);
    fctx.lineTo(x + 42, 0);
    fctx.lineTo(x - 80, 220);
    fctx.lineTo(x - 122, 220);
    fctx.closePath();
    fctx.fill();
  }
  fctx.fillStyle = '#ef4444';
  fctx.fillRect(0, 434, fc.width, 16);

  // Blue Team Zone (bottom, +Z)
  const blueGrad = fctx.createLinearGradient(0, fc.height, 0, fc.height - 440);
  blueGrad.addColorStop(0, 'rgba(37, 99, 235, 0.52)');
  blueGrad.addColorStop(1, 'rgba(37, 99, 235, 0.14)');
  fctx.fillStyle = blueGrad;
  fctx.fillRect(0, fc.height - 440, fc.width, 440);
  fctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = -128; x < fc.width + 128; x += 96) {
    fctx.beginPath();
    fctx.moveTo(x, fc.height);
    fctx.lineTo(x + 42, fc.height);
    fctx.lineTo(x - 80, fc.height - 220);
    fctx.lineTo(x - 122, fc.height - 220);
    fctx.closePath();
    fctx.fill();
  }
  fctx.fillStyle = '#2563eb';
  fctx.fillRect(0, fc.height - 450, fc.width, 16);

  // Sleek dark slate side speed lanes
  fctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  fctx.fillRect(42, 0, 146, fc.height);
  fctx.fillRect(fc.width - 188, 0, 146, fc.height);
  // Bright painted flank lane chevron arrows
  const drawLaneArrow = (cx: number, cy: number, col: string, up: boolean) => {
    fctx.strokeStyle = col;
    fctx.lineWidth = 10;
    fctx.lineCap = 'round';
    fctx.lineJoin = 'round';
    const d = up ? -1 : 1;
    fctx.beginPath();
    fctx.moveTo(cx - 28, cy + 16 * d);
    fctx.lineTo(cx, cy - 16 * d);
    fctx.lineTo(cx + 28, cy + 16 * d);
    fctx.stroke();
  };
  for (let y = 520; y < fc.height - 500; y += 160) {
    const isUp = y > fc.height / 2;
    drawLaneArrow(115, y, 'rgba(255,255,255,0.45)', isUp);
    drawLaneArrow(fc.width - 115, y, 'rgba(255,255,255,0.45)', isUp);
  }

  // Crisp bright stadium court perimeter lines
  fctx.strokeStyle = '#ffffff';
  fctx.lineWidth = 10;
  fctx.strokeRect(38, 38, fc.width - 76, fc.height - 76);
  fctx.beginPath();
  fctx.moveTo(190, 38);
  fctx.lineTo(190, fc.height - 38);
  fctx.moveTo(fc.width - 190, 38);
  fctx.lineTo(fc.width - 190, fc.height - 38);
  fctx.stroke();

  // Center sports ring & neon amber divider
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(38, fc.height / 2 - 8, fc.width - 76, 16);
  fctx.strokeStyle = '#f59e0b';
  fctx.lineWidth = 16;
  fctx.beginPath();
  fctx.arc(fc.width / 2, fc.height / 2, 165, 0, Math.PI * 2);
  fctx.stroke();

  // Target pad markings
  const drawTargetPad = (cx: number, cy: number, color: string, rad: number) => {
    fctx.save();
    fctx.fillStyle = 'rgba(15,23,42,0.18)';
    fctx.beginPath();
    fctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
    fctx.fill();
    fctx.strokeStyle = color;
    fctx.lineWidth = 12;
    fctx.beginPath();
    fctx.arc(cx, cy, rad, 0, Math.PI * 2);
    fctx.stroke();
    fctx.strokeStyle = '#ffffff';
    fctx.lineWidth = 4;
    fctx.setLineDash([18, 14]);
    fctx.beginPath();
    fctx.arc(cx, cy, rad + 18, 0, Math.PI * 2);
    fctx.stroke();
    fctx.restore();
  };
  drawTargetPad(fc.width / 2, 164, '#ef4444', 88);
  drawTargetPad(222, 265, '#f97316', 58);
  drawTargetPad(fc.width - 222, 265, '#f97316', 58);
  drawTargetPad(fc.width / 2, fc.height - 164, '#2563eb', 88);
  drawTargetPad(222, fc.height - 265, '#38bdf8', 58);
  drawTargetPad(fc.width - 222, fc.height - 265, '#38bdf8', 58);

  const floorColor = register(new THREE.CanvasTexture(fc), true);

  // 2. Floor Roughness Map
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#a8a8a8';
  rctx.fillRect(0, 0, 512, 512);
  const rrand = seededRandom(99);
  for (let i = 0; i < 4000; i++) {
    const v = 135 + Math.floor(rrand() * 75);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(rrand() * 512, rrand() * 512, 8, 8);
  }
  rctx.strokeStyle = '#707070';
  rctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    rctx.beginPath();
    rctx.moveTo(i, 0);
    rctx.lineTo(i, 512);
    rctx.moveTo(0, i);
    rctx.lineTo(512, i);
    rctx.stroke();
  }
  const floorRoughness = register(new THREE.CanvasTexture(rc), false, 4, 6);

  // 3. Floor Bump Map for crisp tile seams
  const [bc, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#d0d0d0';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 64) {
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 512);
    bctx.moveTo(0, i);
    bctx.lineTo(512, i);
    bctx.stroke();
  }
  const floorBump = register(new THREE.CanvasTexture(bc), false, 4, 6);

  // 4. Futuristic Stadium Composite Panel Wall
  const [wc, wctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#eef2f6';
  wctx.fillRect(0, 0, 512, 512);
  wctx.fillStyle = '#cbd5e1';
  wctx.fillRect(0, 360, 512, 152);
  wctx.fillStyle = '#334155';
  wctx.fillRect(0, 344, 512, 18);
  // Subtle recessed architectural bevels
  for (let x = 0; x < 512; x += 128) {
    wctx.strokeStyle = '#94a3b8';
    wctx.lineWidth = 4;
    wctx.strokeRect(x + 8, 12, 112, 316);
    wctx.fillStyle = '#ffffff';
    wctx.fillRect(x + 12, 16, 104, 10);
  }
  const wallColor = register(new THREE.CanvasTexture(wc), true, 2, 1);

  // 5. Brushed Steel Trim
  const [mc, mctx] = makeCanvas(256, 256);
  mctx.fillStyle = '#94a3b8';
  mctx.fillRect(0, 0, 256, 256);
  const mrand = seededRandom(15);
  for (let y = 0; y < 256; y += 2) {
    const shade = 132 + Math.floor((mrand() - 0.5) * 34);
    mctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 14})`;
    mctx.fillRect(0, y, 256, 2);
  }
  const metalTrim = register(new THREE.CanvasTexture(mc), true, 2, 1);

  // 6. Jump Pad Glowing Chevron Ring
  const [jc, jctx] = makeCanvas(256, 256);
  jctx.fillStyle = '#0f172a';
  jctx.fillRect(0, 0, 256, 256);
  jctx.strokeStyle = '#38bdf8';
  jctx.lineWidth = 20;
  jctx.beginPath();
  jctx.arc(128, 128, 106, 0, Math.PI * 2);
  jctx.stroke();
  jctx.fillStyle = '#0369a1';
  jctx.beginPath();
  jctx.arc(128, 128, 84, 0, Math.PI * 2);
  jctx.fill();
  jctx.strokeStyle = '#e0f2fe';
  jctx.lineWidth = 15;
  jctx.lineCap = 'round';
  jctx.lineJoin = 'round';
  for (const offsetY of [-26, 10, 46]) {
    jctx.beginPath();
    jctx.moveTo(84, 128 + offsetY);
    jctx.lineTo(128, 92 + offsetY);
    jctx.lineTo(172, 128 + offsetY);
    jctx.stroke();
  }
  const chevronPad = register(new THREE.CanvasTexture(jc), true);

  // 7. Sleek Sports Ramp Chevron Texture
  const [stc, stctx] = makeCanvas(256, 256);
  stctx.fillStyle = '#e2e8f0';
  stctx.fillRect(0, 0, 256, 256);
  stctx.fillStyle = '#f97316';
  for (let i = -256; i < 512; i += 64) {
    stctx.beginPath();
    stctx.moveTo(i, 0);
    stctx.lineTo(i + 28, 0);
    stctx.lineTo(i + 156, 256);
    stctx.lineTo(i + 128, 256);
    stctx.closePath();
    stctx.fill();
  }
  stctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  stctx.fillRect(0, 28, 256, 200);
  // White side rails
  stctx.fillStyle = '#0f172a';
  stctx.fillRect(0, 0, 256, 18);
  stctx.fillRect(0, 238, 256, 18);
  const rampStripe = register(new THREE.CanvasTexture(stc), true, 1, 2);

  // 8. Soft Radial Contact Shadow
  const [sc, sctx] = makeCanvas(128, 128);
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.62)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = register(new THREE.CanvasTexture(sc), true);

  // 9. Sparkling Pool/Ocean Shimmer
  const [wtc, wtctx] = makeCanvas(512, 512);
  wtctx.fillStyle = '#0ea5e9';
  wtctx.fillRect(0, 0, 512, 512);
  const wrd = seededRandom(321);
  for (let i = 0; i < 420; i++) {
    const x = wrd() * 512;
    const y = wrd() * 512;
    wtctx.fillStyle = wrd() > 0.45 ? 'rgba(224, 242, 254, 0.22)' : 'rgba(3, 105, 161, 0.2)';
    wtctx.beginPath();
    wtctx.ellipse(x, y, 22 + wrd() * 50, 4 + wrd() * 6, 0, 0, Math.PI * 2);
    wtctx.fill();
  }
  const waterNormal = register(new THREE.CanvasTexture(wtc), true, 10, 10);

  // 10. Vibrant Bright Sunny Stadium Sky Dome
  const [skc, skctx] = makeCanvas(512, 256);
  const skGrad = skctx.createLinearGradient(0, 0, 0, 256);
  skGrad.addColorStop(0, '#0284c7');
  skGrad.addColorStop(0.38, '#38bdf8');
  skGrad.addColorStop(0.65, '#bae6fd');
  skGrad.addColorStop(0.78, '#fef3c7');
  skGrad.addColorStop(1, '#dbeafe');
  skctx.fillStyle = skGrad;
  skctx.fillRect(0, 0, 512, 256);
  const clRand = seededRandom(2026);
  skctx.fillStyle = 'rgba(255,255,255,0.58)';
  for (let i = 0; i < 28; i++) {
    skctx.beginPath();
    skctx.ellipse(clRand() * 512, 52 + clRand() * 78, 22 + clRand() * 44, 6 + clRand() * 12, 0, 0, Math.PI * 2);
    skctx.fill();
  }
  const skyMap = register(new THREE.CanvasTexture(skc), true);

  // 11. Jumbotron Screens & Stadium Bleacher Step Texture
  const jumbotronBlue = register(createJumbotronTex('blue'), true);
  const jumbotronRed = register(createJumbotronTex('red'), true);

  const [blc, blctx] = makeCanvas(256, 128);
  blctx.fillStyle = '#1e293b';
  blctx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 4; row++) {
    blctx.fillStyle = row % 2 === 0 ? '#334155' : '#2563eb';
    blctx.fillRect(0, row * 32, 256, 20);
    blctx.fillStyle = '#0f172a';
    blctx.fillRect(0, row * 32 + 20, 256, 12);
  }
  const bleacherStripe = register(new THREE.CanvasTexture(blc), true, 8, 1);

  return {
    floorColor,
    floorRoughness,
    floorBump,
    wallColor,
    metalTrim,
    chevronPad,
    rampStripe,
    contactShadow,
    waterNormal,
    skyMap,
    jumbotronBlue,
    jumbotronRed,
    bleacherStripe,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
