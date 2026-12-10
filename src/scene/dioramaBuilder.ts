import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  getTerraceHeight,
  LANDMARKS,
  TERRACE_BLOCKS,
  TERRACE_RAMPS,
  TIER_HEIGHTS,
  WATER_LEVEL,
} from '../film/terrainMath';
import { clamp, easeOutBack } from '../film/choreography';
import type { MaterialLibrary } from './materials';

export interface AnimatedDioramaRefs {
  root: THREE.Group;
  windmillBlades: THREE.Group;
  seesawPlank: THREE.Group;
  mushroomCap: THREE.Group;
  berryCart: THREE.Group;
  waterMaterial: THREE.ShaderMaterial;
  waterfallMaterial: THREE.ShaderMaterial;
  sunbeamMaterial: THREE.ShaderMaterial;
  clouds: { mesh: THREE.Group; baseX: number; speed: number; bobPhase: number }[];
  chimneyPuffs: { mesh: THREE.Mesh; offset: number }[];
  treeCanopyPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[];
  updatePopInAndSway: (time: number, popInWave: number, extraPopBoost: number) => void;
  dispose: () => void;
}

interface PopInstance {
  x: number;
  y: number;
  z: number;
  baseScale: number;
  rotY: number;
  waveDelay: number;
  swayPhase: number;
}

const _dummy = new THREE.Object3D();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Builds a real 5-petal daisy blossom geometry (stem + 5 sculpted petals) */
function createDaisyPetalGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const petal = new THREE.SphereGeometry(0.088, 8, 6);
    petal.scale(1.38, 0.36, 0.72);
    petal.rotateY(-a);
    petal.translate(Math.cos(a) * 0.11, 0.24, Math.sin(a) * 0.11);
    parts.push(petal);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Builds a real 3-blade curved grass/clover tuft geometry (never a plain cone!) */
function createCurvedGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: [number, number, number][] = [
    [0, 0.36, 0.16],
    [2.1, 0.3, 0.22],
    [4.2, 0.28, -0.2],
  ];
  for (const [rotY, h, bend] of specs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(bend * 0.45, h * 0.55, 0),
      new THREE.Vector3(bend, h, 0),
    ]);
    const blade = new THREE.TubeGeometry(curve, 5, 0.042, 5, false);
    // Taper tip gently
    const pos = blade.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clamp(y / h, 0, 1);
      const shrink = 1 - t * 0.72;
      pos.setZ(i, pos.getZ(i) * shrink);
    }
    blade.computeVertexNormals();
    blade.rotateY(rotY);
    parts.push(blade);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Builds the animated pastel turquoise lagoon with sunlit caustic ribbons & shoreline foam */
function createLagoonWater(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.PlaneGeometry(210, 210, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#7ce6e2') },
      uDeepColor: { value: new THREE.Color('#42b2d0') },
      uFoamColor: { value: new THREE.Color('#fffaf0') },
      uHorizonColor: { value: new THREE.Color('#ffeed8') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p * vec2(0.92, 1.04));

        float w1 = sin(p.x * 0.48 + uTime * 1.15) * cos(p.y * 0.44 - uTime * 0.85);
        float w2 = sin((p.x + p.y) * 0.35 - uTime * 1.4) * 0.5 + 0.5;
        float ring = sin(dist * 1.4 - uTime * 1.9) * 0.5 + 0.5;

        float depthBlend = smoothstep(9.6, 29.0, dist);
        vec3 col = mix(uShallowColor, uDeepColor, depthBlend);

        // Sparkling Pixar stylized caustic web near shore
        float caustic = smoothstep(0.72, 0.94, (w1 * 0.5 + 0.5) * 0.6 + w2 * 0.4);
        col = mix(col, vec3(0.94, 0.99, 1.0), caustic * 0.32 * (1.0 - depthBlend * 0.65));

        // Double soft foam ring lapping around the sandy beach
        float shoreBand = smoothstep(13.4, 10.6, dist) * smoothstep(8.2, 10.4, dist);
        float foamEdge = smoothstep(0.32, 0.82, ring) * shoreBand;
        col = mix(col, uFoamColor, foamEdge * 0.78);

        float fogFade = smoothstep(28.0, 82.0, dist);
        col = mix(col, uHorizonColor, fogFade);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = WATER_LEVEL;
  return { mesh, material };
}

/** Builds an animated cascading waterfall shader for the east cliff brook */
function createWaterfallShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = vUv.y * 6.0 + uTime * 3.4;
        float streakA = sin(vUv.x * 18.0 + sin(flow) * 1.2) * 0.5 + 0.5;
        float streakB = sin(flow * 2.2 + vUv.x * 9.0) * 0.5 + 0.5;
        vec3 water = mix(vec3(0.45, 0.86, 0.92), vec3(0.78, 0.97, 0.98), streakA * 0.55);
        float foam = smoothstep(0.68, 0.92, streakB) * 0.65 + smoothstep(0.18, 0.0, vUv.y) * 0.8 + smoothstep(0.84, 1.0, vUv.y) * 0.65;
        vec3 col = mix(water, vec3(1.0, 0.99, 0.96), clamp(foam, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.9);
      }
    `,
  });
}

/** Builds subtle warm volumetric-style Pixar sunbeam light shafts slanting across the diorama */
function createSunbeams(geometries: THREE.BufferGeometry[]): {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
} {
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWarmth: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uWarmth;
      varying vec2 vUv;
      void main() {
        float radial = sin(vUv.x * 3.14159265);
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.82 + 0.18 * sin(uTime * 0.8 + vUv.x * 6.0);
        vec3 col = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.82, 0.54), uWarmth);
        float alpha = radial * radial * vertical * shimmer * (0.065 + uWarmth * 0.04);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const beamSpecs: [number, number, number, number, number][] = [
    [2.4, 9.2, -2.8, 3.2, 13.5],
    [-2.8, 8.6, 0.4, 2.8, 12.2],
    [4.4, 7.6, 3.2, 2.6, 11.4],
  ];
  for (const [bx, by, bz, r, h] of beamSpecs) {
    const geo = new THREE.CylinderGeometry(r * 0.35, r, h, 14, 1, true);
    geometries.push(geo);
    const cone = new THREE.Mesh(geo, material);
    cone.position.set(bx, by, bz);
    cone.rotation.set(0.18, 0, -0.34);
    cone.renderOrder = 5;
    group.add(cone);
  }

  return { group, material };
}

/**
 * PIXAR HERO COTTAGE (Tier 2):
 * Stone masonry base, Tudor timber framing, 3D scalloped terracotta roof shingle rows,
 * recessed mullioned round window + flowerbox, arched plank door + porch awning,
 * warm glowing brass porch lantern, masonry chimney + firewood stack!
 */
function buildStorybookCottage(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): { group: THREE.Group; chimneyPuffs: { mesh: THREE.Mesh; offset: number }[] } {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.cottage.x, LANDMARKS.cottage.y, LANDMARKS.cottage.z);
  group.rotation.y = 0.24;

  const creamWallMat = mats.createVinyl('#fae8cc', { roughness: 0.54, clearcoat: 0.14 });
  const timberMat = mats.createVinyl('#7b4528', { roughness: 0.56, clearcoat: 0.18, map: mats.woodAlbedo, bumpMap: mats.woodBump, bumpScale: 0.02 });
  const roofBaseMat = mats.createVinyl('#b8402e', { roughness: 0.46, clearcoat: 0.24 });
  const shingleA = mats.createVinyl('#d14d36', { roughness: 0.38, clearcoat: 0.32 });
  const shingleB = mats.createVinyl('#e06443', { roughness: 0.38, clearcoat: 0.32 });
  const roofTrimMat = mats.createVinyl('#f0b254', { roughness: 0.4, clearcoat: 0.32 });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: mats.stoneAlbedo,
    bumpMap: mats.stoneBump,
    bumpScale: 0.035,
    roughness: 0.72,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.025,
    color: new THREE.Color('#b87448'),
    roughness: 0.52,
  });
  localMats.push(stoneMat, doorMat);

  const brassMat = mats.createVinyl('#f5c654', { roughness: 0.2, metalness: 0.82, clearcoat: 0.7 });
  const ironMat = mats.createVinyl('#3d3234', { roughness: 0.4, metalness: 0.65 });
  const windowGlowMat = mats.createGlossy('#ffea9e', '#ffcf5c', 0.62);
  const shutterMat = mats.createVinyl('#5fb5ae', { roughness: 0.46, clearcoat: 0.26 });
  const leafMat = mats.createVinyl('#74cf5e', { roughness: 0.45 });
  const bloomPink = mats.createVinyl('#ff8ea4', { roughness: 0.38, clearcoat: 0.3 });
  const bloomGold = mats.createVinyl('#ffd766', { roughness: 0.38, clearcoat: 0.3 });

  // 1. Cobble masonry foundation plinth
  const plinthGeo = new RoundedBoxGeometry(3.48, 0.48, 3.06, 4, 0.14);
  geometries.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.y = 0.24;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Rounded cream stucco walls
  const bodyGeo = new RoundedBoxGeometry(3.06, 2.02, 2.66, 5, 0.28);
  geometries.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, creamWallMat);
  body.position.y = 1.32;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Exposed Tudor timber corner posts & horizontal belt beam
  const cornerPostGeo = new RoundedBoxGeometry(0.22, 2.02, 0.22, 3, 0.05);
  const beltGeo = new RoundedBoxGeometry(3.18, 0.16, 2.78, 3, 0.04);
  geometries.push(cornerPostGeo, beltGeo);
  for (const cx of [-1.46, 1.46]) {
    for (const cz of [-1.26, 1.26]) {
      const post = new THREE.Mesh(cornerPostGeo, timberMat);
      post.position.set(cx, 1.32, cz);
      post.castShadow = true;
      group.add(post);
    }
  }
  const belt = new THREE.Mesh(beltGeo, timberMat);
  belt.position.y = 2.24;
  group.add(belt);

  // 4. Sculpted curved storybook roof shell + overlapping 3D scalloped terracotta shingle rows!
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.06, 0);
  roofShape.quadraticCurveTo(-1.15, 1.42, 0, 1.75);
  roofShape.quadraticCurveTo(1.15, 1.42, 2.06, 0);
  roofShape.lineTo(1.74, -0.18);
  roofShape.lineTo(-1.74, -0.18);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 2.98,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.15,
    bevelThickness: 0.15,
  });
  roofGeo.center();
  geometries.push(roofGeo);
  const roof = new THREE.Mesh(roofGeo, roofBaseMat);
  roof.position.set(0, 2.86, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Real 3D scalloped terracotta roof tiles proudly stepped outside the roof extrusion!
  const tileGeo = new RoundedBoxGeometry(0.48, 0.15, 0.56, 3, 0.06);
  geometries.push(tileGeo);
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      const u = (row + 0.38) / 4.15;
      // Evaluate exact quadratic roof slope point + push +0.23 outward along roof normal so every tile pops!
      const bx = (1 - u) * (1 - u) * 2.06 + 2 * (1 - u) * u * 1.15;
      const by = 2 * (1 - u) * u * 1.42 + u * u * 1.75;
      const slopeAng = side * (0.78 - u * 0.28);
      const rx = side * (bx + 0.17);
      const ry = 2.08 + by + 0.14;
      for (let col = 0; col < 5; col++) {
        const rz = -1.24 + col * 0.62 + (row % 2) * 0.11;
        if (Math.abs(rz) > 1.48) continue;
        const tile = new THREE.Mesh(tileGeo, (row + col) % 2 === 0 ? shingleA : shingleB);
        tile.position.set(rx, ry, rz);
        tile.rotation.z = -slopeAng;
        tile.castShadow = true;
        group.add(tile);
      }
    }
  }

  // Ornamental cream ridge beam & golden roof finials
  const ridgeGeo = new THREE.CapsuleGeometry(0.18, 3.05, 8, 14);
  ridgeGeo.rotateX(Math.PI / 2);
  const finialGeo = new THREE.SphereGeometry(0.16, 12, 10);
  geometries.push(ridgeGeo, finialGeo);
  const ridge = new THREE.Mesh(ridgeGeo, roofTrimMat);
  ridge.position.set(0, 3.82, 0);
  ridge.castShadow = true;
  group.add(ridge);
  for (const fz of [-1.62, 1.62]) {
    const fin = new THREE.Mesh(finialGeo, brassMat);
    fin.position.set(0, 3.85, fz);
    group.add(fin);
  }

  // 5. Stepped stone masonry chimney + terracotta pot + rising smoke puffs
  const chimGeo = new RoundedBoxGeometry(0.74, 1.62, 0.74, 4, 0.14);
  const chimPotGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.34, 14);
  const chimRimGeo = new RoundedBoxGeometry(0.92, 0.22, 0.92, 3, 0.08);
  geometries.push(chimGeo, chimPotGeo, chimRimGeo);

  const chimney = new THREE.Mesh(chimGeo, stoneMat);
  chimney.position.set(-1.08, 3.45, -0.52);
  chimney.rotation.z = 0.07;
  chimney.castShadow = true;
  group.add(chimney);

  const chimRim = new THREE.Mesh(chimRimGeo, roofTrimMat);
  chimRim.position.set(-1.14, 4.28, -0.52);
  chimRim.rotation.z = 0.07;
  group.add(chimRim);

  const chimPot = new THREE.Mesh(chimPotGeo, shingleA);
  chimPot.position.set(-1.16, 4.5, -0.52);
  chimPot.rotation.z = 0.07;
  group.add(chimPot);

  // 6. Arched plank wooden door with iron hinges, awning canopy & glowing porch lantern!
  const frameGeo = new RoundedBoxGeometry(1.04, 1.4, 0.26, 4, 0.14);
  const doorGeo = new RoundedBoxGeometry(0.82, 1.24, 0.24, 4, 0.1);
  const strapGeo = new RoundedBoxGeometry(0.42, 0.06, 0.05, 2, 0.01);
  const knobGeo = new THREE.SphereGeometry(0.08, 12, 10);
  const awningGeo = new RoundedBoxGeometry(1.38, 0.14, 0.78, 3, 0.05);
  const lanternBodyGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.22, 8);
  const lanternCapGeo = new THREE.ConeGeometry(0.15, 0.12, 8);
  geometries.push(frameGeo, doorGeo, strapGeo, knobGeo, awningGeo, lanternBodyGeo, lanternCapGeo);

  const doorFrame = new THREE.Mesh(frameGeo, timberMat);
  doorFrame.position.set(0.48, 1.0, 1.31);
  group.add(doorFrame);

  const door = new THREE.Mesh(doorGeo, doorMat);
  door.position.set(0.48, 0.96, 1.36);
  group.add(door);

  for (const sy of [0.72, 1.2]) {
    const strap = new THREE.Mesh(strapGeo, ironMat);
    strap.position.set(0.28, sy, 1.49);
    group.add(strap);
  }

  const knob = new THREE.Mesh(knobGeo, brassMat);
  knob.position.set(0.74, 0.92, 1.52);
  group.add(knob);

  const awning = new THREE.Mesh(awningGeo, shingleA);
  awning.position.set(0.48, 1.88, 1.62);
  awning.rotation.x = 0.34;
  awning.castShadow = true;
  group.add(awning);

  // Glowing hanging porch lantern!
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(1.14, 1.58, 1.56);
  group.add(lanternGroup);
  const lanternGlow = new THREE.Mesh(lanternBodyGeo, windowGlowMat);
  lanternGroup.add(lanternGlow);
  const lanternCap = new THREE.Mesh(lanternCapGeo, brassMat);
  lanternCap.position.y = 0.16;
  lanternGroup.add(lanternCap);

  // 7. Recessed round glowing window with wooden cross-mullions, shutters & brimming flowerbox!
  const winFrameGeo = new THREE.TorusGeometry(0.44, 0.09, 12, 24);
  const winPaneGeo = new THREE.CircleGeometry(0.4, 22);
  const mullionGeo = new RoundedBoxGeometry(0.76, 0.065, 0.06, 2, 0.02);
  const shutterGeo = new RoundedBoxGeometry(0.3, 0.78, 0.11, 3, 0.04);
  const boxGeo = new RoundedBoxGeometry(0.95, 0.24, 0.32, 3, 0.06);
  const miniFlowerGeo = new THREE.SphereGeometry(0.085, 10, 8);
  geometries.push(winFrameGeo, winPaneGeo, mullionGeo, shutterGeo, boxGeo, miniFlowerGeo);

  const winFrame = new THREE.Mesh(winFrameGeo, timberMat);
  winFrame.position.set(-0.76, 1.4, 1.35);
  group.add(winFrame);

  const winPane = new THREE.Mesh(winPaneGeo, windowGlowMat);
  winPane.position.set(-0.76, 1.4, 1.34);
  group.add(winPane);

  const mulH = new THREE.Mesh(mullionGeo, timberMat);
  mulH.position.set(-0.76, 1.4, 1.38);
  group.add(mulH);
  const mulV = new THREE.Mesh(mullionGeo, timberMat);
  mulV.rotation.z = Math.PI / 2;
  mulV.position.set(-0.76, 1.4, 1.38);
  group.add(mulV);

  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(shutterGeo, shutterMat);
    sh.position.set(-0.76 + side * 0.56, 1.4, 1.38);
    sh.rotation.y = -side * 0.16;
    sh.castShadow = true;
    group.add(sh);
  }

  // Overflowing flower planter box below the window
  const flowerBox = new THREE.Mesh(boxGeo, timberMat);
  flowerBox.position.set(-0.76, 0.86, 1.46);
  flowerBox.castShadow = true;
  group.add(flowerBox);

  for (let i = 0; i < 6; i++) {
    const fx = -1.08 + i * 0.13;
    const fLeaf = new THREE.Mesh(miniFlowerGeo, leafMat);
    fLeaf.position.set(fx, 1.0, 1.48);
    group.add(fLeaf);
    if (i % 2 === 0) {
      const fBloom = new THREE.Mesh(miniFlowerGeo, i === 2 ? bloomGold : bloomPink);
      fBloom.scale.setScalar(0.85);
      fBloom.position.set(fx, 1.08, 1.52);
      group.add(fBloom);
    }
  }

  // Front cobblestone steps + stacked firewood logs beside the cottage
  const stepGeo = new RoundedBoxGeometry(1.24, 0.24, 0.68, 4, 0.1);
  const logGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.62, 10);
  logGeo.rotateX(Math.PI / 2);
  geometries.push(stepGeo, logGeo);
  const step = new THREE.Mesh(stepGeo, stoneMat);
  step.position.set(0.48, 0.12, 1.72);
  step.receiveShadow = true;
  group.add(step);

  const logOffsets: [number, number][] = [
    [1.76, 0.14],
    [1.98, 0.14],
    [1.87, 0.34],
  ];
  for (const [lx, ly] of logOffsets) {
    const l = new THREE.Mesh(logGeo, timberMat);
    l.position.set(lx, ly, 0.45);
    l.castShadow = true;
    group.add(l);
  }

  // Rising satin-vinyl smoke puffs
  const puffMat = mats.createVinyl('#fff9f0', { roughness: 0.72, clearcoat: 0.1 });
  const puffGeo = new THREE.SphereGeometry(0.25, 14, 12);
  geometries.push(puffGeo);
  const chimneyPuffs: { mesh: THREE.Mesh; offset: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(puffGeo, puffMat);
    puff.position.set(-1.16, 4.7, -0.52);
    group.add(puff);
    chimneyPuffs.push({ mesh: puff, offset: i * 0.25 });
  }

  return { group, chimneyPuffs };
}

/**
 * PIXAR STORYBOOK WINDMILL (Tier 3):
 * Stone-masonry skirt, timber cross-braced stucco tower, arched oak door,
 * scalloped clay dome, 4 wooden lattice-framed canvas sails, and brass weathervane!
 */
function buildStorybookWindmill(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): { group: THREE.Group; blades: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.windmill.x, LANDMARKS.windmill.y, LANDMARKS.windmill.z);
  group.rotation.y = 0.44;

  const towerMat = mats.createVinyl('#fcecd6', { roughness: 0.56, clearcoat: 0.14 });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: mats.stoneAlbedo,
    bumpMap: mats.stoneBump,
    bumpScale: 0.03,
    roughness: 0.74,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.02,
    color: new THREE.Color('#b67848'),
    roughness: 0.54,
  });
  localMats.push(stoneMat, woodMat);

  const capMat = mats.createVinyl('#e06952', { roughness: 0.42, clearcoat: 0.32 });
  const sailMat = mats.createVinyl('#fff7e6', { roughness: 0.62, clearcoat: 0.12 });
  const brassMat = mats.createVinyl('#f5c654', { roughness: 0.2, metalness: 0.8, clearcoat: 0.65 });
  const windowGlow = mats.createGlossy('#ffea9e', '#ffcf5c', 0.55);

  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.08, 0),
    new THREE.Vector2(1.02, 0.62),
    new THREE.Vector2(0.75, 2.82),
    new THREE.Vector2(0.7, 2.98),
    new THREE.Vector2(0.01, 2.98),
  ];
  const towerGeo = new THREE.LatheGeometry(pts, 24);
  const skirtGeo = new THREE.CylinderGeometry(1.01, 1.12, 0.62, 24);
  const ringGeo = new THREE.TorusGeometry(0.92, 0.065, 10, 24);
  ringGeo.rotateX(Math.PI / 2);
  const domeGeo = new THREE.SphereGeometry(0.88, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const doorGeo = new RoundedBoxGeometry(0.56, 0.88, 0.22, 3, 0.1);
  const winGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 16);
  winGeo.rotateX(Math.PI / 2);
  const finialGeo = new THREE.SphereGeometry(0.18, 14, 12);

  geometries.push(towerGeo, skirtGeo, ringGeo, domeGeo, doorGeo, winGeo, finialGeo);

  const tower = new THREE.Mesh(towerGeo, towerMat);
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  const skirt = new THREE.Mesh(skirtGeo, stoneMat);
  skirt.position.y = 0.31;
  skirt.receiveShadow = true;
  group.add(skirt);

  // Decorative wooden belt bands
  const belt1 = new THREE.Mesh(ringGeo, woodMat);
  belt1.position.y = 0.66;
  group.add(belt1);
  const belt2 = new THREE.Mesh(ringGeo, woodMat);
  belt2.scale.setScalar(0.84);
  belt2.position.y = 1.95;
  group.add(belt2);

  // Arched doorway + glowing upper window
  const door = new THREE.Mesh(doorGeo, woodMat);
  door.position.set(0, 0.48, 1.0);
  group.add(door);

  const win = new THREE.Mesh(winGeo, windowGlow);
  win.position.set(0, 1.55, 0.88);
  group.add(win);

  const dome = new THREE.Mesh(domeGeo, capMat);
  dome.position.y = 2.82;
  dome.castShadow = true;
  group.add(dome);

  const finial = new THREE.Mesh(finialGeo, brassMat);
  finial.position.y = 3.74;
  group.add(finial);

  // Rotating 4-sail hub with real lattice cross-bars!
  const blades = new THREE.Group();
  blades.position.set(0, 2.62, 0.88);
  group.add(blades);

  const hubGeo = new THREE.SphereGeometry(0.26, 16, 14);
  const sparGeo = new RoundedBoxGeometry(0.12, 1.96, 0.1, 3, 0.03);
  const crossGeo = new RoundedBoxGeometry(0.58, 0.06, 0.06, 2, 0.02);
  const sailGeo = new RoundedBoxGeometry(0.54, 1.38, 0.045, 3, 0.02);
  geometries.push(hubGeo, sparGeo, crossGeo, sailGeo);

  const hub = new THREE.Mesh(hubGeo, brassMat);
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;

    const spar = new THREE.Mesh(sparGeo, woodMat);
    spar.position.y = 1.0;
    spar.castShadow = true;
    arm.add(spar);

    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0.3, 1.24, 0.04);
    sail.rotation.y = 0.18;
    sail.castShadow = true;
    arm.add(sail);

    // 4 wooden lattice rungs across each canvas sail!
    for (let r = 0; r < 4; r++) {
      const rung = new THREE.Mesh(crossGeo, woodMat);
      rung.position.set(0.3, 0.72 + r * 0.34, 0.07);
      rung.rotation.y = 0.18;
      arm.add(rung);
    }

    blades.add(arm);
  }

  return { group, blades };
}

/**
 * PIXAR HERO GIANT BERRY TREE (Tier 3):
 * Bark-textured trunk, 5 gnarled curved surface roots, cozy tree-hollow door,
 * curving sculptural branches, 19 overlapping multi-tone satin-vinyl leaf puffs,
 * hanging warm fairy lanterns, and sculpted clusters of glossy Oran & Pecha berries!
 */
function buildHeroGiantBerryTree(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): { group: THREE.Group; canopyPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] } {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.berryTree.x, LANDMARKS.berryTree.y, LANDMARKS.berryTree.z);

  const trunkMat = new THREE.MeshStandardMaterial({
    map: mats.barkAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.035,
    roughness: 0.68,
  });
  localMats.push(trunkMat);

  const hollowDoorMat = mats.createVinyl('#c9864e', { roughness: 0.48, clearcoat: 0.22 });
  const brassMat = mats.createVinyl('#f5c654', { roughness: 0.2, metalness: 0.8, clearcoat: 0.65 });
  const leafDeep = mats.createVinyl('#2e8a42', { roughness: 0.46, clearcoat: 0.2 });
  const leafMid = mats.createVinyl('#4db048', { roughness: 0.4, clearcoat: 0.26 });
  const leafSun = mats.createVinyl('#7dcf54', { roughness: 0.36, clearcoat: 0.3 });
  const leafHighlight = mats.createVinyl('#a8e268', { roughness: 0.34, clearcoat: 0.32 });
  const pinkBerry = mats.createGlossy('#ff7894', '#ff4d74', 0.22);
  const blueBerry = mats.createGlossy('#52b8ff', '#2e98f2', 0.22);
  const lanternGlow = mats.createGlossy('#ffeb9c', '#ffd15c', 0.65);

  // Flared gnarled tree trunk via LatheGeometry (tall enough for open headroom under canopy!)
  const trunkPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.08, 0),
    new THREE.Vector2(0.78, 0.58),
    new THREE.Vector2(0.58, 1.95),
    new THREE.Vector2(0.72, 3.25),
    new THREE.Vector2(0.52, 3.85),
    new THREE.Vector2(0.01, 3.85),
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkPts, 24);
  geometries.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 5 gnarled spreading surface roots hugging the Tier 3 orchard ground!
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + 0.35;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.45, 0.72, Math.sin(a) * 0.45),
      new THREE.Vector3(Math.cos(a) * 1.05, 0.32, Math.sin(a) * 1.05),
      new THREE.Vector3(Math.cos(a) * 1.62, 0.06, Math.sin(a) * 1.62),
    ]);
    const rGeo = new THREE.TubeGeometry(rootCurve, 10, 0.18, 8, false);
    geometries.push(rGeo);
    const rMesh = new THREE.Mesh(rGeo, trunkMat);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    group.add(rMesh);
  }

  // Adorable miniature wooden tree-hollow nook door at trunk base!
  const nookFrameGeo = new THREE.TorusGeometry(0.32, 0.06, 10, 20, Math.PI);
  const nookDoorGeo = new RoundedBoxGeometry(0.56, 0.62, 0.18, 3, 0.1);
  const nookKnobGeo = new THREE.SphereGeometry(0.045, 8, 8);
  geometries.push(nookFrameGeo, nookDoorGeo, nookKnobGeo);

  const nookDoor = new THREE.Mesh(nookDoorGeo, hollowDoorMat);
  nookDoor.position.set(0, 0.36, 0.72);
  group.add(nookDoor);
  const nookFrame = new THREE.Mesh(nookFrameGeo, trunkMat);
  nookFrame.position.set(0, 0.48, 0.8);
  group.add(nookFrame);
  const nookKnob = new THREE.Mesh(nookKnobGeo, brassMat);
  nookKnob.position.set(0.16, 0.38, 0.83);
  group.add(nookKnob);

  // Hero overhanging branch holding the Giant Golden Berry + 2 balancing high side branches
  const heroBranchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 2.68, 0.18),
    new THREE.Vector3(-0.2, 3.12, 0.72),
    new THREE.Vector3(-0.35, 3.28, 1.12),
  ]);
  const branchL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 2.75, 0),
    new THREE.Vector3(-1.15, 3.35, 0.15),
    new THREE.Vector3(-1.68, 3.72, 0.2),
  ]);
  const branchR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 2.8, 0),
    new THREE.Vector3(1.15, 3.42, 0.12),
    new THREE.Vector3(1.66, 3.78, 0.18),
  ]);
  for (const curve of [heroBranchCurve, branchL, branchR]) {
    const bGeo = new THREE.TubeGeometry(curve, 12, 0.21, 10, false);
    geometries.push(bGeo);
    const bMesh = new THREE.Mesh(bGeo, trunkMat);
    bMesh.castShadow = true;
    group.add(bMesh);
  }

  // 16 rich overlapping multi-tone Pixar foliage clouds lifted cleanly above the hero berry arch!
  const puffSpecs: [number, number, number, number, THREE.Material][] = [
    [0, 4.68, -0.15, 1.48, leafMid],
    [-1.48, 4.18, 0.18, 1.14, leafDeep],
    [1.5, 4.22, 0.16, 1.16, leafMid],
    [0.12, 4.55, 0.72, 0.88, leafSun],
    [-0.18, 4.18, -1.25, 1.15, leafDeep],
    [-1.12, 4.92, -0.52, 1.02, leafMid],
    [1.14, 4.96, -0.44, 1.04, leafMid],
    [-0.86, 5.28, 0.34, 0.92, leafSun],
    [0.88, 5.34, 0.36, 0.94, leafSun],
    [0.04, 5.72, 0.08, 0.98, leafHighlight],
    [-0.62, 4.58, 0.65, 0.72, leafSun],
    [0.66, 4.62, 0.62, 0.72, leafSun],
    [-1.68, 4.72, -0.14, 0.84, leafMid],
    [1.68, 4.76, -0.12, 0.84, leafSun],
    [0.0, 5.22, -0.94, 0.88, leafMid],
    [-0.42, 5.9, -0.14, 0.66, leafHighlight],
    [0.48, 5.86, 0.18, 0.64, leafHighlight],
  ];

  const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
  geometries.push(sphereGeo);
  const canopyPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] = [];

  puffSpecs.forEach(([x, y, z, r, mat], idx) => {
    const puff = new THREE.Mesh(sphereGeo, mat);
    puff.scale.set(r * 1.1, r * 0.86, r * 1.04);
    puff.position.set(x, y, z);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
    canopyPuffs.push({ mesh: puff, basePos: new THREE.Vector3(x, y, z), phase: idx * 0.75 });
  });

  // Glowing hanging fairy lanterns beneath the side branches + glossy berry clusters
  const cordGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6);
  const lampGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const miniGeo = new THREE.SphereGeometry(0.17, 12, 10);
  geometries.push(cordGeo, lampGeo, miniGeo);

  for (const [lx, ly, lz] of [
    [-1.46, 3.25, 0.34],
    [1.42, 3.3, 0.32],
  ]) {
    const cord = new THREE.Mesh(cordGeo, brassMat);
    cord.position.set(lx, ly + 0.24, lz);
    group.add(cord);
    const lamp = new THREE.Mesh(lampGeo, lanternGlow);
    lamp.scale.set(0.95, 1.2, 0.95);
    lamp.position.set(lx, ly, lz);
    group.add(lamp);
  }

  const miniPositions: [number, number, number, boolean][] = [
    [-1.62, 3.92, 0.82, false],
    [1.48, 3.98, 0.86, true],
    [0.92, 4.55, 1.12, false],
    [-1.08, 4.72, 0.92, true],
    [0.24, 5.38, 0.94, false],
    [-0.78, 5.42, 0.82, true],
  ];
  for (const [x, y, z, isBlue] of miniPositions) {
    const b = new THREE.Mesh(miniGeo, isBlue ? blueBerry : pinkBerry);
    b.position.set(x, y, z);
    group.add(b);
  }

  return { group, canopyPuffs };
}

/**
 * PIXAR HAND-CRAFTED BERRY CART (Tier 1):
 * Real 6-spoked wheels with rims & brass hubs, planked slatted side rails,
 * red-and-cream gingham picnic cloth draped over the side, and sculpted berries with leaves!
 */
function buildCraftedBerryCart(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.berryCart.x, LANDMARKS.berryCart.y, LANDMARKS.berryCart.z);
  group.rotation.y = -0.45;

  const woodMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.022,
    roughness: 0.56,
  });
  const ginghamMat = new THREE.MeshStandardMaterial({
    map: mats.ginghamAlbedo,
    roughness: 0.68,
    metalness: 0.0,
  });
  localMats.push(woodMat, ginghamMat);

  const trimMat = mats.createVinyl('#f5bd64', { roughness: 0.4, clearcoat: 0.3 });
  const wheelWood = mats.createVinyl('#8f5430', { roughness: 0.52, clearcoat: 0.2 });
  const ironMat = mats.createVinyl('#453738', { roughness: 0.36, metalness: 0.72 });
  const brassMat = mats.createVinyl('#f5c654', { roughness: 0.2, metalness: 0.82, clearcoat: 0.68 });
  const blueBerry = mats.createGlossy('#62beff', '#3ca0f0', 0.16);
  const pinkBerry = mats.createGlossy('#ff8ab0', '#f56292', 0.16);
  const mintBerry = mats.createGlossy('#78e3a4', '#4ec984', 0.16);
  const leafMat = mats.createVinyl('#69cf5a', { roughness: 0.4 });

  // Planked bed floor
  const bedGeo = new RoundedBoxGeometry(2.04, 0.24, 1.48, 4, 0.08);
  const slatLongGeo = new RoundedBoxGeometry(2.04, 0.22, 0.12, 3, 0.04);
  const slatShortGeo = new RoundedBoxGeometry(0.12, 0.22, 1.38, 3, 0.04);
  const cornerPostGeo = new RoundedBoxGeometry(0.16, 0.68, 0.16, 3, 0.04);
  const clothGeo = new RoundedBoxGeometry(1.18, 0.08, 0.52, 3, 0.03);
  geometries.push(bedGeo, slatLongGeo, slatShortGeo, cornerPostGeo, clothGeo);

  const bed = new THREE.Mesh(bedGeo, woodMat);
  bed.position.y = 0.58;
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  // Slatted double-rail wooden sides + 4 corner posts
  for (const side of [-1, 1]) {
    for (const ry of [0.78, 1.06]) {
      const sl = new THREE.Mesh(slatLongGeo, woodMat);
      sl.position.set(0, ry, side * 0.68);
      sl.castShadow = true;
      group.add(sl);

      const ss = new THREE.Mesh(slatShortGeo, trimMat);
      ss.position.set(side * 0.96, ry, 0);
      ss.castShadow = true;
      group.add(ss);
    }
    for (const cx of [-0.94, 0.94]) {
      const cp = new THREE.Mesh(cornerPostGeo, ironMat);
      cp.position.set(cx, 0.92, side * 0.68);
      group.add(cp);
    }
  }

  // Draped gingham picnic cloth hanging playfully over the front rail!
  const clothTop = new THREE.Mesh(clothGeo, ginghamMat);
  clothTop.position.set(0.1, 1.18, 0.62);
  clothTop.rotation.x = 0.22;
  group.add(clothTop);
  const clothDrop = new THREE.Mesh(clothGeo, ginghamMat);
  clothDrop.scale.set(0.95, 1, 0.88);
  clothDrop.position.set(0.1, 0.96, 0.78);
  clothDrop.rotation.x = 1.48;
  group.add(clothDrop);

  // 4 Real 6-spoked toy-box wooden wheels with brass hubcaps!
  const rimGeo = new THREE.TorusGeometry(0.36, 0.075, 10, 22);
  const spokeGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.68, 8);
  const hubGeo = new THREE.SphereGeometry(0.12, 12, 10);
  geometries.push(rimGeo, spokeGeo, hubGeo);

  const wheelOffsets: [number, number][] = [
    [-0.68, 0.79],
    [0.68, 0.79],
    [-0.68, -0.79],
    [0.68, -0.79],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.4, wz);
    group.add(wg);

    const rim = new THREE.Mesh(rimGeo, wheelWood);
    rim.castShadow = true;
    wg.add(rim);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, trimMat);
      spoke.rotation.z = (s * Math.PI) / 3;
      wg.add(spoke);
    }

    const hub = new THREE.Mesh(hubGeo, brassMat);
    hub.position.z = Math.sign(wz) * 0.06;
    wg.add(hub);
  }

  // Pull shafts + cross handle bar
  const handleGeo = new THREE.CapsuleGeometry(0.058, 0.92, 6, 8);
  handleGeo.rotateZ(Math.PI / 2);
  const crossHandleGeo = new THREE.CapsuleGeometry(0.055, 0.78, 6, 8);
  crossHandleGeo.rotateX(Math.PI / 2);
  geometries.push(handleGeo, crossHandleGeo);
  for (const hz of [-0.36, 0.36]) {
    const handle = new THREE.Mesh(handleGeo, trimMat);
    handle.position.set(-1.44, 0.68, hz);
    handle.rotation.z = -0.16;
    group.add(handle);
  }
  const crossHandle = new THREE.Mesh(crossHandleGeo, wheelWood);
  crossHandle.position.set(-1.86, 0.62, 0);
  group.add(crossHandle);

  // Brimming mound of sculpted berries with green leafy tufts inside cart
  const berryGeo = new THREE.SphereGeometry(0.24, 14, 12);
  const leafCrownGeo = new THREE.ConeGeometry(0.11, 0.08, 5);
  geometries.push(berryGeo, leafCrownGeo);
  const starterBerries: [number, number, number, THREE.Material][] = [
    [-0.5, 0.92, 0.24, blueBerry],
    [0.54, 0.94, -0.2, pinkBerry],
    [-0.24, 0.9, -0.28, mintBerry],
    [0.38, 0.92, 0.3, blueBerry],
    [-0.56, 0.9, -0.12, pinkBerry],
    [0.05, 0.88, -0.34, blueBerry],
    [-0.14, 0.94, 0.32, mintBerry],
  ];
  for (const [bx, by, bz, mat] of starterBerries) {
    const b = new THREE.Mesh(berryGeo, mat);
    b.position.set(bx, by, bz);
    group.add(b);
    const lc = new THREE.Mesh(leafCrownGeo, leafMat);
    lc.position.set(bx, by + 0.23, bz);
    group.add(lc);
  }

  return group;
}

/** Builds a cozy Japanese/Pokopia stone garden lantern with warm glowing core */
function buildStoneLantern(mats: MaterialLibrary, geometries: THREE.BufferGeometry[], localMats: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: mats.stoneAlbedo,
    bumpMap: mats.stoneBump,
    bumpScale: 0.025,
    roughness: 0.72,
  });
  localMats.push(stoneMat);
  const glowMat = mats.createGlossy('#ffeb9c', '#ffd15c', 0.7);

  const baseGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.2, 6);
  const postGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.52, 8);
  const chamberGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 6);
  const roofGeo = new THREE.ConeGeometry(0.4, 0.28, 6);
  const knobGeo = new THREE.SphereGeometry(0.08, 8, 8);
  geometries.push(baseGeo, postGeo, chamberGeo, roofGeo, knobGeo);

  const base = new THREE.Mesh(baseGeo, stoneMat);
  base.position.y = 0.1;
  g.add(base);
  const post = new THREE.Mesh(postGeo, stoneMat);
  post.position.y = 0.44;
  post.castShadow = true;
  g.add(post);
  const chamber = new THREE.Mesh(chamberGeo, glowMat);
  chamber.position.y = 0.82;
  g.add(chamber);
  const roof = new THREE.Mesh(roofGeo, stoneMat);
  roof.position.y = 1.08;
  roof.castShadow = true;
  g.add(roof);
  const knob = new THREE.Mesh(knobGeo, stoneMat);
  knob.position.y = 1.24;
  g.add(knob);
  return g;
}

/** Builds the cascading waterfall + mossy boulders + arched wooden brook bridge on the east terrace! */
function buildWaterfallAndBrook(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): { group: THREE.Group; waterfallMat: THREE.ShaderMaterial; splashPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] } {
  const group = new THREE.Group();
  const waterfallMat = createWaterfallShader();
  localMats.push(waterfallMat);

  const boulderMat = mats.createVinyl('#b8aa9e', { roughness: 0.68, clearcoat: 0.1, map: mats.stoneAlbedo, bumpMap: mats.stoneBump, bumpScale: 0.03 });
  const foamMat = mats.createVinyl('#fffbf4', { roughness: 0.52, clearcoat: 0.2 });
  const woodMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.02,
    roughness: 0.56,
  });
  localMats.push(woodMat);

  // Upper cascade (Tier 3 -> Tier 2) at x=5.1, z=-3.2
  const fallUpperGeo = new THREE.PlaneGeometry(1.18, 1.72);
  const fallLowerGeo = new THREE.PlaneGeometry(1.26, 1.52);
  const basinGeo = new THREE.CylinderGeometry(1.05, 1.1, 0.1, 18);
  const brookGeo = new THREE.PlaneGeometry(1.18, 4.4);
  brookGeo.rotateX(-Math.PI / 2);
  geometries.push(fallUpperGeo, fallLowerGeo, basinGeo, brookGeo);

  const fallUpper = new THREE.Mesh(fallUpperGeo, waterfallMat);
  fallUpper.position.set(4.85, 3.22, -2.42);
  group.add(fallUpper);

  const poolTier2 = new THREE.Mesh(basinGeo, waterfallMat);
  poolTier2.position.set(4.95, TIER_HEIGHTS.village + 0.03, -1.65);
  group.add(poolTier2);

  const fallLower = new THREE.Mesh(fallLowerGeo, waterfallMat);
  fallLower.position.set(5.45, 1.72, 1.38);
  group.add(fallLower);

  // Sparkling brook flowing across Tier 1 east meadow toward the lagoon
  const brook = new THREE.Mesh(brookGeo, waterfallMat);
  brook.position.set(5.65, TIER_HEIGHTS.lower + 0.03, 3.6);
  group.add(brook);

  // Mossy sculpted rocks flanking the cascades
  const rockGeo = new THREE.DodecahedronGeometry(0.46, 1);
  geometries.push(rockGeo);
  const rockSpecs: [number, number, number, number][] = [
    [4.15, TIER_HEIGHTS.village + 0.25, -2.2, 1.15],
    [5.65, TIER_HEIGHTS.village + 0.22, -2.15, 0.95],
    [4.65, TIER_HEIGHTS.lower + 0.28, 1.55, 1.05],
    [6.25, TIER_HEIGHTS.lower + 0.24, 1.55, 1.1],
    [4.85, TIER_HEIGHTS.lower + 0.18, 2.55, 0.72],
  ];
  for (const [rx, ry, rz, rs] of rockSpecs) {
    const rk = new THREE.Mesh(rockGeo, boulderMat);
    rk.position.set(rx, ry, rz);
    rk.scale.set(rs * 1.15, rs * 0.78, rs);
    rk.castShadow = true;
    rk.receiveShadow = true;
    group.add(rk);
  }

  // Bubbling animated vinyl foam puffs at the base of both cascades!
  const foamGeo = new THREE.SphereGeometry(0.24, 12, 10);
  geometries.push(foamGeo);
  const splashPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] = [];
  const puffCoords: [number, number, number][] = [
    [4.55, TIER_HEIGHTS.village + 0.14, -2.18],
    [4.95, TIER_HEIGHTS.village + 0.16, -2.12],
    [5.25, TIER_HEIGHTS.village + 0.14, -2.2],
    [5.1, TIER_HEIGHTS.lower + 0.15, 1.55],
    [5.5, TIER_HEIGHTS.lower + 0.18, 1.62],
    [5.88, TIER_HEIGHTS.lower + 0.14, 1.54],
  ];
  puffCoords.forEach(([px, py, pz], idx) => {
    const m = new THREE.Mesh(foamGeo, foamMat);
    m.position.set(px, py, pz);
    group.add(m);
    splashPuffs.push({ mesh: m, basePos: new THREE.Vector3(px, py, pz), phase: idx * 1.15 });
  });

  // Charming arched wooden footbridge spanning the Tier 1 brook!
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(5.65, TIER_HEIGHTS.lower + 0.08, 3.25);
  const bridgePlankGeo = new RoundedBoxGeometry(0.32, 0.1, 1.12, 3, 0.03);
  const railArchGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 16, Math.PI * 0.75);
  geometries.push(bridgePlankGeo, railArchGeo);
  for (let i = -3; i <= 3; i++) {
    const u = i / 3;
    const pl = new THREE.Mesh(bridgePlankGeo, woodMat);
    pl.position.set(i * 0.28, (1 - u * u) * 0.28, 0);
    pl.rotation.z = -u * 0.26;
    pl.castShadow = true;
    pl.receiveShadow = true;
    bridgeGroup.add(pl);
  }
  for (const rz of [-0.52, 0.52]) {
    const arch = new THREE.Mesh(railArchGeo, woodMat);
    arch.position.set(0, -0.35, rz);
    arch.rotation.z = Math.PI * 0.125;
    bridgeGroup.add(arch);
  }
  group.add(bridgeGroup);

  return { group, waterfallMat, splashPuffs };
}

/** Builds the slapstick Seesaw Catapult on Tier 1 */
function buildSeesaw(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[]
): { group: THREE.Group; plank: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.seesaw.x, LANDMARKS.seesaw.y, LANDMARKS.seesaw.z);

  const logMat = new THREE.MeshStandardMaterial({
    map: mats.barkAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.025,
    roughness: 0.64,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.02,
    color: new THREE.Color('#f7c676'),
    roughness: 0.48,
  });
  localMats.push(logMat, plankMat);

  const targetRed = mats.createVinyl('#ef6452', { roughness: 0.34, clearcoat: 0.4 });
  const targetCream = mats.createVinyl('#fff8ec', { roughness: 0.38, clearcoat: 0.32 });

  const logGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.96, 18);
  logGeo.rotateX(Math.PI / 2);
  geometries.push(logGeo);
  const log = new THREE.Mesh(logGeo, logMat);
  log.position.y = 0.26;
  log.castShadow = true;
  group.add(log);

  const plank = new THREE.Group();
  plank.position.set(0, 0.48, 0);
  group.add(plank);

  const boardGeo = new RoundedBoxGeometry(2.16, 0.15, 0.66, 4, 0.05);
  const ringOuterGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.024, 20);
  const ringInnerGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.03, 18);
  geometries.push(boardGeo, ringOuterGeo, ringInnerGeo);

  const board = new THREE.Mesh(boardGeo, plankMat);
  board.castShadow = true;
  board.receiveShadow = true;
  plank.add(board);

  const ringOuter = new THREE.Mesh(ringOuterGeo, targetRed);
  ringOuter.position.set(-0.64, 0.082, 0);
  plank.add(ringOuter);

  const ringInner = new THREE.Mesh(ringInnerGeo, targetCream);
  ringInner.position.set(-0.64, 0.088, 0);
  plank.add(ringInner);

  return { group, plank };
}

/** Builds the plump red-spotted bouncy Toadstool with sculpted gills underneath! */
function buildBouncyMushroom(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): { group: THREE.Group; cap: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(LANDMARKS.bouncyMushroom.x, LANDMARKS.bouncyMushroom.y, LANDMARKS.bouncyMushroom.z);

  const stalkMat = mats.createVinyl('#fff2db', { roughness: 0.48, clearcoat: 0.22 });
  const gillMat = mats.createVinyl('#f2d6b3', { roughness: 0.56, clearcoat: 0.12 });
  const capMat = mats.createVinyl('#f05d4e', { roughness: 0.3, clearcoat: 0.48 });
  const spotMat = mats.createVinyl('#fffaf0', { roughness: 0.4, clearcoat: 0.28 });

  const stalkPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.4, 0),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.28, 0.56),
    new THREE.Vector2(0.01, 0.56),
  ];
  const stalkGeo = new THREE.LatheGeometry(stalkPts, 18);
  const domeGeo = new THREE.SphereGeometry(0.8, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const gillGeo = new THREE.CylinderGeometry(0.75, 0.26, 0.14, 20);
  const spotGeo = new THREE.SphereGeometry(0.15, 12, 10);
  geometries.push(stalkGeo, domeGeo, gillGeo, spotGeo);

  const stalk = new THREE.Mesh(stalkGeo, stalkMat);
  stalk.castShadow = true;
  group.add(stalk);

  const cap = new THREE.Group();
  cap.position.y = 0.52;
  group.add(cap);

  const gills = new THREE.Mesh(gillGeo, gillMat);
  gills.position.y = 0.04;
  cap.add(gills);

  const dome = new THREE.Mesh(domeGeo, capMat);
  dome.scale.set(1.06, 0.72, 1.06);
  dome.position.y = 0.02;
  dome.castShadow = true;
  dome.receiveShadow = true;
  cap.add(dome);

  const spotAngles: [number, number, number][] = [
    [0, 0.54, 0],
    [0.5, 0.28, 0.26],
    [-0.48, 0.28, 0.3],
    [0.26, 0.28, -0.5],
    [-0.34, 0.26, -0.44],
  ];
  for (const [sx, sy, sz] of spotAngles) {
    const spot = new THREE.Mesh(spotGeo, spotMat);
    spot.position.set(sx, sy, sz);
    spot.scale.set(1, 0.45, 1);
    cap.add(spot);
  }

  return { group, cap };
}

/** Builds a rich 5-puff chibi orchard tree with bark trunk and tiny glossy fruits */
function buildSculptedOrchardTree(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  localMats: THREE.Material[],
  scale: number,
  leafHex: string,
  accentHex: string
): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: mats.barkAlbedo,
    roughness: 0.68,
  });
  localMats.push(trunkMat);
  const leafMain = mats.createVinyl(leafHex, { roughness: 0.44, clearcoat: 0.26 });
  const leafBright = mats.createVinyl(accentHex, { roughness: 0.4, clearcoat: 0.3 });
  const fruitMat = mats.createGlossy('#ff90a6');

  const trunkGeo = new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 1.15 * scale, 14);
  const crownGeo = new THREE.SphereGeometry(0.76 * scale, 16, 14);
  const subGeo = new THREE.SphereGeometry(0.52 * scale, 14, 12);
  const fruitGeo = new THREE.SphereGeometry(0.11 * scale, 10, 8);
  geometries.push(trunkGeo, crownGeo, subGeo, fruitGeo);

  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.56 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Mesh(crownGeo, leafMain);
  crown.scale.set(1.12, 0.9, 1.08);
  crown.position.y = 1.54 * scale;
  crown.castShadow = true;
  crown.receiveShadow = true;
  g.add(crown);

  const subOffsets: [number, number, number, boolean][] = [
    [-0.52, 1.38, 0.24, false],
    [0.54, 1.42, 0.18, true],
    [0.12, 2.08, 0.08, true],
    [-0.14, 1.48, -0.45, false],
  ];
  for (const [ox, oy, oz, isBright] of subOffsets) {
    const s = new THREE.Mesh(subGeo, isBright ? leafBright : leafMain);
    s.position.set(ox * scale, oy * scale, oz * scale);
    s.castShadow = true;
    g.add(s);
  }

  for (const [fx, fy, fz] of [
    [-0.48, 1.28, 0.58],
    [0.44, 1.54, 0.56],
  ]) {
    const fr = new THREE.Mesh(fruitGeo, fruitMat);
    fr.position.set(fx * scale, fy * scale, fz * scale);
    g.add(fr);
  }

  return g;
}

/** Builds the complete Pixar-grade sunlit Pokopia terraced miniature movie set */
export function buildDiorama(mats: MaterialLibrary): AnimatedDioramaRefs {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const rand = seededRand(2026);

  // 1. Shimmering pastel turquoise lagoon
  const lagoon = createLagoonWater();
  root.add(lagoon.mesh);
  geometries.push(lagoon.mesh.geometry);
  localMaterials.push(lagoon.material);

  // 2. Gently beveled blocky terraces with painterly stratified earth & lush clover grass caps
  const sandMat = mats.createVinyl('#f8dfa9', { roughness: 0.58, clearcoat: 0.14 });
  const earthMat = new THREE.MeshStandardMaterial({
    map: mats.earthAlbedo,
    bumpMap: mats.stoneBump,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.02,
  });
  const grassTopMat = new THREE.MeshStandardMaterial({
    map: mats.grassAlbedo,
    roughness: 0.52,
    metalness: 0.02,
  });
  const meadowTopMat = new THREE.MeshStandardMaterial({
    map: mats.grassAlbedo,
    color: new THREE.Color('#ebf8d8'),
    roughness: 0.5,
    metalness: 0.02,
  });
  const orchardTopMat = new THREE.MeshStandardMaterial({
    map: mats.grassAlbedo,
    color: new THREE.Color('#f7f2c8'),
    roughness: 0.48,
    metalness: 0.02,
  });
  localMaterials.push(earthMat, grassTopMat, meadowTopMat, orchardTopMat);

  for (const block of TERRACE_BLOCKS) {
    if (block.surface === 'sand') {
      const sandGeo = new RoundedBoxGeometry(block.width, block.height, block.depth, 5, 0.38);
      geometries.push(sandGeo);
      const mesh = new THREE.Mesh(sandGeo, sandMat);
      mesh.position.set(block.x, block.topY - block.height * 0.5, block.z);
      mesh.receiveShadow = true;
      root.add(mesh);
    } else {
      const earthH = block.height - 0.24;
      const earthGeo = new RoundedBoxGeometry(block.width - 0.18, earthH, block.depth - 0.18, 5, 0.28);
      geometries.push(earthGeo);
      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      earthMesh.position.set(block.x, block.topY - 0.24 - earthH * 0.5, block.z);
      earthMesh.castShadow = true;
      earthMesh.receiveShadow = true;
      root.add(earthMesh);

      const capH = 0.38;
      const capGeo = new RoundedBoxGeometry(block.width + 0.16, capH, block.depth + 0.16, 5, 0.18);
      geometries.push(capGeo);
      const capMat =
        block.surface === 'orchard'
          ? orchardTopMat
          : block.surface === 'meadow'
          ? meadowTopMat
          : grassTopMat;
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.set(block.x, block.topY - capH * 0.5, block.z);
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      root.add(capMesh);
    }
  }

  // 3. Cobblestone Village Plaza inlay on Tier 2
  const plazaMat = new THREE.MeshStandardMaterial({
    map: mats.cobbleAlbedo,
    bumpMap: mats.stoneBump,
    bumpScale: 0.018,
    roughness: 0.6,
    metalness: 0.02,
  });
  localMaterials.push(plazaMat);
  const plazaGeo = new RoundedBoxGeometry(4.5, 0.08, 3.3, 3, 0.03);
  geometries.push(plazaGeo);
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0.35, TIER_HEIGHTS.village + 0.02, -0.35);
  plaza.receiveShadow = true;
  root.add(plaza);

  // 4. Hand-crafted planked wooden staircases with side stringers & rope posts
  const stepWoodMat = new THREE.MeshStandardMaterial({
    map: mats.woodAlbedo,
    bumpMap: mats.woodBump,
    bumpScale: 0.024,
    roughness: 0.56,
  });
  const railPostMat = mats.createVinyl('#f4d29c', { roughness: 0.44, clearcoat: 0.24 });
  localMaterials.push(stepWoodMat);

  for (const ramp of TERRACE_RAMPS) {
    const width = ramp.maxX - ramp.minX;
    const centerX = (ramp.minX + ramp.maxX) * 0.5;
    const depthSpan = Math.abs(ramp.endZ - ramp.startZ);
    const stepD = depthSpan / ramp.steps + 0.08;

    for (let i = 0; i < ramp.steps; i++) {
      const frac = (i + 0.5) / ramp.steps;
      const sz = ramp.startZ + (ramp.endZ - ramp.startZ) * frac;
      const sy = ramp.startY + (ramp.endY - ramp.startY) * frac;
      const stepH = sy - ramp.startY + 0.22;

      const sGeo = new RoundedBoxGeometry(width, stepH, stepD, 3, 0.08);
      geometries.push(sGeo);
      const sMesh = new THREE.Mesh(sGeo, stepWoodMat);
      sMesh.position.set(centerX, sy - stepH * 0.5, sz);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      root.add(sMesh);
    }

    const postGeo = new THREE.CapsuleGeometry(0.09, 0.6, 6, 10);
    const capBallGeo = new THREE.SphereGeometry(0.11, 10, 8);
    geometries.push(postGeo, capBallGeo);
    for (const sideX of [ramp.minX - 0.06, ramp.maxX + 0.06]) {
      for (const frac of [0.1, 0.9]) {
        const pz = ramp.startZ + (ramp.endZ - ramp.startZ) * frac;
        const py = ramp.startY + (ramp.endY - ramp.startY) * frac;
        const post = new THREE.Mesh(postGeo, stepWoodMat);
        post.position.set(sideX, py + 0.34, pz);
        post.castShadow = true;
        root.add(post);

        const cap = new THREE.Mesh(capBallGeo, railPostMat);
        cap.position.set(sideX, py + 0.68, pz);
        root.add(cap);
      }
    }
  }

  // 5. Pixar Hero Landmarks
  const cottageBuilt = buildStorybookCottage(mats, geometries, localMaterials);
  root.add(cottageBuilt.group);

  const windmillBuilt = buildStorybookWindmill(mats, geometries, localMaterials);
  root.add(windmillBuilt.group);

  const treeBuilt = buildHeroGiantBerryTree(mats, geometries, localMaterials);
  root.add(treeBuilt.group);

  const berryCart = buildCraftedBerryCart(mats, geometries, localMaterials);
  root.add(berryCart);

  const seesawBuilt = buildSeesaw(mats, geometries, localMaterials);
  root.add(seesawBuilt.group);

  const mushroomBuilt = buildBouncyMushroom(mats, geometries);
  root.add(mushroomBuilt.group);

  const waterfallBuilt = buildWaterfallAndBrook(mats, geometries, localMaterials);
  root.add(waterfallBuilt.group);

  // Warm glowing Stone Garden Lanterns anchoring the plaza & ramps!
  const lanternPositions: [number, number][] = [
    [-0.25, 2.85],
    [3.15, -0.45],
    [-0.45, -2.55],
  ];
  for (const [lx, lz] of lanternPositions) {
    const ly = getTerraceHeight(lx, lz);
    const lantern = buildStoneLantern(mats, geometries, localMaterials);
    lantern.position.set(lx, ly, lz);
    root.add(lantern);
  }

  // 6. Sculpted orchard trees framing the diorama perimeter
  const miniTreeSpecs: [number, number, number, string, string][] = [
    [-6.6, 0.4, 1.08, '#42a34a', '#75cb5c'],
    [-7.3, 4.4, 0.9, '#55b550', '#8cd866'],
    [6.6, -2.5, 0.96, '#48aa4c', '#7fd15e'],
    [7.2, 1.2, 0.88, '#5cbb54', '#94dc6c'],
    [-5.3, -4.6, 0.86, '#3c9a48', '#6ec45a'],
    [4.6, -4.9, 0.94, '#50b24e', '#86d664'],
  ];
  for (const [tx, tz, sc, hex, acc] of miniTreeSpecs) {
    const ty = getTerraceHeight(tx, tz);
    if (ty >= TIER_HEIGHTS.lower) {
      const t = buildSculptedOrchardTree(mats, geometries, localMaterials, sc, hex, acc);
      t.position.set(tx, ty, tz);
      root.add(t);
    }
  }

  // Cozy cream picket fence & coral mailbox outside the cottage
  const picketGeo = new RoundedBoxGeometry(0.14, 0.66, 0.14, 3, 0.04);
  const railGeo = new RoundedBoxGeometry(2.65, 0.1, 0.08, 3, 0.03);
  geometries.push(picketGeo, railGeo);
  const fenceMat = mats.createVinyl('#fff3dc', { roughness: 0.44, clearcoat: 0.24 });
  const fenceGroup = new THREE.Group();
  fenceGroup.position.set(-2.9, TIER_HEIGHTS.village, 1.42);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(picketGeo, fenceMat);
    p.position.set(-1.25 + i * 0.5, 0.33, 0);
    p.castShadow = true;
    fenceGroup.add(p);
  }
  const rail = new THREE.Mesh(railGeo, fenceMat);
  rail.position.set(0, 0.44, 0);
  fenceGroup.add(rail);
  root.add(fenceGroup);

  const postMat = mats.createVinyl('#a86b40', { roughness: 0.56 });
  const boxMat = mats.createVinyl('#ef6e5c', { roughness: 0.36, clearcoat: 0.4 });
  const mbPostGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.74, 10);
  const mbBodyGeo = new RoundedBoxGeometry(0.32, 0.28, 0.48, 3, 0.09);
  geometries.push(mbPostGeo, mbBodyGeo);
  const mbPost = new THREE.Mesh(mbPostGeo, postMat);
  mbPost.position.set(-2.2, TIER_HEIGHTS.village + 0.37, 1.12);
  root.add(mbPost);
  const mbBody = new THREE.Mesh(mbBodyGeo, boxMat);
  mbBody.position.set(-2.2, TIER_HEIGHTS.village + 0.78, 1.12);
  mbBody.castShadow = true;
  root.add(mbBody);

  // Stepping stone garden path
  const stoneStepGeo = new THREE.CylinderGeometry(0.4, 0.44, 0.09, 14);
  geometries.push(stoneStepGeo);
  const stoneStepMat = mats.createVinyl('#f2dec2', { roughness: 0.62, clearcoat: 0.14 });
  const steppingCoords: [number, number][] = [
    [1.2, 3.65],
    [2.1, 4.05],
    [3.0, 4.3],
    [0.2, 4.75],
    [-0.7, 5.1],
  ];
  for (const [sx, sz] of steppingCoords) {
    const st = new THREE.Mesh(stoneStepGeo, stoneStepMat);
    st.position.set(sx, TIER_HEIGHTS.lower + 0.03, sz);
    st.scale.set(1.12, 1, 0.86);
    st.rotation.y = rand() * Math.PI;
    st.receiveShadow = true;
    root.add(st);
  }

  // Cozy wooden pier & bobbing toy rowboat with tiny mast on the south-west beach cove
  const pierGroup = new THREE.Group();
  pierGroup.position.set(-4.6, 0.08, 10.6);
  const pierPlankGeo = new RoundedBoxGeometry(1.62, 0.12, 0.38, 3, 0.04);
  const pierPostGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.92, 12);
  geometries.push(pierPlankGeo, pierPostGeo);
  for (let p = 0; p < 5; p++) {
    const plank = new THREE.Mesh(pierPlankGeo, stepWoodMat);
    plank.position.set(0, 0.05, p * 0.45);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }
  for (const px of [-0.7, 0.7]) {
    for (const pz of [0.22, 1.72]) {
      const pp = new THREE.Mesh(pierPostGeo, postMat);
      pp.position.set(px, -0.14, pz);
      pierGroup.add(pp);
    }
  }
  root.add(pierGroup);

  const boatGroup = new THREE.Group();
  boatGroup.position.set(-2.85, WATER_LEVEL + 0.18, 12.1);
  boatGroup.rotation.y = 0.42;
  const hullGeo = new RoundedBoxGeometry(1.42, 0.36, 0.76, 4, 0.15);
  const seatGeo = new RoundedBoxGeometry(0.28, 0.08, 0.68, 3, 0.03);
  const mastGeo = new THREE.CylinderGeometry(0.035, 0.042, 1.05, 8);
  const boatSailGeo = new THREE.ConeGeometry(0.45, 0.78, 3);
  geometries.push(hullGeo, seatGeo, mastGeo, boatSailGeo);
  const boatHullMat = mats.createVinyl('#f2826b', { roughness: 0.38, clearcoat: 0.36 });
  const boatSailMat = mats.createVinyl('#fff8ec', { roughness: 0.56, clearcoat: 0.14 });
  const hull = new THREE.Mesh(hullGeo, boatHullMat);
  hull.castShadow = true;
  boatGroup.add(hull);
  const seat = new THREE.Mesh(seatGeo, railPostMat);
  seat.position.y = 0.17;
  boatGroup.add(seat);
  const mast = new THREE.Mesh(mastGeo, postMat);
  mast.position.set(0.12, 0.62, 0);
  boatGroup.add(mast);
  const bSail = new THREE.Mesh(boatSailGeo, boatSailMat);
  bSail.scale.set(0.16, 1.0, 1.0);
  bSail.position.set(0.12, 0.74, -0.18);
  bSail.rotation.y = Math.PI / 2;
  boatGroup.add(bSail);
  root.add(boatGroup);

  // Lush clustered flowering berry bushes tucked snugly along terrace seams
  const bushGeo = new THREE.SphereGeometry(0.45, 14, 12);
  const bushBerryGeo = new THREE.SphereGeometry(0.08, 8, 8);
  geometries.push(bushGeo, bushBerryGeo);
  const bushMatA = mats.createVinyl('#64c45c', { roughness: 0.44, clearcoat: 0.26 });
  const bushMatB = mats.createVinyl('#86d869', { roughness: 0.42, clearcoat: 0.28 });
  const bushBerryMat = mats.createGlossy('#ff8da6');
  const bushCoords: [number, number, number][] = [
    [-5.8, 1.2, 0.98],
    [-2.5, 5.8, 0.88],
    [5.8, 5.4, 0.92],
    [6.1, 0.2, 0.88],
    [-0.4, -2.1, 0.8],
    [4.4, -3.1, 0.82],
    [-5.4, 4.9, 0.94],
  ];
  for (let bi = 0; bi < bushCoords.length; bi++) {
    const [bx, bz, bsc] = bushCoords[bi];
    const by = getTerraceHeight(bx, bz);
    if (by >= TIER_HEIGHTS.lower) {
      const bg = new THREE.Group();
      bg.position.set(bx, by, bz);
      const b1 = new THREE.Mesh(bushGeo, bi % 2 === 0 ? bushMatA : bushMatB);
      b1.scale.set(1.18 * bsc, 0.82 * bsc, 1.06 * bsc);
      b1.position.y = 0.32 * bsc;
      b1.castShadow = true;
      bg.add(b1);
      const b2 = new THREE.Mesh(bushGeo, bi % 2 === 0 ? bushMatB : bushMatA);
      b2.scale.set(0.76 * bsc, 0.68 * bsc, 0.76 * bsc);
      b2.position.set(0.34 * bsc, 0.26 * bsc, 0.24 * bsc);
      b2.castShadow = true;
      bg.add(b2);
      const b3 = new THREE.Mesh(bushGeo, bushMatB);
      b3.scale.set(0.68 * bsc, 0.62 * bsc, 0.68 * bsc);
      b3.position.set(-0.28 * bsc, 0.28 * bsc, 0.22 * bsc);
      bg.add(b3);
      for (let d = 0; d < 3; d++) {
        const bb = new THREE.Mesh(bushBerryGeo, bushBerryMat);
        bb.position.set((d - 1) * 0.22 * bsc, 0.44 * bsc, 0.36 * bsc);
        bg.add(bb);
      }
      root.add(bg);
    }
  }

  // 7. Volumetric Pixar Sunbeams + Warm floating pollen motes
  const sunbeams = createSunbeams(geometries);
  root.add(sunbeams.group);
  localMaterials.push(sunbeams.material);

  const moteCount = 38;
  const moteGeo = new THREE.SphereGeometry(0.058, 8, 6);
  geometries.push(moteGeo);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c4,
    transparent: true,
    opacity: 0.82,
  });
  localMaterials.push(moteMat);
  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteMesh.frustumCulled = false;
  const moteSeeds: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  for (let m = 0; m < moteCount; m++) {
    moteSeeds.push({
      x: -7.5 + rand() * 15,
      y: 1.8 + rand() * 5.8,
      z: -5.5 + rand() * 11.5,
      phase: rand() * Math.PI * 2,
      speed: 0.45 + rand() * 0.55,
    });
  }
  root.add(moteMesh);

  // 8. Distant organic hilly storybook islets & coastal silhouettes on the horizon
  const isletHillMat = mats.createVinyl('#5db554', { roughness: 0.56, clearcoat: 0.14 });
  const isletHillMatB = mats.createVinyl('#78c962', { roughness: 0.56, clearcoat: 0.14 });
  const isletSpecs: [number, number, number, number][] = [
    [-23, -18, 6.4, 2.5],
    [25, -16, 7.2, 2.9],
    [22, 15, 5.0, 1.7],
    [-26, 13, 5.4, 1.8],
    [0, -35, 14.5, 4.8],
  ];
  for (const [ix, iz, r, h] of isletSpecs) {
    const shoreGeo = new THREE.CylinderGeometry(r * 0.54, r * 0.66, 0.62, 22);
    const domeGeo = new THREE.SphereGeometry(r * 0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const subDomeGeo = new THREE.SphereGeometry(r * 0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    geometries.push(shoreGeo, domeGeo, subDomeGeo);

    const shore = new THREE.Mesh(shoreGeo, sandMat);
    shore.position.set(ix, WATER_LEVEL + 0.06, iz);
    root.add(shore);

    const hill = new THREE.Mesh(domeGeo, isletHillMat);
    hill.position.set(ix - r * 0.06, WATER_LEVEL + 0.26, iz);
    hill.scale.set(1.08, h / (r * 0.46), 0.96);
    root.add(hill);

    const subHill = new THREE.Mesh(subDomeGeo, isletHillMatB);
    subHill.position.set(ix + r * 0.24, WATER_LEVEL + 0.24, iz + r * 0.14);
    subHill.scale.set(1.05, (h * 0.62) / (r * 0.28), 0.95);
    root.add(subHill);

    const miniT = buildSculptedOrchardTree(mats, geometries, localMaterials, 0.92, '#48ab4e', '#7fd462');
    miniT.position.set(ix - r * 0.08, WATER_LEVEL + h * 0.86, iz);
    root.add(miniT);
  }

  // 9. Fluffy sculpted satin-vinyl storybook clouds drifting across the sky
  const cloudMat = mats.createVinyl('#fffbf2', { roughness: 0.7, clearcoat: 0.12 });
  const cloudBallGeo = new THREE.SphereGeometry(1, 16, 14);
  geometries.push(cloudBallGeo);
  const clouds: AnimatedDioramaRefs['clouds'] = [];
  const cloudCoords: [number, number, number, number][] = [
    [-16, 11.4, -19, 1.4],
    [6, 12.8, -22, 1.65],
    [22, 10.6, -16, 1.2],
    [-24, 9.8, -6, 1.1],
  ];
  for (let i = 0; i < cloudCoords.length; i++) {
    const [cx, cy, cz, sc] = cloudCoords[i];
    const cg = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, 0, 0, 1.22],
      [-1.08, -0.18, 0.1, 0.9],
      [1.12, -0.15, -0.1, 0.96],
      [0.36, 0.56, 0.12, 0.82],
      [-0.44, 0.44, -0.1, 0.72],
    ];
    for (const [px, py, pz, pr] of puffs) {
      const m = new THREE.Mesh(cloudBallGeo, cloudMat);
      m.position.set(px * sc, py * sc, pz * sc);
      m.scale.set(pr * sc * 1.15, pr * sc * 0.84, pr * sc);
      cg.add(m);
    }
    cg.position.set(cx, cy, cz);
    root.add(cg);
    clouds.push({ mesh: cg, baseX: cx, speed: 0.35 + i * 0.08, bobPhase: i * 1.7 });
  }

  // 10. Real Multi-Part Instanced Botanical Foliage: 5-Petal Daisies + 3-Blade Curved Grass Fans!
  const flowerInstances: PopInstance[] = [];
  const tuftInstances: PopInstance[] = [];

  for (let i = 0; i < 145; i++) {
    const fx = -8.2 + rand() * 16.4;
    const fz = -6.2 + rand() * 13.6;
    const fy = getTerraceHeight(fx, fz);
    if (fy < TIER_HEIGHTS.lower) continue;

    const distCottage = Math.hypot(fx - LANDMARKS.cottage.x, fz - LANDMARKS.cottage.z);
    const distCart = Math.hypot(fx - LANDMARKS.berryCart.x, fz - LANDMARKS.berryCart.z);
    const distTree = Math.hypot(fx - LANDMARKS.berryTree.x, fz - LANDMARKS.berryTree.z);
    const onPlaza = Math.abs(fx - 0.35) < 2.4 && Math.abs(fz + 0.35) < 1.8;
    const onBrook = fx > 4.6 && fx < 6.6 && fz > 1.2 && fz < 5.8;
    if (distCottage < 2.65 || distCart < 1.75 || distTree < 1.7 || onPlaza || onBrook) continue;

    const waveDelay = clamp((7.5 - fz) / 14.5, 0, 0.92);
    const entry: PopInstance = {
      x: fx,
      y: fy,
      z: fz,
      baseScale: 0.82 + rand() * 0.45,
      rotY: rand() * Math.PI * 2,
      waveDelay,
      swayPhase: rand() * Math.PI * 2,
    };

    if (i % 2 === 0) flowerInstances.push(entry);
    else tuftInstances.push(entry);
  }

  // Real 5-Petal Daisy Petals + Sunny Button Centers (2 synced InstancedMeshes!)
  const daisyPetalGeo = createDaisyPetalGeometry();
  const daisyCenterGeo = new THREE.SphereGeometry(0.068, 8, 6);
  daisyCenterGeo.translate(0, 0.26, 0);
  const daisyStemGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.24, 6);
  daisyStemGeo.translate(0, 0.12, 0);
  geometries.push(daisyPetalGeo, daisyCenterGeo, daisyStemGeo);

  const daisyPetalMat = mats.createVinyl('#ffffff', { roughness: 0.38, clearcoat: 0.3 });
  const daisyCenterMat = mats.createVinyl('#ffd052', { roughness: 0.34, clearcoat: 0.36 });
  const daisyStemMat = mats.createVinyl('#5db855', { roughness: 0.5 });

  const flowerPetalMesh = new THREE.InstancedMesh(daisyPetalGeo, daisyPetalMat, flowerInstances.length);
  const flowerCenterMesh = new THREE.InstancedMesh(daisyCenterGeo, daisyCenterMat, flowerInstances.length);
  const flowerStemMesh = new THREE.InstancedMesh(daisyStemGeo, daisyStemMat, flowerInstances.length);
  flowerPetalMesh.frustumCulled = false;
  flowerCenterMesh.frustumCulled = false;
  flowerStemMesh.frustumCulled = false;

  const flowerPalette = ['#ff8ea8', '#fff8e8', '#ffd466', '#bfa4f8', '#84dbff'];
  const tmpColor = new THREE.Color();
  flowerInstances.forEach((_, idx) => {
    tmpColor.set(flowerPalette[idx % flowerPalette.length]);
    flowerPetalMesh.setColorAt(idx, tmpColor);
  });
  if (flowerPetalMesh.instanceColor) flowerPetalMesh.instanceColor.needsUpdate = true;
  root.add(flowerPetalMesh, flowerCenterMesh, flowerStemMesh);

  // Real 3-Blade Curved Grass Fan Tufts!
  const tuftGeo = createCurvedGrassTuftGeometry();
  geometries.push(tuftGeo);

  const tuftMat = mats.createVinyl('#82d665', { roughness: 0.48, clearcoat: 0.2 });
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftInstances.length);
  tuftMesh.frustumCulled = false;
  const tuftPalette = ['#76cf5e', '#92de6f', '#a6e87c', '#65c258'];
  tuftInstances.forEach((_, idx) => {
    tmpColor.set(tuftPalette[idx % tuftPalette.length]);
    tuftMesh.setColorAt(idx, tmpColor);
  });
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  root.add(tuftMesh);

  const updatePopInAndSway = (time: number, popInWave: number, extraPopBoost: number) => {
    // Sync 5-petal flowers (petals + golden centers + green stems)
    for (let i = 0; i < flowerInstances.length; i++) {
      const it = flowerInstances[i];
      const localProgress = clamp((popInWave - it.waveDelay) / 0.26, 0, 1);
      const popScale = localProgress <= 0 ? 0.001 : easeOutBack(localProgress, 2.2);
      const boost = 1 + extraPopBoost * 0.24 * Math.sin(time * 18 + it.swayPhase);
      const sc = it.baseScale * popScale * boost;

      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(
        Math.sin(time * 2.1 + it.swayPhase) * 0.14,
        it.rotY,
        Math.cos(time * 1.85 + it.swayPhase) * 0.12
      );
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      flowerPetalMesh.setMatrixAt(i, _dummy.matrix);
      flowerCenterMesh.setMatrixAt(i, _dummy.matrix);
      flowerStemMesh.setMatrixAt(i, _dummy.matrix);
    }
    flowerPetalMesh.instanceMatrix.needsUpdate = true;
    flowerCenterMesh.instanceMatrix.needsUpdate = true;
    flowerStemMesh.instanceMatrix.needsUpdate = true;

    // Sync 3-blade curved grass tufts
    for (let i = 0; i < tuftInstances.length; i++) {
      const it = tuftInstances[i];
      const localProgress = clamp((popInWave - it.waveDelay) / 0.26, 0, 1);
      const popScale = localProgress <= 0 ? 0.001 : easeOutBack(localProgress, 2.2);
      const boost = 1 + extraPopBoost * 0.22 * Math.sin(time * 18 + it.swayPhase);
      const sc = it.baseScale * popScale * boost;

      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(
        Math.sin(time * 2.3 + it.swayPhase) * 0.16,
        it.rotY,
        Math.cos(time * 1.9 + it.swayPhase) * 0.14
      );
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      tuftMesh.setMatrixAt(i, _dummy.matrix);
    }
    tuftMesh.instanceMatrix.needsUpdate = true;

    // Tree canopy breathing sway
    for (const p of treeBuilt.canopyPuffs) {
      p.mesh.position.x = p.basePos.x + Math.sin(time * 1.7 + p.phase) * 0.05;
      p.mesh.position.y = p.basePos.y + Math.cos(time * 2.1 + p.phase) * 0.04;
    }

    // Bubbling waterfall foam puffs
    for (const sp of waterfallBuilt.splashPuffs) {
      const bob = Math.sin(time * 6.5 + sp.phase);
      sp.mesh.position.y = sp.basePos.y + bob * 0.06;
      sp.mesh.scale.setScalar(0.85 + (bob * 0.5 + 0.5) * 0.35);
    }

    // Drifting clouds
    for (const c of clouds) {
      const drift = ((c.baseX + time * c.speed + 34) % 68) - 34;
      c.mesh.position.x = drift;
      c.mesh.position.y += Math.sin(time * 0.7 + c.bobPhase) * 0.002;
    }

    // Chimney smoke puffs
    for (const puff of cottageBuilt.chimneyPuffs) {
      const cycle = (time * 0.34 + puff.offset) % 1;
      puff.mesh.position.set(
        -1.16 + Math.sin(cycle * Math.PI * 2) * 0.24 + cycle * 0.48,
        4.68 + cycle * 2.05,
        -0.52 - cycle * 0.28
      );
      const s = Math.sin(cycle * Math.PI) * (0.68 + cycle * 0.92);
      puff.mesh.scale.setScalar(Math.max(0.01, s));
    }

    // Bobbing toy boat moored by pier
    boatGroup.position.y = WATER_LEVEL + 0.18 + Math.sin(time * 1.8) * 0.05;
    boatGroup.rotation.z = Math.sin(time * 1.45) * 0.065;

    // Drifting sunlit golden pollen motes
    for (let m = 0; m < moteSeeds.length; m++) {
      const ms = moteSeeds[m];
      _dummy.position.set(
        ms.x + Math.sin(time * ms.speed + ms.phase) * 0.55,
        ms.y + Math.cos(time * ms.speed * 0.8 + ms.phase) * 0.38,
        ms.z + Math.cos(time * ms.speed * 0.6 + ms.phase) * 0.45
      );
      _dummy.rotation.set(0, 0, 0);
      const pulse = 0.72 + 0.36 * Math.sin(time * 2.2 + ms.phase);
      _dummy.scale.setScalar(pulse);
      _dummy.updateMatrix();
      moteMesh.setMatrixAt(m, _dummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
  };

  updatePopInAndSway(0, 1.2, 0);

  return {
    root,
    windmillBlades: windmillBuilt.blades,
    seesawPlank: seesawBuilt.plank,
    mushroomCap: mushroomBuilt.cap,
    berryCart,
    waterMaterial: lagoon.material,
    waterfallMaterial: waterfallBuilt.waterfallMat,
    sunbeamMaterial: sunbeams.material,
    clouds,
    chimneyPuffs: cottageBuilt.chimneyPuffs,
    treeCanopyPuffs: treeBuilt.canopyPuffs,
    updatePopInAndSway,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of localMaterials) m.dispose();
    },
  };
}
