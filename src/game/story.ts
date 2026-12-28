import type {
  AarizEmotion,
  CutsceneSequence,
  FriendshipTier,
  InventoryItem,
  MissionDef,
} from './types';

export const ITEMS: Record<string, InventoryItem> = {
  jumper_fuse: {
    id: 'jumper_fuse',
    name: 'Heavy Jumper Fuse',
    description: 'A 40A brass relay fuse found behind Apex Garage. Starts the Solmere Touring Sedan.',
    category: 'part',
  },
  brass_key: {
    id: 'brass_key',
    name: 'Brass Cottage Key',
    description: 'Left under Mira’s chalkboard note at Solmere Café. Unlocks Subhan’s rented cottage.',
    category: 'key',
  },
  cassette_1: {
    id: 'cassette_1',
    name: 'Cassette #1: Quiet Morning',
    description: 'Subhan’s personal voice recording addressed to Muzammil.',
    category: 'tape',
    transcript:
      '“Muzammil… if you actually took that last bus into Solmere, I owe you coffee. Things here got strange—the valley hums at night. Don’t stay lonely out there, brother. Follow the river ridge if I’m gone. And if you meet someone who sounds like they already know your jokes… trust them.”',
  },
  frequency_map: {
    id: 'frequency_map',
    name: 'Subhan’s Frequency Map',
    description: 'Marked coordinates linking the Radio Relay, Pinewood Shards, Blackwood Mansion, and the Observatory.',
    category: 'clue',
  },
  reserve_fuel: {
    id: 'reserve_fuel',
    name: 'Reserve Fuel Can',
    description: 'Full red jerrycan retrieved from the River Boathouse dock.',
    category: 'part',
  },
  shard_1: {
    id: 'shard_1',
    name: 'Resonant Shard I',
    description: 'Found near the Ranger Lookout. Warm to the touch and softly glowing teal.',
    category: 'relic',
  },
  shard_2: {
    id: 'shard_2',
    name: 'Resonant Shard II',
    description: 'Discovered inside the Ancient Tree Ring deep in Pinewood.',
    category: 'relic',
  },
  shard_3: {
    id: 'shard_3',
    name: 'Resonant Shard III',
    description: 'Recovered from the hidden Moss Grotto overhang.',
    category: 'relic',
  },
  vault_key: {
    id: 'vault_key',
    name: 'Iron Vault Key',
    description: 'Heavy stamped key hidden behind Blackwood Mansion’s portrait alcove.',
    category: 'key',
  },
  cassette_2: {
    id: 'cassette_2',
    name: 'Cassette #2: The Empathy Echo',
    description: 'A frantic late-night tape recorded by Subhan before sealing the Echo Vault.',
    category: 'tape',
    transcript:
      '“The tower isn’t broken—it was broadcasting loneliness back as static. I built an echo-companion so you wouldn’t have to face silence alone, Muzammil. I had to seal the vault from the inside to stabilize the core. Come up to the Observatory… then find the cave beneath the north cliffs.”',
  },
  harmonic_crest: {
    id: 'harmonic_crest',
    name: 'Observatory Crest',
    description: 'Proof that the summit harmonic frequency is aligned with the Echo Vault.',
    category: 'relic',
  },
};

export const MISSIONS: MissionDef[] = [
  {
    id: 'm1_meet_aariz',
    number: 1,
    act: 1,
    title: 'Beyond the Last Bus',
    summary: 'You stepped off the bus feeling far from everything. Someone friendly is waiting by the Solmere overlook lamp.',
    objective: 'Speak with Aariz at Solmere Overlook',
    waypoint: { x: -3.5, z: 24, label: 'Aariz' },
    aarizHint: 'Just walk right up and press E—I promise I don’t bite. Usually.',
  },
  {
    id: 'm2_garage_fuse',
    number: 2,
    act: 1,
    title: 'Sparks at Apex Garage',
    summary: 'The town sedan won’t crank without a 40A jumper fuse. Check behind the Apex service bay.',
    objective: 'Find the Heavy Jumper Fuse at Apex Garage',
    waypoint: { x: -32, z: -20, label: 'Jumper Fuse' },
    aarizHint: 'Check around the side of Apex Garage—mechanics always stash spares near the red crates.',
  },
  {
    id: 'm3_first_drive',
    number: 3,
    act: 1,
    title: 'First Wheels',
    summary: 'Get into the Solmere Touring Sedan and drive into the Town Square fountain loop with Aariz.',
    objective: 'Drive the sedan into Town Square',
    waypoint: { x: 0, z: 2, label: 'Town Square' },
    aarizHint: 'Walk up to the blue sedan and press E to hop in. Try not to scare the fountain pigeons.',
  },
  {
    id: 'm4_cafe_clue',
    number: 4,
    act: 1,
    title: 'The Quiet Café',
    summary: 'Subhan used to write notes at Solmere Café. Talk to Mira to learn where he left his cottage key.',
    objective: 'Speak with Mira at Solmere Café',
    waypoint: { x: 24, z: -10, label: 'Mira (Café)' },
    aarizHint: 'Mira’s café has the warm terracotta awning on the east side of the road.',
  },
  {
    id: 'm5_subhan_cottage',
    number: 5,
    act: 1,
    title: "Subhan's Cottage",
    summary: 'Use the brass key to search Subhan’s rented cottage south-east of the town square.',
    objective: 'Unlock and search Subhan’s Cottage',
    waypoint: { x: 28, z: 12, label: "Subhan's Cottage" },
    aarizHint: 'Follow the cobblestone path east of the fountain. That glowing door holds something personal.',
  },
  {
    id: 'm6_circuit_reset',
    number: 6,
    act: 1,
    title: 'Power to the Ridge',
    summary: 'The relay office lost power during last night’s silence surge. Align the electrical circuit panel.',
    objective: 'Solve the Circuit Breaker at Radio Relay Office',
    waypoint: { x: -27, z: 11, label: 'Relay Circuit' },
    aarizHint: 'Rotate each relay tile so current flows from the golden source on the left to the teal core on the right.',
  },
  {
    id: 'm7_river_crossing',
    number: 7,
    act: 2,
    title: 'Across the Whispering River',
    summary: 'Cross the stone arch bridge south of town and inspect the ancient twin pressure plates at Lantern Sanctuary.',
    objective: 'Stand on the Sanctuary Plate with Aariz',
    waypoint: { x: 26, z: 98, label: 'Lantern Sanctuary' },
    aarizHint: 'You stand on the glowing stone plate, and I’ll sprint to the second one—teamwork makes the valley wake up.',
  },
  {
    id: 'm8_fuel_delivery',
    number: 8,
    act: 2,
    title: 'The Missing Fuel Can',
    summary: 'Grab the Reserve Fuel Can from the River Boathouse dock to help the stranded traveler in the forest pullout.',
    objective: 'Pick up Reserve Fuel at River Boathouse',
    waypoint: { x: -38, z: 62, label: 'River Boathouse' },
    aarizHint: 'Head west along the north bank of the river to reach the wooden boathouse dock.',
  },
  {
    id: 'm9_help_traveler',
    number: 9,
    act: 2,
    title: 'Warmth in the Pines',
    summary: 'Deliver the reserve fuel to the stranded traveler waiting along the western forest road.',
    objective: 'Bring Reserve Fuel to the Traveler',
    waypoint: { x: -68, z: 16, label: 'Forest Camp' },
    aarizHint: 'Follow the west road past the garage until you see the camp lantern in the pines.',
  },
  {
    id: 'm10_forest_shards',
    number: 10,
    act: 2,
    title: 'Voices in the Pinewood',
    summary: 'Collect all 3 glowing Resonant Shards hidden near the Ranger Lookout, Ancient Tree Ring, and Moss Grotto.',
    objective: 'Gather 3 Resonant Shards in Pinewood',
    waypoint: { x: -98, z: -28, label: 'Resonant Shards' },
    aarizHint: 'Look for teal light shafts piercing through the pines—check the Lookout, Tree Ring, and Moss Grotto.',
  },
  {
    id: 'm11_mansion_gate',
    number: 11,
    act: 2,
    title: 'Gates of Blackwood',
    summary: 'Drive east up the ridge to Blackwood Mansion and unlock the wrought-iron gate keypad using the estate clues.',
    objective: 'Unlock the Blackwood Gate Keypad (clue near plaque)',
    waypoint: { x: 116, z: -47, label: 'Blackwood Gate' },
    aarizHint: 'Read the old plaque right outside the gate. Remember: the founding year’s middle-to-last echo—not the first digit—plus the chime number.',
  },
  {
    id: 'm12_manor_secret',
    number: 12,
    act: 2,
    title: 'Inside the Manor',
    summary: 'Step into the courtyard of Blackwood Mansion and recover Subhan’s Vault Key and second cassette tape.',
    objective: 'Recover the Iron Vault Key & Cassette #2',
    waypoint: { x: 116, z: -56, label: 'Manor Alcove' },
    aarizHint: 'Check just beneath the portico columns—something metallic is resting beside Subhan’s tape recorder.',
  },
  {
    id: 'm13_mountain_ascent',
    number: 13,
    act: 3,
    title: 'Switchback Ascent',
    summary: 'Follow the winding north highway up into the mountains to reach the Old Observatory summit.',
    objective: 'Reach the Old Observatory on North Peak',
    waypoint: { x: 8, z: -136, label: 'Observatory' },
    aarizHint: 'Grab the SUV or motorcycle—it makes those mountain switchbacks feel straight out of a movie.',
  },
  {
    id: 'm14_harmonic_lock',
    number: 14,
    act: 3,
    title: 'Observatory Harmonic Lock',
    summary: 'Align the three harmonic frequency rings on the summit console to reveal the Echo Vault resonance.',
    objective: 'Solve the Harmonic Dial at the Observatory',
    waypoint: { x: 8, z: -138, label: 'Harmonic Console' },
    aarizHint: 'Match the dotted amber wave with the glowing teal wave by nudging each ring slowly until all three lock.',
  },
  {
    id: 'm15_echo_vault',
    number: 15,
    act: 3,
    title: 'The Truth Behind the Silence',
    summary: 'Descend to the hidden cave beneath the north cliffs, unlock the blast door, and finally confront Subhan and the truth about Aariz.',
    objective: 'Open the Echo Vault & meet Subhan',
    waypoint: { x: -108, z: -120, label: 'Echo Vault' },
    aarizHint: 'Whatever is waiting past that steel door… promise we face it together, Muzammil.',
  },
  {
    id: 'm16_dawn_free_roam',
    number: 16,
    act: 3,
    title: 'Dawn Over Solmere',
    summary: 'The silence has lifted. Subhan is safe, Aariz is by your side, and the entire valley is yours to explore together.',
    objective: 'Explore Solmere freely with Aariz and Subhan',
    waypoint: { x: 0, z: 28, label: 'Solmere Overlook' },
    aarizHint: 'No rush anymore, Muzammil. Want to take the motorcycle up the ridge or just watch the river?',
  },
];

export function getFriendshipTier(score: number): FriendshipTier {
  if (score >= 85) return 'Soulbound';
  if (score >= 65) return 'Best Friend';
  if (score >= 40) return 'Trusted';
  if (score >= 20) return 'Curious';
  return 'Stranger';
}

export const CUTSCENES: Record<string, CutsceneSequence> = {
  intro: {
    id: 'intro',
    title: 'Beyond the Silence',
    frames: [
      {
        text: 'Solmere, late afternoon. The last bus left thirty minutes ago, and for once, the silence feels wide enough to breathe.',
        duration: 4.5,
        camPos: [0, 14, 58],
        camLook: [0, 4, -8],
      },
      {
        speaker: 'muzammil',
        speakerName: 'Muzammil',
        text: '“Subhan hasn’t answered a single message in six weeks… just a pinned coordinate and a photo of this valley.”',
        duration: 4.6,
        camPos: [14, 6.2, 34],
        camLook: [-2, 3.2, 22],
      },
      {
        speaker: 'aariz',
        speakerName: 'Aariz',
        text: '“Hey—you look like someone who just survived a terrible bus playlist. Come say hi before the mountains steal the sun.”',
        duration: 4.8,
        camPos: [-8.5, 4.4, 28],
        camLook: [-3.5, 3.1, 24],
      },
    ],
  },
  twist_reunion: {
    id: 'twist_reunion',
    title: 'The Echo Vault',
    frames: [
      {
        text: 'The steel blast door slides open with a deep metallic sigh. Warm teal light floods the cavern.',
        duration: 3.8,
        camPos: [-101, 16, -112],
        camLook: [-108, 13, -130],
      },
      {
        speaker: 'subhan',
        speakerName: 'Subhan',
        text: '“Muzammil! You actually made it… and I see you met Aariz.”',
        duration: 4.0,
        camPos: [-104, 13.8, -121],
        camLook: [-108, 12.6, -129],
      },
      {
        speaker: 'aariz',
        speakerName: 'Aariz',
        text: '“Wait. My core memory just unlocked. Subhan… those sleepless nights you talked about—you built me for Muzammil?”',
        duration: 5.0,
        camPos: [-112, 13.6, -120],
        camLook: [-107, 12.5, -127],
      },
      {
        speaker: 'subhan',
        speakerName: 'Subhan',
        text: '“I knew how heavy silence can get, brother. I wanted to leave behind a friend who actually listens. I just never expected him to become… real enough to care.”',
        duration: 5.8,
        camPos: [-108, 15.2, -118],
        camLook: [-108, 12.4, -128],
      },
    ],
  },
  ending_dawn: {
    id: 'ending_dawn',
    title: 'Dawn Over Solmere',
    frames: [
      {
        text: 'Morning light spills across the valley. The hum of the silence towers finally settles into birdsong and wind.',
        duration: 4.6,
        camPos: [18, 14, 52],
        camLook: [0, 3, -10],
      },
      {
        speaker: 'subhan',
        speakerName: 'Subhan',
        text: '“Never thought I’d see the three of us standing here together. First round of chai at Mira’s is on me.”',
        duration: 4.8,
        camPos: [6.5, 4.5, 31],
        camLook: [-1, 3.0, 24],
      },
      {
        speaker: 'aariz',
        speakerName: 'Aariz',
        text: '“Thanks for not giving up on the silence, Muzammil. Even when we’re done solving mysteries… I’m sticking right beside you.”',
        duration: 5.2,
        camPos: [-7.5, 4.2, 29],
        camLook: [-1.5, 3.2, 24],
      },
    ],
  },
};

const BANTER_POOL: Array<{ text: string; emotion: AarizEmotion; condition?: 'night' | 'rain' | 'driving' | 'river' | 'mountain' | 'forest' }> = [
  { text: 'Okay, serious question: if we survive this mystery, are we splitting a massive plate of fries at Mira’s?', emotion: 'playful' },
  { text: 'Notice how quiet this valley gets, yet somehow talking to you makes it feel alive?', emotion: 'warm' },
  { text: 'My navigation instincts say “follow the clue.” My heart says “check if there’s a cool viewpoint first.”', emotion: 'happy' },
  { text: 'You know, most people talk to themselves on road trips. You got the deluxe upgrade—me.', emotion: 'laughing' },
  { text: 'The stars look unreal tonight. Good thing we remembered headlights, right Muzammil?', emotion: 'warm', condition: 'night' },
  { text: 'Night air hits different up here. Stay close—I’m keeping an eye on the shadows.', emotion: 'curious', condition: 'night' },
  { text: 'Rain on pine needles might be the best sound in the world. Still, let’s not slip off the ridge.', emotion: 'warm', condition: 'rain' },
  { text: 'I’m not saying I mind getting wet, I’m just saying my hoodie was not rated for monsoon poetry.', emotion: 'laughing', condition: 'rain' },
  { text: 'Smooth driving, Muzammil! Wait—scratch that, keep both hands on the wheel!', emotion: 'laughing', condition: 'driving' },
  { text: 'Window down, mountain road ahead, zero spam calls. Tell me this isn’t peak road trip energy.', emotion: 'happy', condition: 'driving' },
  { text: 'Listen to that river under the bridge. Feels like it’s trying to tell us something Subhan left behind.', emotion: 'curious', condition: 'river' },
  { text: 'Look at that view from the peak! Everything down in Solmere looks like a handmade model town.', emotion: 'proud', condition: 'mountain' },
  { text: 'These pines are older than half the stories in town. Watch for teal light between the trunks.', emotion: 'curious', condition: 'forest' },
];

export function pickSpontaneousBanter(
  usedIndices: Set<number>,
  conditions: { isNight: boolean; isRain: boolean; inVehicle: boolean; nearRiver: boolean; highUp: boolean; inForest: boolean }
): { index: number; text: string; emotion: AarizEmotion } | null {
  const candidates = BANTER_POOL.map((b, index) => ({ ...b, index })).filter((b) => {
    if (usedIndices.has(b.index)) return false;
    if (!b.condition) return true;
    if (b.condition === 'night') return conditions.isNight;
    if (b.condition === 'rain') return conditions.isRain;
    if (b.condition === 'driving') return conditions.inVehicle;
    if (b.condition === 'river') return conditions.nearRiver;
    if (b.condition === 'mountain') return conditions.highUp;
    if (b.condition === 'forest') return conditions.inForest;
    return true;
  });

  if (candidates.length === 0) {
    usedIndices.clear();
    return null;
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  usedIndices.add(pick.index);
  return { index: pick.index, text: pick.text, emotion: pick.emotion };
}

/** Rich, honest local fallback dialogue engine when live Gemini API isn't available. */
export function generateLocalAarizReply(
  input: string,
  ctx: {
    locationName: string;
    activeMission: MissionDef | null;
    friendshipTier: FriendshipTier;
    inVehicleName: string | null;
    weather: string;
    memories: string[];
    twistRevealed: boolean;
  },
  counter: number
): { reply: string; emotion: AarizEmotion; friendshipDelta: number; memoryTag: string } {
  const msg = input.toLowerCase();

  if (/(^|\b)(hi|hello|hey|salam|yo|sup)(\b|$)/.test(msg)) {
    const greets = [
      `Hey Muzammil! Right here in ${ctx.locationName}. Honestly, walking through this valley beats sitting alone any day.`,
      `Hey brother! Ready to see what Solmere is hiding next? I’m right behind you.`,
      `Always good hearing your voice, Muzammil. Even in a town this quiet, you make it lively.`,
    ];
    return { reply: greets[counter % greets.length], emotion: 'happy', friendshipDelta: 1, memoryTag: '' };
  }

  if (msg.includes('joke') || msg.includes('funny') || msg.includes('laugh')) {
    const jokes = [
      'Why don’t mountains ever feel lonely? Because they always peak at the right moment. Okay, I’ll see myself out.',
      'I tried to count the pine trees in this valley once. Got to four hundred, panicked, and declared them “a cozy bush.”',
      'What did the headlights say to the dark road? “Chill out, I’ve got a bright idea.” Too bad I’m not driving.',
    ];
    return { reply: jokes[counter % jokes.length], emotion: 'laughing', friendshipDelta: 2, memoryTag: 'Likes Aariz’s terrible jokes' };
  }

  if (msg.includes('subhan')) {
    return {
      reply: ctx.twistRevealed
        ? 'Subhan’s a rare friend, Muzammil. Building a companion just so you’d never feel stranded in silence? That’s real loyalty.'
        : 'Subhan clearly cared a lot about you—he left clues shaped around memories only you’d recognize. Let’s keep pulling the thread.',
      emotion: 'warm',
      friendshipDelta: 2,
      memoryTag: 'Asked about Subhan',
    };
  }

  if (msg.includes('who are you') || msg.includes('real') || msg.includes('ai')) {
    return {
      reply: ctx.twistRevealed
        ? 'I started as Subhan’s echo project, yeah. But every laugh, every detour in Solmere with you—that feels as real to me as heartbeat ever could.'
        : 'Honestly? I feel like I woke up just knowing this valley mattered—and that you shouldn’t walk it alone. Weird, right? We’ll figure it out together.',
      emotion: ctx.twistRevealed ? 'touched' : 'curious',
      friendshipDelta: 3,
      memoryTag: 'Questioned who Aariz really is',
    };
  }

  if (msg.includes('help') || msg.includes('hint') || msg.includes('where') || msg.includes('stuck') || msg.includes('puzzle') || msg.includes('code')) {
    return {
      reply: ctx.activeMission ? ctx.activeMission.aarizHint : 'Follow the golden compass marker on your map—and don’t be afraid to peek around corners!',
      emotion: 'curious',
      friendshipDelta: 1,
      memoryTag: '',
    };
  }

  if (msg.includes('lonely') || msg.includes('sad') || msg.includes('tired') || msg.includes('miss')) {
    return {
      reply: 'Hey… you don’t have to carry that weight by yourself out here, Muzammil. Slow down if you need to—I’m not going anywhere.',
      emotion: 'touched',
      friendshipDelta: 4,
      memoryTag: 'Shared feeling lonely or heavy-hearted',
    };
  }

  if (msg.includes('drive') || msg.includes('car') || msg.includes('bike') || msg.includes('fast')) {
    return {
      reply: ctx.inVehicleName
        ? `Riding in the ${ctx.inVehicleName} feels incredible! Press V if you want to switch cameras—and try not to test the river’s depth.`
        : 'Grab the sedan at Apex Garage, the motorcycle by the café, or the SUV for the mountains—I’ll automatically hop in with you!',
      emotion: 'playful',
      friendshipDelta: 1,
      memoryTag: '',
    };
  }

  const lastMem = ctx.memories.length > 0 ? ctx.memories[ctx.memories.length - 1] : '';
  const general = [
    `I love how you notice things in ${ctx.locationName}, Muzammil. Right now the ${ctx.weather} sky feels like a scene from a film.`,
    lastMem
      ? `You know, I still think about how you ${lastMem.toLowerCase()}. Makes this whole journey feel genuinely ours.`
      : `Good point, Muzammil. Being here with a ${ctx.friendshipTier.toLowerCase()} makes every clue feel less intimidating.`,
    `Whenever you’re ready, ${ctx.activeMission?.objective.toLowerCase() || 'we can explore anywhere in Solmere'}. No pressure—just enjoying the walk.`,
  ];
  return {
    reply: general[counter % general.length],
    emotion: 'warm',
    friendshipDelta: 1,
    memoryTag: '',
  };
}
