import * as THREE from 'three';
import type { AarizEmotion, VehicleKind } from './types';
import type { TextureBundle } from './textures';

export interface ArticulatedCharacter {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  mouth: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  scarfGlow?: THREE.MeshStandardMaterial;
  setExpression: (emotion: AarizEmotion) => void;
  animate: (dt: number, time: number, mode: 'idle' | 'walk' | 'run' | 'wave' | 'sit' | 'hold') => void;
}

export function createCharacterModel(
  opts: {
    name: string;
    skinColor: number;
    hairColor: number;
    jacketColor: number;
    sleeveColor?: number;
    shirtColor: number;
    pantsColor: number;
    shoeColor: number;
    accentColor?: number;
    hasBackpack?: boolean;
    hasGlasses?: boolean;
    hasGlowScarf?: boolean;
    hasHood?: boolean;
    hasBeard?: boolean;
    hasCargoPockets?: boolean;
    backLogoTex?: THREE.CanvasTexture;
    chestPatchTex?: THREE.CanvasTexture;
    scale?: number;
  },
  contactShadowTex: THREE.CanvasTexture
): ArticulatedCharacter {
  const root = new THREE.Group();
  root.name = opts.name;
  const s = opts.scale ?? 1;

  // Ground contact shadow decal
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.62, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.85, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: opts.jacketColor, roughness: 0.82, metalness: 0.02 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: opts.sleeveColor ?? opts.jacketColor, roughness: 0.8, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.86, metalness: 0.0 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.88, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: opts.shoeColor, roughness: 0.42, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.72, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.18, metalness: 0.1 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf0eee9, roughness: 0.3 });
  const browMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.9 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x86473d, roughness: 0.55 });

  const body = new THREE.Group();
  body.position.y = 0.87;
  root.add(body);

  // Smooth anatomical hips / pelvis
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.14, 6, 12), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(0.82, 1.0, 0.78);
  pelvis.position.y = 0.02;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Sculpted torso (smooth tapered jacket/hoodie silhouette)
  const torsoLower = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.28, 14), jacketMat);
  torsoLower.scale.set(1.12, 1, 0.72);
  torsoLower.position.y = 0.19;
  torsoLower.castShadow = true;
  torsoLower.receiveShadow = true;
  body.add(torsoLower);

  const torsoUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.175, 0.34, 14), jacketMat);
  torsoUpper.scale.set(1.12, 1, 0.72);
  torsoUpper.position.y = 0.45;
  torsoUpper.castShadow = true;
  torsoUpper.receiveShadow = true;
  body.add(torsoUpper);

  // Shoulders rounded cap
  const shoulderBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.29, 6, 12), sleeveMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.scale.set(0.95, 1, 0.9);
  shoulderBar.position.y = 0.55;
  shoulderBar.castShadow = true;
  body.add(shoulderBar);

  // Inner shirt front panel (visible under open jacket)
  if (!opts.backLogoTex) {
    const shirtFront = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.48, 10, 1, false, -0.7, 1.4), shirtMat);
    shirtFront.scale.set(1.0, 1.0, 1.38);
    shirtFront.position.set(0, 0.34, 0.01);
    body.add(shirtFront);
  }

  // Optional Hoodie bunched collar/hood behind neck
  if (opts.hasHood) {
    const hoodRoll = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 16), jacketMat);
    hoodRoll.rotation.x = Math.PI * 0.44;
    hoodRoll.position.set(0, 0.62, -0.025);
    body.add(hoodRoll);
    const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), jacketMat);
    hoodBack.scale.set(1.05, 0.7, 0.65);
    hoodBack.position.set(0, 0.55, -0.115);
    body.add(hoodBack);
    // Subtle hoodie drawstrings
    [-0.04, 0.04].forEach((dx) => {
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), shirtMat);
      str.position.set(dx, 0.51, 0.14);
      body.add(str);
    });
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 14), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.62;
    body.add(collar);
  }

  // Back hoodie logo decal (Muzammil's iconic crown M)
  if (opts.backLogoTex) {
    const logoPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshStandardMaterial({
        map: opts.backLogoTex,
        transparent: true,
        roughness: 0.7,
        depthWrite: false,
      })
    );
    logoPlane.position.set(0, 0.4, -0.156);
    logoPlane.rotation.y = Math.PI;
    body.add(logoPlane);
  }

  // Chest varsity patch (Aariz's crisp 'A')
  if (opts.chestPatchTex) {
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(0.095, 0.095),
      new THREE.MeshStandardMaterial({
        map: opts.chestPatchTex,
        transparent: true,
        roughness: 0.75,
        depthWrite: false,
      })
    );
    patch.position.set(0.11, 0.45, 0.152);
    body.add(patch);
  }

  // Waist ribbing cuff
  const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.154, 0.055, 14), new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.9 }));
  rib.scale.set(1.12, 1, 0.74);
  rib.position.y = 0.06;
  body.add(rib);

  // Subtle glowing accent charm on scarf if explicitly requested
  let scarfGlow: THREE.MeshStandardMaterial | undefined;
  if (opts.hasGlowScarf) {
    scarfGlow = new THREE.MeshStandardMaterial({
      color: opts.accentColor ?? 0xe8b96a,
      emissive: opts.accentColor ?? 0xd9a043,
      emissiveIntensity: 0.3,
      roughness: 0.4,
      metalness: 0.2,
    });
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.025, 0), scarfGlow);
    charm.position.set(-0.09, 0.56, 0.145);
    body.add(charm);
  }

  // Neck + Sculpted Oval Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.13, 12), skinMat);
  neck.position.y = 0.67;
  body.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.855;
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), skinMat);
  cranium.scale.set(0.92, 1.12, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat);
  jaw.scale.set(0.96, 0.88, 0.9);
  jaw.position.set(0, -0.052, 0.022);
  head.add(jaw);

  // Optional neat beard/stubble (Subhan)
  if (opts.hasBeard) {
    const beardMat = new THREE.MeshStandardMaterial({ color: opts.hairColor, roughness: 0.92 });
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.096, 12, 10), beardMat);
    beard.scale.set(0.94, 0.65, 0.86);
    beard.position.set(0, -0.072, 0.026);
    head.add(beard);
  }

  // Ears
  const earGeo = new THREE.SphereGeometry(0.026, 8, 8);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.scale.set(0.55, 1.0, 0.78);
  leftEar.position.set(-0.115, -0.005, -0.008);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.115;
  head.add(leftEar, rightEar);

  // Layered realistic hair volume
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 12), hairMat);
  hairCrown.scale.set(0.96, 0.86, 1.02);
  hairCrown.position.set(0, 0.055, -0.015);
  hairCrown.castShadow = true;
  head.add(hairCrown);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), hairMat);
  hairBack.scale.set(0.95, 0.9, 0.78);
  hairBack.position.set(0, -0.005, -0.045);
  head.add(hairBack);
  // Textured front locks
  [-0.055, 0, 0.055].forEach((hx, idx) => {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), hairMat);
    lock.scale.set(1.15, 0.72, 0.92);
    lock.position.set(hx, 0.115 + (idx === 1 ? 0.015 : 0), 0.075);
    lock.rotation.x = 0.25;
    head.add(lock);
  });

  // Realistic Eyes (sclera + iris) + Brows + Nose + Mouth
  const leftEyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeWhiteMat);
  leftEyeWhite.position.set(-0.042, 0.015, 0.104);
  const rightEyeWhite = leftEyeWhite.clone();
  rightEyeWhite.position.x = 0.042;
  head.add(leftEyeWhite, rightEyeWhite);

  const eyeGeo = new THREE.SphereGeometry(0.015, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.042, 0.015, 0.116);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.042, 0.015, 0.116);
  head.add(leftEye, rightEye);

  const browGeo = new THREE.BoxGeometry(0.044, 0.01, 0.014);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.042, 0.048, 0.114);
  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.042, 0.048, 0.114);
  head.add(leftBrow, rightBrow);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.046, 6), skinMat);
  nose.rotation.x = Math.PI * 0.18;
  nose.position.set(0, -0.012, 0.128);
  head.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.011, 0.012), mouthMat);
  mouth.position.set(0, -0.062, 0.112);
  head.add(mouth);

  // Arms (smooth rounded tapered sleeves + knit cuff + hands)
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.54, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 6, 10), sleeveMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.2, 6, 10), sleeveMat);
    fore.position.y = -0.37;
    fore.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.04, 10), shirtMat);
    cuff.position.y = -0.49;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.545;
    pivot.add(upper, fore, cuff, hand);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.245);
  const rightArm = makeArm(0.245);

  // Legs (smooth tapered jeans/cargo pants + chunky white rubber-soled sneakers)
  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.01, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.28, 6, 10), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.29, 6, 10), pantsMat);
    calf.position.y = -0.54;
    calf.castShadow = true;

    if (opts.hasCargoPockets) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.1), pantsMat);
      pocket.position.set(x < 0 ? -0.088 : 0.088, -0.26, 0.01);
      pivot.add(pocket);
    }

    // Realistic sneaker silhouette
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.13, 6, 10), shoeMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(1.05, 1, 0.78);
    shoeUpper.position.set(0, -0.785, 0.055);
    shoeUpper.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.036, 0.24), soleMat);
    sole.position.set(0, -0.822, 0.052);
    sole.castShadow = true;

    pivot.add(thigh, calf, shoeUpper, sole);
    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.095);
  const rightLeg = makeLeg(0.095);

  root.scale.setScalar(s);

  let currentEmotion: AarizEmotion = 'warm';
  let blinkTimer = 1.8 + Math.random() * 2.5;

  const setExpression = (emotion: AarizEmotion) => {
    currentEmotion = emotion;
    if (emotion === 'laughing' || emotion === 'happy' || emotion === 'proud') {
      mouth.scale.set(1.35, 1.45, 1);
      mouth.position.y = -0.058;
      leftBrow.rotation.z = 0.08;
      rightBrow.rotation.z = -0.08;
      leftBrow.position.y = 0.054;
      rightBrow.position.y = 0.054;
    } else if (emotion === 'worried') {
      mouth.scale.set(0.85, 0.9, 1);
      mouth.position.y = -0.068;
      leftBrow.rotation.z = -0.22;
      rightBrow.rotation.z = 0.22;
      leftBrow.position.y = 0.045;
      rightBrow.position.y = 0.045;
    } else if (emotion === 'curious' || emotion === 'playful') {
      mouth.scale.set(0.95, 1.1, 1);
      leftBrow.rotation.z = 0.18;
      rightBrow.rotation.z = -0.02;
      leftBrow.position.y = 0.056;
      rightBrow.position.y = 0.045;
    } else if (emotion === 'touched') {
      mouth.scale.set(1.15, 1.1, 1);
      leftBrow.rotation.z = -0.14;
      rightBrow.rotation.z = 0.14;
    } else {
      mouth.scale.set(1.05, 1.0, 1);
      leftBrow.rotation.z = 0;
      rightBrow.rotation.z = 0;
      leftBrow.position.y = 0.048;
      rightBrow.position.y = 0.048;
    }
  };
  setExpression(currentEmotion);

  const animate = (dt: number, time: number, mode: 'idle' | 'walk' | 'run' | 'wave' | 'sit' | 'hold') => {
    blinkTimer -= dt;
    const isBlinking = blinkTimer < 0.11;
    if (blinkTimer <= 0) blinkTimer = 2.6 + Math.random() * 2.8;
    const eyeSy = isBlinking ? 0.15 : currentEmotion === 'laughing' ? 0.45 : 1;
    leftEye.scale.y = eyeSy;
    rightEye.scale.y = eyeSy;

    if (mode === 'sit') {
      body.position.y = 0.56;
      leftLeg.rotation.x = -1.45;
      rightLeg.rotation.x = -1.45;
      leftArm.rotation.x = -0.55;
      rightArm.rotation.x = -0.55;
      leftArm.rotation.z = 0;
      rightArm.rotation.z = 0;
      head.rotation.y = Math.sin(time * 0.9) * 0.14;
      head.rotation.x = Math.sin(time * 0.6) * 0.05;
      shadowPlane.visible = false;
      return;
    }
    shadowPlane.visible = true;

    if (mode === 'walk' || mode === 'run') {
      const freq = mode === 'run' ? 11.2 : 6.8;
      const amp = mode === 'run' ? 0.8 : 0.46;
      const swing = Math.sin(time * freq);
      body.position.y = 0.87 + Math.abs(Math.cos(time * freq)) * (mode === 'run' ? 0.068 : 0.03);
      body.rotation.x = mode === 'run' ? 0.14 : 0.04;
      leftLeg.rotation.x = swing * amp;
      rightLeg.rotation.x = -swing * amp;
      leftArm.rotation.x = -swing * amp * 0.82;
      rightArm.rotation.x = swing * amp * 0.82;
      leftArm.rotation.z = 0.09;
      rightArm.rotation.z = -0.09;
      head.rotation.y = Math.sin(time * 1.4) * 0.05;
    } else if (mode === 'wave') {
      body.position.y = 0.87 + Math.sin(time * 2.1) * 0.012;
      body.rotation.x = 0;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      leftArm.rotation.x = 0;
      leftArm.rotation.z = 0.12;
      rightArm.rotation.x = -2.35;
      rightArm.rotation.z = -0.45 + Math.sin(time * 6.5) * 0.28;
      head.rotation.y = Math.sin(time * 1.6) * 0.1;
    } else if (mode === 'hold') {
      body.position.y = 0.87 + Math.sin(time * 2.0) * 0.012;
      body.rotation.x = 0.06;
      leftArm.rotation.x = -1.0;
      rightArm.rotation.x = -1.0;
      leftArm.rotation.z = 0.14;
      rightArm.rotation.z = -0.14;
      head.rotation.y = Math.sin(time * 1.4) * 0.08;
    } else {
      body.position.y = 0.87 + Math.sin(time * 1.8) * 0.011;
      body.rotation.x = 0;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 8, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 8, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, Math.sin(time * 1.3) * 0.035, 8, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -Math.sin(time * 1.3) * 0.035, 8, dt);
      leftArm.rotation.z = 0.11;
      rightArm.rotation.z = -0.11;
      head.rotation.y = Math.sin(time * 0.75) * 0.1;
      head.rotation.x = Math.sin(time * 0.5) * 0.03;
    }
  };

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    mouth,
    leftBrow,
    rightBrow,
    leftEye,
    rightEye,
    scarfGlow,
    setExpression,
    animate,
  };
}

export interface VehicleModel {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  headlights: THREE.SpotLight[];
  headlightMeshes: THREE.MeshStandardMaterial[];
  brakeLightMat: THREE.MeshStandardMaterial;
  driverSeatLocal: THREE.Vector3;
  passengerSeatLocal: THREE.Vector3;
  length: number;
  width: number;
  radius: number;
  setLights: (on: boolean, braking: boolean) => void;
}

function makeWheel(radius: number, width: number, rimColor = 0xd6dce3): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.86, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.18, metalness: 0.94 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.032, radius * 0.92, radius * 0.12), rimMat);
    spoke.rotation.x = (i / 5) * Math.PI;
    g.add(spoke);
  }
  return g;
}

export function createVehicleModel(
  kind: VehicleKind,
  paintColor: number,
  contactShadowTex: THREE.CanvasTexture
): VehicleModel {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x181c21, roughness: 0.65, metalness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2c3a,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 1.5,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e7ec, roughness: 0.14, metalness: 0.96 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff8e2, emissive: 0xffe4a1, emissiveIntensity: 0.35, roughness: 0.15 });
  const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xa61d1d, emissive: 0xff2828, emissiveIntensity: 0.38, roughness: 0.2 });

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const headlights: THREE.SpotLight[] = [];

  let length = 4.55;
  let width = 1.92;
  let driverSeatLocal = new THREE.Vector3(-0.44, 0.52, 0.05);
  let passengerSeatLocal = new THREE.Vector3(0.44, 0.52, 0.05);

  if (kind === 'motorcycle') {
    length = 2.4;
    width = 0.85;
    driverSeatLocal = new THREE.Vector3(0, 0.62, 0.12);
    passengerSeatLocal = new THREE.Vector3(0, 0.68, -0.45);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 1.38), trimMat);
    frame.position.set(0, 0.56, 0);
    frame.castShadow = true;
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 6, 12), paintMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.86, 0.16);
    tank.castShadow = true;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.86), new THREE.MeshStandardMaterial({ color: 0x2f241c, roughness: 0.82 }));
    seat.position.set(0, 0.78, -0.32);
    bodyGroup.add(frame, tank, seat);

    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, 0.38, 0.85);
    const fWheel = makeWheel(0.38, 0.16);
    frontPivot.add(fWheel);
    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.8, 10), chromeMat);
    forkL.position.set(-0.14, 0.32, -0.06);
    forkL.rotation.x = -0.25;
    const forkR = forkL.clone();
    forkR.position.x = 0.14;
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.76, 10), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 0.72, -0.14);
    frontPivot.add(forkL, forkR, handlebar);
    bodyGroup.add(frontPivot);
    frontSteerPivots.push(frontPivot);
    wheels.push(fWheel);

    const rWheel = makeWheel(0.38, 0.18);
    rWheel.position.set(0, 0.38, -0.82);
    bodyGroup.add(rWheel);
    wheels.push(rWheel);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.92, 0.72);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), brakeLightMat);
    tail.position.set(0, 0.76, -0.88);
    bodyGroup.add(lamp, tail);

    const spot = new THREE.SpotLight(0xfff1c9, 0, 34, Math.PI / 6, 0.5, 1.5);
    spot.position.set(0, 0.95, 0.85);
    spot.target.position.set(0, 0.3, 14);
    root.add(spot, spot.target);
    headlights.push(spot);
  } else {
    const isSuv = kind === 'suv';
    const isPickup = kind === 'pickup';
    length = isPickup ? 5.0 : isSuv ? 4.75 : 4.55;
    width = isSuv || isPickup ? 2.02 : 1.9;
    const wheelR = isSuv || isPickup ? 0.44 : 0.36;

    driverSeatLocal = new THREE.Vector3(-0.46, wheelR + 0.52, 0.12);
    passengerSeatLocal = new THREE.Vector3(0.46, wheelR + 0.52, 0.12);

    // Sleek sculpted aerodynamic side silhouette via beveled ExtrudeGeometry
    const profile = new THREE.Shape();
    const halfL = length * 0.5;
    if (isSuv) {
      profile.moveTo(-halfL, 0.14);
      profile.lineTo(halfL, 0.14);
      profile.lineTo(halfL - 0.12, 0.62);
      profile.lineTo(halfL - 1.25, 0.72);
      profile.lineTo(halfL - 1.85, 1.38);
      profile.lineTo(-halfL + 0.35, 1.38);
      profile.lineTo(-halfL + 0.06, 0.72);
      profile.closePath();
    } else if (isPickup) {
      profile.moveTo(-halfL, 0.16);
      profile.lineTo(halfL, 0.16);
      profile.lineTo(halfL - 0.1, 0.66);
      profile.lineTo(halfL - 1.3, 0.76);
      profile.lineTo(halfL - 1.85, 1.36);
      profile.lineTo(-0.35, 1.36);
      profile.lineTo(-0.48, 0.72);
      profile.lineTo(-halfL + 0.08, 0.72);
      profile.closePath();
    } else {
      // Sleek modern touring sedan silhouette
      profile.moveTo(-halfL, 0.12);
      profile.lineTo(halfL, 0.12);
      profile.lineTo(halfL - 0.14, 0.52);
      profile.lineTo(halfL - 1.28, 0.62);
      profile.lineTo(halfL - 1.98, 1.14);
      profile.lineTo(-halfL + 1.35, 1.14);
      profile.lineTo(-halfL + 0.68, 0.66);
      profile.lineTo(-halfL + 0.08, 0.56);
      profile.closePath();
    }

    const bodyGeo = new THREE.ExtrudeGeometry(profile, {
      depth: width - 0.24,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    // Align extruded X->Z forward length properly
    bodyGeo.translate(0, 0, -(width - 0.24) * 0.5);
    bodyGeo.rotateY(-Math.PI / 2);

    const chassis = new THREE.Mesh(bodyGeo, paintMat);
    chassis.position.y = wheelR * 0.72;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    // Lower dark rocker skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.18, length - 0.16), trimMat);
    skirt.position.y = wheelR * 0.72 + 0.14;
    bodyGroup.add(skirt);

    // Reflective dark greenhouse glass wrap
    const glassZ = isPickup ? 0.45 : isSuv ? -0.18 : -0.16;
    const glassLen = isPickup ? 1.55 : isSuv ? 2.65 : 2.15;
    const glassH = isSuv || isPickup ? 0.54 : 0.46;
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, glassH, glassLen), glassMat);
    glassBox.position.set(0, wheelR * 0.72 + (isSuv || isPickup ? 1.04 : 0.88), glassZ);
    bodyGroup.add(glassBox);

    // Chrome front grille & bumpers
    const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.2, 0.08), chromeMat);
    grille.position.set(0, wheelR * 0.72 + 0.34, halfL + 0.06);
    bodyGroup.add(grille);

    // Headlight LED bars & taillight strip
    [-width * 0.34, width * 0.34].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.08), headlightMat);
      hl.position.set(x, wheelR * 0.72 + 0.42, halfL + 0.05);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), brakeLightMat);
      tl.position.set(x, wheelR * 0.72 + 0.44, -halfL - 0.05);
      bodyGroup.add(hl, tl);

      const spot = new THREE.SpotLight(0xfff0c2, 0, 42, Math.PI / 5.5, 0.55, 1.4);
      spot.position.set(x, wheelR + 0.45, halfL + 0.15);
      spot.target.position.set(x * 0.7, 0.25, 18);
      root.add(spot, spot.target);
      headlights.push(spot);
    });

    // Side mirrors
    [-width * 0.52, width * 0.52].forEach((x) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), trimMat);
      mirror.position.set(x, wheelR * 0.72 + 0.78, glassZ + glassLen * 0.4);
      bodyGroup.add(mirror);
    });

    // Wheels
    const axZ = length * 0.31;
    const axX = width * 0.5 - 0.08;
    [
      { x: -axX, z: axZ, front: true },
      { x: axX, z: axZ, front: true },
      { x: -axX, z: -axZ, front: false },
      { x: axX, z: -axZ, front: false },
    ].forEach(({ x, z, front }) => {
      const w = makeWheel(wheelR, 0.26);
      if (front) {
        const pivot = new THREE.Group();
        pivot.position.set(x, wheelR, z);
        pivot.add(w);
        root.add(pivot);
        frontSteerPivots.push(pivot);
      } else {
        w.position.set(x, wheelR, z);
        root.add(w);
      }
      wheels.push(w);
    });
  }

  // Ground contact shadow decal
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.2, length + 1.2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  const setLights = (on: boolean, braking: boolean) => {
    headlightMat.emissiveIntensity = on ? 2.4 : 0.35;
    headlights.forEach((s) => {
      s.intensity = on ? 36 : 0;
    });
    brakeLightMat.emissiveIntensity = braking ? 2.4 : on ? 0.85 : 0.32;
  };

  return {
    root,
    bodyGroup,
    wheels,
    frontSteerPivots,
    headlights,
    headlightMeshes: [headlightMat],
    brakeLightMat,
    driverSeatLocal,
    passengerSeatLocal,
    length,
    width,
    radius: Math.max(width, length * 0.65) * 0.65,
    setLights,
  };
}

/** Build the iconic monumental Town Square Obelisk + raised ashlar planter + mossy boulder + flowers. */
export function createTownObeliskPlaza(tex: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.darkStone,
    normalMap: tex.stoneNormal,
    color: 0xa6a19a,
    roughness: 0.8,
    metalness: 0.04,
  });
  const obeliskMat = new THREE.MeshStandardMaterial({
    map: tex.plaster,
    color: 0xbab4ab,
    roughness: 0.72,
    metalness: 0.05,
  });

  // Circular raised ashlar planter retaining wall + cap lip
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.65, 1.05, 32), stoneMat);
  wall.position.y = 0.52;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const cap = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.24, 10, 32), obeliskMat);
  cap.rotation.x = Math.PI / 2;
  cap.position.y = 1.06;
  cap.castShadow = true;
  g.add(cap);

  // Dark soil bed inside planter
  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(4.15, 4.15, 0.2, 24),
    new THREE.MeshStandardMaterial({ color: 0x382d22, roughness: 0.96 })
  );
  soil.position.y = 0.95;
  g.add(soil);

  // Tall tapered cut-stone Obelisk monument
  const obeliskBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.38, 1.6, 8), stoneMat);
  obeliskBase.position.y = 1.75;
  obeliskBase.castShadow = true;
  g.add(obeliskBase);

  const obeliskShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 1.08, 16.5, 4), obeliskMat);
  obeliskShaft.position.y = 10.6;
  obeliskShaft.rotation.y = Math.PI / 4;
  obeliskShaft.castShadow = true;
  obeliskShaft.receiveShadow = true;
  g.add(obeliskShaft);

  const pyramidion = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.65, 4), obeliskMat);
  pyramidion.position.y = 19.65;
  pyramidion.rotation.y = Math.PI / 4;
  pyramidion.castShadow = true;
  g.add(pyramidion);

  // Natural mossy boulder nestled on front face of obelisk
  const boulder = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.45, 1),
    new THREE.MeshStandardMaterial({ map: tex.darkStone, color: 0x6b6659, roughness: 0.92 })
  );
  boulder.scale.set(1.05, 1.35, 0.85);
  boulder.position.set(0.1, 2.25, 1.25);
  boulder.castShadow = true;
  boulder.receiveShadow = true;
  g.add(boulder);

  // Lush planter shrubs & vibrant golden/orange/white wildflowers
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x36522e, roughness: 0.9 });
  const flowerColors = [0xf2b949, 0xe87b35, 0xf2ece1, 0x9ab858];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 2.0 + (i % 3) * 0.78;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.14, 0), shrubMat);
    bush.position.set(Math.cos(a) * r, 1.22 + (i % 2) * 0.12, Math.sin(a) * r);
    bush.scale.set(1.15, 0.72, 1.1);
    bush.castShadow = true;
    g.add(bush);
  }
  for (let i = 0; i < 38; i++) {
    const a = (i / 38) * Math.PI * 2 + 0.1;
    const r = 2.4 + Math.sin(i * 4.2) * 1.1;
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.14 + (i % 2) * 0.05, 6, 6),
      new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.75 })
    );
    bloom.position.set(Math.cos(a) * r, 1.52 + (i % 3) * 0.12, Math.sin(a) * r);
    g.add(bloom);
  }

  return g;
}

/** Build a modern two-story stone-and-glass Solmere building with warm interior glow & concrete overhang. */
export function createTownBuilding(
  opts: {
    w: number;
    h: number;
    d: number;
    wallColor: number;
    roofColor: number;
    trimColor?: number;
    awningColor?: number;
    signText?: string;
    pitchedRoof?: boolean;
  },
  tex: TextureBundle
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.plaster,
    color: opts.wallColor,
    roughness: 0.82,
    metalness: 0.03,
  });
  const baseStoneMat = new THREE.MeshStandardMaterial({
    map: tex.darkStone,
    normalMap: tex.stoneNormal,
    color: 0x8f8a82,
    roughness: 0.88,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: tex.roofTile,
    color: opts.roofColor,
    roughness: 0.72,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: opts.trimColor ?? 0x232930,
    roughness: 0.42,
    metalness: 0.45,
  });
  const winMat = new THREE.MeshPhysicalMaterial({
    color: 0xffdfa8,
    emissive: 0xebaa4a,
    emissiveIntensity: 0.72,
    roughness: 0.15,
    metalness: 0.15,
    clearcoat: 0.8,
  });

  // Grounded stone foundation plinth
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.5, 1.4, opts.d + 0.5), baseStoneMat);
  foundation.position.y = -0.3;
  foundation.receiveShadow = true;
  g.add(foundation);

  // Lower architectural stone band + upper stucco
  const walls = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), wallMat);
  walls.position.y = opts.h * 0.5;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.12, 1.35, opts.d + 0.12), baseStoneMat);
  lowerTrim.position.y = 0.68;
  g.add(lowerTrim);

  // Roof — modern cantilevered overhang OR refined pitched slate roof
  if (opts.pitchedRoof === false) {
    const overhang = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 1.3, 0.45, opts.d + 1.3), trimMat);
    overhang.position.y = opts.h + 0.18;
    overhang.castShadow = true;
    g.add(overhang);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(opts.w - 0.3, 0.7, opts.d - 0.3), wallMat);
    parapet.position.y = opts.h + 0.65;
    g.add(parapet);
  } else {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 1.1, 0.28, opts.d + 1.1), trimMat);
    eave.position.y = opts.h + 0.05;
    eave.castShadow = true;
    g.add(eave);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.hypot(opts.w, opts.d) * 0.55, opts.h * 0.42, 4),
      roofMat
    );
    roof.position.y = opts.h + opts.h * 0.22;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((opts.w / Math.max(opts.w, opts.d)) * 1.18, 1, (opts.d / Math.max(opts.w, opts.d)) * 1.18);
    roof.castShadow = true;
    g.add(roof);
  }

  // Recessed glass front door + exterior sconces
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.7, 0.26), trimMat);
  doorFrame.position.set(0, 1.35, opts.d * 0.5 + 0.02);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.45, 0.16), winMat);
  door.position.set(0, 1.25, opts.d * 0.5 + 0.08);
  g.add(doorFrame, door);

  [-1.25, 1.25].forEach((sx) => {
    const sconce = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.34, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xffe4ad, emissive: 0xffb84d, emissiveIntensity: 1.8 })
    );
    sconce.position.set(sx, 2.35, opts.d * 0.5 + 0.15);
    g.add(sconce);
  });

  // Large dark-mullioned glowing front windows
  const winCount = Math.max(2, Math.floor(opts.w / 3.6));
  for (let i = 0; i < winCount; i++) {
    const wx = (i - (winCount - 1) * 0.5) * 3.1;
    if (Math.abs(wx) < 1.5) continue;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.1, 0.16), trimMat);
    frame.position.set(wx, 2.35, opts.d * 0.5 + 0.02);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.85, 0.18), winMat);
    pane.position.set(wx, 2.35, opts.d * 0.5 + 0.04);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.22), trimMat);
    mullion.position.set(wx, 2.35, opts.d * 0.5 + 0.06);
    g.add(frame, pane, mullion);
  }

  // Upper floor windows on tall buildings
  if (opts.h >= 5.2) {
    for (let i = 0; i < 3; i++) {
      const wx = (i - 1) * (opts.w * 0.28);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.16), winMat);
      pane.position.set(wx, opts.h - 1.4, opts.d * 0.5 + 0.05);
      g.add(pane);
    }
  }

  // Side windows
  [-1, 1].forEach((side) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 2.2), winMat);
    pane.position.set(side * (opts.w * 0.5 + 0.04), 2.35, 0);
    g.add(pane);
  });

  // Awning
  if (opts.awningColor) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(opts.w * 0.88, 0.2, 2.2),
      new THREE.MeshStandardMaterial({ color: opts.awningColor, roughness: 0.65 })
    );
    awning.position.set(0, 3.35, opts.d * 0.5 + 1.05);
    awning.rotation.x = 0.16;
    awning.castShadow = true;
    g.add(awning);
  }

  // crisp sign board
  if (opts.signText) {
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 128;
    const ctx = sc.getContext('2d')!;
    ctx.fillStyle = '#182029';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e8b96a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fff1d6';
    ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.signText, 256, 66);
    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(opts.w * 0.72, 6.2), 1.25, 0.2),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffe4ad, emissiveIntensity: 0.35, roughness: 0.4 })
    );
    signMesh.position.set(0, opts.h - 0.55, opts.d * 0.5 + 0.22);
    g.add(signMesh);
  }

  return g;
}

/** Build the glowing blue & orange Apex Fuel Station canopy + pumps. */
export function createFuelCanopy(tex: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const fasciaMat = new THREE.MeshStandardMaterial({
    map: tex.fuelSign,
    emissiveMap: tex.fuelSign,
    emissive: 0xffffff,
    emissiveIntensity: 0.75,
    roughness: 0.32,
  });
  const soffitMat = new THREE.MeshStandardMaterial({ color: 0xe6eaf0, roughness: 0.4, metalness: 0.2 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd64820, roughness: 0.35, metalness: 0.25 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xfff7e6, emissive: 0xffe7ba, emissiveIntensity: 2.2 });

  // Main canopy box + glowing signage front/back
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.15, 6.6), soffitMat);
  roof.position.y = 4.65;
  roof.castShadow = true;
  g.add(roof);

  const redStripe = new THREE.Mesh(new THREE.BoxGeometry(11.75, 0.26, 6.75), redMat);
  redStripe.position.y = 4.18;
  g.add(redStripe);

  [3.33, -3.33].forEach((zOff) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.1), fasciaMat);
    sign.position.set(0, 4.72, zOff);
    if (zOff < 0) sign.rotation.y = Math.PI;
    g.add(sign);
  });

  // Glowing canopy downlights & warm wash onto wet ground
  [-3.2, 0, 3.2].forEach((lx) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.8), ledMat);
    panel.position.set(lx, 4.04, 0);
    g.add(panel);
  });
  const canopyLight = new THREE.PointLight(0xffdfb0, 26, 26, 1.4);
  canopyLight.position.set(0, 3.8, 0);
  g.add(canopyLight);

  // Steel pillars
  [-4.4, 4.4].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.1, 0.45), redMat);
    col.position.set(px, 2.05, 0);
    col.castShadow = true;
    g.add(col);
  });

  // Detailed multi-part fuel pumps on concrete island
  const island = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.24, 1.6), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.85 }));
  island.position.y = 0.12;
  g.add(island);
  [-2.2, 2.2].forEach((px) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.65), soffitMat);
    body.position.set(px, 1.18, 0);
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.68), redMat);
    cap.position.set(px, 2.15, 0);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.42, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x2a6fb5, emissive: 0x1a5696, emissiveIntensity: 0.9 })
    );
    screen.position.set(px, 1.55, 0);
    g.add(body, cap, screen);
  });

  return g;
}

/** Build a warm glowing classic alpine street lamp post. */
export function createStreetLamp(): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.42, metalness: 0.82 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 5.4, 10), poleMat);
  pole.position.y = 2.7;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.1), poleMat);
  arm.position.set(0.5, 5.2, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 10), poleMat);
  cap.position.set(1.0, 5.08, 0);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffefd0,
    emissive: 0xffb84d,
    emissiveIntensity: 1.5,
    roughness: 0.18,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bulbMat);
  bulb.position.set(1.0, 4.9, 0);
  const light = new THREE.PointLight(0xffcb78, 18, 26, 1.6);
  light.position.set(1.0, 4.75, 0);
  group.add(pole, arm, cap, bulb, light);
  return { group, bulbMat, light };
}

export function createBlackwoodMansion(tex: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.darkStone, normalMap: tex.stoneNormal, color: 0x5d5e63, roughness: 0.86 });
  const plasterMat = new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0x9b9790, roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roofTile, color: 0x262b33, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.55, metalness: 0.3 });
  const windowLit = new THREE.MeshStandardMaterial({ color: 0xe6b56d, emissive: 0xb8762a, emissiveIntensity: 0.65, roughness: 0.18 });
  const windowDark = new THREE.MeshStandardMaterial({ color: 0x1b222a, roughness: 0.2, metalness: 0.45 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 15), stoneMat);
  base.position.y = -0.2;
  base.receiveShadow = true;
  g.add(base);

  const centerBlock = new THREE.Mesh(new THREE.BoxGeometry(12, 9.2, 11), plasterMat);
  centerBlock.position.y = 4.6;
  centerBlock.castShadow = true;
  centerBlock.receiveShadow = true;
  g.add(centerBlock);

  [-8.5, 8.5].forEach((x) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6, 7.2, 9.5), plasterMat);
    wing.position.set(x, 3.6, -0.4);
    wing.castShadow = true;
    wing.receiveShadow = true;
    const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.8, 4), roofMat);
    wingRoof.rotation.y = Math.PI / 4;
    wingRoof.scale.set(0.95, 1, 1.32);
    wingRoof.position.set(x, 9.0, -0.4);
    wingRoof.castShadow = true;
    g.add(wing, wingRoof);
  });

  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(10.2, 4.8, 4), roofMat);
  mainRoof.rotation.y = Math.PI / 4;
  mainRoof.scale.set(1.18, 1, 1.05);
  mainRoof.position.y = 11.4;
  mainRoof.castShadow = true;
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 4.2, 8), stoneMat);
  turret.position.set(0, 12.2, -1);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.85, 3.6, 8), roofMat);
  spire.position.set(0, 15.8, -1);
  g.add(mainRoof, turret, spire);

  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 3.4), trimMat);
  porticoRoof.position.set(0, 4.6, 6.8);
  porticoRoof.castShadow = true;
  g.add(porticoRoof);
  [-2.8, -1.0, 1.0, 2.8].forEach((x) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 12), plasterMat);
    col.position.set(x, 2.3, 8.1);
    col.castShadow = true;
    g.add(col);
  });

  const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.4, 0.25), new THREE.MeshStandardMaterial({ map: tex.wood, color: 0x3b2618, roughness: 0.78 }));
  door.position.set(0, 1.8, 5.55);
  g.add(door);

  [
    [-4, 3.0], [4, 3.0], [-4, 6.8], [0, 6.8], [4, 6.8],
    [-8.5, 2.8], [8.5, 2.8], [-8.5, 5.6], [8.5, 5.6],
  ].forEach(([x, y], idx) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.16), idx === 3 || idx === 6 ? windowLit : windowDark);
    pane.position.set(x, y, Math.abs(x) > 6 ? 4.35 : 5.54);
    g.add(pane);
  });

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.55, metalness: 0.8 });
  [-1, 1].forEach((side) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 2.1, 0.45), fenceMat);
    wall.position.set(side * 8.2, 1.0, 15);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 1.2), stoneMat);
    pillar.position.set(side * 3.1, 1.9, 15);
    pillar.castShadow = true;
    g.add(wall, pillar);
  });
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 0.6), fenceMat);
  archTop.position.set(0, 3.7, 15);
  g.add(archTop);

  return g;
}

export function createObservatory(tex: TextureBundle): { group: THREE.Group; dome: THREE.Group } {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.darkStone, normalMap: tex.stoneNormal, color: 0x7b8087, roughness: 0.84 });
  const plasterMat = new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0xcbd1d6, roughness: 0.68 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x456b64, roughness: 0.35, metalness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.45, metalness: 0.72 });

  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.8, 1.6, 24), stoneMat);
  terrace.position.y = -0.1;
  terrace.receiveShadow = true;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 9.2, 20), plasterMat);
  tower.position.y = 4.6;
  tower.castShadow = true;
  tower.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.85, 0.35, 10, 28), trimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 9.2;
  group.add(terrace, tower, ring);

  const dome = new THREE.Group();
  dome.position.y = 9.2;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(5.7, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), copperMat);
  shell.castShadow = true;
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 7.6, 12), trimMat);
  scope.rotation.x = Math.PI * 0.32;
  scope.position.set(0, 2.8, 3.2);
  dome.add(shell, scope);
  group.add(dome);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 1.0), trimMat);
  consoleBox.position.set(0, 1.45, 8.2);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.72, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x62d0ff, emissive: 0x2692c4, emissiveIntensity: 1.0, roughness: 0.25 })
  );
  screen.position.set(0, 1.85, 8.7);
  screen.rotation.x = -0.35;
  group.add(consoleBox, screen);

  return { group, dome };
}

export function createEchoVaultCave(tex: TextureBundle): {
  group: THREE.Group;
  coreRing: THREE.Mesh;
  blastDoor: THREE.Mesh;
} {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ map: tex.darkStone, normalMap: tex.stoneNormal, color: 0x3b3f46, roughness: 0.94 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x454e59, roughness: 0.42, metalness: 0.78 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x66e0d4,
    emissive: 0x1ea399,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.1,
  });

  [-5.2, 5.2].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.DodecahedronGeometry(4.4, 1), rockMat);
    pillar.position.set(x, 2.8, 0);
    pillar.scale.set(1.0, 1.5, 1.2);
    pillar.castShadow = true;
    group.add(pillar);
  });
  const lintel = new THREE.Mesh(new THREE.DodecahedronGeometry(5.2, 1), rockMat);
  lintel.position.set(0, 7.6, -1.2);
  lintel.scale.set(1.65, 0.72, 1.35);
  lintel.castShadow = true;
  group.add(lintel);

  const chamberFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 16), rockMat);
  chamberFloor.position.set(0, -0.5, -7);
  chamberFloor.receiveShadow = true;
  group.add(chamberFloor);

  const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(5.8, 5.2, 0.6), steelMat);
  blastDoor.position.set(0, 2.6, -2.5);
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 12, 32), crystalMat);
  coreRing.position.set(0, 3.0, -9.2);
  const coreLight = new THREE.PointLight(0x4be3d6, 26, 26, 1.5);
  coreLight.position.set(0, 3.4, -7.2);
  group.add(blastDoor, coreRing, coreLight);

  [
    [-4.1, 0.8, 1.2], [4.1, 0.9, 1.0], [-4.8, 1.2, -7.2], [4.8, 1.0, -7.6], [0, 0.6, -11.5],
  ].forEach(([x, y, z], idx) => {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.45 + (idx % 2) * 0.15, 2.1 + (idx % 3) * 0.4, 5), crystalMat);
    spike.position.set(x, y, z);
    spike.rotation.z = x < 0 ? -0.25 : 0.25;
    group.add(spike);
  });

  return { group, coreRing, blastDoor };
}
