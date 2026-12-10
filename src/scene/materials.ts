import * as THREE from 'three';

/**
 * High-craft procedural PBR texture & Pixar satin-vinyl material library.
 * Synthesizes crisp painterly albedo, wood plank seams, stone masonry, tree bark,
 * gingham picnic cloth, micro-grain satin vinyl bump maps, and warm contact shadows.
 */

export interface MaterialLibrary {
  vinylBump: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  earthAlbedo: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  cobbleAlbedo: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  ginghamAlbedo: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  createVinyl: (
    hex: number | string,
    opts?: {
      roughness?: number;
      clearcoat?: number;
      sheenColor?: number | string;
      sheen?: number;
      emissive?: number | string;
      emissiveIntensity?: number;
      metalness?: number;
      map?: THREE.Texture;
      bumpMap?: THREE.Texture;
      bumpScale?: number;
    }
  ) => THREE.MeshPhysicalMaterial;
  createGlossy: (hex: number | string, emissive?: number | string, emissiveIntensity?: number) => THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createMicroVinylBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = seededRand(4219);

  for (let i = 0; i < img.data.length; i += 4) {
    const v = 123 + Math.floor(rand() * 11);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

function createPainterlyGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(8821);

  // Rich sunlit matcha-meadow base
  ctx.fillStyle = '#67b84b';
  ctx.fillRect(0, 0, size, size);

  // Layered painterly watercolor sunlight mottling
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (rand() > 0.48) {
      g.addColorStop(0, 'rgba(156, 222, 98, 0.30)');
      g.addColorStop(1, 'rgba(156, 222, 98, 0)');
    } else {
      g.addColorStop(0, 'rgba(46, 124, 52, 0.30)');
      g.addColorStop(1, 'rgba(46, 124, 52, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized curved grass strokes & tiny clover clusters
  for (let i = 0; i < 720; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 10;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.85;
    ctx.strokeStyle = rand() > 0.42 ? 'rgba(176, 232, 118, 0.52)' : 'rgba(44, 118, 48, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + 3, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Tiny scattered micro-blossom speckles
  const dots = ['#fff8dc', '#ffd87a', '#ffb2c0'];
  for (let i = 0; i < 75; i++) {
    ctx.fillStyle = dots[Math.floor(rand() * dots.length)];
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 2.2 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStratifiedTerraceEarthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(5123);

  // Warm vertical gradient from sunlit apricot-biscuit top to deeper terracotta base (baked AO feel!)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#9e5d38');
  grad.addColorStop(0.16, '#d6905e');
  grad.addColorStop(0.58, '#c47b4d');
  grad.addColorStop(1, '#965634');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Wavy horizontal storybook clay strata
  for (let band = 0; band < 7; band++) {
    const baseY = 42 + band * 68;
    ctx.fillStyle = band % 2 === 0 ? 'rgba(255, 228, 196, 0.2)' : 'rgba(154, 90, 52, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.025 + band) * 8);
    }
    ctx.lineTo(size, baseY + 26);
    ctx.lineTo(0, baseY + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Sculpted rounded river stones & warm clay flecks embedded in the cliff face
  for (let i = 0; i < 150; i++) {
    const x = rand() * size;
    const y = 30 + rand() * (size - 50);
    const rx = 7 + rand() * 16;
    const ry = 4 + rand() * 10;
    const rot = (rand() - 0.5) * 0.45;
    ctx.fillStyle = 'rgba(128, 72, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 3, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rand() > 0.45 ? 'rgba(248, 218, 184, 0.42)' : 'rgba(202, 134, 92, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPlankedWoodTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const rand = seededRand(9001);
  const planks = 6;
  const ph = size / planks;
  const plankTones = ['#d2945d', '#c78750', '#da9e67', '#be7f49', '#ce8f58', '#d69861'];

  btx.fillStyle = '#c8c8c8';
  btx.fillRect(0, 0, size, size);

  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    ctx.fillStyle = plankTones[p % plankTones.length];
    ctx.fillRect(0, y0, size, ph);

    // Warm wood grain lines
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 4 + rand() * (ph - 8);
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(252, 222, 182, 0.28)' : 'rgba(130, 74, 34, 0.25)';
      ctx.lineWidth = 1.5 + rand() * 2.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 6, size * 0.66, gy + (rand() - 0.5) * 6, size, gy);
      ctx.stroke();

      btx.strokeStyle = 'rgba(160, 160, 160, 0.35)';
      btx.lineWidth = 1.5;
      btx.beginPath();
      btx.moveTo(0, gy);
      btx.lineTo(size, gy);
      btx.stroke();
    }

    // Crisp beveled plank groove & little brass nail pegs
    ctx.fillStyle = 'rgba(92, 50, 24, 0.48)';
    ctx.fillRect(0, y0, size, 4);
    ctx.fillStyle = 'rgba(255, 228, 194, 0.26)';
    ctx.fillRect(0, y0 + 4, size, 2);

    btx.fillStyle = '#404040';
    btx.fillRect(0, y0, size, 5);
  }

  const albedo = new THREE.CanvasTexture(cColor);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(cBump);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

function createStoneMasonryTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const btx = cBump.getContext('2d')!;

  const rand = seededRand(6161);
  ctx.fillStyle = '#c4b09a';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#505050';
  btx.fillRect(0, 0, size, size);

  const rows = 8;
  const rh = size / rows;
  const tones = ['#dfd0be', '#d6c2ad', '#e7dac8', '#cbb59e', '#dccab5'];

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const cw = size / cols;
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 5;
      const y = r * rh + 5;
      const w = cw - 10;
      const h = rh - 10;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 12);
      ctx.fill();

      btx.fillStyle = '#dadada';
      btx.beginPath();
      btx.roundRect(x, y, w, h, 12);
      btx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(cColor);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(cBump);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

function createCobblePlazaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(3344);

  ctx.fillStyle = '#e6cfb0';
  ctx.fillRect(0, 0, size, size);

  const cols = 6;
  const rows = 6;
  const cw = size / cols;
  const ch = size / rows;
  const palette = ['#fdf0da', '#f7e3c5', '#eed5b4', '#fae9ce', '#e8cba8', '#f2d9b8'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 5;
      const y = r * ch + 5;
      const w = cw - 10;
      const h = ch - 10;
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(176, 136, 98, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Tiny warm highlight rim on top-left of each cobble
      ctx.strokeStyle = 'rgba(255, 252, 244, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 6);
      ctx.lineTo(x + w - 14, y + 6);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(7711);

  ctx.fillStyle = '#9c623d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const w = 4 + rand() * 10;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(188, 130, 88, 0.34)' : 'rgba(110, 62, 34, 0.36)';
    ctx.beginPath();
    ctx.roundRect(x, rand() * size - 40, w, 50 + rand() * 90, 5);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGinghamClothTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(0, 0, size, size);

  const step = 32;
  ctx.fillStyle = 'rgba(236, 108, 92, 0.42)';
  for (let x = 0; x < size; x += step * 2) {
    ctx.fillRect(x, 0, step, size);
  }
  for (let y = 0; y < size; y += step * 2) {
    ctx.fillRect(0, y, size, step);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(68, 42, 34, 0.46)');
  grad.addColorStop(0.5, 'rgba(68, 42, 34, 0.2)');
  grad.addColorStop(1, 'rgba(68, 42, 34, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(maxAnisotropy: number): MaterialLibrary {
  const vinylBump = createMicroVinylBumpTexture();
  const grassAlbedo = createPainterlyGrassTexture(maxAnisotropy);
  const earthAlbedo = createStratifiedTerraceEarthTexture(maxAnisotropy);
  const woodTex = createPlankedWoodTextures(maxAnisotropy);
  const stoneTex = createStoneMasonryTextures(maxAnisotropy);
  const cobbleAlbedo = createCobblePlazaTexture(maxAnisotropy);
  const barkAlbedo = createBarkTexture(maxAnisotropy);
  const ginghamAlbedo = createGinghamClothTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();

  const createdMaterials: THREE.Material[] = [];

  const createVinyl: MaterialLibrary['createVinyl'] = (hex, opts = {}) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      roughness: opts.roughness ?? 0.4,
      metalness: opts.metalness ?? 0.02,
      clearcoat: opts.clearcoat ?? 0.28,
      clearcoatRoughness: 0.32,
      sheen: opts.sheen ?? 0.24,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(opts.sheenColor ?? '#fff1d9'),
      map: opts.map ?? null,
      bumpMap: opts.bumpMap ?? vinylBump,
      bumpScale: opts.bumpScale ?? 0.008,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    });
    createdMaterials.push(mat);
    return mat;
  };

  const createGlossy: MaterialLibrary['createGlossy'] = (hex, emissive, emissiveIntensity = 0.24) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
      emissiveIntensity: emissive ? emissiveIntensity : 0,
    });
    createdMaterials.push(mat);
    return mat;
  };

  return {
    vinylBump,
    grassAlbedo,
    earthAlbedo,
    woodAlbedo: woodTex.albedo,
    woodBump: woodTex.bump,
    stoneAlbedo: stoneTex.albedo,
    stoneBump: stoneTex.bump,
    cobbleAlbedo,
    barkAlbedo,
    ginghamAlbedo,
    contactShadowTex,
    createVinyl,
    createGlossy,
    dispose: () => {
      vinylBump.dispose();
      grassAlbedo.dispose();
      earthAlbedo.dispose();
      woodTex.albedo.dispose();
      woodTex.bump.dispose();
      stoneTex.albedo.dispose();
      stoneTex.bump.dispose();
      cobbleAlbedo.dispose();
      barkAlbedo.dispose();
      ginghamAlbedo.dispose();
      contactShadowTex.dispose();
      for (const m of createdMaterials) {
        m.dispose();
      }
    },
  };
}
