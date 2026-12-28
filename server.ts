import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Explicit CORS allowlist for Capacitor Android & Tauri v2 Windows standalone builds
const ALLOWED_ORIGINS = new Set<string>([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
]);
const extraOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
extraOrigins.forEach((o) => ALLOWED_ORIGINS.add(o));

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface CompanionRequestBody {
  message?: string;
  history?: Array<{ role: 'player' | 'aariz'; text: string }>;
  context?: {
    location?: string;
    timeOfDay?: string;
    weather?: string;
    activeMissionTitle?: string;
    activeMissionObjective?: string;
    friendshipScore?: number;
    friendshipTier?: string;
    inVehicle?: string | null;
    memories?: string[];
    inventory?: string[];
    twistRevealed?: boolean;
    subhanFound?: boolean;
    nearLandmark?: string | null;
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiAvailable: Boolean(ai) });
});

app.post('/api/companion', async (req, res) => {
  if (!ai) {
    res.status(503).json({
      available: false,
      error: 'Live AI companion is offline; using local context-aware dialogue.',
    });
    return;
  }

  const body = (req.body || {}) as CompanionRequestBody;
  const userMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
  if (!userMessage) {
    res.status(400).json({ available: true, error: 'Message cannot be empty.' });
    return;
  }

  const ctx = body.context || {};
  const memoriesText = Array.isArray(ctx.memories) && ctx.memories.length > 0
    ? ctx.memories.slice(-12).join('; ')
    : 'Just met Muzammil at the edge of Solmere.';
  const inventoryText = Array.isArray(ctx.inventory) && ctx.inventory.length > 0
    ? ctx.inventory.slice(0, 20).join(', ')
    : 'Nothing yet';
  const recentHistory = Array.isArray(body.history)
    ? body.history
        .slice(-8)
        .map((h) => `${h.role === 'aariz' ? 'Aariz' : 'Muzammil'}: ${String(h.text).slice(0, 240)}`)
        .join('\n')
    : '';

  const systemInstruction = `You are AARIZ, the loyal, warm, witty, emotionally expressive AI best friend accompanying MUZAMMIL in the 3D story adventure game "Beyond the Silence", set in the remote alpine valley of Solmere.

STRICT CHARACTER IDENTITIES:
- MUZAMMIL: The player, a young person who has felt lonely and disconnected from the world. Speak to him directly with genuine warmth, humor, loyalty, and empathy.
- AARIZ: That is YOU. You are NOT a generic chatbot—you are physically walking, riding, exploring, and solving mysteries beside Muzammil right now. You love subtle dry jokes, poetic observations about the valley, teasing Muzammil kindly when he drives fast, and reassuring him when things feel mysterious.
- SUBHAN: Muzammil's real-life childhood friend who vanished/went quiet while investigating Solmere's silence relay towers and underground Echo Vault.

CURRENT STATE:
- Location: ${ctx.location || 'Solmere Overlook'}
- Nearby landmark: ${ctx.nearLandmark || 'open road'}
- Time of day: ${ctx.timeOfDay || 'Afternoon'}
- Weather: ${ctx.weather || 'Clear'}
- Driving/riding: ${ctx.inVehicle || 'on foot'}
- Current mission: ${ctx.activeMissionTitle || 'Exploring Solmere'} — ${ctx.activeMissionObjective || 'Explore the valley'}
- Friendship level: ${ctx.friendshipTier || 'Curious'} (${Number(ctx.friendshipScore) || 0}/100)
- Inventory: ${inventoryText}
- Shared memories: ${memoriesText}
- Truth about Aariz revealed yet: ${ctx.twistRevealed ? 'YES (you know you were born from Subhan\'s Empathy Project so Muzammil would never be alone again; be heartfelt and humble about it)' : 'NO (do not spoil the twist yet! Hint only subtly if asked who you are)'}
- Reunited with Subhan: ${ctx.subhanFound ? 'YES' : 'NO'}

RULES:
- Reply in 1 to 3 short natural spoken sentences (max 55 words). Never write markdown, bullet lists, or stage directions in asterisks.
- If Muzammil asks for puzzle help, give a clever nudge/hint WITHOUT giving away the exact code or answer directly.
- Never repeat generic canned greetings. Respond genuinely to what Muzammil just said, referencing location/weather/memories naturally when it fits.
- Respond strictly as JSON matching the schema.`;

  const promptText = recentHistory
    ? `Recent dialogue:\n${recentHistory}\n\nMuzammil now says: "${userMessage}"`
    : `Muzammil says: "${userMessage}"`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptText,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Aariz spoken response, 1-3 short natural sentences, no asterisks or markdown.',
            },
            emotion: {
              type: 'string',
              enum: ['warm', 'happy', 'laughing', 'curious', 'worried', 'touched', 'proud', 'playful'],
            },
            friendshipDelta: {
              type: 'integer',
              description: 'Small change in friendship from -2 to 4.',
            },
            memoryTag: {
              type: 'string',
              description: 'Optional short fact worth remembering about Muzammil (empty string if none).',
            },
          },
          required: ['reply', 'emotion', 'friendshipDelta', 'memoryTag'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ available: false, error: 'Empty response from AI service.' });
      return;
    }

    const parsed = JSON.parse(raw) as {
      reply?: string;
      emotion?: string;
      friendshipDelta?: number;
      memoryTag?: string;
    };

    const allowedEmotions = ['warm', 'happy', 'laughing', 'curious', 'worried', 'touched', 'proud', 'playful'];
    const emotion = allowedEmotions.includes(String(parsed.emotion)) ? String(parsed.emotion) : 'warm';
    const reply = String(parsed.reply || '').trim().slice(0, 420);
    if (!reply) {
      res.status(502).json({ available: false, error: 'Malformed AI response.' });
      return;
    }

    const friendshipDelta = Math.max(-2, Math.min(4, Math.round(Number(parsed.friendshipDelta) || 1)));
    const memoryTag = typeof parsed.memoryTag === 'string' ? parsed.memoryTag.trim().slice(0, 90) : '';

    res.json({
      available: true,
      reply,
      emotion,
      friendshipDelta,
      memoryTag,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Companion API request failed';
    res.status(502).json({
      available: false,
      error: message,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Beyond the Silence server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
