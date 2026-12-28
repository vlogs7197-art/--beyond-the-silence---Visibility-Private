import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Tree } from '@dgreenheck/ez-tree';
import {
  createFerrariVehicleModel,
  createRealisticEzTree,
  createRiggedCharacterFromGltf,
  instantiateScaledGltf,
  loadStage2Assets,
} from './assets';
import {
  AdaptiveResolutionController,
  QUALITY_PROFILES,
  loadSettings,
  resolveEffectiveProfile,
  saveSettings,
  type GraphicsSettings,
  type QualityProfile,
} from './quality';
import { apiUrl } from './apiConfig';
import { hydrateNativeSave, mirrorSaveWrite } from './saveStorage';
import {
  LANDMARKS,
  PLAYABLE_MAX_X,
  PLAYABLE_MAX_Z,
  PLAYABLE_MIN_X,
  PLAYABLE_MIN_Z,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
  getLocationInfo,
  groundHeightAt,
  isDeepWater,
  isOnRoad,
  riverCenterZ,
  riverHalfWidth,
  roadFactor,
  surfaceHeightAt,
  terrainNormalAt,
} from './terrain';
import { createProceduralTextures, type TextureBundle } from './textures';
import {
  createBlackwoodMansion,
  createCharacterModel,
  createEchoVaultCave,
  createFuelCanopy,
  createObservatory,
  createStreetLamp,
  createTownBuilding,
  createTownObeliskPlaza,
  createVehicleModel,
  type ArticulatedCharacter,
  type VehicleModel,
} from './models';
import {
  CUTSCENES,
  ITEMS,
  MISSIONS,
  getFriendshipTier,
  pickSpontaneousBanter,
} from './story';
import { gameAudio } from './audio';
import type {
  AarizEmotion,
  CameraMode,
  ChatMessage,
  CutsceneSequence,
  DialogueSession,
  GamePhase,
  HudSnapshot,
  MinimapEntity,
  PuzzleType,
  SaveGameData,
  VehicleKind,
  WeatherMode,
  WorldCollider,
} from './types';

const SAVE_KEY = 'beyond_the_silence_save_v1';

// Pre-allocated math helpers for zero GC in render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  name: string;
  model: VehicleModel;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  headlights: boolean;
  requiresFuse?: boolean;
  topSpeed: number;
  accel: number;
  wheelSpin: number;
}

interface AmbientNpc {
  model: ArticulatedCharacter;
  x: number;
  z: number;
  rotY: number;
  waypoints: Array<[number, number]>;
  wpIdx: number;
  speed: number;
}

interface PickupVisual {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  baseY: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onOpenDialogue: (session: DialogueSession) => void;
  onOpenPuzzle: (puzzle: PuzzleType) => void;
  onStartCutscene: (seq: CutsceneSequence) => void;
}

export class BeyondTheSilenceEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: TextureBundle;
  private rafId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastHudPush = 0;

  // Lighting & Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private starField: THREE.Points;
  private cloudGroup: THREE.Group;
  private rainPoints: THREE.Points;
  private fireflyPoints: THREE.Points;
  private birdMeshes: THREE.Group[] = [];
  private lampRefs: Array<{ bulbMat: THREE.MeshStandardMaterial; light: THREE.PointLight }> = [];
  private riverMat: THREE.MeshPhysicalMaterial;
  private observatoryDome!: THREE.Group;
  private vaultCoreRing!: THREE.Mesh;
  private vaultBlastDoor!: THREE.Mesh;
  private waypointBeacon!: THREE.Group;
  private sanctuaryPlateA!: THREE.Mesh;
  private sanctuaryPlateB!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunGlowSprite!: THREE.Sprite;
  private mistGroup!: THREE.Group;
  private stamina = 100;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private plazaReflector: Reflector | null = null;
  private plazaMat: THREE.MeshPhysicalMaterial | null = null;
  private roadMat: THREE.MeshPhysicalMaterial | null = null;
  private roadEWMat: THREE.MeshPhysicalMaterial | null = null;
  private cafeBuildingGroup: THREE.Group | null = null;
  private obeliskPlazaGroup: THREE.Group | null = null;
  private overlookBenchMesh: THREE.Object3D | null = null;
  private townLampNodes: Array<{ group: THREE.Group; x: number; z: number; ry: number; lampIdx: number }> = [];
  private broadleafSlots: Array<{ group: THREE.Group; x: number; y: number; z: number; scale: number; seed: number }> = [];
  private ezTrees: Tree[] = [];
  private loadingState = {
    loading: true,
    progress: 0,
    status: 'Preparing Town Square...',
    loadedAssets: [] as string[],
    errors: [] as string[],
  };
  private hasRealHdri = false;
  private settings: GraphicsSettings = loadSettings();
  private qualityProfile: QualityProfile = resolveEffectiveProfile(this.settings);
  private adaptiveRes: AdaptiveResolutionController = new AdaptiveResolutionController(
    resolveEffectiveProfile(this.settings).pixelRatio
  );
  private relayBuildingGroup: THREE.Group | null = null;
  private lastRenderStamp = 0;
  private frameCounter = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private virtualBrake = false;
  private forestTrunks: THREE.InstancedMesh | null = null;
  private forestLeaves1: THREE.InstancedMesh | null = null;
  private forestLeaves2: THREE.InstancedMesh | null = null;
  private forestPlacedTotal = 0;

  // World Actors
  private player: ArticulatedCharacter;
  private aariz: ArticulatedCharacter;
  private subhan: ArticulatedCharacter;
  private mira: ArticulatedCharacter;
  private mechanic: ArticulatedCharacter;
  private traveler: ArticulatedCharacter;
  private ambientNpcs: AmbientNpc[] = [];
  private vehicles: VehicleEntity[] = [];
  private pickups: Map<string, PickupVisual> = new Map();
  private colliders: WorldCollider[] = [];
  private treePositions: Array<{ x: number; z: number; r: number }> = [];

  // Input state
  private keys = new Set<string>();
  private camYaw = Math.PI; // looking north toward Solmere
  private camPitch = 0.22;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private camCurrentPos = new THREE.Vector3(0, 14, 58);
  private camCurrentLook = new THREE.Vector3(0, 4, -8);

  // Game & Story state
  private phase: GamePhase = 'title';
  private playerX = 0;
  private playerY = 2.0;
  private playerZ = 32;
  private playerVY = 0;
  private playerRotY = Math.PI;
  private playerGrounded = true;
  private footstepTimer = 0;

  private aarizX = -3.5;
  private aarizY = 2.0;
  private aarizZ = 24;
  private aarizRotY = 0.3;
  private aarizEmotion: AarizEmotion = 'warm';
  private aarizBubble: { text: string; emotion: AarizEmotion; speakerName: string; timer: number } | null = null;
  private aarizHelpingSwitch = false;
  private usedBanter = new Set<number>();
  private banterTimer = 22;

  private activeVehicle: VehicleEntity | null = null;
  private cameraMode: CameraMode = 'third';
  private timeOfDay = 17.85; // Dramatic golden-hour sunset start matching target visual mood
  private weather: WeatherMode = 'clear';
  private currentMissionIndex = 0;
  private completedMissionIds: string[] = [];
  private inventoryIds: string[] = [];
  private flags: Record<string, boolean> = {};
  private memories: string[] = [];
  private friendshipScore = 24;
  private shardsCollected: string[] = [];
  private discoveredLandmarks: string[] = ['overlook'];
  private chatHistory: ChatMessage[] = [];
  private aiSourceMode: 'unknown' | 'live' | 'local' = 'unknown';
  private toastMsg: { text: string; timer: number } | null = null;
  private coopSwitchActive = false;

  // Cutscene camera override
  private activeCutscene: CutsceneSequence | null = null;
  private cutsceneFrameIdx = 0;
  private cutsceneFrameTimer = 0;
  private dialoguePaused = false;
  private puzzlePaused = false;

  constructor(container: HTMLElement, cb: EngineCallbacks) {
    this.container = container;
    this.cb = cb;

    // Detect software WebGL per Three.js directives (cost scaling only; identical scene content)
    this.isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const initialScale = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, this.qualityProfile.pixelRatio);
    this.adaptiveRes.reset(initialScale);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.qualityProfile.antialias,
      powerPreference: this.qualityProfile.platform === 'android' ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(initialScale);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.qualityProfile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    gameAudio.setVolumes({
      master: this.settings.masterVolume,
      music: this.settings.musicVolume,
      sfx: this.settings.sfxVolume,
    });

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x9fb8cf, 0.0046);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x9fb8cf);

    // Studio environment reflection map replaced by real Poly Haven HDRI once loaded
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.qualityProfile.maxAnisotropy
    );
    this.tex = createProceduralTextures(maxAniso);

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.25,
      this.qualityProfile.farPlane
    );

    // 3-point warm/cool outdoor studio rig
    this.hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x566147, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c2, 2.2);
    this.sunLight.position.set(60, 78, 45);
    this.sunLight.castShadow = !this.isSoftwareGl && this.qualityProfile.shadowsEnabled;
    this.sunLight.shadow.mapSize.width = this.qualityProfile.shadowMapSize;
    this.sunLight.shadow.mapSize.height = this.qualityProfile.shadowMapSize;
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 220;
    const sd = this.qualityProfile.shadowDistance;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b4e8, 0.45);
    this.rimLight.position.set(-55, 30, -70);
    this.scene.add(this.rimLight);

    // Stars, clouds, weather particles
    this.starField = this.buildStarField();
    this.cloudGroup = this.buildClouds();
    this.rainPoints = this.buildRainParticles();
    this.fireflyPoints = this.buildFireflies();

    // River material (animated procedural ripples)
    this.riverMat = new THREE.MeshPhysicalMaterial({
      color: 0x2f7d8f,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.88,
    });

    // Build entire grounded world + atmospheric sky dome & dramatic alpine horizon
    this.buildSkyDome();
    this.buildAlpineBackdrop();
    this.buildTerrain();
    this.buildRoadsAndBridge();
    this.buildRiver();
    this.buildTownOfSolmere();
    this.buildCountrysideAndRiverPOIs();
    this.buildForestAndShards();
    this.buildBlackwoodMansionArea();
    this.buildObservatoryArea();
    this.buildEchoVaultArea();
    this.buildTreesAndBoulders();
    this.buildBirds();
    this.buildWaypointBeacon();

    // Build characters with iconic realistic outfits matching visual direction
    this.player = createCharacterModel(
      {
        name: 'Muzammil',
        skinColor: 0xd0a27c,
        hairColor: 0x1c1816,
        jacketColor: 0x26292e, // Charcoal black zip hoodie
        shirtColor: 0xdedad2,
        pantsColor: 0x24282e, // Dark tactical cargo pants
        shoeColor: 0xe8e8e6, // Clean white sneakers
        hasHood: true,
        hasCargoPockets: true,
        backLogoTex: this.tex.muzammilLogo,
      },
      this.tex.contactShadow
    );
    this.scene.add(this.player.root);

    this.aariz = createCharacterModel(
      {
        name: 'Aariz',
        skinColor: 0xd6a985,
        hairColor: 0x241d19,
        jacketColor: 0x24498a, // Royal blue varsity jacket
        sleeveColor: 0xecebe6, // Crisp white sleeves
        shirtColor: 0xf4f2ed,
        pantsColor: 0x1e2228,
        shoeColor: 0xeaeae6, // White sneakers
        chestPatchTex: this.tex.aarizPatch,
      },
      this.tex.contactShadow
    );
    this.scene.add(this.aariz.root);

    this.subhan = createCharacterModel(
      {
        name: 'Subhan',
        skinColor: 0xc99a74,
        hairColor: 0x1a1715,
        jacketColor: 0x1f5940, // Forest green hooded jacket
        shirtColor: 0xefede8,
        pantsColor: 0x252d36,
        shoeColor: 0xeaeae6,
        hasHood: true,
        hasBeard: true,
      },
      this.tex.contactShadow
    );
    this.subhan.root.position.set(-108, groundHeightAt(-108, -130), -130);
    this.subhan.root.rotation.y = 0;
    this.scene.add(this.subhan.root);

    this.mira = createCharacterModel(
      {
        name: 'Mira',
        skinColor: 0xddb292,
        hairColor: 0x3e271c,
        jacketColor: 0xa6533e,
        shirtColor: 0xf5efe2,
        pantsColor: 0x383a42,
        shoeColor: 0x3e2c22,
      },
      this.tex.contactShadow
    );
    this.mira.root.position.set(24, surfaceHeightAt(24, -10), -10);
    this.mira.root.rotation.y = 0;
    this.scene.add(this.mira.root);

    this.mechanic = createCharacterModel(
      {
        name: 'Tariq',
        skinColor: 0xb9825c,
        hairColor: 0x23201e,
        jacketColor: 0x3a4859,
        shirtColor: 0xc97b38,
        pantsColor: 0x2a2f36,
        shoeColor: 0x241d19,
      },
      this.tex.contactShadow
    );
    this.mechanic.root.position.set(-23.5, surfaceHeightAt(-23.5, -13.5), -13.5);
    this.mechanic.root.rotation.y = 0.25;
    this.scene.add(this.mechanic.root);

    this.traveler = createCharacterModel(
      {
        name: 'Nadia',
        skinColor: 0xd9ad8a,
        hairColor: 0x2f2018,
        jacketColor: 0x7b563c,
        shirtColor: 0xeae4d6,
        pantsColor: 0x313842,
        shoeColor: 0x382820,
      },
      this.tex.contactShadow
    );
    this.traveler.root.position.set(-68, surfaceHeightAt(-68, 16), 16);
    this.traveler.root.rotation.y = 1.1;
    this.scene.add(this.traveler.root);

    this.buildAmbientTownsfolk();
    this.buildVehicles();

    // Check backend health for honest Live AI status (supports Web, Tauri v2, Capacitor Android)
    void fetch(apiUrl('/api/health'))
      .then((r) => r.json())
      .then((d: { aiAvailable?: boolean }) => {
        this.aiSourceMode = d.aiAvailable ? 'live' : 'local';
        this.pushHud(true);
      })
      .catch(() => {
        this.aiSourceMode = 'local';
      });
    void hydrateNativeSave(SAVE_KEY).then(() => {
      if (!this.disposed) this.pushHud(true);
    });

    // Place player & Aariz flush
    this.playerY = surfaceHeightAt(this.playerX, this.playerZ);
    this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
    this.syncActorTransforms();

    // Setup real post-processing (selective bloom + ACES tone mapping output) on hardware GPUs
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.38, 0.96);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.updateSkyAndLighting(0);
    this.pushHud(true);
    this.tickLoop();

    // Load real licensed GLB/glTF, HDRI, Draco vehicle, and PBR textures asynchronously
    void this.initStage2Assets();
  }

  private async initStage2Assets() {
    const assets = await loadStage2Assets(this.renderer, this.qualityProfile, (info) => {
      if (this.disposed) return;
      this.loadingState = {
        loading: info.progress < 100,
        progress: info.progress,
        status: info.status,
        loadedAssets: info.loadedAssets,
        errors: info.errors,
      };
      this.pushHud(true);
    });
    if (this.disposed) return;

    // 1. Replace studio RoomEnvironment with real Poly Haven CC0 Sunset HDRI
    if (assets.hdrEnvMap) {
      this.scene.environment = assets.hdrEnvMap;
      this.hasRealHdri = true;
    }

    // 2. Replace procedural ground maps with real 1K Poly Haven scanned PBR textures
    if (assets.cobblePbr && this.plazaMat) {
      this.plazaMat.map = assets.cobblePbr.map;
      this.plazaMat.normalMap = assets.cobblePbr.normalMap;
      this.plazaMat.roughnessMap = assets.cobblePbr.roughnessMap;
      this.plazaMat.roughness = 0.72;
      this.plazaMat.metalness = 0.12;
      this.plazaMat.clearcoat = 0.62;
      this.plazaMat.clearcoatRoughness = 0.16;
      this.plazaMat.transparent = Boolean(this.plazaReflector);
      this.plazaMat.opacity = this.plazaReflector ? 0.78 : 1.0;
      this.plazaMat.needsUpdate = true;
    }
    if (assets.asphaltPbr && this.roadMat && this.roadEWMat) {
      [this.roadMat, this.roadEWMat].forEach((m) => {
        m.map = assets.asphaltPbr!.map;
        m.normalMap = assets.asphaltPbr!.normalMap;
        m.roughnessMap = assets.asphaltPbr!.roughnessMap;
        m.roughness = 0.68;
        m.metalness = 0.1;
        m.clearcoat = 0.45;
        m.clearcoatRoughness = 0.2;
        m.needsUpdate = true;
      });
    }

    // 3. Replace primitive Muzammil, Aariz & Subhan with rigged 67-joint ReadyPlayerMe + Mixamo GLB characters
    if (assets.rpmTemplate && assets.xbotTemplate) {
      // Muzammil (player) — charcoal-black hoodie & dark cargo pants + white sneakers + crown-M emblem
      const realPlayer = createRiggedCharacterFromGltf(
        assets.rpmTemplate,
        assets.xbotTemplate,
        {
          name: 'Muzammil',
          topColor: 0x1e2126,
          bottomColor: 0x24282e,
          shoeColor: 0xebedf0,
          hairColor: 0x161518,
          skinTint: 0xdcb292,
          showBeard: false,
          showHeadwear: true,
          backLogoTex: this.tex.muzammilLogo,
          scale: 1.01,
        },
        this.tex.contactShadow
      );
      realPlayer.root.position.copy(this.player.root.position);
      realPlayer.root.rotation.copy(this.player.root.rotation);
      realPlayer.root.visible = this.player.root.visible;
      this.scene.remove(this.player.root);
      this.scene.add(realPlayer.root);
      this.player = realPlayer;

      // Aariz (AI companion) — royal blue varsity jacket & dark jeans + white sneakers + subtle glow collar
      const realAariz = createRiggedCharacterFromGltf(
        assets.rpmTemplate,
        assets.xbotTemplate,
        {
          name: 'Aariz',
          topColor: 0x2155c4,
          bottomColor: 0x1c2330,
          shoeColor: 0xeeeff2,
          hairColor: 0x221b18,
          skinTint: 0xd6a683,
          showBeard: false,
          showHeadwear: true,
          hasGlowScarf: true,
          scale: 1.02,
        },
        this.tex.contactShadow
      );
      realAariz.root.position.copy(this.aariz.root.position);
      realAariz.root.rotation.copy(this.aariz.root.rotation);
      realAariz.root.visible = this.aariz.root.visible;
      this.scene.remove(this.aariz.root);
      this.scene.add(realAariz.root);
      this.aariz = realAariz;

      // Subhan — forest green jacket & beard
      const realSubhan = createRiggedCharacterFromGltf(
        assets.rpmTemplate,
        assets.xbotTemplate,
        {
          name: 'Subhan',
          topColor: 0x1d5d40,
          bottomColor: 0x232d38,
          shoeColor: 0xeaeae6,
          hairColor: 0x181513,
          skinTint: 0xc99672,
          showBeard: true,
          showHeadwear: true,
          scale: 1.01,
        },
        this.tex.contactShadow
      );
      realSubhan.root.position.copy(this.subhan.root.position);
      realSubhan.root.rotation.copy(this.subhan.root.rotation);
      this.scene.remove(this.subhan.root);
      this.scene.add(realSubhan.root);
      this.subhan = realSubhan;

      // Secondary Town NPCs upgraded to real rigged GLBs too (zero extra download size!)
      const swapSecondary = (
        cur: ArticulatedCharacter,
        opts: { name: string; topColor: number; bottomColor: number; shoeColor: number; skinTint: number; hairColor: number; showBeard?: boolean }
      ) => {
        const next = createRiggedCharacterFromGltf(
          assets.rpmTemplate!,
          assets.xbotTemplate!,
          { ...opts, showHeadwear: true, scale: 1.0 },
          this.tex.contactShadow
        );
        next.root.position.copy(cur.root.position);
        next.root.rotation.copy(cur.root.rotation);
        this.scene.remove(cur.root);
        this.scene.add(next.root);
        return next;
      };

      this.mira = swapSecondary(this.mira, {
        name: 'Mira',
        topColor: 0xa6533e,
        bottomColor: 0x383a42,
        shoeColor: 0x3e2c22,
        skinTint: 0xddb292,
        hairColor: 0x3e271c,
      });
      this.mechanic = swapSecondary(this.mechanic, {
        name: 'Tariq',
        topColor: 0x3a4859,
        bottomColor: 0x2a2f36,
        shoeColor: 0x241d19,
        skinTint: 0xb9825c,
        hairColor: 0x23201e,
        showBeard: true,
      });
      this.traveler = swapSecondary(this.traveler, {
        name: 'Nadia',
        topColor: 0x7b563c,
        bottomColor: 0x313842,
        shoeColor: 0x382820,
        skinTint: 0xd9ad8a,
        hairColor: 0x2f2018,
      });

      this.ambientNpcs.forEach((npc, idx) => {
        const colors = [0x6e2731, 0x354d59, 0x5c4b37, 0x2f3b52];
        npc.model = swapSecondary(npc.model, {
          name: `Villager_${idx}`,
          topColor: colors[idx % colors.length],
          bottomColor: 0x232830,
          shoeColor: 0xe6e8ec,
          skinTint: 0xd1a280,
          hairColor: 0x1e1a18,
        });
      });

      assets.loadedAssets.push('All Town Characters & NPCs swapped to 67-joint rigged GLBs');
    }

    // 4. Replace Town Square sedan with Draco-compressed ferrari.glb (51 meshes, 17 PBR materials)
    if (assets.ferrariTemplate) {
      const sedanEnt = this.vehicles.find((v) => v.id === 'sedan');
      if (sedanEnt) {
        const realCar = createFerrariVehicleModel(
          assets.ferrariTemplate,
          0xd2d7de, // metallic silver-pearl clearcoat
          this.tex.contactShadow
        );
        realCar.root.position.copy(sedanEnt.model.root.position);
        realCar.root.rotation.copy(sedanEnt.model.root.rotation);
        this.scene.remove(sedanEnt.model.root);
        this.scene.add(realCar.root);
        sedanEnt.model = realCar;
        sedanEnt.name = 'Solmere GT Coupe';
        assets.loadedAssets.push('Town Square Sedan swapped to Draco ferrari.glb');
      }
    }

    // 5. Replace low-poly Town Square broadleaf trees with realistic @dgreenheck/ez-tree branching oaks/ashes
    const maxTrees = this.qualityProfile.ezTreeCount;
    this.broadleafSlots.slice(0, maxTrees).forEach((slot, idx) => {
      try {
        const preset = idx % 3 === 0 ? 'Oak Medium' : idx % 3 === 1 ? 'Ash Medium' : 'Aspen Medium';
        const ezTree = createRealisticEzTree(
          preset,
          8.8 * slot.scale,
          slot.seed,
          !this.isSoftwareGl && this.qualityProfile.ezTreeCastShadow,
          this.qualityProfile.ezTreeLevels
        );
        ezTree.position.set(slot.x, slot.y, slot.z);
        this.scene.remove(slot.group);
        this.scene.add(ezTree);
        this.ezTrees.push(ezTree);
      } catch {
        // Leave fallback if ez-tree throws
      }
    });
    if (this.ezTrees.length > 0) {
      assets.loadedAssets.push(`Town Square Trees: ${this.ezTrees.length} branching @dgreenheck/ez-tree PBR trees`);
    }

    // 6. Replace NE Town Square building (Solmere Café) & SW Radio Relay with Poly Haven CC0 modular_urban_apartments_facade.gltf
    if (assets.facadeTemplate && this.cafeBuildingGroup) {
      const arch = instantiateScaledGltf(assets.facadeTemplate, {
        targetHeight: 11.2,
        castShadow: !this.isSoftwareGl && this.qualityProfile.shadowsEnabled,
      });
      arch.position.set(24, 2.0, -17.8);
      arch.rotation.y = 0;
      this.scene.remove(this.cafeBuildingGroup);
      this.scene.add(arch);
      this.cafeBuildingGroup = arch;
      assets.loadedAssets.push('Town Square Café swapped to modular_urban_apartments_facade.gltf');

      if (this.relayBuildingGroup) {
        const archRelay = instantiateScaledGltf(assets.facadeTemplate, {
          targetHeight: 9.8,
          castShadow: !this.isSoftwareGl && this.qualityProfile.shadowsEnabled,
        });
        archRelay.position.set(-27, 2.0, 17);
        archRelay.rotation.y = Math.PI;
        this.scene.remove(this.relayBuildingGroup);
        this.scene.add(archRelay);
        this.relayBuildingGroup = archRelay;
        assets.loadedAssets.push('Radio Relay building upgraded with modular_urban_apartments_facade.gltf');
      }
    }

    // 7. Upgrade Town Square streetlamps to Poly Haven CC0 street_lamp_01.gltf (keeping live warm PointLights)
    if (assets.streetLampTemplate) {
      this.townLampNodes.forEach((ln) => {
        const realLamp = instantiateScaledGltf(assets.streetLampTemplate!, {
          targetHeight: 5.4,
          castShadow: !this.isSoftwareGl,
        });
        realLamp.position.set(ln.x, surfaceHeightAt(ln.x, ln.z), ln.z);
        realLamp.rotation.y = ln.ry;
        const lampRef = this.lampRefs[ln.lampIdx];
        if (lampRef) {
          lampRef.light.position.set(0, 4.9, 0.2);
          realLamp.add(lampRef.light);
        }
        this.scene.remove(ln.group);
        this.scene.add(realLamp);
      });
      assets.loadedAssets.push(`Town Square Lamps: ${this.townLampNodes.length} street_lamp_01.gltf`);
    }

    // 8. Upgrade Obelisk Planter boulder & shrubs with Poly Haven CC0 boulder_01.gltf & wild_rooibos_bush.gltf
    if (this.obeliskPlazaGroup) {
      if (assets.boulderTemplate) {
        const realBoulder = instantiateScaledGltf(assets.boulderTemplate, {
          targetHeight: 2.9,
          castShadow: !this.isSoftwareGl,
        });
        realBoulder.position.set(0.3, 0.95, 2.25);
        // Remove previous primitive boulder meshes near (0.3, *, 2.25)
        const toRemove: THREE.Object3D[] = [];
        this.obeliskPlazaGroup.children.forEach((ch) => {
          if (ch.position.z > 1.8 && ch.position.y > 1.3 && ch.position.y < 3.0) {
            toRemove.push(ch);
          }
        });
        toRemove.forEach((ch) => this.obeliskPlazaGroup!.remove(ch));
        this.obeliskPlazaGroup.add(realBoulder);
      }
      if (assets.bushTemplate) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const shrub = instantiateScaledGltf(assets.bushTemplate, {
            targetHeight: 0.92 + (i % 2) * 0.22,
            castShadow: false,
          });
          shrub.position.set(Math.cos(a) * 2.95, 0.95, Math.sin(a) * 2.95);
          shrub.rotation.y = a * 1.7;
          this.obeliskPlazaGroup.add(shrub);
        }
      }
    }

    // 9. Upgrade Overlook Bench with Poly Haven CC0 painted_wooden_bench.gltf
    if (assets.benchTemplate && this.overlookBenchMesh) {
      const realBench = instantiateScaledGltf(assets.benchTemplate, {
        targetHeight: 0.92,
        castShadow: !this.isSoftwareGl,
      });
      realBench.position.set(-4.8, surfaceHeightAt(-4.8, 27.5), 27.5);
      realBench.rotation.y = Math.PI * 0.5;
      this.scene.remove(this.overlookBenchMesh);
      this.scene.add(realBench);
      this.overlookBenchMesh = realBench;

      const bench2 = instantiateScaledGltf(assets.benchTemplate, {
        targetHeight: 0.92,
        castShadow: !this.isSoftwareGl,
      });
      bench2.position.set(11.2, surfaceHeightAt(11.2, 7.5), 7.5);
      bench2.rotation.y = -Math.PI * 0.65;
      this.scene.add(bench2);
    }

    this.loadingState = {
      loading: false,
      progress: 100,
      status: 'Town Square real 3D assets ready',
      loadedAssets: assets.loadedAssets,
      errors: assets.errors,
    };
    this.updateSkyAndLighting(0);
    this.pushHud(true);
  }

  private addCollider(cx: number, cz: number, w: number, d: number, tag?: string) {
    this.colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      tag,
    });
  }

  private buildTerrain() {
    const segs = 128;
    const geo = new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y);

      const rf = roadFactor(x, z);
      const rz = riverCenterZ(x);
      const rw = riverHalfWidth(x);
      const nearRiver = Math.abs(z - rz) < rw + 4;

      if (y > 32) {
        _color.setHex(0xcbd3dc); // snow-dusted outer peaks
      } else if (y > 18) {
        _color.setHex(0x6e7378); // alpine rock
      } else if (nearRiver && y < WATER_LEVEL + 1.2) {
        _color.setHex(0x9b8e72); // sandy riverbed bank
      } else if (rf > 0.45 && y < 24.5) {
        _color.setHex(0x4a4e54); // paved/gravel road tint
      } else if (x < -50 && z < 44) {
        _color.setHex(0x3a5634); // lush dark pinewood floor
      } else if (z > 90) {
        _color.setHex(0x6c8747); // sunlit countryside meadow
      } else if (x > 75 && z < -25) {
        _color.setHex(0x5a6b48); // moody estate ridge grass
      } else {
        _color.setHex(0x567642); // valley meadow
      }

      // Subtle organic variation
      const v = 0.94 + Math.sin(x * 0.17 + z * 0.11) * 0.06;
      colors[i * 3] = _color.r * v;
      colors[i * 3 + 1] = _color.g * v;
      colors[i * 3 + 2] = _color.b * v;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.tex.grass,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildSkyDome() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x28476e) },
        uMidColor: { value: new THREE.Color(0x889ab0) },
        uHorizonColor: { value: new THREE.Color(0xf2ae68) },
        uSunDir: { value: new THREE.Vector3(-0.35, 0.14, -0.92).normalize() },
        uSunColor: { value: new THREE.Color(0xffdfa1) },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uTopColor, smoothstep(0.24, 0.85, h));
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.65;
          float disc = smoothstep(0.9965, 0.999, sunDot) * 1.35;
          sky += uSunColor * (halo + disc);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), this.skyMat);
    this.scene.add(dome);

    // Volumetric golden sun glow flare perched cleanly over the mountain pass
    const flareMat = new THREE.SpriteMaterial({
      map: this.tex.skyGlow,
      color: 0xffd796,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sunGlowSprite = new THREE.Sprite(flareMat);
    this.sunGlowSprite.scale.set(135, 135, 1);
    this.sunGlowSprite.position.set(-140, 46, -340);
    this.scene.add(this.sunGlowSprite);
  }

  private buildAlpineBackdrop() {
    // Dramatic jagged snow-capped alpine peaks wrapping behind Solmere
    const peakMatRock = new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.62,
      metalness: 0.02,
      flatShading: true,
    });

    const peaks: Array<[number, number, number, number, boolean]> = [
      [115, -245, 92, 108, true],
      [210, -210, 88, 95, true],
      [18, -268, 96, 86, true],
      [-92, -255, 84, 72, false],
      [-185, -225, 95, 82, true],
      [-260, -120, 88, 76, false],
      [265, -90, 92, 78, true],
      [-235, 165, 90, 68, false],
      [215, 175, 95, 72, false],
      [20, 235, 108, 56, false],
    ];

    peaks.forEach(([x, z, r, h, hasSnow], idx) => {
      const mGeo = new THREE.ConeGeometry(r, h, 7);
      const pos = mGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i);
        if (py < h * 0.48) {
          pos.setX(i, pos.getX(i) + Math.sin(i * 3.7 + idx) * 9);
          pos.setZ(i, pos.getZ(i) + Math.cos(i * 2.9 + idx) * 9);
        }
      }
      mGeo.computeVertexNormals();
      const mesh = new THREE.Mesh(mGeo, peakMatRock);
      mesh.position.set(x, h * 0.42 - 4, z);
      mesh.rotation.y = idx * 0.85;
      this.scene.add(mesh);

      if (hasSnow) {
        const sGeo = new THREE.ConeGeometry(r * 0.46, h * 0.48, 7);
        const sMesh = new THREE.Mesh(sGeo, snowMat);
        sMesh.position.set(x, h * 0.69 - 4, z);
        sMesh.rotation.y = idx * 0.85;
        this.scene.add(sMesh);
      }
    });

    // Soft drifting valley mist puffs clinging to the lower pine ridge
    this.mistGroup = new THREE.Group();
    const mistMat = new THREE.SpriteMaterial({
      map: this.tex.mistPuff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Sprite(mistMat);
      sp.position.set(-190 + i * 26, 22 + (i % 3) * 8, -148 - (i % 4) * 18);
      sp.scale.set(78 + (i % 3) * 28, 22 + (i % 2) * 10, 1);
      this.mistGroup.add(sp);
    }
    this.scene.add(this.mistGroup);
  }

  private buildRoadsAndBridge() {
    // Expansive wet reflective cobblestone Town Square plaza + real planar Reflector underneath
    if (!this.isSoftwareGl) {
      const reflGeo = new THREE.CircleGeometry(14.3, 48);
      this.plazaReflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: this.qualityProfile.reflectorSize,
        textureHeight: this.qualityProfile.reflectorSize,
        color: 0x7a8088,
      });
      this.plazaReflector.rotation.x = -Math.PI / 2;
      this.plazaReflector.position.set(0, 2.156, 0);
      this.scene.add(this.plazaReflector);
    }

    if (this.plazaReflector) {
      this.plazaReflector.visible = !this.isSoftwareGl && this.qualityProfile.reflectorEnabled;
    }
    const useRefl = Boolean(this.plazaReflector && this.plazaReflector.visible);
    const plazaMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.cobble,
      normalMap: this.tex.cobbleNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.tex.cobbleRough,
      roughness: 0.9,
      metalness: 0.08,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.45,
      transparent: useRefl,
      opacity: useRefl ? 0.82 : 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.plazaMat = plazaMat;
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.9, 0.24, 48), plazaMat);
    plaza.position.set(0, 2.04, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Raised cut-stone curb ring around the Town Square
    const curbMat = new THREE.MeshStandardMaterial({
      map: this.tex.darkStone,
      normalMap: this.tex.stoneNormal,
      color: 0x9b9892,
      roughness: 0.78,
    });
    const plazaCurb = new THREE.Mesh(new THREE.TorusGeometry(14.6, 0.16, 8, 48), curbMat);
    plazaCurb.rotation.x = Math.PI / 2;
    plazaCurb.position.set(0, 2.18, 0);
    this.scene.add(plazaCurb);

    // Iconic Monumental Town Square Obelisk & Flowerbed Planter
    const obeliskPlaza = createTownObeliskPlaza(this.tex);
    obeliskPlaza.position.set(0, 2.12, 0);
    this.obeliskPlazaGroup = obeliskPlaza;
    this.scene.add(obeliskPlaza);
    this.addCollider(0, 0, 8.6, 8.6, 'obelisk');

    // Wet reflective asphalt road strips with crisp yellow dashed lines & puddle sheen
    const roadMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.asphalt,
      normalMap: this.tex.asphaltNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.tex.asphaltRough,
      roughness: 0.88,
      metalness: 0.06,
      clearcoat: 0.36,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.roadMat = roadMat;
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 112), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 2.09, 4);
    roadNS.receiveShadow = true;
    this.scene.add(roadNS);

    const roadEWMat = roadMat.clone();
    this.roadEWMat = roadEWMat;
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 108), roadEWMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.set(0, 2.1, 0);
    roadEW.receiveShadow = true;
    this.scene.add(roadEW);

    // Stone Arch Bridge spanning Whispering River at x = 0, z ∈ [56, 95]
    const bridgeStone = new THREE.MeshStandardMaterial({ map: this.tex.darkStone, color: 0x868a8e, roughness: 0.86 });
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ map: this.tex.cobble, roughness: 0.84 });
    const segCount = 16;
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount;
      const t1 = (i + 1) / segCount;
      const z = 56 + ((t0 + t1) * 0.5) * 39;
      const y = surfaceHeightAt(0, z);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.7, 2.75), bridgeDeckMat);
      slab.position.set(0, y - 0.35, z);
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.scene.add(slab);

      [-4.95, 4.95].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 2.6), bridgeStone);
        rail.position.set(rx, y + 0.52, z);
        rail.castShadow = true;
        this.scene.add(rail);
      });
    }
    // Bridge support piers into riverbed
    [66, 85].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(9.6, 6.0, 2.4), bridgeStone);
      pier.position.set(0, 0.1, pz);
      this.scene.add(pier);
    });
    // Bridge side wall colliders
    this.addCollider(-5.3, 75.5, 1.1, 37, 'bridge_rail_w');
    this.addCollider(5.3, 75.5, 1.1, 37, 'bridge_rail_e');
  }

  private buildRiver() {
    const segX = 90;
    const width = 34;
    const geo = new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, width, segX, 8);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const localZ = pos.getZ(i);
      pos.setZ(i, riverCenterZ(x) + localZ);
    }
    geo.computeVertexNormals();
    const river = new THREE.Mesh(geo, this.riverMat);
    river.position.y = WATER_LEVEL;
    river.receiveShadow = true;
    this.scene.add(river);
  }

  private buildTownOfSolmere() {
    // Street lamps along Solmere roads
    const lampCoords: Array<[number, number, number]> = [
      [-5.5, 24, 0], [5.5, 24, Math.PI],
      [-6, 12, 0], [6, 12, Math.PI],
      [-6, -12, 0], [6, -12, Math.PI],
      [-18, -6, Math.PI / 2], [18, -6, -Math.PI / 2],
      [-26, 6, Math.PI / 2], [26, 6, -Math.PI / 2],
    ];
    lampCoords.forEach(([lx, lz, ry]) => {
      const lamp = createStreetLamp();
      lamp.group.position.set(lx, surfaceHeightAt(lx, lz), lz);
      lamp.group.rotation.y = ry;
      this.scene.add(lamp.group);
      const lampIdx = this.lampRefs.length;
      this.lampRefs.push({ bulbMat: lamp.bulbMat, light: lamp.light });
      this.townLampNodes.push({ group: lamp.group, x: lx, z: lz, ry, lampIdx });
    });

    // Overlook Bench & Welcome Sign
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.55, 0.75),
      new THREE.MeshStandardMaterial({ map: this.tex.wood, roughness: 0.78 })
    );
    bench.position.set(-4.8, 2.3, 27.5);
    bench.castShadow = true;
    this.overlookBenchMesh = bench;
    this.scene.add(bench);

    // 1. Apex Garage & Fuel Station (-26, -18)
    const garage = createTownBuilding(
      { w: 12, h: 5.4, d: 8.5, wallColor: 0xcbd0d6, roofColor: 0x2c3642, awningColor: 0xc46b33, signText: 'APEX GARAGE', pitchedRoof: false },
      this.tex
    );
    garage.position.set(-26, 2.0, -21);
    this.scene.add(garage);
    this.addCollider(-26, -21, 12.2, 8.8, 'garage');

    // Glowing blue & orange Apex Fuel Station Canopy + pumps
    const fuelCanopy = createFuelCanopy(this.tex);
    fuelCanopy.position.set(-26, 2.0, -10.5);
    this.scene.add(fuelCanopy);

    // Jumper Fuse Pickup behind Apex Garage
    this.createPickup('jumper_fuse', -33, -19, 0xf2b54d);

    // 2. Solmere Café & General Store (24, -17)
    const cafe = createTownBuilding(
      { w: 12.5, h: 5.8, d: 8.6, wallColor: 0xe5d8c5, roofColor: 0x4b3d33, awningColor: 0x9c4d3a, signText: 'SOLMERE CAFÉ' },
      this.tex
    );
    cafe.position.set(24, 2.0, -17);
    this.cafeBuildingGroup = cafe;
    this.scene.add(cafe);
    this.addCollider(24, -17, 12.7, 8.8, 'cafe');

    // Outdoor Café tables
    [20, 28].forEach((tx) => {
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.82, 10), new THREE.MeshStandardMaterial({ map: this.tex.wood, roughness: 0.72 }));
      tbl.position.set(tx, 2.42, -9.8);
      tbl.castShadow = true;
      this.scene.add(tbl);
    });

    // 3. Subhan's Cottage (28, 17)
    const cottage = createTownBuilding(
      { w: 9.2, h: 4.8, d: 7.4, wallColor: 0xd4c6ab, roofColor: 0x3b4d3e, trimColor: 0x4f3828, signText: "SUBHAN'S HOUSE" },
      this.tex
    );
    cottage.position.set(28, 2.0, 17);
    cottage.rotation.y = Math.PI;
    this.scene.add(cottage);
    this.addCollider(28, 17, 9.4, 7.6, 'cottage');

    // 4. Radio Relay Office (-27, 17)
    const relay = createTownBuilding(
      { w: 9.8, h: 5.2, d: 7.2, wallColor: 0xadb5bd, roofColor: 0x2f3740, signText: 'RADIO RELAY', pitchedRoof: false },
      this.tex
    );
    relay.position.set(-27, 2.0, 17);
    relay.rotation.y = Math.PI;
    this.relayBuildingGroup = relay;
    this.scene.add(relay);
    this.addCollider(-27, 17, 10.0, 7.5, 'relay');

    // Radio mast & dish on roof
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 10.5, 8), new THREE.MeshStandardMaterial({ color: 0x5c646d, metalness: 0.75, roughness: 0.35 }));
    mast.position.set(-27, 11.2, 17);
    mast.castShadow = true;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8, 0, Math.PI * 2, 0, 1.05), new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide }));
    dish.position.set(-27, 14.5, 17);
    dish.rotation.x = Math.PI * 0.35;
    this.scene.add(mast, dish);

    // Interactive Circuit Breaker box outside Relay Office
    const breaker = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.8, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.45, metalness: 0.65 })
    );
    breaker.position.set(-27, 3.0, 12.6);
    const bGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.45, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xf4c158, emissive: 0xe39e2d, emissiveIntensity: 1.1 })
    );
    bGlow.position.set(-27, 3.35, 12.24);
    this.scene.add(breaker, bGlow);

    // Additional cozy houses framing Solmere town skyline
    const extraHomes: Array<[number, number, number, number, number]> = [
      [42, -3, Math.PI * -0.5, 0xd8cfc2, 0x3d4854],
      [-43, -4, Math.PI * 0.5, 0xcfd4d9, 0x594238],
      [42, -26, Math.PI * -0.35, 0xc7d2d9, 0x333c45],
      [-14, -34, 0, 0xdfd3bf, 0x455246],
      [14, -34, 0, 0xd1cac0, 0x473936],
    ];
    extraHomes.forEach(([x, z, ry, wc, rc]) => {
      const h = createTownBuilding({ w: 8.6, h: 4.8, d: 6.8, wallColor: wc, roofColor: rc }, this.tex);
      h.position.set(x, surfaceHeightAt(x, z), z);
      h.rotation.y = ry;
      this.scene.add(h);
      this.addCollider(x, z, 8.8, 7.0, 'house');
    });
  }

  private buildCountrysideAndRiverPOIs() {
    // River Boathouse & Wooden Dock (-38, 60)
    const bhY = groundHeightAt(-38, 56);
    const boathouse = createTownBuilding(
      { w: 7.2, h: 4.0, d: 5.8, wallColor: 0x8f6b47, roofColor: 0x3b3530, signText: 'BOATHOUSE' },
      this.tex
    );
    boathouse.position.set(-38, bhY, 56);
    this.scene.add(boathouse);
    this.addCollider(-38, 56, 7.4, 6.0, 'boathouse');

    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.35, 11),
      new THREE.MeshStandardMaterial({ map: this.tex.wood, roughness: 0.82 })
    );
    dock.position.set(-38, WATER_LEVEL + 0.55, 65);
    dock.receiveShadow = true;
    this.scene.add(dock);

    // Reserve Fuel pickup on dock
    this.createPickup('reserve_fuel', -38, 62.5, 0xd94b3d);

    // Lantern Sanctuary Cooperative Twin Pressure Plates (26, 98)
    const sy = groundHeightAt(26, 98);
    const sancMat = new THREE.MeshStandardMaterial({ map: this.tex.darkStone, color: 0x888f96, roughness: 0.82 });
    const basePlatform = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 0.5, 16), sancMat);
    basePlatform.position.set(26, sy + 0.05, 98);
    basePlatform.receiveShadow = true;
    this.scene.add(basePlatform);

    this.sanctuaryPlateA = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.55, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0xe8b96a, emissive: 0xd19432, emissiveIntensity: 0.55, roughness: 0.35 })
    );
    this.sanctuaryPlateA.position.set(22.5, sy + 0.35, 98);

    this.sanctuaryPlateB = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.55, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x5cd1c6, emissive: 0x249c91, emissiveIntensity: 0.55, roughness: 0.35 })
    );
    this.sanctuaryPlateB.position.set(29.5, sy + 0.35, 98);
    this.scene.add(this.sanctuaryPlateA, this.sanctuaryPlateB);

    // Ancient stone pillars around sanctuary
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 4.2, 8), sancMat);
      pil.position.set(26 + Math.cos(a) * 6.8, sy + 2.1, 98 + Math.sin(a) * 6.8);
      pil.castShadow = true;
      this.scene.add(pil);
    }

    // Countryside Windmill landmark (-45, 118)
    const wmY = groundHeightAt(-45, 118);
    const wmTower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 2.8, 12.5, 10),
      new THREE.MeshStandardMaterial({ map: this.tex.plaster, color: 0xdcd3c3, roughness: 0.85 })
    );
    wmTower.position.set(-45, wmY + 6.0, 118);
    wmTower.castShadow = true;
    const wmCap = new THREE.Mesh(
      new THREE.ConeGeometry(2.0, 2.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x45352b, roughness: 0.78 })
    );
    wmCap.position.set(-45, wmY + 13.4, 118);
    this.scene.add(wmTower, wmCap);

    // Stranded Traveler camp lantern & broken van (-68, 16)
    const campY = groundHeightAt(-68, 16);
    const tent = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 2.2, 4),
      new THREE.MeshStandardMaterial({ color: 0xb86e39, roughness: 0.86 })
    );
    tent.position.set(-72, campY + 1.0, 14);
    tent.rotation.y = Math.PI / 4;
    tent.castShadow = true;
    const campFire = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd07a, emissive: 0xff8a24, emissiveIntensity: 1.5 })
    );
    campFire.position.set(-66.2, campY + 0.35, 18.2);
    this.scene.add(tent, campFire);
  }

  private buildForestAndShards() {
    // Ranger Lookout Cabin (-98, -28)
    const rY = groundHeightAt(-98, -28);
    const cabin = createTownBuilding(
      { w: 6.4, h: 4.2, d: 5.4, wallColor: 0x7d5d3f, roofColor: 0x353b36, signText: 'RANGER POST' },
      this.tex
    );
    cabin.position.set(-98, rY, -28);
    this.scene.add(cabin);
    this.addCollider(-98, -28, 6.6, 5.6, 'ranger');

    // Ancient Tree Ring stone circle (-82, -74)
    const ringY = groundHeightAt(-82, -74);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.15, 0),
        new THREE.MeshStandardMaterial({ map: this.tex.darkStone, color: 0x627068, roughness: 0.9 })
      );
      st.position.set(-82 + Math.cos(a) * 5.2, ringY + 0.8, -74 + Math.sin(a) * 5.2);
      st.castShadow = true;
      this.scene.add(st);
    }

    // Moss Grotto stone arch (-124, -52)
    const gY = groundHeightAt(-124, -52);
    const gMat = new THREE.MeshStandardMaterial({ map: this.tex.darkStone, color: 0x526158, roughness: 0.92 });
    const gL = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), gMat);
    gL.position.set(-127.5, gY + 1.8, -52);
    const gR = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), gMat);
    gR.position.set(-120.5, gY + 1.8, -52);
    const gTop = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), gMat);
    gTop.position.set(-124, gY + 4.4, -52);
    gTop.scale.set(1.4, 0.55, 0.8);
    this.scene.add(gL, gR, gTop);

    // 3 Glowing Resonant Shard Pickups
    this.createPickup('shard_1', -98, -22, 0x4ae3d4);
    this.createPickup('shard_2', -82, -74, 0x4ae3d4);
    this.createPickup('shard_3', -124, -52, 0x4ae3d4);
  }

  private buildBlackwoodMansionArea() {
    const my = groundHeightAt(116, -62);
    const mansion = createBlackwoodMansion(this.tex);
    mansion.position.set(116, my, -62);
    this.scene.add(mansion);
    this.addCollider(116, -62, 23, 14, 'mansion');

    // Memorial plaque outside the gate (clue: "Founded 1874 · Two Chimes Echo")
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x6f5b3a, roughness: 0.45, metalness: 0.7 })
    );
    plaque.position.set(111.5, groundHeightAt(111.5, -45.5) + 0.85, -45.5);
    this.scene.add(plaque);

    // Manor secret alcove pickup (Vault Key & Cassette #2)
    this.createPickup('vault_key', 116, -53.5, 0xf2b955);
  }

  private buildObservatoryArea() {
    const oy = groundHeightAt(8, -146);
    const obs = createObservatory(this.tex);
    obs.group.position.set(8, oy, -146);
    this.observatoryDome = obs.dome;
    this.scene.add(obs.group);
    this.addCollider(8, -146, 11.4, 11.4, 'observatory');
  }

  private buildEchoVaultArea() {
    const cy = groundHeightAt(-108, -124);
    const cave = createEchoVaultCave(this.tex);
    cave.group.position.set(-108, cy, -124);
    this.vaultCoreRing = cave.coreRing;
    this.vaultBlastDoor = cave.blastDoor;
    this.scene.add(cave.group);
  }

  private buildTreesAndBoulders() {
    const treeCount = 260;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.0, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.92 });
    const leafGeo1 = new THREE.ConeGeometry(2.3, 4.6, 7);
    const leafGeo2 = new THREE.ConeGeometry(1.75, 4.2, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leaves1 = new THREE.InstancedMesh(leafGeo1, leafMat, treeCount);
    const leaves2 = new THREE.InstancedMesh(leafGeo2, leafMat, treeCount);
    trunks.castShadow = !this.isSoftwareGl;
    leaves1.castShadow = !this.isSoftwareGl;
    leaves2.castShadow = !this.isSoftwareGl;

    let placed = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let attempts = 0;
    while (placed < treeCount && attempts < 2200) {
      attempts++;
      const x = (rand() * 2 - 1) * 168;
      const z = (rand() * 2 - 1) * 165 - 8;

      // Skip town plateau, roads, river, bridge, mansion courtyard, observatory, cave clearing
      if (Math.abs(x) < 49 && z > -38 && z < 35) continue;
      if (isOnRoad(x, z) || roadFactor(x, z) > 0.1) continue;
      if (Math.abs(z - riverCenterZ(x)) < riverHalfWidth(x) + 4) continue;
      if (Math.hypot(x - 116, z + 62) < 28) continue;
      if (Math.hypot(x - 8, z + 146) < 24) continue;
      if (Math.hypot(x + 108, z + 124) < 16) continue;
      if (Math.hypot(x - 26, z - 98) < 14) continue;
      if (Math.hypot(x + 98, z + 28) < 10) continue;
      if (Math.hypot(x + 82, z + 74) < 9) continue;
      if (Math.hypot(x + 124, z + 52) < 9) continue;
      if (Math.hypot(x + 68, z - 16) < 10) continue;

      // Denser in forest west side
      if (x > -40 && rand() > 0.42) continue;

      const y = groundHeightAt(x, z);
      if (y > 29) continue;
      const s = 0.85 + rand() * 0.65;

      _mat4.makeTranslation(x, y + 1.8 * s, z);
      _mat4.scale(_v1.set(s, s, s));
      trunks.setMatrixAt(placed, _mat4);

      _mat4.makeTranslation(x, y + 4.8 * s, z);
      _mat4.scale(_v1.set(s, s, s));
      leaves1.setMatrixAt(placed, _mat4);

      _mat4.makeTranslation(x, y + 7.2 * s, z);
      _mat4.scale(_v1.set(s, s, s));
      leaves2.setMatrixAt(placed, _mat4);

      const tint = 0.78 + rand() * 0.34;
      _color.setRGB(0.16 * tint, 0.34 * tint, 0.2 * tint);
      leaves1.setColorAt(placed, _color);
      _color.setRGB(0.2 * tint, 0.4 * tint, 0.24 * tint);
      leaves2.setColorAt(placed, _color);

      this.treePositions.push({ x, z, r: 0.75 * s });
      placed++;
    }

    trunks.count = placed;
    leaves1.count = placed;
    leaves2.count = placed;
    trunks.computeBoundingSphere();
    leaves1.computeBoundingSphere();
    leaves2.computeBoundingSphere();
    this.forestTrunks = trunks;
    this.forestLeaves1 = leaves1;
    this.forestLeaves2 = leaves2;
    this.forestPlacedTotal = placed;
    const cap = Math.min(placed, this.qualityProfile.forestTreeCount);
    trunks.count = cap;
    leaves1.count = cap;
    leaves2.count = cap;
    this.scene.add(trunks, leaves1, leaves2);

    // Broadleaf deciduous trees framing the Town Square & alpine boulevard
    const broadleafCoords: Array<[number, number, number]> = [
      [-19, 14, 1.15], [19, 11, 1.05], [-36, 4, 1.2], [36, 6, 1.18],
      [-14, -24, 1.1], [15, -23, 1.08], [34, -24, 1.22], [-38, -28, 1.25],
      [18, 28, 1.15], [-16, 29, 1.1],
    ];
    const blTrunkMat = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.92 });
    broadleafCoords.forEach(([bx, bz, bs], idx) => {
      const tg = new THREE.Group();
      const by = surfaceHeightAt(bx, bz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * bs, 0.38 * bs, 4.2 * bs, 8), blTrunkMat);
      tr.position.y = 2.1 * bs;
      tr.castShadow = true;
      tg.add(tr);
      const canopyColors = [0x3d5c2b, 0x4b6e32, 0x5c7333, 0x344f26];
      for (let p = 0; p < 5; p++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry((1.85 + (p % 2) * 0.45) * bs, 1),
          new THREE.MeshStandardMaterial({ color: canopyColors[(idx + p) % canopyColors.length], roughness: 0.88 })
        );
        const a = (p / 5) * Math.PI * 2;
        puff.position.set(Math.cos(a) * 1.1 * bs, (4.8 + (p % 3) * 0.55) * bs, Math.sin(a) * 1.1 * bs);
        puff.scale.set(1.1, 0.85, 1.05);
        puff.castShadow = !this.isSoftwareGl;
        tg.add(puff);
      }
      tg.position.set(bx, by, bz);
      this.scene.add(tg);
      this.broadleafSlots.push({ group: tg, x: bx, y: by, z: bz, scale: bs, seed: 1007 + idx * 71 });
      this.treePositions.push({ x: bx, z: bz, r: 0.72 * bs });
    });

    // Instanced boulders scattered near slopes & riverbanks
    const rockCount = 90;
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ map: this.tex.darkStone, roughness: 0.92 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    let rPlaced = 0;
    for (let i = 0; i < 400 && rPlaced < rockCount; i++) {
      const x = (rand() * 2 - 1) * 165;
      const z = (rand() * 2 - 1) * 155;
      if (Math.abs(x) < 46 && z > -36 && z < 34) continue;
      if (roadFactor(x, z) > 0.08) continue;
      const y = groundHeightAt(x, z);
      if (y < WATER_LEVEL) continue;
      const s = 0.55 + rand() * 1.15;
      _mat4.makeTranslation(x, y + 0.35 * s, z);
      _mat4.scale(_v1.set(s * 1.1, s * 0.75, s));
      rocks.setMatrixAt(rPlaced, _mat4);
      const t = 0.75 + rand() * 0.35;
      _color.setRGB(t * 0.6, t * 0.61, t * 0.63);
      rocks.setColorAt(rPlaced, _color);
      rPlaced++;
    }
    rocks.count = rPlaced;
    rocks.computeBoundingSphere();
    this.scene.add(rocks);
  }

  private buildAmbientTownsfolk() {
    const specs: Array<{ color: number; path: Array<[number, number]>; hood?: boolean }> = [
      { color: 0x7d2932, path: [[11, 8], [16, -2], [11, -10], [8, 2]], hood: true }, // Burgundy hoodie like reference
      { color: 0x4a5f73, path: [[-12, 8], [10, 8], [10, -8], [-12, -8]] },
      { color: 0x5c6e4e, path: [[-16, 10], [-16, -10], [-13, -10], [-13, 10]], hood: true },
    ];
    specs.forEach((sp, i) => {
      const m = createCharacterModel(
        {
          name: `Villager_${i}`,
          skinColor: i % 2 === 0 ? 0xd2a27d : 0xc18e67,
          hairColor: 0x241d19,
          jacketColor: sp.color,
          shirtColor: 0xeae5da,
          pantsColor: 0x24282e,
          shoeColor: 0xe6e6e4,
          hasHood: sp.hood,
        },
        this.tex.contactShadow
      );
      const [sx, sz] = sp.path[0];
      m.root.position.set(sx, surfaceHeightAt(sx, sz), sz);
      this.scene.add(m.root);
      this.ambientNpcs.push({
        model: m,
        x: sx,
        z: sz,
        rotY: 0,
        waypoints: sp.path,
        wpIdx: 1,
        speed: 1.55 + i * 0.15,
      });
    });
  }

  private buildVehicles() {
    const configs: Array<{
      id: string;
      kind: VehicleKind;
      name: string;
      color: number;
      x: number;
      z: number;
      rotY: number;
      topSpeed: number;
      accel: number;
      requiresFuse?: boolean;
    }> = [
      {
        id: 'sedan',
        kind: 'sedan',
        name: 'Solmere Touring Sedan',
        color: 0x2f6089,
        x: -18,
        z: -11,
        rotY: Math.PI * 0.5,
        topSpeed: 24,
        accel: 12,
        requiresFuse: true,
      },
      {
        id: 'motorcycle',
        kind: 'motorcycle',
        name: 'Horizon Scrambler',
        color: 0xb84633,
        x: 17,
        z: -7.5,
        rotY: -Math.PI * 0.5,
        topSpeed: 28,
        accel: 17,
      },
      {
        id: 'suv',
        kind: 'suv',
        name: 'Summit Nomad SUV',
        color: 0x425e49,
        x: -33.5,
        z: -8.5,
        rotY: Math.PI * 0.25,
        topSpeed: 22,
        accel: 11,
      },
      {
        id: 'pickup',
        kind: 'pickup',
        name: 'Valley Hauler Pickup',
        color: 0xb88635,
        x: 14,
        z: 48,
        rotY: Math.PI * -0.5,
        topSpeed: 21,
        accel: 10.5,
      },
    ];

    configs.forEach((cfg) => {
      const model = createVehicleModel(cfg.kind, cfg.color, this.tex.contactShadow);
      const y = surfaceHeightAt(cfg.x, cfg.z);
      model.root.position.set(cfg.x, y, cfg.z);
      model.root.rotation.y = cfg.rotY;
      this.scene.add(model.root);
      this.vehicles.push({
        id: cfg.id,
        kind: cfg.kind,
        name: cfg.name,
        model,
        x: cfg.x,
        y,
        z: cfg.z,
        rotY: cfg.rotY,
        speed: 0,
        steerAngle: 0,
        headlights: false,
        requiresFuse: cfg.requiresFuse,
        topSpeed: cfg.topSpeed,
        accel: cfg.accel,
        wheelSpin: 0,
      });
    });
  }

  private createPickup(id: string, x: number, z: number, colorHex: number) {
    const g = new THREE.Group();
    const baseY = surfaceHeightAt(x, z) + 0.85;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.35,
      })
    );
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 4.2, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 1.9;
    g.add(core, beam);
    g.position.set(x, baseY, z);
    this.scene.add(g);
    this.pickups.set(id, { id, mesh: g, x, y: baseY, z, baseY });
  }

  private buildStarField(): THREE.Points {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 290;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 15;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xfff5dc, size: 1.5, transparent: true, opacity: 0 });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildClouds(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf6f8fb, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 16; i++) {
      const c = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(9 + p * 2.5, 8, 6), mat);
        puff.position.set((p - 1) * 11, (p % 2) * 3, 0);
        puff.scale.set(1.5, 0.52, 1.0);
        c.add(puff);
      }
      c.position.set((Math.random() - 0.5) * 360, 72 + Math.random() * 24, (Math.random() - 0.5) * 360);
      group.add(c);
    }
    this.scene.add(group);
    return group;
  }

  private buildRainParticles(): THREE.Points {
    const count = 650;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 75;
      pos[i * 3 + 1] = Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 75;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xbcd4eb, size: 0.25, transparent: true, opacity: 0.6 });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    this.scene.add(pts);
    return pts;
  }

  private buildFireflies(): THREE.Points {
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 200;
      const z = (Math.random() - 0.5) * 180;
      pos[i * 3] = x;
      pos[i * 3 + 1] = groundHeightAt(x, z) + 1.4 + Math.random() * 2.5;
      pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: this.tex.skyGlow,
      color: 0xffdf7a,
      size: 1.15,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildBirds() {
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1f262e, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.35), birdMat);
      lWing.position.x = -0.45;
      const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.35), birdMat);
      rWing.position.x = 0.45;
      g.add(lWing, rWing);
      g.userData = {
        angle: (i / 10) * Math.PI * 2,
        radius: 36 + Math.random() * 44,
        height: 28 + Math.random() * 14,
        speed: 0.14 + Math.random() * 0.08,
      };
      this.scene.add(g);
      this.birdMeshes.push(g);
    }
  }

  private buildWaypointBeacon() {
    this.waypointBeacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.55, 22, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf0be66,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 11;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xf0be66 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.4;
    this.waypointBeacon.add(beam, ring);
    this.scene.add(this.waypointBeacon);
  }

  // -------------------- PUBLIC API FOR REACT --------------------

  public startNewGame() {
    gameAudio.unlock();
    gameAudio.playChime('mission');
    if (this.activeVehicle) this.exitVehicle();
    this.playerX = 0;
    this.playerZ = 32;
    this.playerY = surfaceHeightAt(0, 32);
    this.playerRotY = Math.PI;
    this.aarizX = -3.5;
    this.aarizZ = 24;
    this.aarizY = surfaceHeightAt(-3.5, 24);
    this.aarizRotY = 0.3;
    this.currentMissionIndex = 0;
    this.completedMissionIds = [];
    this.inventoryIds = [];
    this.flags = {};
    this.memories = [];
    this.friendshipScore = 24;
    this.shardsCollected = [];
    this.discoveredLandmarks = ['overlook'];
    this.chatHistory = [];
    this.usedBanter.clear();
    this.timeOfDay = 17.85;
    this.stamina = 100;
    this.weather = 'clear';
    this.pickups.forEach((pv) => {
      pv.mesh.visible = true;
    });
    this.vaultBlastDoor.position.y = 2.6;
    this.subhan.root.position.set(-108, groundHeightAt(-108, -130), -130);
    this.syncActorTransforms();
    this.phase = 'cutscene';
    this.startCutscene('intro');
    this.pushHud(true);
  }

  public continueGame(): boolean {
    gameAudio.unlock();
    const loaded = this.loadFromStorage();
    if (loaded) {
      this.phase = 'playing';
      this.showToast('Journey restored from save');
      this.pushHud(true);
      return true;
    }
    this.startNewGame();
    return false;
  }

  public skipCutscene() {
    if (!this.activeCutscene) return;
    const onComplete = this.activeCutscene.onComplete;
    this.activeCutscene = null;
    this.phase = onComplete === 'ending' ? 'ending' : 'playing';
    this.pushHud(true);
    if (onComplete === 'after_twist') {
      this.completeMission('m15_echo_vault');
      this.flags['twist_revealed'] = true;
      this.flags['subhan_found'] = true;
      this.addMemory('Discovered Aariz was born from Subhan’s Empathy Project');
      this.addMemory('Reunited with Subhan inside the Echo Vault');
      this.openSubhanFinalDialogue();
    } else if (onComplete === 'ending') {
      this.phase = 'playing';
      this.showToast('Free Roam unlocked — explore Solmere with Aariz & Subhan!');
    }
  }

  public advanceCutscene() {
    if (!this.activeCutscene) return;
    this.cutsceneFrameIdx++;
    this.cutsceneFrameTimer = 0;
    if (this.cutsceneFrameIdx >= this.activeCutscene.frames.length) {
      this.skipCutscene();
    } else {
      const f = this.activeCutscene.frames[this.cutsceneFrameIdx];
      if (f.speaker) gameAudio.playVoiceBlip(f.speaker);
      this.cb.onStartCutscene({ ...this.activeCutscene });
    }
  }

  public getCutsceneFrameIndex(): number {
    return this.cutsceneFrameIdx;
  }

  public setDialogueOpen(open: boolean) {
    this.dialoguePaused = open;
    if (open) this.keys.clear();
  }

  public setPuzzleOpen(open: boolean) {
    this.puzzlePaused = open;
    if (open) this.keys.clear();
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    gameAudio.playChime('ui');
    this.showToast(this.cameraMode === 'first' ? 'First-person camera' : 'Third-person camera');
    this.pushHud(true);
  }

  public setWeather(w: WeatherMode) {
    this.weather = w;
    gameAudio.playChime('ui');
    this.pushHud(true);
  }

  public setTimeOfDay(hour: number) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.updateSkyAndLighting(0);
    this.pushHud(true);
  }

  public toggleMute(): boolean {
    const next = !gameAudio.isMuted();
    gameAudio.setMuted(next);
    this.pushHud(true);
    return next;
  }

  public adjustFriendship(delta: number, memoryTag?: string) {
    this.friendshipScore = Math.max(0, Math.min(100, this.friendshipScore + delta));
    if (memoryTag && memoryTag.trim()) this.addMemory(memoryTag.trim());
    this.pushHud(true);
  }

  public showAarizReaction(text: string, emotion: AarizEmotion, speakerName = 'Aariz') {
    this.aarizEmotion = emotion;
    this.aariz.setExpression(emotion);
    this.aarizBubble = { text, emotion, speakerName, timer: 6.5 };
    gameAudio.playVoiceBlip('aariz');
    this.pushHud(true);
  }

  public appendChatMessage(msg: ChatMessage) {
    this.chatHistory = [...this.chatHistory.slice(-29), msg];
    if (msg.source) this.aiSourceMode = msg.source;
  }

  public getChatHistory(): ChatMessage[] {
    return this.chatHistory;
  }

  public getCompanionContext() {
    const loc = getLocationInfo(this.playerX, this.playerZ);
    const active = MISSIONS[this.currentMissionIndex] || null;
    return {
      location: loc.name,
      nearLandmark: loc.region,
      timeOfDay: this.formatTime(this.timeOfDay),
      weather: this.weather,
      activeMissionTitle: active?.title || 'Free Roam',
      activeMissionObjective: active?.objective || 'Explore Solmere with Aariz',
      friendshipScore: this.friendshipScore,
      friendshipTier: getFriendshipTier(this.friendshipScore),
      inVehicle: this.activeVehicle?.name || null,
      memories: this.memories,
      inventory: this.inventoryIds.map((id) => ITEMS[id]?.name || id),
      twistRevealed: Boolean(this.flags['twist_revealed']),
      subhanFound: Boolean(this.flags['subhan_found']),
    };
  }

  public fastTravel(landmarkId: string) {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    if (this.activeVehicle) this.exitVehicle();
    this.playerX = lm.x;
    this.playerZ = lm.z + (lm.id === 'mansion' ? 18 : lm.id === 'observatory' ? 10 : lm.id === 'cave' ? 6 : 2);
    this.playerY = surfaceHeightAt(this.playerX, this.playerZ);
    this.aarizX = this.playerX - 2.6;
    this.aarizZ = this.playerZ + 1.5;
    this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
    gameAudio.playChime('unlock');
    this.showToast(`Arrived at ${lm.name}`);
    this.pushHud(true);
  }

  public handleDialogueAction(action: string) {
    if (action === 'meet_aariz_done') {
      this.completeMission('m1_meet_aariz');
      this.addMemory('Greeted Aariz at Solmere Overlook');
    } else if (action === 'mira_key') {
      this.addInventory('brass_key');
      this.completeMission('m4_cafe_clue');
      this.showAarizReaction('Yes! Brass key secured. Subhan’s cottage is just east of the fountain!', 'happy');
    } else if (action === 'traveler_done') {
      this.inventoryIds = this.inventoryIds.filter((i) => i !== 'reserve_fuel');
      this.completeMission('m9_help_traveler');
      this.adjustFriendship(5, 'Helped Nadia in Pinewood with reserve fuel');
      this.showAarizReaction('Helping strangers in the pines feels right. Ready to hunt those three shards?', 'warm');
    } else if (action === 'mechanic_hint') {
      this.showAarizReaction('Let’s check right behind the garage bay for that 40A fuse.', 'curious');
    } else if (action === 'trigger_ending') {
      this.completeMission('m15_echo_vault');
      this.subhan.root.position.set(2.5, surfaceHeightAt(2.5, 25), 25);
      this.playerX = -0.2;
      this.playerZ = 26;
      this.playerY = surfaceHeightAt(this.playerX, this.playerZ);
      this.aarizX = -2.8;
      this.aarizZ = 24.5;
      this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
      this.timeOfDay = 6.6; // Sunrise dawn
      this.weather = 'golden';
      this.startCutscene('ending_dawn', 'ending');
    }
    this.pushHud(true);
  }

  public solvePuzzle(puzzle: PuzzleType) {
    gameAudio.playChime('puzzle');
    if (puzzle === 'circuit') {
      this.flags['relay_powered'] = true;
      this.completeMission('m6_circuit_reset');
      this.adjustFriendship(6, 'Restored power at Solmere Radio Relay');
      this.showAarizReaction('Whoa! Lights across the ridge just hummed back to life. Nice brain, Muzammil!', 'proud');
    } else if (puzzle === 'keypad') {
      this.flags['mansion_unlocked'] = true;
      this.completeMission('m11_mansion_gate');
      this.adjustFriendship(5, 'Cracked the Blackwood Mansion gate code');
      this.showAarizReaction('Click! 7-4-2 opened it clean. Step inside the courtyard—stay sharp.', 'proud');
      this.aariz.setExpression('proud');
    } else if (puzzle === 'harmonic') {
      this.flags['observatory_aligned'] = true;
      this.addInventory('harmonic_crest');
      this.completeMission('m14_harmonic_lock');
      this.adjustFriendship(8, 'Aligned the Observatory harmonics');
      this.showAarizReaction('The valley is singing! Follow the trail beneath the north cliffs to the Echo Vault!', 'touched');
    }
    this.pushHud(true);
  }

  public saveToStorage(): boolean {
    try {
      const data: SaveGameData = {
        version: 1,
        savedAt: Date.now(),
        playerPos: { x: this.playerX, y: this.playerY, z: this.playerZ, rotY: this.playerRotY },
        aarizPos: { x: this.aarizX, z: this.aarizZ, rotY: this.aarizRotY },
        currentMissionIndex: this.currentMissionIndex,
        completedMissionIds: this.completedMissionIds,
        inventoryIds: this.inventoryIds,
        flags: this.flags,
        memories: this.memories,
        friendshipScore: this.friendshipScore,
        shardsCollected: this.shardsCollected,
        discoveredLandmarks: this.discoveredLandmarks,
        timeOfDay: this.timeOfDay,
        weather: this.weather,
        chatHistory: this.chatHistory.slice(-24),
        activeVehicleId: this.activeVehicle?.id || null,
      };
      mirrorSaveWrite(SAVE_KEY, JSON.stringify(data));
      this.showToast('Game saved');
      this.pushHud(true);
      return true;
    } catch {
      this.showToast('Could not save progress');
      return false;
    }
  }

  public hasSavedGame(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  public loadFromStorage(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw) as SaveGameData;
      this.playerX = d.playerPos.x;
      this.playerY = d.playerPos.y;
      this.playerZ = d.playerPos.z;
      this.playerRotY = d.playerPos.rotY;
      this.aarizX = d.aarizPos.x;
      this.aarizZ = d.aarizPos.z;
      this.aarizRotY = d.aarizPos.rotY;
      this.currentMissionIndex = Math.min(MISSIONS.length - 1, d.currentMissionIndex || 0);
      this.completedMissionIds = d.completedMissionIds || [];
      this.inventoryIds = d.inventoryIds || [];
      this.flags = d.flags || {};
      this.memories = d.memories || [];
      this.friendshipScore = d.friendshipScore ?? 24;
      this.shardsCollected = d.shardsCollected || [];
      this.discoveredLandmarks = d.discoveredLandmarks || ['overlook'];
      this.timeOfDay = d.timeOfDay ?? 17.85;
      this.weather = d.weather ?? 'clear';
      this.chatHistory = d.chatHistory || [];

      // Hide picked-up world visuals
      this.inventoryIds.forEach((id) => {
        const pv = this.pickups.get(id);
        if (pv) pv.mesh.visible = false;
      });
      if (this.flags['twist_revealed']) {
        this.vaultBlastDoor.position.y = 8.2;
      }
      if (this.flags['subhan_found']) {
        this.subhan.root.position.set(2.5, surfaceHeightAt(2.5, 25), 25);
      }
      return true;
    } catch {
      return false;
    }
  }

  public triggerInteract() {
    if (this.phase !== 'playing' || this.dialoguePaused || this.puzzlePaused) return;
    if (this.activeVehicle) {
      this.exitVehicle();
      return;
    }
    const target = this.findNearestInteractable();
    if (!target) return;
    target.run();
  }

  public openQuickChatWithAariz() {
    if (this.phase !== 'playing') return;
    const active = MISSIONS[this.currentMissionIndex] || null;
    this.cb.onOpenDialogue({
      id: 'aariz_chat',
      allowFreeChat: true,
      lines: [
        {
          speaker: 'aariz',
          speakerName: 'Aariz',
          emotion: this.aarizEmotion,
          text: active
            ? `Right here beside you, Muzammil! Want to talk about "${active.title}", hear a joke, or just chat?`
            : 'All ears, Muzammil. What’s on your mind?',
        },
      ],
      lineIndex: 0,
    });
  }

  // -------------------- INTERNAL STORY HELPERS --------------------

  private startCutscene(id: string, onComplete?: string) {
    const seq = CUTSCENES[id];
    if (!seq) return;
    this.activeCutscene = { ...seq, onComplete };
    this.cutsceneFrameIdx = 0;
    this.cutsceneFrameTimer = 0;
    this.phase = 'cutscene';
    this.camCurrentPos.set(...seq.frames[0].camPos);
    this.camCurrentLook.set(...seq.frames[0].camLook);
    this.cb.onStartCutscene(this.activeCutscene);
  }

  private addInventory(id: string) {
    if (!this.inventoryIds.includes(id)) {
      this.inventoryIds.push(id);
      const item = ITEMS[id];
      if (item) this.showToast(`Acquired: ${item.name}`);
      gameAudio.playChime('pickup');
    }
    const pv = this.pickups.get(id);
    if (pv) pv.mesh.visible = false;
  }

  private addMemory(text: string) {
    if (!this.memories.includes(text)) {
      this.memories = [...this.memories.slice(-14), text];
    }
  }

  private completeMission(id: string) {
    if (this.completedMissionIds.includes(id)) return;
    this.completedMissionIds.push(id);
    gameAudio.playChime('mission');
    const idx = MISSIONS.findIndex((m) => m.id === id);
    if (idx === this.currentMissionIndex && this.currentMissionIndex < MISSIONS.length - 1) {
      this.currentMissionIndex++;
      this.showToast(`Mission Complete · Next: ${MISSIONS[this.currentMissionIndex].title}`);
    } else if (idx >= 0) {
      this.showToast(`Completed: ${MISSIONS[idx].title}`);
    }
    this.saveToStorage();
  }

  private showToast(text: string) {
    this.toastMsg = { text, timer: 4.0 };
  }

  private formatTime(h: number): string {
    const hrs = Math.floor(h) % 24;
    const mins = Math.floor((h - Math.floor(h)) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  private openSubhanFinalDialogue() {
    this.cb.onOpenDialogue({
      id: 'subhan_vault_truth',
      onCompleteAction: 'trigger_ending',
      lines: [
        {
          speaker: 'subhan',
          speakerName: 'Subhan',
          text: '“I watched you drift away after last winter, Muzammil. When the valley’s acoustic core amplified every feeling, I built Aariz from our old conversations—so silence would never swallow you whole.”',
        },
        {
          speaker: 'aariz',
          speakerName: 'Aariz',
          emotion: 'touched',
          text: '“I’m sorry I didn’t know how to tell you… honestly, I only just remembered myself. I just knew from the second you stepped off the bus that I wanted to walk beside you.”',
          choices: [
            {
              label: '“You’re still my best friend, Aariz. Nothing changes that.”',
              friendshipDelta: 15,
              memoryTag: 'Promised Aariz he is a real best friend forever',
              aarizReply: { text: '“…Thank you, Muzammil. That’s the kindest thing anyone has ever given me.”', emotion: 'touched' },
            },
            {
              label: '“That’s wild—but I’m glad I didn’t have to walk here alone.”',
              friendshipDelta: 10,
              memoryTag: 'Accepted Aariz warmly after learning the truth',
              aarizReply: { text: '“Wild? Definitely. Worth every mile and terrible mountain pun? Absolutely.”', emotion: 'laughing' },
            },
          ],
        },
        {
          speaker: 'subhan',
          speakerName: 'Subhan',
          text: '“Come on, both of you. The valley core is calm now. Let’s watch the dawn over Solmere together.”',
          action: 'trigger_ending',
        },
      ],
      lineIndex: 0,
    });
  }

  // -------------------- INTERACTABLES --------------------

  private findNearestInteractable(): {
    key: string;
    label: string;
    sub?: string;
    run: () => void;
  } | null {
    const candidates: Array<{ dist: number; key: string; label: string; sub?: string; run: () => void }> = [];

    const check = (x: number, z: number, r: number, label: string, sub: string | undefined, run: () => void) => {
      const d = Math.hypot(this.playerX - x, this.playerZ - z);
      if (d <= r) candidates.push({ dist: d, key: 'E', label, sub, run });
    };

    // Vehicles
    for (const v of this.vehicles) {
      check(v.x, v.z, 3.8, `Drive ${v.name}`, v.requiresFuse && !this.inventoryIds.includes('jumper_fuse') && !this.flags['sedan_fueled'] ? 'Needs 40A Jumper Fuse' : 'Press E to enter', () => {
        if (v.requiresFuse && !this.flags['sedan_fueled']) {
          if (this.inventoryIds.includes('jumper_fuse')) {
            this.flags['sedan_fueled'] = true;
            this.inventoryIds = this.inventoryIds.filter((i) => i !== 'jumper_fuse');
            gameAudio.playChime('unlock');
            this.showToast('Jumper Fuse installed! Sedan ready.');
            this.enterVehicle(v);
          } else {
            this.showAarizReaction('She won’t crank! Check behind Apex Garage for a 40A Jumper Fuse.', 'curious');
          }
        } else {
          this.enterVehicle(v);
        }
      });
    }

    // Aariz dialogue
    check(this.aarizX, this.aarizZ, 3.6, 'Talk to Aariz', 'AI Companion · Ask hints or chat', () => {
      if (!this.completedMissionIds.includes('m1_meet_aariz')) {
        this.cb.onOpenDialogue({
          id: 'intro_aariz',
          allowFreeChat: true,
          onCompleteAction: 'meet_aariz_done',
          lines: [
            {
              speaker: 'aariz',
              speakerName: 'Aariz',
              emotion: 'warm',
              text: '“Hey! You must be Muzammil. Welcome to Solmere—population: three sleepy cafés, twelve million pine trees, and now us.”',
              choices: [
                {
                  label: '“Hey… how do you already know my name?”',
                  friendshipDelta: 4,
                  memoryTag: 'Surprised that Aariz knew his name on arrival',
                  aarizReply: { text: '“Lucky guess… or maybe this valley remembers who’s coming. Either way, I’m glad you got off that bus.”', emotion: 'playful' },
                },
                {
                  label: '“Nice to meet you, Aariz. I’m looking for my friend Subhan.”',
                  friendshipDelta: 6,
                  memoryTag: 'Told Aariz immediately about searching for Subhan',
                  aarizReply: { text: '“Subhan? That guy left half a dozen mysteries humming around town. Count me in—I’ll ride shotgun.”', emotion: 'happy' },
                },
              ],
            },
            {
              speaker: 'aariz',
              speakerName: 'Aariz',
              emotion: 'happy',
              text: '“First stop: Apex Garage just northwest of the fountain. I saw a sedan there that only needs a jumper fuse. Let’s roll!”',
              action: 'meet_aariz_done',
            },
          ],
          lineIndex: 0,
        });
      } else {
        this.openQuickChatWithAariz();
      }
    });

    // Mechanic Tariq
    check(-23.5, -13.5, 3.6, 'Speak with Tariq', 'Apex Mechanic', () => {
      this.cb.onOpenDialogue({
        id: 'mechanic_talk',
        onCompleteAction: 'mechanic_hint',
        lines: [
          {
            speaker: 'mechanic',
            speakerName: 'Tariq',
            text: '“The blue Touring Sedan runs like butter once you pop a 40A jumper fuse in. Pretty sure I left a spare behind the west side of my garage.”',
          },
          {
            speaker: 'mechanic',
            speakerName: 'Tariq',
            text: '“Oh, and your friend Subhan? He drove out toward Blackwood Mansion a few nights back talking about mountain frequencies. Be careful out there.”',
          },
        ],
        lineIndex: 0,
      });
    });

    // Mira at Solmere Café
    check(24, -10, 3.8, 'Speak with Mira', 'Solmere Café', () => {
      const hasKey = this.inventoryIds.includes('brass_key') || this.completedMissionIds.includes('m4_cafe_clue');
      this.cb.onOpenDialogue({
        id: 'mira_talk',
        onCompleteAction: hasKey ? undefined : 'mira_key',
        lines: [
          {
            speaker: 'mira',
            speakerName: 'Mira',
            text: hasKey
              ? '“Did Subhan’s cottage have any answers? Drop back by anytime—my chai is always hot.”'
              : '“Wait… you’re Muzammil! Subhan told me if someone quiet with a backpack showed up asking for him, I should hand over this Brass Key.”',
          },
          {
            speaker: 'mira',
            speakerName: 'Mira',
            text: hasKey
              ? '“Aariz seems like good company for you. Don’t let the valley get too quiet tonight.”'
              : '“He left a cassette inside his cottage just southeast of the square. Good luck finding him, sweetheart.”',
          },
        ],
        lineIndex: 0,
      });
    });

    // Subhan's Cottage Door (28, 12.6)
    check(28, 12.6, 4.0, "Subhan's Cottage Door", this.inventoryIds.includes('brass_key') ? 'Unlock with Brass Key' : 'Locked', () => {
      if (this.completedMissionIds.includes('m5_subhan_cottage')) {
        this.showAarizReaction('We already grabbed Cassette #1 and the Frequency Map. You can replay transcripts in your Journal!', 'warm');
        return;
      }
      if (!this.inventoryIds.includes('brass_key')) {
        this.showAarizReaction('Locked tight. Ask Mira at Solmere Café—I bet she knows where Subhan hid the key.', 'curious');
        return;
      }
      this.addInventory('cassette_1');
      this.addInventory('frequency_map');
      this.completeMission('m5_subhan_cottage');
      this.cb.onOpenDialogue({
        id: 'cottage_cassette',
        lines: [
          {
            speaker: 'subhan',
            speakerName: 'Subhan (Cassette #1)',
            text: '“Muzammil… if you actually took that last bus into Solmere, I owe you coffee. The valley hums at night. Don’t stay lonely out there, brother.”',
          },
          {
            speaker: 'aariz',
            speakerName: 'Aariz',
            emotion: 'touched',
            text: '“Wait… did he just say ‘if you meet someone who already knows your jokes, trust them’? Okay, that gave me chills in a good way.”',
          },
        ],
        lineIndex: 0,
      });
    });

    // Radio Relay Circuit Breaker (-27, 12.2)
    check(-27, 12.2, 4.2, 'Circuit Breaker Panel', this.flags['relay_powered'] ? 'Power Restored' : 'Solve Electrical Puzzle', () => {
      if (this.flags['relay_powered']) {
        this.showAarizReaction('Grid is already humming nicely!', 'happy');
      } else {
        this.cb.onOpenPuzzle('circuit');
      }
    });

    // Stranded Traveler Nadia (-68, 16)
    check(-68, 16, 4.2, 'Speak with Nadia', 'Forest Road Camp', () => {
      if (this.completedMissionIds.includes('m9_help_traveler')) {
        this.cb.onOpenDialogue({
          id: 'nadia_after',
          lines: [{ speaker: 'traveler', speakerName: 'Nadia', text: '“Thanks again for the fuel, Muzammil! The pinewood feels much warmer with the lantern humming.”' }],
          lineIndex: 0,
        });
      } else if (this.inventoryIds.includes('reserve_fuel')) {
        this.cb.onOpenDialogue({
          id: 'nadia_give',
          onCompleteAction: 'traveler_done',
          lines: [
            { speaker: 'traveler', speakerName: 'Nadia', text: '“You brought the fuel can from the boathouse?! Thank you both so much—I thought I’d be stuck in the dark all night.”' },
            { speaker: 'aariz', speakerName: 'Aariz', emotion: 'happy', text: '“Anytime! Stay safe out here. By the way, heard any strange humming in the pines?”' },
            { speaker: 'traveler', speakerName: 'Nadia', text: '“Yes! Three glowing shards near the Ranger Post, the Tree Ring, and Moss Grotto.”' },
          ],
          lineIndex: 0,
        });
      } else {
        this.cb.onOpenDialogue({
          id: 'nadia_need',
          lines: [{ speaker: 'traveler', speakerName: 'Nadia', text: '“My generator ran dry right before dusk. There’s a red reserve fuel can down at the River Boathouse dock if you have a spare minute.”' }],
          lineIndex: 0,
        });
      }
    });

    // Pickups
    for (const [id, pv] of this.pickups.entries()) {
      if (!pv.mesh.visible) continue;
      const item = ITEMS[id];
      check(pv.x, pv.z, 3.6, `Pick up ${item?.name || id}`, item?.category, () => {
        this.addInventory(id);
        if (id === 'jumper_fuse') this.completeMission('m2_garage_fuse');
        if (id === 'reserve_fuel') this.completeMission('m8_fuel_delivery');
        if (id.startsWith('shard_')) {
          if (!this.shardsCollected.includes(id)) this.shardsCollected.push(id);
          this.showAarizReaction(`Found shard ${this.shardsCollected.length} of 3! The teal resonance is getting stronger.`, 'happy');
          if (this.shardsCollected.length >= 3) {
            this.completeMission('m10_forest_shards');
            this.adjustFriendship(8, 'Collected all 3 Resonant Shards together');
          }
        }
        if (id === 'vault_key') {
          this.addInventory('cassette_2');
          this.completeMission('m12_manor_secret');
          this.cb.onOpenDialogue({
            id: 'cassette_2_play',
            lines: [
              {
                speaker: 'subhan',
                speakerName: 'Subhan (Cassette #2)',
                text: '“I built an echo-companion so you wouldn’t face silence alone, Muzammil. I had to seal the Echo Vault from the inside. Align the Observatory, then find the north cave.”',
              },
              {
                speaker: 'aariz',
                speakerName: 'Aariz',
                emotion: 'worried',
                text: '“Wait… an echo-companion? He couldn’t mean… Let’s get up to the Old Observatory right now, Muzammil.”',
              },
            ],
            lineIndex: 0,
          });
        }
        this.pushHud(true);
      });
    }

    // Blackwood Memorial Plaque (111.5, -45.5)
    check(111.5, -45.5, 3.5, 'Read Memorial Plaque', 'Estate Clue', () => {
      this.cb.onOpenDialogue({
        id: 'plaque_clue',
        lines: [
          { speaker: 'muzammil', speakerName: 'Muzammil', text: '“‘Blackwood Estate — Founded 1874. When the valley goes quiet, the bell tolls TWO times.’ So the last two digits of the year and the chime count… 7-4-2.”' },
        ],
        lineIndex: 0,
      });
    });

    // Blackwood Gate Keypad (116, -47)
    check(116, -47, 4.4, 'Blackwood Gate Keypad', this.flags['mansion_unlocked'] ? 'Unlocked' : 'Enter 3-digit code', () => {
      if (this.flags['mansion_unlocked']) {
        this.showAarizReaction('Gate’s unlocked—step up toward the manor portico!', 'happy');
      } else {
        this.cb.onOpenPuzzle('keypad');
      }
    });

    // Observatory Harmonic Console (8, -137.5)
    check(8, -137.5, 4.6, 'Harmonic Dial Console', this.flags['observatory_aligned'] ? 'Harmonics Aligned' : 'Solve Frequency Lock', () => {
      if (this.flags['observatory_aligned']) {
        this.showAarizReaction('Summit frequency is humming cleanly—head down to the Echo Vault cave!', 'proud');
      } else {
        this.cb.onOpenPuzzle('harmonic');
      }
    });

    // Echo Vault Blast Door (-108, -124)
    check(-108, -124, 5.8, 'Echo Vault Door', this.flags['twist_revealed'] ? 'Open' : 'Unlock & Confront Truth', () => {
      if (this.flags['twist_revealed']) {
        this.showAarizReaction('The Echo Vault is quiet and warm now. Subhan is back in town with us.', 'warm');
        return;
      }
      if (!this.inventoryIds.includes('vault_key') && !this.flags['observatory_aligned']) {
        this.showAarizReaction('It’s sealed tight—we need Subhan’s Iron Vault Key from Blackwood Manor and the Observatory alignment first.', 'curious');
        return;
      }
      this.vaultBlastDoor.position.y = 8.2;
      gameAudio.playChime('unlock');
      this.startCutscene('twist_reunion', 'after_twist');
    });

    // Subhan in Town after ending
    if (this.flags['subhan_found']) {
      check(this.subhan.root.position.x, this.subhan.root.position.z, 3.8, 'Talk to Subhan', 'Childhood Friend', () => {
        this.cb.onOpenDialogue({
          id: 'subhan_free',
          lines: [
            {
              speaker: 'subhan',
              speakerName: 'Subhan',
              text: '“Feels good being back in the open air, brother. Aariz really took care of you out there, didn’t he?”',
            },
            {
              speaker: 'aariz',
              speakerName: 'Aariz',
              emotion: 'laughing',
              text: '“Hey, Muzammil kept me from walking into the river at least twice. We’re a solid team.”',
            },
          ],
          lineIndex: 0,
        });
      });
    }

    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0] || null;
  }

  // -------------------- VEHICLES --------------------

  private enterVehicle(v: VehicleEntity) {
    this.activeVehicle = v;
    v.headlights = this.timeOfDay >= 18.5 || this.timeOfDay <= 6.2;
    gameAudio.playChime('unlock');
    this.showToast(`Driving ${v.name} · V camera · L lights · H horn · E exit`);
    this.aariz.root.visible = true;
    this.aariz.setExpression('happy');
    if (v.kind === 'motorcycle') {
      this.showAarizReaction('Hold onto something, Muzammil—we’re taking the Scrambler!', 'laughing');
    } else {
      this.showAarizReaction(`Shotgun! Let’s see what this ${v.name.split(' ').pop()} can do.`, 'playful');
    }
    this.pushHud(true);
  }

  private exitVehicle() {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    v.speed = 0;
    const exitOffsetX = Math.cos(v.rotY) * (v.model.width * 0.8 + 1.1);
    const exitOffsetZ = -Math.sin(v.rotY) * (v.model.width * 0.8 + 1.1);
    this.playerX = v.x - exitOffsetX;
    this.playerZ = v.z - exitOffsetZ;
    this.playerY = surfaceHeightAt(this.playerX, this.playerZ);
    this.aarizX = v.x + exitOffsetX;
    this.aarizZ = v.z + exitOffsetZ;
    this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
    this.activeVehicle = null;
    this.player.root.visible = true;
    this.aariz.root.visible = true;
    this.showToast('Exited vehicle');
    this.pushHud(true);
  }

  // -------------------- COLLISION --------------------

  private resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = THREE.MathUtils.clamp(x, PLAYABLE_MIN_X, PLAYABLE_MAX_X);
    let rz = THREE.MathUtils.clamp(z, PLAYABLE_MIN_Z, PLAYABLE_MAX_Z);

    // AABB sliding collision
    for (const c of this.colliders) {
      const closestX = THREE.MathUtils.clamp(rx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(rz, c.minZ, c.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const d = Math.sqrt(distSq);
        if (d > 0.0001) {
          rx = closestX + (dx / d) * radius;
          rz = closestZ + (dz / d) * radius;
        } else {
          rx += radius;
        }
      }
    }

    // Nearby trees
    for (let i = 0; i < this.treePositions.length; i++) {
      const t = this.treePositions[i];
      const dx = rx - t.x;
      const dz = rz - t.z;
      const minD = radius + t.r;
      if (Math.abs(dx) < minD && Math.abs(dz) < minD) {
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          rx = t.x + (dx / d) * minD;
          rz = t.z + (dz / d) * minD;
        }
      }
    }

    // Keep out of deep water (unless crossing stone bridge)
    if (isDeepWater(rx, rz)) {
      const rc = riverCenterZ(rx);
      const dir = rz >= rc ? 1 : -1;
      rz = rc + dir * (riverHalfWidth(rx) - 1.2);
    }

    return { x: rx, z: rz };
  }

  // -------------------- SIMULATION LOOP --------------------

  public getGraphicsSettings(): GraphicsSettings {
    return { ...this.settings };
  }

  public setGraphicsSettings(partial: Partial<GraphicsSettings>) {
    this.settings = { ...this.settings, ...partial };
    if (partial.presetId) {
      const preset = QUALITY_PROFILES[partial.presetId];
      if (partial.fpsCap === undefined) this.settings.fpsCap = preset.targetFps;
      if (partial.resolutionScale === undefined) this.settings.resolutionScale = null;
      if (partial.shadowsEnabled === undefined) this.settings.shadowsEnabled = null;
      if (partial.bloomEnabled === undefined) this.settings.bloomEnabled = null;
      if (partial.reflectorEnabled === undefined) this.settings.reflectorEnabled = null;
    }
    this.qualityProfile = resolveEffectiveProfile(this.settings);
    gameAudio.setVolumes({
      master: this.settings.masterVolume,
      music: this.settings.musicVolume,
      sfx: this.settings.sfxVolume,
    });
    saveSettings(this.settings);
    this.applyQualityProfile();
    this.pushHud(true);
  }

  public toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      } else {
        void document.documentElement.requestFullscreen?.();
      }
    } catch {
      // Ignore inside restricted WebViews/iframes
    }
  }

  private applyQualityProfile() {
    const p = this.qualityProfile;
    const targetScale = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, p.pixelRatio);
    this.adaptiveRes.reset(targetScale);
    this.renderer.setPixelRatio(targetScale);

    // Camera far plane
    this.camera.far = p.farPlane;
    this.camera.updateProjectionMatrix();

    // Shadows
    const shadowsOn = !this.isSoftwareGl && p.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (shadowsOn && this.sunLight.shadow.mapSize.width !== p.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    const sd = p.shadowDistance;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    // Planar Reflector toggle
    if (this.plazaReflector) {
      this.plazaReflector.visible = !this.isSoftwareGl && p.reflectorEnabled;
    }
    if (this.plazaMat) {
      const useRefl = Boolean(this.plazaReflector && this.plazaReflector.visible);
      this.plazaMat.transparent = useRefl;
      this.plazaMat.opacity = useRefl ? 0.8 : 1.0;
      this.plazaMat.needsUpdate = true;
    }

    // Forest draw-count cap
    if (this.forestTrunks && this.forestLeaves1 && this.forestLeaves2) {
      const cap = Math.min(this.forestPlacedTotal, p.forestTreeCount);
      this.forestTrunks.count = cap;
      this.forestLeaves1.count = cap;
      this.forestLeaves2.count = cap;
    }

    // Update ez-tree shadows
    this.ezTrees.forEach((t) => {
      t.branchesMesh.castShadow = shadowsOn && p.ezTreeCastShadow;
      t.leavesMesh.castShadow = shadowsOn && p.ezTreeCastShadow;
    });
  }

  // Mobile Touch / Virtual Joystick Control API
  public setVirtualMove(x: number, y: number) {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setVirtualLookDelta(dx: number, dy: number) {
    if (this.phase !== 'playing' || this.dialoguePaused || this.puzzlePaused) return;
    const sens = this.settings.mobileSensitivity;
    this.camYaw -= dx * 0.0052 * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0042 * sens, -0.25, 0.85);
  }

  public setVirtualSprint(on: boolean) {
    this.virtualSprint = on;
  }

  public setVirtualBrake(on: boolean) {
    this.virtualBrake = on;
  }

  public triggerJump() {
    if (this.phase === 'playing' && !this.activeVehicle && this.playerGrounded) {
      this.playerVY = 7.4;
      this.playerGrounded = false;
    }
  }

  public triggerHorn() {
    if (this.activeVehicle) gameAudio.playHorn();
  }

  private tickLoop = () => {
    if (this.disposed) return;

    // Frame-rate cap pacing (keeps Infinix Smart 9 cool & prevents battery drain at 30/45 FPS)
    const now = performance.now();
    const minInterval = this.isSoftwareGl ? 0 : 1000 / Math.max(20, this.settings.fpsCap) - 1;
    if (!this.isSoftwareGl && now - this.lastRenderStamp < minInterval) {
      this.rafId = requestAnimationFrame(this.tickLoop);
      return;
    }
    this.lastRenderStamp = now;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    this.frameCounter++;

    // Adaptive resolution monitoring
    if (!this.isSoftwareGl && this.phase === 'playing') {
      const nextScale = this.adaptiveRes.update(
        rawDt,
        this.qualityProfile,
        this.settings.fpsCap,
        this.settings.adaptiveResolution
      );
      if (nextScale !== null) {
        this.renderer.setPixelRatio(nextScale);
      }
    }

    this.updateFrame(dt);
    const useBloom = Boolean(this.composer && !this.isSoftwareGl && this.qualityProfile.bloomEnabled);
    if (useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tickLoop);
    } else {
      this.rafId = requestAnimationFrame(this.tickLoop);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.rafId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private updateFrame(dt: number) {
    // Gentle continuous day progression during play
    if (this.phase === 'playing') {
      this.timeOfDay = (this.timeOfDay + dt * 0.012) % 24;
    }
    this.updateSkyAndLighting(dt);

    // Animate observatory dome, echo core ring, pickups, birds, clouds
    if (this.observatoryDome) this.observatoryDome.rotation.y += dt * 0.14;
    if (this.vaultCoreRing) {
      this.vaultCoreRing.rotation.z += dt * 0.55;
      this.vaultCoreRing.rotation.x = Math.sin(this.elapsed * 0.8) * 0.16;
    }
    this.pickups.forEach((pv) => {
      if (!pv.mesh.visible) return;
      pv.mesh.rotation.y += dt * 1.4;
      pv.mesh.position.y = pv.baseY + Math.sin(this.elapsed * 2.5 + pv.x) * 0.18;
    });
    this.cloudGroup.position.x = Math.sin(this.elapsed * 0.015) * 45;
    this.birdMeshes.forEach((b) => {
      const u = b.userData as { angle: number; radius: number; height: number; speed: number };
      u.angle += u.speed * dt;
      b.position.set(Math.cos(u.angle) * u.radius, u.height + Math.sin(u.angle * 2) * 2.2, Math.sin(u.angle) * u.radius);
      b.rotation.y = -u.angle;
      const flap = Math.sin(this.elapsed * 7 + u.angle * 3) * 0.42;
      b.children[0].rotation.z = flap;
      b.children[1].rotation.z = -flap;
    });

    // Subtle rain animation
    this.rainPoints.visible = this.weather === 'rain';
    if (this.rainPoints.visible) {
      this.rainPoints.position.set(this.playerX, 0, this.playerZ);
      const attr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ry = attr.getY(i) - dt * 26;
        if (ry < 0) ry = 32;
        attr.setY(i, ry);
      }
      attr.needsUpdate = true;
    }

    // Mission beacon placement
    const activeMission = MISSIONS[this.currentMissionIndex];
    if (activeMission && this.phase === 'playing') {
      const bx = activeMission.waypoint.x;
      const bz = activeMission.waypoint.z;
      this.waypointBeacon.visible = true;
      this.waypointBeacon.position.set(bx, surfaceHeightAt(bx, bz), bz);
      this.waypointBeacon.rotation.y += dt * 0.9;
    } else {
      this.waypointBeacon.visible = false;
    }

    // Update ambient NPCs patrolling Solmere (distance-culled for CPU/GPU savings)
    const cull = this.qualityProfile.npcCullDistance;
    for (const npc of this.ambientNpcs) {
      const [tx, tz] = npc.waypoints[npc.wpIdx];
      const dx = tx - npc.x;
      const dz = tz - npc.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.8) {
        npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
      } else {
        npc.x += (dx / d) * npc.speed * dt;
        npc.z += (dz / d) * npc.speed * dt;
        npc.rotY = Math.atan2(dx, dz);
      }
      npc.model.root.position.set(npc.x, surfaceHeightAt(npc.x, npc.z), npc.z);
      npc.model.root.rotation.y = npc.rotY;
      const distPlayer = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);
      npc.model.root.visible = distPlayer < cull + 35;
      if (distPlayer < cull) {
        npc.model.animate(dt, this.elapsed, 'walk');
      }
    }

    // Static story NPC idle animations & visibility culling (keep Subhan always visible for reveal)
    const animateIfNear = (actor: ArticulatedCharacter, mode: 'idle' | 'wave', allowHide = true) => {
      const d = Math.hypot(actor.root.position.x - this.playerX, actor.root.position.z - this.playerZ);
      if (allowHide) {
        actor.root.visible = d < cull + 35;
      }
      if (d < cull) actor.animate(dt, this.elapsed, mode);
    };
    animateIfNear(this.mira, 'idle');
    animateIfNear(this.mechanic, 'idle');
    animateIfNear(this.traveler, 'idle');
    animateIfNear(this.subhan, this.flags['subhan_found'] ? 'wave' : 'idle', false);

    // Mode-specific camera & player simulation
    if (this.phase === 'title') {
      const a = Math.sin(this.elapsed * 0.11) * 0.52 + 0.18;
      this.camera.position.set(Math.sin(a) * 34, 8.8 + Math.sin(this.elapsed * 0.14) * 1.1, Math.cos(a) * 32);
      this.camera.lookAt(0, 5.4, -18);
      this.aariz.animate(dt, this.elapsed, 'wave');
      this.player.animate(dt, this.elapsed, 'idle');
      return;
    }

    if (this.phase === 'cutscene' && this.activeCutscene) {
      const frame = this.activeCutscene.frames[this.cutsceneFrameIdx];
      this.cutsceneFrameTimer += dt;
      _v1.set(...frame.camPos);
      _v2.set(...frame.camLook);
      this.camCurrentPos.lerp(_v1, 1 - Math.exp(-3.2 * dt));
      this.camCurrentLook.lerp(_v2, 1 - Math.exp(-3.8 * dt));
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
      this.player.animate(dt, this.elapsed, 'idle');
      this.aariz.animate(dt, this.elapsed, frame.speaker === 'aariz' ? 'wave' : 'idle');
      if (this.cutsceneFrameTimer >= frame.duration) {
        this.advanceCutscene();
      }
      return;
    }

    // Active Gameplay
    if (!this.dialoguePaused && !this.puzzlePaused) {
      if (this.activeVehicle) {
        this.updateVehicleControl(dt);
      } else {
        this.updatePlayerOnFoot(dt);
      }
    } else {
      this.player.animate(dt, this.elapsed, 'idle');
    }

    this.updateAarizCompanion(dt);
    this.updateGameplayMilestones();
    this.updateCamera(dt);
    this.syncActorTransforms();

    // Update procedural audio ambience
    const riverDist = Math.abs(this.playerZ - riverCenterZ(this.playerX));
    gameAudio.updateAmbience({
      weather: this.weather,
      riverProximity: Math.max(0, 1 - riverDist / 38),
      elevation: this.playerY,
      timeOfDay: this.timeOfDay,
      inVehicle: Boolean(this.activeVehicle),
      vehicleKind: this.activeVehicle?.kind,
      speedRatio: this.activeVehicle ? Math.min(1, Math.abs(this.activeVehicle.speed) / this.activeVehicle.topSpeed) : 0,
    });

    // Bubble & toast timers
    if (this.aarizBubble) {
      this.aarizBubble.timer -= dt;
      if (this.aarizBubble.timer <= 0) this.aarizBubble = null;
    }
    if (this.toastMsg) {
      this.toastMsg.timer -= dt;
      if (this.toastMsg.timer <= 0) this.toastMsg = null;
    }

    // Spontaneous Aariz banter when exploring
    if (!this.dialoguePaused && !this.puzzlePaused && !this.aarizBubble) {
      this.banterTimer -= dt;
      if (this.banterTimer <= 0) {
        this.banterTimer = 30 + Math.random() * 20;
        const pick = pickSpontaneousBanter(this.usedBanter, {
          isNight: this.timeOfDay >= 19 || this.timeOfDay <= 5.5,
          isRain: this.weather === 'rain',
          inVehicle: Boolean(this.activeVehicle),
          nearRiver: riverDist < 22,
          highUp: this.playerY > 14,
          inForest: this.playerX < -52 && this.playerZ < 42,
        });
        if (pick) this.showAarizReaction(pick.text, pick.emotion);
      }
    }

    // Throttled HUD snapshot push (~12 Hz)
    if (this.elapsed - this.lastHudPush > 0.085) {
      this.pushHud(false);
    }
  }

  private updatePlayerOnFoot(dt: number) {
    let moveF = this.virtualMoveY;
    let moveR = this.virtualMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    // Optional keyboard camera yaw turning (Q / C)
    if (this.keys.has('KeyQ')) this.camYaw += dt * 1.9;

    const moving = Math.hypot(moveF, moveR) > 0.08;
    const wantsSprint = this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const sprinting = wantsSprint && moving && this.stamina > 5;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (moving ? 12 : 24));
    }
    const speed = sprinting ? 10.6 : 6.2;

    if (moving) {
      const forwardX = Math.sin(this.camYaw);
      const forwardZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);
      let vx = forwardX * moveF + rightX * moveR;
      let vz = forwardZ * moveF + rightZ * moveR;
      const len = Math.hypot(vx, vz) || 1;
      vx = (vx / len) * speed;
      vz = (vz / len) * speed;

      const res = this.resolveCollisions(this.playerX + vx * dt, this.playerZ + vz * dt, 0.55);
      this.playerX = res.x;
      this.playerZ = res.z;

      const targetRot = Math.atan2(vx, vz);
      let diff = targetRot - this.playerRotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRotY += diff * (1 - Math.exp(-12 * dt));

      this.player.animate(dt, this.elapsed, sprinting ? 'run' : 'walk');

      this.footstepTimer -= dt;
      if (this.playerGrounded && this.footstepTimer <= 0) {
        this.footstepTimer = sprinting ? 0.28 : 0.44;
        gameAudio.playFootstep(isOnRoad(this.playerX, this.playerZ) ? 'road' : 'grass');
      }
    } else {
      this.player.animate(dt, this.elapsed, 'idle');
    }

    // Jump & gravity
    const groundY = surfaceHeightAt(this.playerX, this.playerZ);
    if (this.keys.has('Space') && this.playerGrounded) {
      this.playerVY = 7.4;
      this.playerGrounded = false;
    }
    this.playerVY -= 20.5 * dt;
    this.playerY += this.playerVY * dt;
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.playerVY = 0;
      this.playerGrounded = true;
    }
  }

  private updateVehicleControl(dt: number) {
    const v = this.activeVehicle!;
    let accelIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let steerIn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    if (Math.abs(this.virtualMoveY) > 0.08) accelIn = this.virtualMoveY;
    if (Math.abs(this.virtualMoveX) > 0.08) steerIn = -this.virtualMoveX;
    const braking = this.virtualBrake || this.keys.has('Space');

    if (braking) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 5.5, dt);
    } else if (accelIn !== 0) {
      v.speed += accelIn * v.accel * dt;
      v.speed = THREE.MathUtils.clamp(v.speed, -v.topSpeed * 0.45, v.topSpeed);
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 1.8, dt);
    }

    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steerIn * 0.52, 8.0, dt);
    if (Math.abs(v.speed) > 0.35) {
      const dir = v.speed >= 0 ? 1 : -1;
      v.rotY += v.steerAngle * dir * Math.min(1, Math.abs(v.speed) / 6.5) * 2.15 * dt;
    }

    const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
    const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
    const res = this.resolveCollisions(nx, nz, v.model.radius);
    if (Math.hypot(res.x - nx, res.z - nz) > 0.08) {
      v.speed *= 0.35; // soft collision bounce
    }
    v.x = res.x;
    v.z = res.z;
    v.y = surfaceHeightAt(v.x, v.z);

    // Wheel spin & front steer pivots
    v.wheelSpin += v.speed * dt * 2.4;
    v.model.wheels.forEach((w) => {
      w.rotation.x = v.wheelSpin;
    });
    v.model.frontSteerPivots.forEach((p) => {
      p.rotation.y = v.steerAngle;
    });

    // Align chassis gently to terrain normal
    const norm = terrainNormalAt(v.x, v.z);
    _v1.set(norm.nx, norm.ny, norm.nz);
    _quat.setFromUnitVectors(_up, _v1);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(_up, v.rotY);
    _quat.multiply(yawQuat);
    v.model.root.position.set(v.x, v.y, v.z);
    v.model.root.quaternion.slerp(_quat, 1 - Math.exp(-9 * dt));

    // Motorcycle lean into turns
    if (v.kind === 'motorcycle') {
      v.model.bodyGroup.rotation.z = THREE.MathUtils.damp(v.model.bodyGroup.rotation.z, -v.steerAngle * Math.min(1, Math.abs(v.speed) / 14) * 0.42, 8, dt);
    }

    v.model.setLights(v.headlights, braking || accelIn < 0);

    // Keep player & camera anchored with vehicle
    this.playerX = v.x;
    this.playerY = v.y + 0.5;
    this.playerZ = v.z;
    this.playerRotY = v.rotY;

    // Gentle chase camera yaw alignment when driving
    if (!this.isDragging) {
      let diff = v.rotY - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * (1 - Math.exp(-3.8 * dt));
    }
  }

  private updateAarizCompanion(dt: number) {
    if (this.activeVehicle) {
      // Place Aariz seated right inside the passenger seat!
      const localSeat = this.activeVehicle.model.passengerSeatLocal;
      _v1.copy(localSeat).applyQuaternion(this.activeVehicle.model.root.quaternion).add(this.activeVehicle.model.root.position);
      this.aariz.root.position.copy(_v1);
      this.aariz.root.quaternion.copy(this.activeVehicle.model.root.quaternion);
      this.aariz.animate(dt, this.elapsed, 'sit');
      this.aarizX = _v1.x;
      this.aarizZ = _v1.z;
      return;
    }

    // Cooperative Lantern Sanctuary puzzle: Aariz runs to hold plate B when player nears plate A!
    let targetX = this.playerX + Math.cos(this.playerRotY) * 2.2 - Math.sin(this.playerRotY) * 1.4;
    let targetZ = this.playerZ - Math.sin(this.playerRotY) * 2.2 - Math.cos(this.playerRotY) * 1.4;
    const distToSanctuary = Math.hypot(this.playerX - 22.5, this.playerZ - 98);
    if (distToSanctuary < 12 && !this.completedMissionIds.includes('m7_river_crossing')) {
      targetX = 29.5;
      targetZ = 98;
      this.aarizHelpingSwitch = true;
    } else {
      this.aarizHelpingSwitch = false;
    }

    const dx = targetX - this.aarizX;
    const dz = targetZ - this.aarizZ;
    const d = Math.hypot(dx, dz);

    // Only teleport-recover if absurdly far (e.g. edge glitch), never randomly
    if (d > 48) {
      this.aarizX = this.playerX - 2.2;
      this.aarizZ = this.playerZ + 1.5;
      this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
    } else if (d > 1.35) {
      const aSpeed = d > 6.5 ? 9.8 : 5.4;
      const step = Math.min(d, aSpeed * dt);
      const res = this.resolveCollisions(this.aarizX + (dx / d) * step, this.aarizZ + (dz / d) * step, 0.5);
      this.aarizX = res.x;
      this.aarizZ = res.z;
      const tgtRot = Math.atan2(dx, dz);
      let diff = tgtRot - this.aarizRotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.aarizRotY += diff * (1 - Math.exp(-10 * dt));
      this.aariz.animate(dt, this.elapsed, d > 6.5 ? 'run' : 'walk');
    } else {
      // Face Muzammil warmly when idle
      const faceP = Math.atan2(this.playerX - this.aarizX, this.playerZ - this.aarizZ);
      let diff = faceP - this.aarizRotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.aarizRotY += diff * (1 - Math.exp(-6 * dt));
      this.aariz.animate(dt, this.elapsed, this.aarizHelpingSwitch ? 'hold' : 'idle');
    }

    this.aarizY = surfaceHeightAt(this.aarizX, this.aarizZ);
    this.aariz.root.position.set(this.aarizX, this.aarizY, this.aarizZ);
    this.aariz.root.rotation.set(0, this.aarizRotY, 0);
  }

  private updateGameplayMilestones() {
    // Landmark discovery
    for (const lm of LANDMARKS) {
      if (!this.discoveredLandmarks.includes(lm.id) && Math.hypot(this.playerX - lm.x, this.playerZ - lm.z) < lm.radius) {
        this.discoveredLandmarks.push(lm.id);
        this.showToast(`Discovered: ${lm.name}`);
      }
    }

    // M3: Drive Sedan into Town Square
    if (
      !this.completedMissionIds.includes('m3_first_drive') &&
      this.activeVehicle &&
      Math.hypot(this.playerX, this.playerZ) < 16
    ) {
      this.completeMission('m3_first_drive');
      this.adjustFriendship(5, 'Cruised into Solmere Square together');
      this.showAarizReaction('Okay, ten out of ten parking job! Let’s check out Solmere Café next—Mira always knows town gossip.', 'laughing');
    }

    // M7: Cooperative Lantern Sanctuary Pressure Plates
    const onPlateA = Math.hypot(this.playerX - 22.5, this.playerZ - 98) < 2.2;
    const aarizOnB = Math.hypot(this.aarizX - 29.5, this.aarizZ - 98) < 2.2;
    this.coopSwitchActive = onPlateA && aarizOnB;
    (this.sanctuaryPlateA.material as THREE.MeshStandardMaterial).emissiveIntensity = onPlateA ? 1.8 : 0.45;
    (this.sanctuaryPlateB.material as THREE.MeshStandardMaterial).emissiveIntensity = aarizOnB ? 1.8 : 0.45;
    if (this.coopSwitchActive && !this.completedMissionIds.includes('m7_river_crossing')) {
      this.completeMission('m7_river_crossing');
      this.adjustFriendship(7, 'Solved the Whispering River twin sanctuary plates with Aariz');
      this.showAarizReaction('Teamwork! Both stone plates lit right up—did you feel that pulse run toward the forest?', 'proud');
    }

    // M13: Reach Old Observatory Summit
    if (
      !this.completedMissionIds.includes('m13_mountain_ascent') &&
      Math.hypot(this.playerX - 8, this.playerZ + 142) < 18
    ) {
      this.completeMission('m13_mountain_ascent');
      this.showAarizReaction('Look at Solmere from up here… almost feels like we own the horizon. Ready to align the Harmonic Dial?', 'proud');
    }
  }

  private updateCamera(dt: number) {
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      if (this.cameraMode === 'first') {
        _v1.copy(v.model.driverSeatLocal).add(_v3.set(0, 0.72, 0.12)).applyQuaternion(v.model.root.quaternion).add(v.model.root.position);
        this.camera.position.copy(_v1);
        _v2.set(0, 0.55, 16).applyQuaternion(v.model.root.quaternion).add(v.model.root.position);
        this.camera.lookAt(_v2);
        this.player.root.visible = false;
      } else {
        this.player.root.visible = true;
        const dist = v.kind === 'motorcycle' ? 7.2 : 9.4;
        const height = v.kind === 'motorcycle' ? 3.4 : 4.2;
        _v1.set(
          v.x - Math.sin(this.camYaw) * dist * Math.cos(this.camPitch * 0.6),
          v.y + height + Math.sin(this.camPitch) * 3.5,
          v.z - Math.cos(this.camYaw) * dist * Math.cos(this.camPitch * 0.6)
        );
        const minCamY = surfaceHeightAt(_v1.x, _v1.z) + 1.4;
        if (_v1.y < minCamY) _v1.y = minCamY;
        this.camCurrentPos.lerp(_v1, 1 - Math.exp(-8.5 * dt));
        _v2.set(v.x, v.y + 1.65, v.z);
        this.camCurrentLook.lerp(_v2, 1 - Math.exp(-10 * dt));
        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camCurrentLook);
      }
      // Subtle speed FOV widening
      const targetFov = 58 + Math.min(12, Math.abs(v.speed) * 0.42);
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (Math.abs(this.camera.fov - 58) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'first') {
      this.player.root.visible = false;
      this.camera.position.set(this.playerX, this.playerY + 1.68, this.playerZ);
      _v2.set(
        this.playerX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * 14,
        this.playerY + 1.68 - Math.sin(this.camPitch) * 14,
        this.playerZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * 14
      );
      this.camera.lookAt(_v2);
    } else {
      this.player.root.visible = true;
      const dist = 6.8;
      _v1.set(
        this.playerX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
        this.playerY + 2.3 + Math.sin(this.camPitch) * dist,
        this.playerZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
      );
      const minY = surfaceHeightAt(_v1.x, _v1.z) + 1.1;
      if (_v1.y < minY) _v1.y = minY;
      this.camCurrentPos.lerp(_v1, 1 - Math.exp(-9.5 * dt));
      _v2.set(this.playerX, this.playerY + 1.65, this.playerZ);
      this.camCurrentLook.lerp(_v2, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
    }
  }

  private syncActorTransforms() {
    if (this.activeVehicle) {
      const localDriver = this.activeVehicle.model.driverSeatLocal;
      _v1.copy(localDriver).applyQuaternion(this.activeVehicle.model.root.quaternion).add(this.activeVehicle.model.root.position);
      this.player.root.position.copy(_v1);
      this.player.root.quaternion.copy(this.activeVehicle.model.root.quaternion);
      this.player.animate(0.016, this.elapsed, 'sit');
    } else {
      this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.player.root.rotation.set(0, this.playerRotY, 0);
    }
  }

  private updateSkyAndLighting(dt: number) {
    if (this.mistGroup) {
      this.mistGroup.position.x = Math.sin(this.elapsed * 0.04) * 18;
    }
    if (this.ezTrees.length > 0 && (this.qualityProfile.id === 'pc_high' || this.frameCounter % 2 === 0)) {
      for (let i = 0; i < this.ezTrees.length; i++) {
        this.ezTrees[i].update(this.elapsed);
      }
    }
    if (this.hasRealHdri) {
      const elev = Math.sin(((this.timeOfDay - 6) / 12) * Math.PI);
      this.scene.environmentIntensity = elev < -0.06 ? 0.28 : elev < 0.34 ? 1.15 : 0.92;
    }
    void dt;
    const h = this.timeOfDay;
    const sunAngle = ((h - 6) / 12) * Math.PI; // 0 at dawn, PI/2 noon, PI dusk
    const elevation = Math.sin(sunAngle);
    const isNight = elevation < -0.06;
    const isGolden = this.weather === 'golden' || (elevation >= -0.06 && elevation < 0.34);

    // Position golden low sunset key light to cast warm blazing streaks across wet stone plaza
    const sunDirX = isGolden ? -0.45 : Math.cos(sunAngle) * 0.65;
    const sunDirY = isNight ? 0.35 : Math.max(0.14, elevation);
    const sunDirZ = isGolden ? -0.82 : 0.45;
    this.sunLight.position.set(
      this.playerX + sunDirX * 110,
      Math.max(16, sunDirY * 95),
      this.playerZ + sunDirZ * 110
    );
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    let skyHex = 0x8fb4d6;
    let fogDensity = 0.0036;
    let topHex = 0x2f5a91;
    let midHex = 0x84aacf;
    let horHex = 0xdbe6f0;
    let sunColHex = 0xfff0d1;

    if (isNight) {
      skyHex = 0x101827;
      topHex = 0x070d18;
      midHex = 0x14223a;
      horHex = 0x22334d;
      sunColHex = 0x8fb1e3;
      this.sunLight.color.setHex(0x88a8dc);
      this.sunLight.intensity = 0.55;
      this.hemiLight.color.setHex(0x283e63);
      this.hemiLight.groundColor.setHex(0x14181e);
      this.hemiLight.intensity = 0.62;
      fogDensity = 0.0052;
    } else if (isGolden) {
      skyHex = 0xb98d72;
      topHex = 0x2c476f;
      midHex = 0x8a95ad;
      horHex = 0xf5ab62;
      sunColHex = 0xffdc96;
      this.sunLight.color.setHex(0xffbe75);
      this.sunLight.intensity = 2.65;
      this.hemiLight.color.setHex(0x9fb8de); // cool blue sky fill contrast!
      this.hemiLight.groundColor.setHex(0x52483b);
      this.hemiLight.intensity = 0.85;
      fogDensity = 0.0034;
    } else {
      skyHex = 0x93badb;
      topHex = 0x2d62a3;
      midHex = 0x7baad6;
      horHex = 0xdce8f2;
      sunColHex = 0xfff5de;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.35;
      this.hemiLight.color.setHex(0xb8d9f8);
      this.hemiLight.groundColor.setHex(0x526142);
      this.hemiLight.intensity = 0.92;
      fogDensity = 0.003;
    }

    if (this.weather === 'rain') {
      skyHex = isNight ? 0x0d131d : 0x566470;
      horHex = isNight ? 0x18212e : 0x6f7e8a;
      this.sunLight.intensity *= 0.45;
      fogDensity = 0.0068;
    } else if (this.weather === 'mist') {
      fogDensity = 0.0095;
    }

    if (this.skyMat) {
      this.skyMat.uniforms.uTopColor.value.setHex(topHex);
      this.skyMat.uniforms.uMidColor.value.setHex(midHex);
      this.skyMat.uniforms.uHorizonColor.value.setHex(horHex);
      this.skyMat.uniforms.uSunColor.value.setHex(sunColHex);
      this.skyMat.uniforms.uSunDir.value.set(sunDirX, sunDirY, sunDirZ).normalize();
    }
    if (this.sunGlowSprite) {
      this.sunGlowSprite.visible = !isNight && this.weather !== 'rain';
      this.sunGlowSprite.position.set(
        this.playerX + sunDirX * 320,
        Math.max(24, sunDirY * 260),
        this.playerZ + sunDirZ * 320
      );
      (this.sunGlowSprite.material as THREE.SpriteMaterial).opacity = isGolden ? 0.92 : 0.42;
    }

    (this.scene.background as THREE.Color).setHex(skyHex);
    this.fog.color.setHex(skyHex);
    this.fog.density = fogDensity;

    // Stars & fireflies opacity
    const starMat = this.starField.material as THREE.PointsMaterial;
    starMat.opacity = isNight && this.weather !== 'rain' ? 0.9 : 0;
    const ffMat = this.fireflyPoints.material as THREE.PointsMaterial;
    ffMat.opacity = isNight || isGolden ? 0.65 : 0;

    // Streetlamps warmly glowing during golden hour, rain, and night
    const lampOn = isNight || isGolden || this.weather === 'rain';
    this.lampRefs.forEach((lr) => {
      lr.bulbMat.emissiveIntensity = lampOn ? 2.1 : 0.25;
      lr.light.intensity = lampOn ? 20 : 0;
    });
  }

  private pushHud(force: boolean) {
    if (!force && this.elapsed - this.lastHudPush < 0.08) return;
    this.lastHudPush = this.elapsed;

    const loc = getLocationInfo(this.playerX, this.playerZ);
    const active = MISSIONS[this.currentMissionIndex] || null;
    const waypointDistance = active
      ? Math.round(Math.hypot(this.playerX - active.waypoint.x, this.playerZ - active.waypoint.z))
      : 0;
    const interact = this.phase === 'playing' && !this.dialoguePaused && !this.puzzlePaused
      ? this.findNearestInteractable()
      : null;

    const minimapEntities: MinimapEntity[] = [
      { x: this.playerX, z: this.playerZ, rotY: this.playerRotY, type: 'player' },
      { x: this.aarizX, z: this.aarizZ, rotY: this.aarizRotY, type: 'aariz', label: 'Aariz' },
      { x: this.subhan.root.position.x, z: this.subhan.root.position.z, rotY: 0, type: 'subhan', label: 'Subhan' },
      ...this.vehicles.map((v) => ({ x: v.x, z: v.z, rotY: v.rotY, type: 'vehicle' as const, label: v.name })),
    ];
    if (active) {
      minimapEntities.push({ x: active.waypoint.x, z: active.waypoint.z, rotY: 0, type: 'mission', label: active.waypoint.label });
    }
    this.pickups.forEach((pv) => {
      if (pv.mesh.visible && pv.id.startsWith('shard_')) {
        minimapEntities.push({ x: pv.x, z: pv.z, rotY: 0, type: 'shard' });
      }
    });

    this.cb.onHudUpdate({
      phase: this.phase,
      locationName: loc.name,
      regionName: loc.region,
      playerPos: { x: this.playerX, y: this.playerY, z: this.playerZ, rotY: this.playerRotY },
      aarizPos: { x: this.aarizX, z: this.aarizZ },
      aarizEmotion: this.aarizEmotion,
      aarizBubble: this.aarizBubble ? { text: this.aarizBubble.text, emotion: this.aarizBubble.emotion, speakerName: this.aarizBubble.speakerName } : null,
      timeOfDay: this.timeOfDay,
      timeLabel: this.formatTime(this.timeOfDay),
      weather: this.weather,
      cameraMode: this.cameraMode,
      muted: gameAudio.isMuted(),
      activeMission: active,
      completedMissionIds: [...this.completedMissionIds],
      waypointDistance,
      interactPrompt: interact ? { key: interact.key, label: interact.label, sub: interact.sub } : null,
      inVehicle: this.activeVehicle
        ? {
            id: this.activeVehicle.id,
            kind: this.activeVehicle.kind,
            name: this.activeVehicle.name,
            speedKmh: Math.round(Math.abs(this.activeVehicle.speed) * 3.8),
            headlights: this.activeVehicle.headlights,
            gear: this.activeVehicle.speed < -0.5 ? 'R' : Math.abs(this.activeVehicle.speed) < 0.35 ? 'P' : 'D',
            x: this.activeVehicle.x,
            z: this.activeVehicle.z,
          }
        : null,
      friendshipScore: this.friendshipScore,
      friendshipTier: getFriendshipTier(this.friendshipScore),
      inventory: this.inventoryIds.map((id) => ITEMS[id]).filter(Boolean),
      memories: [...this.memories],
      discoveredLandmarks: [...this.discoveredLandmarks],
      flags: { ...this.flags },
      shardsCount: this.shardsCollected.length,
      minimapEntities,
      aiSourceMode: this.aiSourceMode,
      hasSave: this.hasSavedGame(),
      toast: this.toastMsg?.text || null,
      fpsMode: this.cameraMode === 'first',
      coopSwitchActive: this.coopSwitchActive,
      aarizHelpingSwitch: this.aarizHelpingSwitch,
      vehiclesPositions: this.vehicles.map((v) => ({ id: v.id, x: v.x, z: v.z, name: v.name })),
      stamina: Math.round(this.stamina),
      aarizScreen: (() => {
        if (this.activeVehicle || this.phase !== 'playing') return null;
        _v1.set(this.aarizX, this.aarizY + 2.18, this.aarizZ);
        _v1.project(this.camera);
        const visible = _v1.z < 1 && _v1.x >= -0.95 && _v1.x <= 0.95 && _v1.y >= -0.95 && _v1.y <= 0.95;
        return {
          x: (_v1.x * 0.5 + 0.5) * (this.container.clientWidth || window.innerWidth),
          y: (-_v1.y * 0.5 + 0.5) * (this.container.clientHeight || window.innerHeight),
          visible,
          dist: Math.hypot(this.playerX - this.aarizX, this.playerZ - this.aarizZ),
        };
      })(),
      loadingState: { ...this.loadingState },
      perfStats: {
        fps: this.adaptiveRes.currentFps,
        renderScale: +this.adaptiveRes.getScale().toFixed(2),
        presetLabel: this.qualityProfile.label,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      },
    });
  }

  // -------------------- EVENTS & CLEANUP --------------------

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    this.keys.add(e.code);

    if (this.phase === 'cutscene') {
      if (e.code === 'Space' || e.code === 'Enter') this.advanceCutscene();
      if (e.code === 'Escape') this.skipCutscene();
      return;
    }
    if (this.phase !== 'playing') return;

    if (e.code === 'KeyE' && !this.dialoguePaused && !this.puzzlePaused) {
      this.triggerInteract();
    } else if (e.code === 'KeyV') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyL' && this.activeVehicle) {
      this.activeVehicle.headlights = !this.activeVehicle.headlights;
      this.showToast(this.activeVehicle.headlights ? 'Headlights On' : 'Headlights Off');
    } else if (e.code === 'KeyH' && this.activeVehicle) {
      gameAudio.playHorn();
      this.showAarizReaction('Beep beep! Watch out, Solmere!', 'laughing');
    } else if (e.code === 'KeyT' && !this.dialoguePaused && !this.puzzlePaused) {
      this.openQuickChatWithAariz();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, -0.25, 0.85);
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.tex.dispose();
    gameAudio.dispose();
    this.renderer.dispose();
  }
}
