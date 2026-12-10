import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getTerraceHeight } from '../film/terrainMath';
import type { BerryPose, CharacterPose, FacialExpression, Vec3 } from '../film/choreography';
import type { MaterialLibrary } from './materials';

export interface ArticulatedCharacter {
  root: THREE.Group;
  shadowDisc: THREE.Mesh;
  applyPose: (pose: CharacterPose) => void;
}

export interface ArticulatedBerry {
  root: THREE.Group;
  shadowDisc: THREE.Mesh;
  applyPose: (pose: BerryPose) => void;
}

export interface PuffBurstSystem {
  group: THREE.Group;
  emit: (pos: Vec3, kind: 'pop' | 'boing' | 'bonk' | 'sparkle' | 'confetti') => void;
  update: (dt: number) => void;
}

export interface CastBundle {
  root: THREE.Group;
  poko: ArticulatedCharacter;
  mochi: ArticulatedCharacter;
  bloop: ArticulatedCharacter;
  pip: ArticulatedCharacter;
  berry: ArticulatedBerry;
  particles: PuffBurstSystem;
  dispose: () => void;
}

interface PixarFaceRig {
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftHappy: THREE.Mesh;
  rightHappy: THREE.Mesh;
  mouthSmile: THREE.Mesh;
  mouthOh: THREE.Mesh;
  browBaseY: number;
}

/** Creates a 3D beveled 5-pointed star geometry for Bloop & sparkle particles */
function createBeveledStarGeometry(outerR: number, innerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: depth * 0.35,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

/** Creates a sculpted organic leaf shape with bevels for Poko's sprout, Mochi's cap & Giant Berry calyx */
function createSculptedLeafGeometry(length: number, width: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.85, length * 0.35, 0, length);
  shape.quadraticCurveTo(-width * 0.85, length * 0.35, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.7,
    bevelSize: thickness * 0.6,
    bevelSegments: 3,
  });
  return geo;
}

function createContactShadowDisc(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  radius: number
): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 22);
  geo.rotateX(-Math.PI / 2);
  geometries.push(geo);
  const mat = new THREE.MeshBasicMaterial({
    map: mats.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.88,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Pixar-grade expressive toy-box eyes:
 * Glossy white sclera + vivid colored iris + deep pupil + dual bright catchlights
 * + 3D animated eyebrows + happy curved squint arcs + rosy blushes + smile / "O" mouth.
 */
function attachPixarFace(
  parent: THREE.Group,
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[],
  cfg: {
    eyeSep: number;
    eyeY: number;
    eyeZ: number;
    eyeRadius: number;
    irisColor: string;
    browColor: string;
    cheekColor: string;
    mouthY: number;
    mouthZ: number;
    spectacles?: boolean;
    noMouth?: boolean;
  }
): PixarFaceRig {
  const scleraMat = mats.createGlossy('#fffdf8');
  const irisMat = mats.createGlossy(cfg.irisColor, cfg.irisColor, 0.14);
  const pupilMat = mats.createGlossy('#1b1318');
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = mats.createVinyl(cfg.browColor, { roughness: 0.48, clearcoat: 0.22 });
  const cheekMat = mats.createVinyl(cfg.cheekColor, { roughness: 0.44, clearcoat: 0.18 });
  const mouthMat = mats.createVinyl('#5c2b28', { roughness: 0.34, clearcoat: 0.22 });
  const tongueMat = mats.createVinyl('#f57e8a', { roughness: 0.38, clearcoat: 0.25 });

  const scleraGeo = new THREE.SphereGeometry(cfg.eyeRadius, 18, 16);
  const irisGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.72, 16, 14);
  const pupilGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.48, 14, 12);
  const catchBigGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.27, 10, 8);
  const catchSmallGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.13, 8, 8);
  const browGeo = new THREE.CapsuleGeometry(cfg.eyeRadius * 0.24, cfg.eyeRadius * 0.95, 6, 8);
  browGeo.rotateZ(Math.PI / 2);
  const happyArcGeo = new THREE.TorusGeometry(cfg.eyeRadius * 0.78, cfg.eyeRadius * 0.19, 8, 18, Math.PI);
  const cheekGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.85, 14, 12);
  const smileGeo = new THREE.TorusGeometry(cfg.eyeRadius * 0.76, cfg.eyeRadius * 0.16, 8, 18, Math.PI);
  const ohGeo = new THREE.SphereGeometry(cfg.eyeRadius * 0.56, 14, 12);

  geometries.push(
    scleraGeo,
    irisGeo,
    pupilGeo,
    catchBigGeo,
    catchSmallGeo,
    browGeo,
    happyArcGeo,
    cheekGeo,
    smileGeo,
    ohGeo
  );

  const buildEye = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * cfg.eyeSep, cfg.eyeY, cfg.eyeZ);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(0.96, 1.12, 0.72);
    g.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(0.98, 1.08, 0.55);
    iris.position.set(-side * cfg.eyeRadius * 0.05, 0, cfg.eyeRadius * 0.44);
    g.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(0.95, 1.06, 0.45);
    pupil.position.set(-side * cfg.eyeRadius * 0.05, 0, cfg.eyeRadius * 0.64);
    g.add(pupil);

    const bigSpark = new THREE.Mesh(catchBigGeo, catchlightMat);
    bigSpark.position.set(cfg.eyeRadius * 0.26, cfg.eyeRadius * 0.34, cfg.eyeRadius * 0.78);
    g.add(bigSpark);

    const smallSpark = new THREE.Mesh(catchSmallGeo, catchlightMat);
    smallSpark.position.set(-cfg.eyeRadius * 0.24, -cfg.eyeRadius * 0.24, cfg.eyeRadius * 0.8);
    g.add(smallSpark);

    parent.add(g);
    return g;
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  const browBaseY = cfg.eyeY + cfg.eyeRadius * 1.42;
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-cfg.eyeSep, browBaseY, cfg.eyeZ + 0.04);
  leftBrow.rotation.z = 0.14;
  parent.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(cfg.eyeSep, browBaseY, cfg.eyeZ + 0.04);
  rightBrow.rotation.z = -0.14;
  parent.add(rightBrow);

  const leftHappy = new THREE.Mesh(happyArcGeo, pupilMat);
  leftHappy.position.set(-cfg.eyeSep, cfg.eyeY - cfg.eyeRadius * 0.1, cfg.eyeZ + 0.06);
  leftHappy.visible = false;
  parent.add(leftHappy);

  const rightHappy = new THREE.Mesh(happyArcGeo, pupilMat);
  rightHappy.position.set(cfg.eyeSep, cfg.eyeY - cfg.eyeRadius * 0.1, cfg.eyeZ + 0.06);
  rightHappy.visible = false;
  parent.add(rightHappy);

  // Rosy satin-vinyl cheeks
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.scale.set(1.28, 0.66, 0.42);
    cheek.position.set(
      side * (cfg.eyeSep + cfg.eyeRadius * 0.92),
      cfg.eyeY - cfg.eyeRadius * 1.12,
      cfg.eyeZ - 0.02
    );
    parent.add(cheek);
  }

  const mouthSmile = new THREE.Mesh(smileGeo, mouthMat);
  mouthSmile.rotation.z = Math.PI;
  mouthSmile.position.set(0, cfg.mouthY + 0.03, cfg.mouthZ);
  mouthSmile.visible = !cfg.noMouth;
  parent.add(mouthSmile);

  const mouthOh = new THREE.Mesh(ohGeo, mouthMat);
  mouthOh.scale.set(0.88, 1.18, 0.52);
  mouthOh.position.set(0, cfg.mouthY - 0.02, cfg.mouthZ + 0.02);
  mouthOh.visible = false;
  const tongue = new THREE.Mesh(ohGeo, tongueMat);
  tongue.scale.set(0.65, 0.45, 0.5);
  tongue.position.set(0, -0.025, 0.02);
  mouthOh.add(tongue);
  parent.add(mouthOh);

  if (cfg.spectacles) {
    const brassMat = mats.createVinyl('#f5c654', { roughness: 0.2, metalness: 0.82, clearcoat: 0.7 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1.0,
    });
    const rimGeo = new THREE.TorusGeometry(cfg.eyeRadius * 1.48, 0.026, 10, 24);
    const lensGeo = new THREE.CircleGeometry(cfg.eyeRadius * 1.42, 20);
    const bridgeGeo = new THREE.CapsuleGeometry(0.02, cfg.eyeSep * 0.78, 4, 8);
    bridgeGeo.rotateZ(Math.PI / 2);
    geometries.push(rimGeo, lensGeo, bridgeGeo);

    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, brassMat);
      rim.position.set(side * cfg.eyeSep, cfg.eyeY, cfg.eyeZ + 0.09);
      parent.add(rim);

      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(side * cfg.eyeSep, cfg.eyeY, cfg.eyeZ + 0.088);
      parent.add(lens);
    }
    const bridge = new THREE.Mesh(bridgeGeo, brassMat);
    bridge.position.set(0, cfg.eyeY + 0.02, cfg.eyeZ + 0.09);
    parent.add(bridge);
  }

  return {
    leftEye,
    rightEye,
    leftBrow,
    rightBrow,
    leftHappy,
    rightHappy,
    mouthSmile,
    mouthOh,
    browBaseY,
  };
}

function updatePixarFace(rig: PixarFaceRig, expr: FacialExpression, blink: number, hasMouth = true) {
  const isHappy = expr === 'happy';
  rig.leftEye.visible = !isHappy;
  rig.rightEye.visible = !isHappy;
  rig.leftHappy.visible = isHappy;
  rig.rightHappy.visible = isHappy;

  if (hasMouth) {
    rig.mouthSmile.visible = expr !== 'wide';
    rig.mouthOh.visible = expr === 'wide';
  }

  if (expr === 'wide') {
    rig.leftEye.scale.set(1.2, 1.24, 1.0);
    rig.rightEye.scale.set(1.2, 1.24, 1.0);
    rig.leftBrow.position.y = rig.browBaseY + 0.06;
    rig.rightBrow.position.y = rig.browBaseY + 0.06;
    rig.leftBrow.rotation.z = 0.24;
    rig.rightBrow.rotation.z = -0.24;
  } else if (expr === 'determined') {
    const bScale = Math.max(0.14, 1.0 - blink * 0.88);
    rig.leftEye.scale.set(1.04, 0.88 * bScale, 1.0);
    rig.rightEye.scale.set(1.04, 0.88 * bScale, 1.0);
    rig.leftBrow.position.y = rig.browBaseY - 0.02;
    rig.rightBrow.position.y = rig.browBaseY - 0.02;
    rig.leftBrow.rotation.z = -0.28;
    rig.rightBrow.rotation.z = 0.28;
  } else if (expr === 'dizzy') {
    const bScale = Math.max(0.14, 1.0 - blink * 0.88);
    rig.leftEye.scale.set(1.22, 1.22 * bScale, 1.0);
    rig.rightEye.scale.set(0.82, 0.82 * bScale, 1.0);
    rig.leftBrow.position.y = rig.browBaseY + 0.05;
    rig.rightBrow.position.y = rig.browBaseY - 0.02;
    rig.leftBrow.rotation.z = 0.3;
    rig.rightBrow.rotation.z = 0.15;
  } else if (isHappy) {
    rig.leftBrow.position.y = rig.browBaseY + 0.03;
    rig.rightBrow.position.y = rig.browBaseY + 0.03;
    rig.leftBrow.rotation.z = 0.18;
    rig.rightBrow.rotation.z = -0.18;
  } else {
    const bScale = Math.max(0.12, 1.0 - blink * 0.9);
    rig.leftEye.scale.set(1.0, bScale, 1.0);
    rig.rightEye.scale.set(1.0, bScale, 1.0);
    rig.leftBrow.position.y = rig.browBaseY;
    rig.rightBrow.position.y = rig.browBaseY;
    rig.leftBrow.rotation.z = 0.12;
    rig.rightBrow.rotation.z = -0.12;
  }
}

/**
 * 1. POKO — Hero Chibi Explorer Sprout-Bear (24 sculpted satin-vinyl parts!)
 * Features sculpted snout muzzle, glossy cocoa nose, inner-ear bowls, explorer backpack
 * with rolled blanket & canteen, knotted sky-blue neckerchief, mitten paws, paw pads,
 * and sculpted curved twin leaf-sprout!
 */
function buildPoko(mats: MaterialLibrary, geometries: THREE.BufferGeometry[]): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const creamMat = mats.createVinyl('#ffe6c2', { roughness: 0.4, clearcoat: 0.34, sheenColor: '#fff8ec' });
  const bellyMat = mats.createVinyl('#fff9ee', { roughness: 0.46, clearcoat: 0.24 });
  const tangerineMat = mats.createVinyl('#f28146', { roughness: 0.38, clearcoat: 0.36 });
  const innerEarMat = mats.createVinyl('#ffbfa8', { roughness: 0.48, clearcoat: 0.2 });
  const noseMat = mats.createGlossy('#4a2c22');
  const bandanaMat = mats.createVinyl('#4bb4ea', { roughness: 0.42, clearcoat: 0.3 });
  const bandanaLight = mats.createVinyl('#8fd4f8', { roughness: 0.44, clearcoat: 0.26 });
  const packLeather = mats.createVinyl('#a9643d', { roughness: 0.5, clearcoat: 0.22 });
  const packStrap = mats.createVinyl('#7d4628', { roughness: 0.56, clearcoat: 0.16 });
  const blanketMat = mats.createVinyl('#f26e62', { roughness: 0.54, clearcoat: 0.16 });
  const brassMat = mats.createVinyl('#f6c952', { roughness: 0.22, metalness: 0.8, clearcoat: 0.65 });
  const sproutMat = mats.createVinyl('#6ed459', { roughness: 0.36, clearcoat: 0.4 });
  const sproutVein = mats.createVinyl('#a8ef82', { roughness: 0.38, clearcoat: 0.35 });

  // Plump pear-shaped chibi torso
  const torsoPts = [
    new THREE.Vector2(0.01, 0.14),
    new THREE.Vector2(0.39, 0.18),
    new THREE.Vector2(0.54, 0.44),
    new THREE.Vector2(0.51, 0.74),
    new THREE.Vector2(0.36, 0.94),
    new THREE.Vector2(0.01, 0.98),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
  const bellyGeo = new THREE.SphereGeometry(0.39, 20, 16);
  const headGeo = new THREE.SphereGeometry(0.52, 28, 22);
  const muzzleGeo = new THREE.SphereGeometry(0.22, 18, 14);
  const noseGeo = new THREE.SphereGeometry(0.072, 14, 12);
  const earGeo = new THREE.SphereGeometry(0.18, 16, 14);
  const earBowlGeo = new THREE.SphereGeometry(0.11, 12, 10);
  const footGeo = new THREE.SphereGeometry(0.185, 16, 14);
  const pawPadGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const armGeo = new THREE.CapsuleGeometry(0.115, 0.2, 8, 12);
  const thumbGeo = new THREE.SphereGeometry(0.06, 10, 8);
  const bandanaGeo = new THREE.TorusGeometry(0.36, 0.1, 12, 24);
  bandanaGeo.rotateX(Math.PI / 2);
  const knotGeo = new THREE.SphereGeometry(0.11, 12, 10);
  const tailFlagGeo = new THREE.ConeGeometry(0.11, 0.3, 10);
  const tailGeo = new THREE.SphereGeometry(0.14, 14, 12);
  const packGeo = new RoundedBoxGeometry(0.54, 0.5, 0.3, 4, 0.12);
  const flapGeo = new RoundedBoxGeometry(0.56, 0.2, 0.32, 4, 0.08);
  const blanketGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.62, 16);
  blanketGeo.rotateZ(Math.PI / 2);
  const buckleGeo = new RoundedBoxGeometry(0.12, 0.1, 0.05, 2, 0.02);
  const leafGeo = createSculptedLeafGeometry(0.32, 0.18, 0.032);
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, 0.14, 0.02),
    new THREE.Vector3(0, 0.26, 0),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 8, 0.034, 8, false);

  geometries.push(
    torsoGeo,
    bellyGeo,
    headGeo,
    muzzleGeo,
    noseGeo,
    earGeo,
    earBowlGeo,
    footGeo,
    pawPadGeo,
    armGeo,
    thumbGeo,
    bandanaGeo,
    knotGeo,
    tailFlagGeo,
    tailGeo,
    packGeo,
    flapGeo,
    blanketGeo,
    buckleGeo,
    leafGeo,
    stemGeo
  );

  const torso = new THREE.Mesh(torsoGeo, creamMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.95, 0.96, 0.56);
  belly.position.set(0, 0.49, 0.32);
  bodyPivot.add(belly);

  // Sky-blue explorer neckerchief with knot & dual fluttering tails
  const bandana = new THREE.Mesh(bandanaGeo, bandanaMat);
  bandana.position.set(0, 0.89, 0);
  bandana.castShadow = true;
  bodyPivot.add(bandana);

  const scarfKnotGroup = new THREE.Group();
  scarfKnotGroup.position.set(0, 0.86, -0.39);
  bodyPivot.add(scarfKnotGroup);
  const knot = new THREE.Mesh(knotGeo, bandanaLight);
  scarfKnotGroup.add(knot);
  const flagL = new THREE.Mesh(tailFlagGeo, bandanaMat);
  flagL.position.set(-0.08, -0.1, -0.1);
  flagL.rotation.set(-1.15, 0, 0.28);
  scarfKnotGroup.add(flagL);
  const flagR = new THREE.Mesh(tailFlagGeo, bandanaLight);
  flagR.position.set(0.08, -0.12, -0.1);
  flagR.rotation.set(-1.05, 0, -0.28);
  scarfKnotGroup.add(flagR);

  // Detailed miniature Explorer Backpack on back!
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.56, -0.45);
  bodyPivot.add(backpack);

  const packBody = new THREE.Mesh(packGeo, packLeather);
  packBody.castShadow = true;
  backpack.add(packBody);

  const packFlap = new THREE.Mesh(flapGeo, packStrap);
  packFlap.position.set(0, 0.16, -0.02);
  backpack.add(packFlap);

  const buckle = new THREE.Mesh(buckleGeo, brassMat);
  buckle.position.set(0, 0.04, -0.16);
  backpack.add(buckle);

  const blanket = new THREE.Mesh(blanketGeo, blanketMat);
  blanket.position.set(0, 0.3, 0.02);
  blanket.castShadow = true;
  backpack.add(blanket);

  // Cute tangerine button tail peeking under backpack
  const tail = new THREE.Mesh(tailGeo, tangerineMat);
  tail.position.set(0, 0.24, -0.49);
  tail.castShadow = true;
  bodyPivot.add(tail);

  // Articulated stubby feet with caramel paw pads
  const makeFoot = (side: -1 | 1) => {
    const fg = new THREE.Group();
    fg.position.set(side * 0.24, 0.13, 0.08);
    const f = new THREE.Mesh(footGeo, tangerineMat);
    f.scale.set(0.96, 0.68, 1.38);
    f.castShadow = true;
    fg.add(f);
    const pad = new THREE.Mesh(pawPadGeo, creamMat);
    pad.scale.set(1.0, 0.55, 0.75);
    pad.position.set(0, -0.02, 0.22);
    fg.add(pad);
    bodyPivot.add(fg);
    return fg;
  };
  const leftFoot = makeFoot(-1);
  const rightFoot = makeFoot(1);

  // Articulated mitten arms with cute little thumbs
  const makeArm = (side: -1 | 1) => {
    const ag = new THREE.Group();
    ag.position.set(side * 0.51, 0.68, 0.06);
    const a = new THREE.Mesh(armGeo, tangerineMat);
    a.rotation.z = -side * 0.62;
    a.castShadow = true;
    ag.add(a);
    const thumb = new THREE.Mesh(thumbGeo, creamMat);
    thumb.position.set(side * 0.1, -0.12, 0.08);
    ag.add(thumb);
    bodyPivot.add(ag);
    return ag;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Big expressive Pixar chibi head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.3, 0.02);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(headGeo, creamMat);
  head.scale.set(1.1, 0.96, 1.02);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Sculpted plump snout muzzle + shiny cocoa nose!
  const muzzle = new THREE.Mesh(muzzleGeo, bellyMat);
  muzzle.scale.set(1.22, 0.88, 0.82);
  muzzle.position.set(0, -0.08, 0.43);
  headGroup.add(muzzle);

  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.scale.set(1.25, 0.85, 0.9);
  nose.position.set(0, -0.01, 0.58);
  headGroup.add(nose);

  // Sculpted round bear ears with warm peach inner bowls
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, tangerineMat);
    ear.position.set(side * 0.42, 0.38, -0.04);
    ear.castShadow = true;
    headGroup.add(ear);

    const bowl = new THREE.Mesh(earBowlGeo, innerEarMat);
    bowl.scale.set(1.0, 1.0, 0.55);
    bowl.position.set(side * 0.42, 0.37, 0.08);
    headGroup.add(bowl);
  }

  // Sculpted curved twin leaf-sprout antenna (whips dynamically!)
  const sproutGroup = new THREE.Group();
  sproutGroup.position.set(0, 0.47, 0);
  headGroup.add(sproutGroup);

  const stem = new THREE.Mesh(stemGeo, sproutMat);
  sproutGroup.add(stem);

  const leafL = new THREE.Mesh(leafGeo, sproutMat);
  leafL.position.set(0, 0.24, 0);
  leafL.rotation.set(0.35, 0.2, 1.05);
  leafL.castShadow = true;
  sproutGroup.add(leafL);

  const leafR = new THREE.Mesh(leafGeo, sproutVein);
  leafR.scale.setScalar(0.86);
  leafR.position.set(0, 0.24, 0.02);
  leafR.rotation.set(0.25, -0.2, -1.0);
  leafR.castShadow = true;
  sproutGroup.add(leafR);

  const face = attachPixarFace(headGroup, mats, geometries, {
    eyeSep: 0.21,
    eyeY: 0.08,
    eyeZ: 0.45,
    eyeRadius: 0.115,
    irisColor: '#d9813b',
    browColor: '#c46434',
    cheekColor: '#ff969e',
    mouthY: -0.14,
    mouthZ: 0.56,
  });

  const shadowDisc = createContactShadowDisc(mats, geometries, 0.68);

  return {
    root,
    shadowDisc,
    applyPose: (pose) => {
      root.position.set(pose.position.x, pose.position.y, pose.position.z);
      root.rotation.set(0, pose.rotationY, 0);

      bodyPivot.scale.set(pose.squashXZ, pose.squashY, pose.squashXZ);
      bodyPivot.rotation.set(pose.pitchTilt + pose.somersaultX, 0, pose.waddleRoll);

      headGroup.rotation.set(pose.headPitch, pose.headYaw, -pose.waddleRoll * 0.38);
      sproutGroup.rotation.set(pose.secondaryLag * 0.95, 0, -pose.waddleRoll * 1.45);
      scarfKnotGroup.rotation.x = pose.secondaryLag * 0.7;

      leftFoot.position.z = 0.08 + pose.footStride * 0.18;
      leftFoot.position.y = 0.13 + Math.max(0, pose.footStride) * 0.11;
      rightFoot.position.z = 0.08 - pose.footStride * 0.18;
      rightFoot.position.y = 0.13 + Math.max(0, -pose.footStride) * 0.11;

      leftArm.rotation.x = -pose.armSwing;
      rightArm.rotation.x = pose.armSwing;

      updatePixarFace(face, pose.expression, pose.blink);

      const groundY = getTerraceHeight(pose.position.x, pose.position.z);
      const lift = Math.max(0, pose.position.y - groundY);
      shadowDisc.position.set(pose.position.x, groundY + 0.025, pose.position.z);
      shadowDisc.scale.setScalar(Math.max(0.35, 1.0 - lift * 0.22) * pose.squashXZ);
    },
  };
}

/**
 * 2. MOCHI — Plump Mint Frog/Turtle-Cub with Hex-Plated Coral Shell & Lotus Cap (22 parts!)
 */
function buildMochi(mats: MaterialLibrary, geometries: THREE.BufferGeometry[]): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const mintMat = mats.createVinyl('#82deb0', { roughness: 0.38, clearcoat: 0.38 });
  const mintLight = mats.createVinyl('#aef0cd', { roughness: 0.42, clearcoat: 0.32 });
  const bellyMat = mats.createVinyl('#fff8e6', { roughness: 0.46, clearcoat: 0.24 });
  const shellMat = mats.createVinyl('#ef7d69', { roughness: 0.34, clearcoat: 0.44 });
  const scuteMat = mats.createVinyl('#f59a84', { roughness: 0.36, clearcoat: 0.4 });
  const shellRimMat = mats.createVinyl('#fff2d6', { roughness: 0.44, clearcoat: 0.26 });
  const strapMat = mats.createVinyl('#965c3a', { roughness: 0.54 });
  const leafCapMat = mats.createVinyl('#6ed45e', { roughness: 0.38, clearcoat: 0.35 });

  const bodyGeo = new THREE.SphereGeometry(0.58, 26, 20);
  const bellyGeo = new THREE.SphereGeometry(0.45, 18, 16);
  const shellGeo = new THREE.SphereGeometry(0.49, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const scuteGeo = new THREE.CylinderGeometry(0.15, 0.18, 0.08, 6);
  const rimGeo = new THREE.TorusGeometry(0.47, 0.082, 12, 24);
  const eyeBumpGeo = new THREE.SphereGeometry(0.22, 18, 14);
  const flipperGeo = new THREE.SphereGeometry(0.18, 14, 12);
  const strapGeo = new THREE.TorusGeometry(0.46, 0.035, 8, 24);
  const leafCapGeo = createSculptedLeafGeometry(0.36, 0.24, 0.03);

  geometries.push(
    bodyGeo,
    bellyGeo,
    shellGeo,
    scuteGeo,
    rimGeo,
    eyeBumpGeo,
    flipperGeo,
    strapGeo,
    leafCapGeo
  );

  const body = new THREE.Mesh(bodyGeo, mintMat);
  body.scale.set(1.18, 0.88, 1.08);
  body.position.y = 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyPivot.add(body);

  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(1.06, 0.78, 0.56);
  belly.position.set(0, 0.44, 0.38);
  bodyPivot.add(belly);

  // Diagonal leather backpack strap holding Mochi's turtle shell
  const strap = new THREE.Mesh(strapGeo, strapMat);
  strap.position.set(0, 0.52, 0.04);
  strap.rotation.set(0.35, 0.2, 0.7);
  bodyPivot.add(strap);

  // Hex-plated coral tortoise shell on back
  const shellGroup = new THREE.Group();
  shellGroup.position.set(0, 0.58, -0.26);
  shellGroup.rotation.x = -Math.PI * 0.46;
  bodyPivot.add(shellGroup);

  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.castShadow = true;
  shellGroup.add(shell);

  // Sculpted hexagonal shell scutes!
  const centerScute = new THREE.Mesh(scuteGeo, scuteMat);
  centerScute.position.set(0, 0.46, 0);
  shellGroup.add(centerScute);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const sc = new THREE.Mesh(scuteGeo, scuteMat);
    sc.position.set(Math.cos(a) * 0.31, 0.32, Math.sin(a) * 0.31);
    sc.rotation.z = -Math.cos(a) * 0.65;
    sc.rotation.x = Math.sin(a) * 0.65;
    shellGroup.add(sc);
  }

  const rim = new THREE.Mesh(rimGeo, shellRimMat);
  rim.rotation.x = Math.PI / 2;
  shellGroup.add(rim);

  // Frog-style sculpted eye mounds + cute jaunty lotus leaf cap!
  for (const side of [-1, 1]) {
    const bump = new THREE.Mesh(eyeBumpGeo, mintLight);
    bump.position.set(side * 0.28, 0.94, 0.24);
    bump.castShadow = true;
    bodyPivot.add(bump);
  }

  const leafCap = new THREE.Mesh(leafCapGeo, leafCapMat);
  leafCap.position.set(-0.08, 1.0, 0.08);
  leafCap.rotation.set(1.42, 0.2, -0.4);
  leafCap.castShadow = true;
  bodyPivot.add(leafCap);

  // Plump flippers & feet
  const leftFlipper = new THREE.Mesh(flipperGeo, mintMat);
  leftFlipper.scale.set(1.25, 0.56, 0.92);
  leftFlipper.position.set(-0.62, 0.44, 0.16);
  leftFlipper.castShadow = true;
  bodyPivot.add(leftFlipper);

  const rightFlipper = new THREE.Mesh(flipperGeo, mintMat);
  rightFlipper.scale.set(1.25, 0.56, 0.92);
  rightFlipper.position.set(0.62, 0.44, 0.16);
  rightFlipper.castShadow = true;
  bodyPivot.add(rightFlipper);

  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(flipperGeo, mintLight);
    foot.scale.set(1.05, 0.46, 1.35);
    foot.position.set(side * 0.34, 0.09, 0.25);
    foot.castShadow = true;
    bodyPivot.add(foot);
  }

  const headAnchor = new THREE.Group();
  headAnchor.position.set(0, 0.68, 0);
  bodyPivot.add(headAnchor);

  const face = attachPixarFace(headAnchor, mats, geometries, {
    eyeSep: 0.28,
    eyeY: 0.26,
    eyeZ: 0.42,
    eyeRadius: 0.112,
    irisColor: '#36a87a',
    browColor: '#56b587',
    cheekColor: '#ff9fae',
    mouthY: -0.02,
    mouthZ: 0.6,
  });

  const shadowDisc = createContactShadowDisc(mats, geometries, 0.72);

  return {
    root,
    shadowDisc,
    applyPose: (pose) => {
      root.position.set(pose.position.x, pose.position.y, pose.position.z);
      root.rotation.set(0, pose.rotationY, 0);

      bodyPivot.scale.set(pose.squashXZ, pose.squashY, pose.squashXZ);
      bodyPivot.rotation.set(pose.pitchTilt, 0, pose.waddleRoll);
      headAnchor.rotation.set(pose.headPitch * 0.5, pose.headYaw, 0);

      leftFlipper.rotation.z = 0.2 + pose.armSwing * 0.68;
      rightFlipper.rotation.z = -0.2 - pose.armSwing * 0.68;

      updatePixarFace(face, pose.expression, pose.blink);

      const groundY = getTerraceHeight(pose.position.x, pose.position.z);
      const lift = Math.max(0, pose.position.y - groundY);
      shadowDisc.position.set(pose.position.x, groundY + 0.025, pose.position.z);
      shadowDisc.scale.setScalar(Math.max(0.35, 1.0 - lift * 0.22) * pose.squashXZ);
    },
  };
}

/**
 * 3. BLOOP — Cloud-Tufted Lavender Star-Chick with Beveled 5-Point Star & Golden Beak (20 parts!)
 */
function buildBloop(mats: MaterialLibrary, geometries: THREE.BufferGeometry[]): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyMat = mats.createVinyl('#97a2f8', { roughness: 0.36, clearcoat: 0.4 });
  const plumeMat = mats.createVinyl('#c6b8ff', { roughness: 0.42, clearcoat: 0.32 });
  const bellyMat = mats.createVinyl('#f5f3ff', { roughness: 0.46, clearcoat: 0.24 });
  const starMat = mats.createGlossy('#ffdc64', '#ffc938', 0.22);
  const beakMat = mats.createVinyl('#ffad52', { roughness: 0.34, clearcoat: 0.42 });

  const dropPts = [
    new THREE.Vector2(0.01, 0.07),
    new THREE.Vector2(0.38, 0.14),
    new THREE.Vector2(0.52, 0.4),
    new THREE.Vector2(0.49, 0.74),
    new THREE.Vector2(0.37, 0.99),
    new THREE.Vector2(0.18, 1.12),
    new THREE.Vector2(0.01, 1.16),
  ];
  const dropGeo = new THREE.LatheGeometry(dropPts, 26);
  const bellyGeo = new THREE.SphereGeometry(0.36, 16, 14);
  const wingGeo = new THREE.SphereGeometry(0.18, 14, 12);
  const tuftGeo = new THREE.CapsuleGeometry(0.085, 0.22, 8, 10);
  const cheekTuftGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const starGeo = createBeveledStarGeometry(0.17, 0.078, 0.045);
  const beakGeo = new THREE.ConeGeometry(0.1, 0.18, 12);
  beakGeo.rotateX(Math.PI / 2);
  const footGeo = new THREE.SphereGeometry(0.12, 12, 10);

  geometries.push(dropGeo, bellyGeo, wingGeo, tuftGeo, cheekTuftGeo, starGeo, beakGeo, footGeo);

  const body = new THREE.Mesh(dropGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyPivot.add(body);

  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.95, 0.92, 0.48);
  belly.position.set(0, 0.4, 0.35);
  bodyPivot.add(belly);

  // Beveled 5-pointed star charm on belly
  const star = new THREE.Mesh(starGeo, starMat);
  star.position.set(0, 0.41, 0.51);
  bodyPivot.add(star);

  // Sculpted cute golden chick beak!
  const beak = new THREE.Mesh(beakGeo, beakMat);
  beak.scale.set(1.15, 0.78, 0.95);
  beak.position.set(0, 0.65, 0.52);
  bodyPivot.add(beak);

  // Fluffy lavender ear-plumes + curly crown tuft
  const leftEar = new THREE.Mesh(tuftGeo, plumeMat);
  leftEar.position.set(-0.26, 1.12, -0.02);
  leftEar.rotation.z = 0.52;
  leftEar.castShadow = true;
  bodyPivot.add(leftEar);

  const rightEar = new THREE.Mesh(tuftGeo, plumeMat);
  rightEar.position.set(0.26, 1.12, -0.02);
  rightEar.rotation.z = -0.52;
  rightEar.castShadow = true;
  bodyPivot.add(rightEar);

  // Fluffy tail-fan puffs on back
  for (let i = -1; i <= 1; i++) {
    const tp = new THREE.Mesh(cheekTuftGeo, plumeMat);
    tp.position.set(i * 0.11, 0.3, -0.48);
    tp.scale.set(0.9, 1.1, 1.2);
    bodyPivot.add(tp);
  }

  // Articulated flapping wing paddles
  const leftWing = new THREE.Mesh(wingGeo, plumeMat);
  leftWing.scale.set(1.35, 0.52, 0.85);
  leftWing.position.set(-0.52, 0.58, 0);
  leftWing.castShadow = true;
  bodyPivot.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, plumeMat);
  rightWing.scale.set(1.35, 0.52, 0.85);
  rightWing.position.set(0.52, 0.58, 0);
  rightWing.castShadow = true;
  bodyPivot.add(rightWing);

  for (const side of [-1, 1]) {
    const f = new THREE.Mesh(footGeo, beakMat);
    f.scale.set(1.05, 0.6, 1.4);
    f.position.set(side * 0.2, 0.08, 0.1);
    bodyPivot.add(f);
  }

  const face = attachPixarFace(bodyPivot, mats, geometries, {
    eyeSep: 0.18,
    eyeY: 0.77,
    eyeZ: 0.42,
    eyeRadius: 0.102,
    irisColor: '#6d5ce8',
    browColor: '#6c72cf',
    cheekColor: '#ff9ec4',
    mouthY: 0.6,
    mouthZ: 0.48,
    noMouth: true,
  });

  const shadowDisc = createContactShadowDisc(mats, geometries, 0.58);

  return {
    root,
    shadowDisc,
    applyPose: (pose) => {
      root.position.set(pose.position.x, pose.position.y, pose.position.z);
      root.rotation.set(0, pose.rotationY, 0);

      bodyPivot.scale.set(pose.squashXZ, pose.squashY, pose.squashXZ);
      bodyPivot.rotation.set(pose.pitchTilt, 0, pose.waddleRoll);

      leftWing.rotation.z = 0.22 + pose.armSwing * 0.9;
      rightWing.rotation.z = -0.22 - pose.armSwing * 0.9;
      leftEar.rotation.z = 0.52 + pose.secondaryLag * 0.45;
      rightEar.rotation.z = -0.52 - pose.secondaryLag * 0.45;

      updatePixarFace(face, pose.expression, pose.blink, false);

      const groundY = getTerraceHeight(pose.position.x, pose.position.z);
      const lift = Math.max(0, pose.position.y - groundY);
      shadowDisc.position.set(pose.position.x, groundY + 0.025, pose.position.z);
      shadowDisc.scale.setScalar(Math.max(0.32, 1.0 - lift * 0.2) * pose.squashXZ);
    },
  };
}

/**
 * 4. GRANDPA PIP — Cozy Elder with Fluffy Mustache, Brass-Button Cardigan, Flower Sun-Hat & Watering Can (24 parts!)
 */
function buildGrandpaPip(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): ArticulatedCharacter {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const butterMat = mats.createVinyl('#fde08d', { roughness: 0.42, clearcoat: 0.3 });
  const creamFluff = mats.createVinyl('#fff8ec', { roughness: 0.5, clearcoat: 0.2 });
  const vestMat = mats.createVinyl('#96603c', { roughness: 0.54, clearcoat: 0.16 });
  const shirtMat = mats.createVinyl('#fff2d6', { roughness: 0.5, clearcoat: 0.2 });
  const hatStrawMat = mats.createVinyl('#f5cb73', { roughness: 0.48, clearcoat: 0.22 });
  const hatRibbonMat = mats.createVinyl('#e86856', { roughness: 0.38, clearcoat: 0.34 });
  const brassMat = mats.createVinyl('#f6c952', { roughness: 0.2, metalness: 0.82, clearcoat: 0.7 });
  const canMat = mats.createVinyl('#66c4de', { roughness: 0.28, metalness: 0.22, clearcoat: 0.55 });
  const daisyPetal = mats.createVinyl('#fffaf0', { roughness: 0.4, clearcoat: 0.28 });

  const bodyGeo = new THREE.SphereGeometry(0.49, 24, 18);
  const headGeo = new THREE.SphereGeometry(0.45, 24, 18);
  const mustacheGeo = new THREE.SphereGeometry(0.11, 12, 10);
  const buttonGeo = new THREE.SphereGeometry(0.042, 10, 8);
  const brimGeo = new THREE.CylinderGeometry(0.74, 0.78, 0.09, 28);
  const crownGeo = new THREE.SphereGeometry(0.41, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const ribbonGeo = new THREE.TorusGeometry(0.41, 0.048, 10, 24);
  ribbonGeo.rotateX(Math.PI / 2);
  const armGeo = new THREE.CapsuleGeometry(0.1, 0.2, 6, 10);
  const canGeo = new THREE.CylinderGeometry(0.15, 0.18, 0.29, 16);
  const handleGeo = new THREE.TorusGeometry(0.12, 0.022, 8, 16, Math.PI * 1.4);
  const spoutGeo = new THREE.CylinderGeometry(0.028, 0.055, 0.28, 10);
  const roseGeo = new THREE.SphereGeometry(0.058, 10, 8);

  geometries.push(
    bodyGeo,
    headGeo,
    mustacheGeo,
    buttonGeo,
    brimGeo,
    crownGeo,
    ribbonGeo,
    armGeo,
    canGeo,
    handleGeo,
    spoutGeo,
    roseGeo
  );

  const body = new THREE.Mesh(bodyGeo, vestMat);
  body.scale.set(1.08, 0.98, 1.0);
  body.position.y = 0.48;
  body.castShadow = true;
  bodyPivot.add(body);

  // Cream shirt front + 3 brass cardigan buttons
  const shirt = new THREE.Mesh(bodyGeo, shirtMat);
  shirt.scale.set(0.42, 0.8, 0.3);
  shirt.position.set(0, 0.52, 0.37);
  bodyPivot.add(shirt);

  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(buttonGeo, brassMat);
    btn.position.set(0, 0.68 - b * 0.16, 0.5);
    bodyPivot.add(btn);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.16, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(headGeo, butterMat);
  head.scale.set(1.08, 0.94, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Adorable fluffy twin cream mustache puffs!
  for (const side of [-1, 1]) {
    const stache = new THREE.Mesh(mustacheGeo, creamFluff);
    stache.scale.set(1.45, 0.72, 0.78);
    stache.position.set(side * 0.12, -0.09, 0.43);
    stache.rotation.z = -side * 0.22;
    headGroup.add(stache);
  }

  // Pop-up Woven Sun Hat with red ribbon & tucked daisy flower!
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.36, 0);
  headGroup.add(hatGroup);

  const brim = new THREE.Mesh(brimGeo, hatStrawMat);
  brim.castShadow = true;
  hatGroup.add(brim);

  const crown = new THREE.Mesh(crownGeo, hatStrawMat);
  crown.position.y = 0.04;
  crown.castShadow = true;
  hatGroup.add(crown);

  const ribbon = new THREE.Mesh(ribbonGeo, hatRibbonMat);
  ribbon.position.y = 0.08;
  hatGroup.add(ribbon);

  // Little daisy tucked into the hat band
  const hatDaisy = new THREE.Group();
  hatDaisy.position.set(0.41, 0.12, 0.14);
  hatDaisy.rotation.y = 1.2;
  hatGroup.add(hatDaisy);
  const centerDot = new THREE.Mesh(buttonGeo, brassMat);
  hatDaisy.add(centerDot);
  for (let p = 0; p < 5; p++) {
    const a = (p * Math.PI * 2) / 5;
    const pet = new THREE.Mesh(buttonGeo, daisyPetal);
    pet.scale.set(1.2, 1.2, 0.5);
    pet.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0);
    hatDaisy.add(pet);
  }

  // Arms + detailed Watering Can with arched handle & brass rose nozzle
  const leftArm = new THREE.Mesh(armGeo, butterMat);
  leftArm.position.set(-0.5, 0.6, 0.08);
  leftArm.rotation.z = 0.55;
  bodyPivot.add(leftArm);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.5, 0.6, 0.08);
  bodyPivot.add(rightArmGroup);

  const rightArm = new THREE.Mesh(armGeo, butterMat);
  rightArm.rotation.z = -0.55;
  rightArmGroup.add(rightArm);

  const can = new THREE.Mesh(canGeo, canMat);
  can.position.set(0.18, -0.06, 0.22);
  can.rotation.x = 0.35;
  can.castShadow = true;
  rightArmGroup.add(can);

  const handle = new THREE.Mesh(handleGeo, canMat);
  handle.position.set(0, 0.06, -0.14);
  handle.rotation.y = Math.PI / 2;
  can.add(handle);

  const spout = new THREE.Mesh(spoutGeo, canMat);
  spout.position.set(0, 0.05, 0.22);
  spout.rotation.x = 1.05;
  can.add(spout);

  const rose = new THREE.Mesh(roseGeo, brassMat);
  rose.scale.set(1, 0.55, 1);
  rose.position.set(0, 0.15, 0.34);
  rose.rotation.x = 1.05;
  can.add(rose);

  const face = attachPixarFace(headGroup, mats, geometries, {
    eyeSep: 0.17,
    eyeY: 0.04,
    eyeZ: 0.4,
    eyeRadius: 0.082,
    irisColor: '#825236',
    browColor: '#fff6e4',
    cheekColor: '#f8a596',
    mouthY: -0.14,
    mouthZ: 0.42,
    spectacles: true,
  });

  const shadowDisc = createContactShadowDisc(mats, geometries, 0.6);

  return {
    root,
    shadowDisc,
    applyPose: (pose) => {
      root.position.set(pose.position.x, pose.position.y, pose.position.z);
      root.rotation.set(0, pose.rotationY, 0);

      bodyPivot.scale.set(pose.squashXZ, pose.squashY, pose.squashXZ);
      bodyPivot.rotation.set(pose.pitchTilt, 0, pose.waddleRoll);
      headGroup.rotation.set(pose.headPitch, pose.headYaw, 0);

      hatGroup.position.y = 0.36 + pose.propPopY;
      hatGroup.rotation.z = pose.propPopY * 0.24;

      leftArm.rotation.x = -pose.armSwing;
      rightArmGroup.rotation.x = pose.armSwing * 0.85;

      updatePixarFace(face, pose.expression, pose.blink);

      const groundY = getTerraceHeight(pose.position.x, pose.position.z);
      const lift = Math.max(0, pose.position.y - groundY);
      shadowDisc.position.set(pose.position.x, groundY + 0.025, pose.position.z);
      shadowDisc.scale.setScalar(Math.max(0.4, 1.0 - lift * 0.2));
    },
  };
}

/**
 * HERO PROP: Multi-Lobed Sculpted Giant Golden Berry with Curled Calyx Crown & Coiled Vine Tendril
 */
function buildGiantGoldenBerry(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): ArticulatedBerry {
  const root = new THREE.Group();
  const squashGroup = new THREE.Group();
  root.add(squashGroup);

  const berryMat = mats.createGlossy('#ffbc38', '#ff9f1c', 0.26);
  const highlightMat = mats.createGlossy('#ffe68a', '#ffd24d', 0.35);
  const leafMat = mats.createVinyl('#5ec855', { roughness: 0.34, clearcoat: 0.42 });
  const stemMat = mats.createVinyl('#8f542c', { roughness: 0.54 });

  // Sculpted 6-lobed plump fruit core (rich organic silhouette instead of a smooth sphere!)
  const corePts = [
    new THREE.Vector2(0.01, -0.54),
    new THREE.Vector2(0.3, -0.46),
    new THREE.Vector2(0.52, -0.18),
    new THREE.Vector2(0.54, 0.14),
    new THREE.Vector2(0.42, 0.42),
    new THREE.Vector2(0.18, 0.54),
    new THREE.Vector2(0.01, 0.56),
  ];
  const coreGeo = new THREE.LatheGeometry(corePts, 28);
  const lobeGeo = new THREE.SphereGeometry(0.32, 16, 14);
  const calyxLeafGeo = createSculptedLeafGeometry(0.42, 0.22, 0.035);
  const stemGeo = new THREE.CylinderGeometry(0.05, 0.072, 0.26, 10);
  const spotGeo = new THREE.SphereGeometry(0.082, 10, 8);

  // Coiled golden vine tendril curling off the stem
  const coilPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18;
    const ang = u * Math.PI * 3.5;
    coilPts.push(new THREE.Vector3(0.06 + u * 0.22 + Math.cos(ang) * 0.07, 0.64 + u * 0.18, Math.sin(ang) * 0.07));
  }
  const tendrilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 20, 0.022, 6, false);

  geometries.push(coreGeo, lobeGeo, calyxLeafGeo, stemGeo, spotGeo, tendrilGeo);

  const core = new THREE.Mesh(coreGeo, berryMat);
  core.castShadow = true;
  core.receiveShadow = true;
  squashGroup.add(core);

  // 6 sculpted plump vertical lobes wrapping the golden berry
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const lobe = new THREE.Mesh(lobeGeo, berryMat);
    lobe.scale.set(0.86, 1.48, 0.86);
    lobe.position.set(Math.cos(a) * 0.27, -0.02, Math.sin(a) * 0.27);
    lobe.castShadow = true;
    squashGroup.add(lobe);
  }

  // Stem + coiled vine tendril
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.y = 0.62;
  squashGroup.add(stem);

  const tendril = new THREE.Mesh(tendrilGeo, leafMat);
  squashGroup.add(tendril);

  // 6 lush curled green calyx crown leaves
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6 + 0.25;
    const leaf = new THREE.Mesh(calyxLeafGeo, leafMat);
    leaf.position.set(0, 0.56, 0);
    leaf.rotation.set(1.25, a, 0);
    leaf.castShadow = true;
    squashGroup.add(leaf);
  }

  // Warm starlight shine speckles
  const speckleCoords: [number, number, number][] = [
    [0.46, 0.16, 0.34],
    [-0.42, -0.04, 0.38],
    [0.14, -0.26, 0.5],
    [-0.2, 0.26, -0.45],
  ];
  for (const [sx, sy, sz] of speckleCoords) {
    const sp = new THREE.Mesh(spotGeo, highlightMat);
    sp.position.set(sx, sy, sz);
    sp.scale.setScalar(0.72);
    squashGroup.add(sp);
  }

  const shadowDisc = createContactShadowDisc(mats, geometries, 0.7);

  return {
    root,
    shadowDisc,
    applyPose: (pose) => {
      root.position.set(pose.position.x, pose.position.y, pose.position.z);
      squashGroup.scale.set(pose.squashXZ, pose.squashY, pose.squashXZ);
      squashGroup.rotation.set(pose.rotationX, 0, pose.rotationZ);
      berryMat.emissiveIntensity = 0.22 + pose.glow * 0.28;

      const groundY = getTerraceHeight(pose.position.x, pose.position.z);
      const lift = Math.max(0, pose.position.y - groundY - 0.5);
      shadowDisc.position.set(pose.position.x, groundY + 0.028, pose.position.z);
      shadowDisc.scale.setScalar(Math.max(0.28, 1.0 - lift * 0.16));
      shadowDisc.visible = !pose.inCart;
    },
  };
}

/**
 * Crisp Pixar Vinyl Puff & Beveled 5-Point Star Particle Pool
 */
function buildPuffBurstSystem(
  mats: MaterialLibrary,
  geometries: THREE.BufferGeometry[]
): PuffBurstSystem {
  const group = new THREE.Group();
  const COUNT = 56;
  const puffGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const starGeo = createBeveledStarGeometry(0.16, 0.072, 0.045);
  geometries.push(puffGeo, starGeo);

  const puffColors = ['#fff9ee', '#ffe278', '#ff9db2', '#8ce3c4', '#9ed4ff'];
  const poolMats = puffColors.map((c) =>
    mats.createVinyl(c, { roughness: 0.38, clearcoat: 0.36, emissive: c, emissiveIntensity: 0.22 })
  );

  interface ParticleSlot {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    life: number;
    baseScale: number;
    spin: number;
  }

  const slots: ParticleSlot[] = [];
  for (let i = 0; i < COUNT; i++) {
    const isStar = i % 2 === 0;
    const mesh = new THREE.Mesh(isStar ? starGeo : puffGeo, poolMats[i % poolMats.length]);
    mesh.visible = false;
    group.add(mesh);
    slots.push({
      mesh,
      vel: new THREE.Vector3(),
      age: 99,
      life: 1,
      baseScale: 1,
      spin: (i % 2 === 0 ? 1 : -1) * 5.0,
    });
  }

  let cursor = 0;

  const emit: PuffBurstSystem['emit'] = (pos, kind) => {
    const burstCount = kind === 'confetti' ? 18 : kind === 'sparkle' ? 12 : 9;
    for (let i = 0; i < burstCount; i++) {
      const slot = slots[cursor];
      cursor = (cursor + 1) % COUNT;

      const angle = (i / burstCount) * Math.PI * 2 + (cursor % 7) * 0.23;
      const speed =
        kind === 'confetti' ? 2.5 + (i % 4) * 0.65 : kind === 'boing' ? 1.9 + (i % 3) * 0.48 : 1.5;
      const upVel = kind === 'confetti' ? 4.0 + (i % 3) * 0.85 : kind === 'sparkle' ? 2.4 : 1.75;

      slot.mesh.position.set(pos.x, pos.y + 0.14, pos.z);
      slot.vel.set(Math.cos(angle) * speed, upVel, Math.sin(angle) * speed);
      slot.age = 0;
      slot.life = kind === 'confetti' ? 1.3 : 0.78;
      slot.baseScale = kind === 'pop' ? 0.85 : 1.12;
      slot.mesh.visible = true;
      slot.mesh.scale.setScalar(0.01);
    }
  };

  const update: PuffBurstSystem['update'] = (dt) => {
    for (let i = 0; i < COUNT; i++) {
      const s = slots[i];
      if (!s.mesh.visible) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.mesh.visible = false;
        continue;
      }
      const u = s.age / s.life;
      s.vel.y -= 5.8 * dt;
      s.mesh.position.x += s.vel.x * dt;
      s.mesh.position.y += s.vel.y * dt;
      s.mesh.position.z += s.vel.z * dt;
      s.mesh.rotation.y += s.spin * dt;
      s.mesh.rotation.x += s.spin * 0.55 * dt;

      const sc = u < 0.18 ? (u / 0.18) * 1.22 : (1 - (u - 0.18) / 0.82) * 1.22;
      s.mesh.scale.setScalar(Math.max(0.01, sc * s.baseScale));
    }
  };

  return { group, emit, update };
}

export function buildCast(mats: MaterialLibrary): CastBundle {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  const poko = buildPoko(mats, geometries);
  const mochi = buildMochi(mats, geometries);
  const bloop = buildBloop(mats, geometries);
  const pip = buildGrandpaPip(mats, geometries);
  const berry = buildGiantGoldenBerry(mats, geometries);
  const particles = buildPuffBurstSystem(mats, geometries);

  root.add(
    poko.root,
    poko.shadowDisc,
    mochi.root,
    mochi.shadowDisc,
    bloop.root,
    bloop.shadowDisc,
    pip.root,
    pip.shadowDisc,
    berry.root,
    berry.shadowDisc,
    particles.group
  );

  return {
    root,
    poko,
    mochi,
    bloop,
    pip,
    berry,
    particles,
    dispose: () => {
      for (const g of geometries) g.dispose();
    },
  };
}
