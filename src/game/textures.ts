import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 8,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/** Generate a tangent-space normal map from a grayscale height canvas. */
function heightToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const sctx = heightCanvas.getContext('2d')!;
  const src = sctx.getImageData(0, 0, w, h).data;

  const [nc, nctx] = makeCanvas(w, h);
  const dst = nctx.createImageData(w, h);
  const sample = (x: number, y: number) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
      const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const i = (y * w + x) * 4;
      dst.data[i] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      dst.data[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      dst.data[i + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst.data[i + 3] = 255;
    }
  }
  nctx.putImageData(dst, 0, 0);
  return finalizeTexture(nc, repeatX, repeatY, maxAnisotropy, false);
}

function seededRand(seedInit: number) {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface TextureBundle {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  cobbleRough: THREE.CanvasTexture;
  cobbleNormal: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  darkStone: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  skyGlow: THREE.CanvasTexture;
  mistPuff: THREE.CanvasTexture;
  muzammilLogo: THREE.CanvasTexture;
  aarizPatch: THREE.CanvasTexture;
  fuelSign: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy = 8): TextureBundle {
  const rand = seededRand(8821);

  // 1. Rich alpine meadow grass (512x512)
  const [gc, gctx] = makeCanvas(512, 512);
  gctx.fillStyle = '#435e34';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 4 + rand() * 9;
    const s = 48 + Math.floor(rand() * 52);
    const warm = rand() > 0.72 ? 18 : 0;
    gctx.strokeStyle = `rgb(${s - 8 + warm}, ${s + 28 + Math.floor(warm * 0.5)}, ${Math.max(18, s - 22)})`;
    gctx.lineWidth = 1.2;
    gctx.beginPath();
    gctx.moveTo(x, y);
    gctx.lineTo(x + (rand() - 0.5) * 4, y - len);
    gctx.stroke();
  }
  const grass = finalizeTexture(gc, 48, 48, maxAnisotropy, true);

  // 2. Wet asphalt road with crisp yellow dashes, white edge lines, puddle roughness & normal map
  const [ac, actx] = makeCanvas(512, 512);
  const [ahc, ahctx] = makeCanvas(512, 512);
  const [arc, arctx] = makeCanvas(512, 512);
  actx.fillStyle = '#2d3138';
  actx.fillRect(0, 0, 512, 512);
  ahctx.fillStyle = '#808080';
  ahctx.fillRect(0, 0, 512, 512);
  arctx.fillStyle = '#a8a8a8'; // base damp asphalt
  arctx.fillRect(0, 0, 512, 512);

  // Subtle grain
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 30 + Math.floor(rand() * 34);
    actx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    actx.fillRect(x, y, 2, 2);
    const hv = 100 + Math.floor(rand() * 70);
    ahctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ahctx.fillRect(x, y, 2, 2);
  }
  // Glossy damp puddle streaks along asphalt
  for (let i = 0; i < 18; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rx = 38 + rand() * 88;
    const ry = 28 + rand() * 64;
    const grad = arctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(26, 26, 26, 0.92)'); // mirror-like wet puddle
    grad.addColorStop(0.55, 'rgba(58, 58, 58, 0.65)');
    grad.addColorStop(1, 'rgba(168, 168, 168, 0)');
    arctx.fillStyle = grad;
    arctx.beginPath();
    arctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    arctx.fill();

    // Darken wet asphalt slightly for realism
    const dgrad = actx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    dgrad.addColorStop(0, 'rgba(14, 17, 22, 0.42)');
    dgrad.addColorStop(1, 'rgba(14, 17, 22, 0)');
    actx.fillStyle = dgrad;
    actx.beginPath();
    actx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    actx.fill();
  }
  // Crisp yellow center dashes & white lane borders
  actx.fillStyle = '#e5b94c';
  for (let y = 0; y < 512; y += 128) {
    actx.fillRect(248, y + 18, 16, 68);
  }
  actx.fillStyle = 'rgba(232, 236, 240, 0.78)';
  actx.fillRect(20, 0, 8, 512);
  actx.fillRect(484, 0, 8, 512);

  const asphalt = finalizeTexture(ac, 1, 10, maxAnisotropy, true);
  const asphaltRough = finalizeTexture(arc, 1, 10, maxAnisotropy, false);
  const asphaltNormal = heightToNormalTexture(ahc, 1.4, 1, 10, maxAnisotropy);

  // 3. Wet cut-stone cobblestone plaza (512x512) with mirror puddles + crisp bevel normal map
  const [cc, cctx] = makeCanvas(512, 512);
  const [chc, chctx] = makeCanvas(512, 512);
  const [crc, crctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#474542';
  cctx.fillRect(0, 0, 512, 512);
  chctx.fillStyle = '#202020';
  chctx.fillRect(0, 0, 512, 512);
  crctx.fillStyle = '#929292';
  crctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 8;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cellW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + off;
      const y = r * cellH;
      const base = 104 + Math.floor(rand() * 38);
      const warm = Math.floor(rand() * 14);
      cctx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.5) - 2}, ${base - 8})`;
      cctx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);

      // Subtle inner stone mottled tint
      for (let m = 0; m < 10; m++) {
        const ms = 85 + Math.floor(rand() * 48);
        cctx.fillStyle = `rgba(${ms}, ${ms - 2}, ${ms - 6}, 0.25)`;
        cctx.fillRect(x + 5 + rand() * (cellW - 18), y + 5 + rand() * (cellH - 18), 8 + rand() * 10, 6 + rand() * 8);
      }

      // Height bevel for normal map
      const hv = 175 + Math.floor(rand() * 45);
      chctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      chctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);

      // Per-stone damp roughness variation
      const rv = 68 + Math.floor(rand() * 90);
      crctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      crctx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);
    }
  }
  // Dramatic glistening rain puddles across the plaza stones
  for (let i = 0; i < 14; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 42 + rand() * 95;
    const pgrad = crctx.createRadialGradient(px, py, 6, px, py, rad);
    pgrad.addColorStop(0, 'rgba(18, 18, 18, 0.96)'); // glossy mirror puddle
    pgrad.addColorStop(0.6, 'rgba(42, 42, 42, 0.72)');
    pgrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
    crctx.fillStyle = pgrad;
    crctx.beginPath();
    crctx.arc(px, py, rad, 0, Math.PI * 2);
    crctx.fill();

    // Flatten normal inside puddle so reflections stay crisp & glassy
    const hgrad = chctx.createRadialGradient(px, py, 4, px, py, rad * 0.85);
    hgrad.addColorStop(0, 'rgba(195, 195, 195, 0.88)');
    hgrad.addColorStop(1, 'rgba(195, 195, 195, 0)');
    chctx.fillStyle = hgrad;
    chctx.beginPath();
    chctx.arc(px, py, rad * 0.85, 0, Math.PI * 2);
    chctx.fill();
  }
  const cobble = finalizeTexture(cc, 5, 5, maxAnisotropy, true);
  const cobbleRough = finalizeTexture(crc, 5, 5, maxAnisotropy, false);
  const cobbleNormal = heightToNormalTexture(chc, 2.2, 5, 5, maxAnisotropy);

  // 4. Warm cedar wood planks
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#6f4c31';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const s = 90 + Math.floor(rand() * 34);
    wctx.fillStyle = `rgb(${s + 22}, ${s - 6}, ${s - 30})`;
    wctx.fillRect(0, y + 1, 256, 30);
    for (let g = 0; g < 24; g++) {
      wctx.fillStyle = `rgba(38, 22, 10, ${0.08 + rand() * 0.14})`;
      wctx.fillRect(0, y + rand() * 30, 256, 1.5);
    }
    wctx.fillStyle = 'rgba(20, 12, 6, 0.5)';
    wctx.fillRect(0, y, 256, 2);
  }
  const wood = finalizeTexture(wc, 2, 2, maxAnisotropy, true);

  // 5. Modern architectural warm stone/concrete stucco
  const [pc, pctx] = makeCanvas(512, 512);
  pctx.fillStyle = '#c8bfb0';
  pctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    pctx.fillStyle = 'rgba(65, 58, 48, 0.14)';
    pctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 6500; i++) {
    const v = 165 + Math.floor(rand() * 52);
    pctx.fillStyle = `rgba(${v}, ${v - 7}, ${v - 16}, 0.36)`;
    pctx.fillRect(rand() * 512, rand() * 512, 4, 4);
  }
  const plaster = finalizeTexture(pc, 2, 2, maxAnisotropy, true);

  // 6. Layered ashlar stone masonry + normal map
  const [sc, sctx] = makeCanvas(512, 512);
  const [shc2, shctx2] = makeCanvas(512, 512);
  sctx.fillStyle = '#3b3e42';
  sctx.fillRect(0, 0, 512, 512);
  shctx2.fillStyle = '#262626';
  shctx2.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 10; row++) {
    const off = row % 2 === 0 ? 0 : 40;
    for (let col = -1; col < 8; col++) {
      const v = 76 + Math.floor(rand() * 44);
      const warm = Math.floor(rand() * 10);
      sctx.fillStyle = `rgb(${v + warm}, ${v + 2}, ${v - 2})`;
      sctx.fillRect(col * 80 + off + 3, row * 51 + 3, 74, 45);
      const hv = 165 + Math.floor(rand() * 55);
      shctx2.fillStyle = `rgb(${hv},${hv},${hv})`;
      shctx2.fillRect(col * 80 + off + 4, row * 51 + 4, 72, 43);
    }
  }
  const darkStone = finalizeTexture(sc, 3, 2, maxAnisotropy, true);
  const stoneNormal = heightToNormalTexture(shc2, 2.4, 3, 2, maxAnisotropy);

  // 7. Pine bark
  const [bc, bctx] = makeCanvas(128, 256);
  bctx.fillStyle = '#473222';
  bctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const v = 46 + Math.floor(rand() * 38);
    bctx.fillStyle = `rgb(${v + 12}, ${v - 4}, ${v - 16})`;
    bctx.fillRect(rand() * 128, rand() * 256, 3 + rand() * 5, 18 + rand() * 36);
  }
  const bark = finalizeTexture(bc, 1, 2, maxAnisotropy, true);

  // 8. Slate roof tiles
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#2b313a';
  rctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 12; row++) {
    const off = row % 2 === 0 ? 0 : 12;
    for (let col = -1; col < 12; col++) {
      const v = 42 + Math.floor(rand() * 24);
      rctx.fillStyle = `rgb(${v}, ${v + 5}, ${v + 12})`;
      rctx.fillRect(col * 24 + off + 1, row * 22 + 1, 22, 20);
    }
  }
  const roofTile = finalizeTexture(rc, 3, 2, maxAnisotropy, true);

  // 9. Soft radial contact shadow decal
  const [shc, shctx] = makeCanvas(128, 128);
  const sgrad = shctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  sgrad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  sgrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
  sgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shctx.fillStyle = sgrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shc, 1, 1, maxAnisotropy, true);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Golden sunset flare / firefly halo
  const [fc, fctx] = makeCanvas(128, 128);
  const fgrad = fctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  fgrad.addColorStop(0, 'rgba(255, 250, 220, 1)');
  fgrad.addColorStop(0.22, 'rgba(255, 204, 118, 0.72)');
  fgrad.addColorStop(0.58, 'rgba(245, 148, 62, 0.22)');
  fgrad.addColorStop(1, 'rgba(245, 148, 62, 0)');
  fctx.fillStyle = fgrad;
  fctx.fillRect(0, 0, 128, 128);
  const skyGlow = finalizeTexture(fc, 1, 1, maxAnisotropy, true);
  skyGlow.wrapS = THREE.ClampToEdgeWrapping;
  skyGlow.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Drifting mountain mist puff sprite
  const [mc, mctx] = makeCanvas(256, 128);
  const mgrad = mctx.createRadialGradient(128, 64, 12, 128, 64, 118);
  mgrad.addColorStop(0, 'rgba(235, 238, 242, 0.55)');
  mgrad.addColorStop(0.55, 'rgba(215, 222, 232, 0.24)');
  mgrad.addColorStop(1, 'rgba(215, 222, 232, 0)');
  mctx.fillStyle = mgrad;
  mctx.fillRect(0, 0, 256, 128);
  const mistPuff = finalizeTexture(mc, 1, 1, maxAnisotropy, true);
  mistPuff.wrapS = THREE.ClampToEdgeWrapping;
  mistPuff.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Muzammil back hoodie emblem (crisp white Crown + 'M')
  const [mlc, mlctx] = makeCanvas(256, 256);
  mlctx.clearRect(0, 0, 256, 256);
  mlctx.fillStyle = '#f0f2f5';
  mlctx.strokeStyle = '#f0f2f5';
  mlctx.lineWidth = 14;
  mlctx.lineJoin = 'round';
  // Stylized crown top
  mlctx.beginPath();
  mlctx.moveTo(64, 98);
  mlctx.lineTo(78, 56);
  mlctx.lineTo(108, 84);
  mlctx.lineTo(128, 46);
  mlctx.lineTo(148, 84);
  mlctx.lineTo(178, 56);
  mlctx.lineTo(192, 98);
  mlctx.closePath();
  mlctx.stroke();
  // Crisp geometric M below
  mlctx.font = '800 116px "Plus Jakarta Sans", sans-serif';
  mlctx.textAlign = 'center';
  mlctx.textBaseline = 'middle';
  mlctx.fillText('M', 128, 166);
  const muzammilLogo = finalizeTexture(mlc, 1, 1, maxAnisotropy, true);
  muzammilLogo.wrapS = THREE.ClampToEdgeWrapping;
  muzammilLogo.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Aariz varsity jacket 'A' patch
  const [apc, apctx] = makeCanvas(128, 128);
  apctx.clearRect(0, 0, 128, 128);
  apctx.fillStyle = '#f4f6fa';
  apctx.font = '800 92px "Cinzel", Georgia, serif';
  apctx.textAlign = 'center';
  apctx.textBaseline = 'middle';
  apctx.fillText('A', 64, 68);
  const aarizPatch = finalizeTexture(apc, 1, 1, maxAnisotropy, true);
  aarizPatch.wrapS = THREE.ClampToEdgeWrapping;
  aarizPatch.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Glowing blue/orange Fuel Station canopy fascia sign
  const [fsc, fsctx] = makeCanvas(512, 128);
  const fsGrad = fsctx.createLinearGradient(0, 0, 0, 128);
  fsGrad.addColorStop(0, '#1e5ba8');
  fsGrad.addColorStop(1, '#143b70');
  fsctx.fillStyle = fsGrad;
  fsctx.fillRect(0, 0, 512, 128);
  fsctx.fillStyle = '#e85d22';
  fsctx.fillRect(0, 96, 512, 32);
  fsctx.fillStyle = '#fff5e6';
  fsctx.font = '700 54px "Plus Jakarta Sans", sans-serif';
  fsctx.textAlign = 'center';
  fsctx.textBaseline = 'middle';
  fsctx.fillText('Fuel Station', 256, 50);
  const fuelSign = finalizeTexture(fsc, 1, 1, maxAnisotropy, true);
  fuelSign.wrapS = THREE.ClampToEdgeWrapping;
  fuelSign.wrapT = THREE.ClampToEdgeWrapping;

  return {
    grass,
    asphalt,
    asphaltRough,
    asphaltNormal,
    cobble,
    cobbleRough,
    cobbleNormal,
    wood,
    plaster,
    darkStone,
    stoneNormal,
    bark,
    roofTile,
    contactShadow,
    skyGlow,
    mistPuff,
    muzammilLogo,
    aarizPatch,
    fuelSign,
    dispose: () => {
      [
        grass, asphalt, asphaltRough, asphaltNormal, cobble, cobbleRough, cobbleNormal,
        wood, plaster, darkStone, stoneNormal, bark, roofTile, contactShadow, skyGlow,
        mistPuff, muzammilLogo, aarizPatch, fuelSign,
      ].forEach((t) => t.dispose());
    },
  };
}
