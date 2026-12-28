export type CharacterId = 'muzammil' | 'aariz' | 'subhan' | 'mira' | 'mechanic' | 'traveler';

export type AarizEmotion =
  | 'warm'
  | 'happy'
  | 'laughing'
  | 'curious'
  | 'worried'
  | 'touched'
  | 'proud'
  | 'playful';

export type WeatherMode = 'clear' | 'mist' | 'rain' | 'golden';
export type CameraMode = 'third' | 'first';
export type VehicleKind = 'sedan' | 'motorcycle' | 'suv' | 'pickup';
export type PuzzleType = 'circuit' | 'keypad' | 'harmonic';
export type GamePhase = 'title' | 'playing' | 'cutscene' | 'ending';

export type FriendshipTier = 'Stranger' | 'Curious' | 'Trusted' | 'Best Friend' | 'Soulbound';

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  category: 'key' | 'clue' | 'part' | 'relic' | 'tape';
  transcript?: string;
}

export interface MissionDef {
  id: string;
  number: number;
  act: 1 | 2 | 3;
  title: string;
  summary: string;
  objective: string;
  waypoint: { x: number; z: number; label: string };
  aarizHint: string;
}

export interface DialogueChoice {
  label: string;
  friendshipDelta?: number;
  memoryTag?: string;
  nextLineIndex?: number;
  aarizReply?: { text: string; emotion: AarizEmotion };
  action?: string;
}

export interface DialogueLine {
  speaker: CharacterId;
  speakerName: string;
  text: string;
  emotion?: AarizEmotion;
  choices?: DialogueChoice[];
  action?: string;
}

export interface DialogueSession {
  id: string;
  lines: DialogueLine[];
  lineIndex: number;
  allowFreeChat?: boolean;
  onCompleteAction?: string;
}

export interface ChatMessage {
  id: string;
  role: 'player' | 'aariz';
  text: string;
  emotion?: AarizEmotion;
  source?: 'live' | 'local';
  timestamp: number;
}

export interface CutsceneFrame {
  speaker?: CharacterId;
  speakerName?: string;
  text: string;
  duration: number;
  camPos: [number, number, number];
  camLook: [number, number, number];
}

export interface CutsceneSequence {
  id: string;
  title?: string;
  frames: CutsceneFrame[];
  onComplete?: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  region: string;
  description: string;
  fastTravel?: boolean;
}

export interface VehicleStateSnapshot {
  id: string;
  kind: VehicleKind;
  name: string;
  speedKmh: number;
  headlights: boolean;
  gear: 'P' | 'R' | 'D';
  x: number;
  z: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  rotY: number;
  type: 'player' | 'aariz' | 'subhan' | 'vehicle' | 'npc' | 'mission' | 'shard' | 'landmark';
  label?: string;
}

export interface SaveGameData {
  version: number;
  savedAt: number;
  playerPos: { x: number; y: number; z: number; rotY: number };
  aarizPos: { x: number; z: number; rotY: number };
  currentMissionIndex: number;
  completedMissionIds: string[];
  inventoryIds: string[];
  flags: Record<string, boolean>;
  memories: string[];
  friendshipScore: number;
  shardsCollected: string[];
  discoveredLandmarks: string[];
  timeOfDay: number;
  weather: WeatherMode;
  chatHistory: ChatMessage[];
  activeVehicleId: string | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  locationName: string;
  regionName: string;
  playerPos: { x: number; y: number; z: number; rotY: number };
  aarizPos: { x: number; z: number };
  aarizEmotion: AarizEmotion;
  aarizBubble: { text: string; emotion: AarizEmotion; speakerName: string } | null;
  timeOfDay: number; // 0..24
  timeLabel: string;
  weather: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  activeMission: MissionDef | null;
  completedMissionIds: string[];
  waypointDistance: number;
  interactPrompt: { key: string; label: string; sub?: string } | null;
  inVehicle: VehicleStateSnapshot | null;
  friendshipScore: number;
  friendshipTier: FriendshipTier;
  inventory: InventoryItem[];
  memories: string[];
  discoveredLandmarks: string[];
  flags: Record<string, boolean>;
  shardsCount: number;
  minimapEntities: MinimapEntity[];
  aiSourceMode: 'unknown' | 'live' | 'local';
  hasSave: boolean;
  toast: string | null;
  fpsMode: boolean;
  coopSwitchActive: boolean;
  aarizHelpingSwitch: boolean;
  vehiclesPositions: Array<{ id: string; x: number; z: number; name: string }>;
  stamina: number;
  aarizScreen: { x: number; y: number; visible: boolean; dist: number } | null;
  loadingState?: {
    loading: boolean;
    progress: number;
    status: string;
    loadedAssets: string[];
    errors: string[];
  };
  perfStats?: {
    fps: number;
    renderScale: number;
    presetLabel: string;
    drawCalls: number;
    triangles: number;
  };
}

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY?: number;
  tag?: string;
}

export interface InteractableDef {
  id: string;
  x: number;
  z: number;
  y?: number;
  radius: number;
  prompt: string;
  sub?: string;
  type: 'npc' | 'pickup' | 'door' | 'puzzle' | 'vehicle' | 'inspect' | 'switch' | 'vault';
  enabled?: () => boolean;
}
