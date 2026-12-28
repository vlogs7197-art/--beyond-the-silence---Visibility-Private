import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Tree } from '@dgreenheck/ez-tree';
import type { AarizEmotion } from './types';
import type { ArticulatedCharacter, VehicleModel } from './models';
import type { QualityProfile } from './quality';

export interface Stage2Assets {
  hdrEnvMap: THREE.Texture | null;
  rpmTemplate: GLTF | null;
  xbotTemplate: GLTF | null;
  ferrariTemplate: GLTF | null;
  facadeTemplate: GLTF | null;
  streetLampTemplate: GLTF | null;
  boulderTemplate: GLTF | null;
  benchTemplate: GLTF | null;
  bushTemplate: GLTF | null;
  cobblePbr: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } | null;
  asphaltPbr: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } | null;
  loadedAssets: string[];
  errors: string[];
}

export interface LoadProgressInfo {
  progress: number;
  status: string;
  loadedAssets: string[];
  errors: string[];
}

/**
 * Loads all licensed local Stage 2 3D assets (GLB/glTF, Draco-compressed vehicle,
 * HDRI sunset environment, and 1K scanned PBR ground maps) with local Draco/KTX2
 * decoders, granular progress tracking, and graceful per-asset fallback.
 */
export async function loadStage2Assets(
  renderer: THREE.WebGLRenderer,
  profile: QualityProfile,
  onProgress?: (info: LoadProgressInfo) => void
): Promise<Stage2Assets> {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');
  dracoLoader.preload();

  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('/basis/');
  ktx2Loader.detectSupport(renderer);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setKTX2Loader(ktx2Loader);

  const hdrLoader = new HDRLoader();
  const texLoader = new THREE.TextureLoader();

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const loadedAssets: string[] = [];
  const errors: string[] = [];
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), profile.maxAnisotropy);
  const totalSteps =
    6 +
    (profile.loadFacadeBuilding ? 1 : 0) +
    (profile.loadHeavyProps ? 3 : 0);
  let completedSteps = 0;

  const emit = (status: string) => {
    const pct = Math.min(100, Math.round((completedSteps / Math.max(1, totalSteps)) * 100));
    onProgress?.({ progress: pct, status, loadedAssets: [...loadedAssets], errors: [...errors] });
  };

  const loadGltfSafe = async (url: string, label: string): Promise<GLTF | null> => {
    try {
      const gltf = await gltfLoader.loadAsync(url);
      loadedAssets.push(label);
      completedSteps++;
      emit(`Loaded ${label}`);
      return gltf;
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
      completedSteps++;
      emit(`Skipped ${label}`);
      return null;
    }
  };

  const loadPbrTriple = async (
    basePath: string,
    label: string,
    repeatX: number,
    repeatY: number
  ) => {
    try {
      const [map, normalMap, roughnessMap] = await Promise.all([
        texLoader.loadAsync(`${basePath}_diff.jpg`),
        texLoader.loadAsync(`${basePath}_nor_gl.jpg`),
        texLoader.loadAsync(`${basePath}_rough.jpg`),
      ]);
      map.colorSpace = THREE.SRGBColorSpace;
      [map, normalMap, roughnessMap].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repeatX, repeatY);
        t.anisotropy = maxAniso;
        t.needsUpdate = true;
      });
      loadedAssets.push(label);
      completedSteps++;
      emit(`Loaded ${label}`);
      return { map, normalMap, roughnessMap };
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
      completedSteps++;
      emit(`Skipped ${label}`);
      return null;
    }
  };

  emit(`Loading ${profile.label} assets...`);

  // 1. Real Poly Haven CC0 Sunset HDRI environment
  let hdrEnvMap: THREE.Texture | null = null;
  try {
    const hdrTex = await hdrLoader.loadAsync('/assets/hdr/golden_town_1k.hdr');
    hdrTex.mapping = THREE.EquirectangularReflectionMapping;
    hdrEnvMap = pmrem.fromEquirectangular(hdrTex).texture;
    hdrTex.dispose();
    loadedAssets.push('Poly Haven HDRI: golden_town_1k.hdr (CC0)');
  } catch (err) {
    errors.push(`HDRI: ${err instanceof Error ? err.message : String(err)}`);
  }
  completedSteps++;
  emit('Loaded sunset HDRI reflections');

  // 2. Always load core hero characters, Draco Ferrari, streetlamp & scanned PBR ground maps
  const [
    rpmTemplate,
    xbotTemplate,
    ferrariTemplate,
    facadeTemplate,
    streetLampTemplate,
    boulderTemplate,
    benchTemplate,
    bushTemplate,
    cobblePbr,
    asphaltPbr,
  ] = await Promise.all([
    loadGltfSafe('/assets/models/readyplayer.me.glb', 'Rigged Character: readyplayer.me.glb (MIT)'),
    loadGltfSafe('/assets/models/Xbot.glb', 'Mixamo Motion Pack: Xbot.glb (MIT)'),
    loadGltfSafe('/assets/models/ferrari.glb', 'Draco Vehicle: ferrari.glb (MIT)'),
    profile.loadFacadeBuilding
      ? loadGltfSafe('/assets/models/facade/modular_urban_apartments_facade.gltf', 'Architecture: modular_urban_apartments_facade.gltf (CC0)')
      : Promise.resolve(null),
    loadGltfSafe('/assets/models/street_lamp/street_lamp_01.gltf', 'Street Lamp: street_lamp_01.gltf (CC0)'),
    profile.loadHeavyProps
      ? loadGltfSafe('/assets/models/boulder/boulder_01.gltf', 'Mossy Boulder: boulder_01.gltf (CC0)')
      : Promise.resolve(null),
    profile.loadHeavyProps
      ? loadGltfSafe('/assets/models/bench/painted_wooden_bench.gltf', 'Plaza Bench: painted_wooden_bench.gltf (CC0)')
      : Promise.resolve(null),
    profile.loadHeavyProps
      ? loadGltfSafe('/assets/models/bush/wild_rooibos_bush.gltf', 'Shrub: wild_rooibos_bush.gltf (CC0)')
      : Promise.resolve(null),
    loadPbrTriple('/assets/textures/cobble/cobblestone_floor_01', 'PBR Cobblestone (1K CC0)', 6, 6),
    loadPbrTriple('/assets/textures/asphalt/asphalt_02', 'PBR Asphalt (1K CC0)', 2, 16),
  ]);

  pmrem.dispose();
  dracoLoader.dispose();
  ktx2Loader.dispose();

  return {
    hdrEnvMap,
    rpmTemplate,
    xbotTemplate,
    ferrariTemplate,
    facadeTemplate,
    streetLampTemplate,
    boulderTemplate,
    benchTemplate,
    bushTemplate,
    cobblePbr,
    asphaltPbr,
    loadedAssets,
    errors,
  };
}

function findFirstSkinnedMesh(obj: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  obj.traverse((child) => {
    if (!found && (child as THREE.SkinnedMesh).isSkinnedMesh) {
      found = child as THREE.SkinnedMesh;
    }
  });
  return found;
}

/**
 * Retargets Mixamo skeletal animations from Xbot.glb onto a cloned ReadyPlayerMe
 * 67-joint rigged human model and wraps it inside the game's ArticulatedCharacter interface.
 */
export function createRiggedCharacterFromGltf(
  rpmTemplate: GLTF,
  xbotTemplate: GLTF,
  opts: {
    name: string;
    topColor: number;
    bottomColor: number;
    shoeColor: number;
    skinTint?: number;
    hairColor?: number;
    showBeard?: boolean;
    showHeadwear?: boolean;
    hasGlowScarf?: boolean;
    backLogoTex?: THREE.Texture;
    scale?: number;
  },
  contactShadowTex: THREE.CanvasTexture
): ArticulatedCharacter {
  const root = new THREE.Group();
  root.name = opts.name;

  // Ground contact shadow decal beneath shoes
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Clone the rigged humanoid preserving skeleton bindings
  const cloned = SkeletonUtils.clone(rpmTemplate.scene);
  const scale = opts.scale ?? 1.02;
  cloned.scale.setScalar(scale);
  root.add(cloned);

  // Find bones & customize PBR materials
  const boneMap = new Map<string, THREE.Bone>();
  cloned.traverse((child) => {
    if ((child as THREE.Bone).isBone) {
      boneMap.set(child.name, child as THREE.Bone);
    }
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const matName = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name).join(',')
        : mesh.material?.name || '';

      if (matName.includes('Beard') || mesh.name.includes('Beard')) {
        mesh.visible = Boolean(opts.showBeard);
      }
      if (matName.includes('Headwear') || mesh.name === 'Mesh') {
        mesh.visible = opts.showHeadwear !== false;
      }

      if (!Array.isArray(mesh.material) && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        if (matName.includes('Outfit_Top')) {
          mat.color = new THREE.Color(opts.topColor);
          mat.roughness = 0.78;
          mat.metalness = 0.05;
        } else if (matName.includes('Outfit_Bottom')) {
          mat.color = new THREE.Color(opts.bottomColor);
          mat.roughness = 0.86;
        } else if (matName.includes('Outfit_Footwear')) {
          mat.color = new THREE.Color(opts.shoeColor);
          mat.roughness = 0.44;
          mat.metalness = 0.06;
        } else if (matName.includes('Headwear') && opts.hairColor !== undefined) {
          mat.color = new THREE.Color(opts.hairColor);
          mat.roughness = 0.82;
        } else if (matName.includes('Skin') && opts.skinTint !== undefined) {
          mat.color = new THREE.Color(opts.skinTint);
          mat.roughness = 0.56;
        } else if (matName.includes('Beard') && opts.hairColor !== undefined) {
          mat.color = new THREE.Color(opts.hairColor);
        }
        mat.envMapIntensity = 0.9;
        mesh.material = mat;
      }
    }
  });

  // Ground model accurately using bounding box
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  if (Number.isFinite(box.min.y)) {
    cloned.position.y -= box.min.y;
  }

  // Optional back logo decal attached cleanly to Spine2 bone (Muzammil's crown-M emblem)
  const spine2 = boneMap.get('Spine2');
  if (opts.backLogoTex && spine2) {
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.19, 0.19),
      new THREE.MeshStandardMaterial({
        map: opts.backLogoTex,
        transparent: true,
        roughness: 0.75,
        depthWrite: false,
      })
    );
    logo.position.set(0, 0.07, -0.145);
    logo.rotation.y = Math.PI;
    spine2.add(logo);
  }

  // Optional glowing pendant scarf for Aariz
  let scarfGlow: THREE.MeshStandardMaterial | undefined;
  const neckBone = boneMap.get('Neck');
  if (opts.hasGlowScarf && neckBone) {
    scarfGlow = new THREE.MeshStandardMaterial({
      color: 0x4ae3d4,
      emissive: 0x22c8c0,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 8, 18), scarfGlow);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.02, 0);
    neckBone.add(collar);
  }

  // Retarget Mixamo clips from Xbot.glb -> ReadyPlayerMe 67-joint skeleton
  const targetSkinned = findFirstSkinnedMesh(cloned);
  const sourceSceneClone = SkeletonUtils.clone(xbotTemplate.scene);
  sourceSceneClone.updateMatrixWorld(true);
  const sourceSkinned = findFirstSkinnedMesh(sourceSceneClone);

  const mixer = new THREE.AnimationMixer(cloned);
  const actions: Record<string, THREE.AnimationAction> = {};

  if (targetSkinned && sourceSkinned) {
    const nameMap: Record<string, string> = {};
    targetSkinned.skeleton.bones.forEach((b) => {
      nameMap[b.name] = `mixamorig:${b.name}`;
    });

    const wanted = ['idle', 'walk', 'run', 'agree', 'headShake'];
    for (const clipName of wanted) {
      const srcClip = THREE.AnimationClip.findByName(xbotTemplate.animations, clipName);
      if (!srcClip) continue;
      try {
        const retargeted = SkeletonUtils.retargetClip(targetSkinned, sourceSkinned, srcClip, {
          hip: 'mixamorig:Hips',
          names: nameMap,
          preserveBoneMatrix: true,
          preserveHipPosition: true,
          useFirstFramePosition: false,
          fps: 30,
        });
        retargeted.name = clipName;
        // Filter out any NaN tracks and keep root Hips height grounded cleanly
        retargeted.tracks = retargeted.tracks.filter((t) => {
          for (let i = 0; i < t.values.length; i++) {
            if (!Number.isFinite(t.values[i])) return false;
          }
          return true;
        });
        const act = mixer.clipAction(retargeted);
        act.enabled = true;
        if (clipName === 'agree' || clipName === 'headShake') {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = false;
        } else {
          act.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions[clipName] = act;
      } catch {
        // Skip incompatible clip gracefully
      }
    }
  }

  let activeClipName = 'idle';
  if (actions['idle']) {
    actions['idle'].play();
  }

  // Bone references for skeletal wave gesture & head look/emotion expression
  const rightArm = boneMap.get('RightArm');
  const rightForeArm = boneMap.get('RightForeArm');
  const headBone = boneMap.get('Head');
  const _qTmp = new THREE.Quaternion();
  const _eTmp = new THREE.Euler();

  // Compatibility dummy nodes to satisfy ArticulatedCharacter interface without affecting rendering
  const dummyGroup = new THREE.Group();
  const dummyMesh = new THREE.Mesh();

  let currentEmotion: AarizEmotion = 'warm';
  let emotionTimer = 0;

  const setExpression = (emotion: AarizEmotion) => {
    currentEmotion = emotion;
    emotionTimer = 1.6;
    if (scarfGlow) {
      const palette: Record<AarizEmotion, number> = {
        warm: 0x4ae3d4,
        happy: 0x5be3d1,
        laughing: 0xf4c25e,
        curious: 0x7cb8ff,
        worried: 0xf27b68,
        touched: 0xc29ff5,
        proud: 0x8ee59b,
        playful: 0xffb36b,
      };
      scarfGlow.emissive.setHex(palette[emotion] ?? 0x4ae3d4);
      scarfGlow.emissiveIntensity = emotion === 'worried' ? 1.15 : 0.72;
    }
    if ((emotion === 'happy' || emotion === 'proud' || emotion === 'laughing') && actions['agree']) {
      actions['agree'].reset().fadeIn(0.2).play();
    } else if (emotion === 'worried' && actions['headShake']) {
      actions['headShake'].reset().fadeIn(0.2).play();
    }
  };

  const switchAction = (nextName: string) => {
    const targetName = actions[nextName] ? nextName : 'idle';
    if (targetName === activeClipName) return;
    const prev = actions[activeClipName];
    const next = actions[targetName];
    if (next) {
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.24).play();
    }
    if (prev && prev !== next) {
      prev.fadeOut(0.24);
    }
    activeClipName = targetName;
  };

  const animate = (
    dt: number,
    time: number,
    mode: 'idle' | 'walk' | 'run' | 'wave' | 'sit' | 'hold'
  ) => {
    if (mode === 'sit') {
      shadowPlane.visible = false;
      switchAction('idle');
    } else {
      shadowPlane.visible = true;
      if (mode === 'walk') switchAction('walk');
      else if (mode === 'run') switchAction('run');
      else switchAction('idle');
    }

    mixer.update(dt);

    // Skeletal right-arm wave overlay when waving (real Mixamo bone manipulation)
    if (mode === 'wave' && rightArm && rightForeArm) {
      _eTmp.set(-1.35, 0.25, -0.35 + Math.sin(time * 7.2) * 0.16);
      _qTmp.setFromEuler(_eTmp);
      rightArm.quaternion.slerp(_qTmp, 0.65);

      _eTmp.set(-0.25, 0, -0.65 + Math.sin(time * 7.2 - 0.6) * 0.42);
      _qTmp.setFromEuler(_eTmp);
      rightForeArm.quaternion.slerp(_qTmp, 0.65);
    }

    // Subtle emotional head nod/tilt
    if (emotionTimer > 0 && headBone) {
      emotionTimer = Math.max(0, emotionTimer - dt);
      const amt = Math.min(1, emotionTimer) * 0.08;
      if (currentEmotion === 'curious' || currentEmotion === 'touched') {
        _eTmp.set(0.05, 0, amt);
        _qTmp.setFromEuler(_eTmp);
        headBone.quaternion.multiply(_qTmp);
      }
    }
  };

  return {
    root,
    body: dummyGroup,
    head: dummyGroup,
    leftArm: dummyGroup,
    rightArm: dummyGroup,
    leftLeg: dummyGroup,
    rightLeg: dummyGroup,
    mouth: dummyMesh,
    leftBrow: dummyMesh,
    rightBrow: dummyMesh,
    leftEye: dummyMesh,
    rightEye: dummyMesh,
    scarfGlow,
    setExpression,
    animate,
  };
}

/**
 * Wraps the Draco-compressed ferrari.glb (51 meshes, 17 PBR materials, leather interior,
 * clearcoat body, brakes, LEDs, steering wheel, and 4 rotating wheels) into the game's
 * VehicleModel interface with accurate orientation, grounding, and live lighting.
 */
export function createFerrariVehicleModel(
  ferrariTemplate: GLTF,
  paintColor: number,
  contactShadowTex: THREE.CanvasTexture
): VehicleModel {
  const root = new THREE.Group();
  root.name = 'ferrari_sedan';

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 5.15),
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

  const car = ferrariTemplate.scene.clone(true);
  // ferrari.glb faces -Z by default; rotate 180 deg around Y so +Z matches our engine forward vector
  car.rotation.y = Math.PI;
  car.scale.setScalar(1.0);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.82,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d151d,
    metalness: 0.25,
    roughness: 0.06,
    transmission: 0.65,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.6,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0c4,
    emissiveIntensity: 0.35,
    roughness: 0.12,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x8f1616,
    emissive: 0x450707,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];

  car.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.name === 'body') {
        m.material = bodyMat;
      } else if (m.name === 'glass') {
        m.material = glassMat;
      } else if (m.name === 'lights' || m.name === 'leds') {
        m.material = headlightMat;
      } else if (m.name === 'lights_red') {
        m.material = brakeLightMat;
      }
    }
  });

  // Collect rotating wheels
  ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((wn) => {
    const wObj = car.getObjectByName(wn);
    if (wObj) {
      wheels.push(wObj);
      if (wn === 'wheel_fl' || wn === 'wheel_fr') {
        frontSteerPivots.push(wObj);
      }
    }
  });

  // Align wheels cleanly onto y = 0
  bodyGroup.add(car);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car);
  if (Number.isFinite(box.min.y)) {
    car.position.y -= box.min.y;
  }

  // Real SpotLight headlight beams facing +Z
  const headlights: THREE.SpotLight[] = [];
  [-0.72, 0.72].forEach((hx) => {
    const spot = new THREE.SpotLight(0xfff1cc, 0, 44, Math.PI / 5.5, 0.5, 1.35);
    spot.position.set(hx, 0.74, 2.05);
    const target = new THREE.Object3D();
    target.position.set(hx, 0.15, 16);
    root.add(target);
    spot.target = target;
    root.add(spot);
    headlights.push(spot);
  });

  const setLights = (on: boolean, braking: boolean) => {
    headlightMat.emissiveIntensity = on ? 3.2 : 0.35;
    headlights.forEach((h) => {
      h.intensity = on ? 42 : 0;
    });
    brakeLightMat.emissive.setHex(braking ? 0xff2b20 : 0x550b0b);
    brakeLightMat.emissiveIntensity = braking ? 2.6 : on ? 1.15 : 0.4;
  };

  return {
    root,
    bodyGroup,
    wheels,
    frontSteerPivots,
    headlights,
    headlightMeshes: [headlightMat],
    brakeLightMat,
    driverSeatLocal: new THREE.Vector3(0.42, 0.86, 0.05),
    passengerSeatLocal: new THREE.Vector3(-0.42, 0.86, 0.05),
    length: 4.55,
    width: 1.98,
    radius: 2.25,
    setLights,
  };
}

/**
 * Generates a realistic multi-branching PBR tree with alpha-cutout leaf cards
 * using @dgreenheck/ez-tree (MIT License). Zero primitive cones or spheres.
 */
export function createRealisticEzTree(
  preset: 'Oak Medium' | 'Ash Medium' | 'Aspen Medium' | 'Pine Medium' | 'Pine Large',
  targetHeight: number,
  seed: number,
  castShadow: boolean,
  maxLevels: 2 | 3 = 2
): Tree {
  const tree = new Tree();
  tree.loadPreset(preset);
  tree.options.seed = seed;
  if (tree.options.branch) {
    tree.options.branch.levels = Math.min(tree.options.branch.levels, maxLevels);
  }
  tree.generate();

  tree.branchesMesh.castShadow = castShadow;
  tree.branchesMesh.receiveShadow = true;
  tree.leavesMesh.castShadow = castShadow;
  tree.leavesMesh.receiveShadow = true;

  // Normalize tree height to match requested world meters
  tree.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tree);
  const rawH = Math.max(0.5, box.max.y - box.min.y);
  const s = targetHeight / rawH;
  tree.scale.setScalar(s);
  tree.position.y = -box.min.y * s;

  return tree;
}

/**
 * Scales & grounds any loaded Poly Haven CC0 glTF architectural or prop model cleanly.
 */
export function instantiateScaledGltf(
  template: GLTF,
  opts: { targetHeight?: number; targetWidth?: number; castShadow?: boolean }
): THREE.Group {
  const wrapper = new THREE.Group();
  const obj = template.scene.clone(true);
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = opts.castShadow ?? true;
      m.receiveShadow = true;
    }
  });
  wrapper.add(obj);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  let s = 1;
  if (opts.targetHeight && size.y > 0.01) s = opts.targetHeight / size.y;
  else if (opts.targetWidth && size.x > 0.01) s = opts.targetWidth / size.x;
  obj.scale.setScalar(s);
  wrapper.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= box2.min.y;
  return wrapper;
}
