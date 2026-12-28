import { useEffect, useRef, useState } from 'react';
import { Send, X, ArrowRight } from 'lucide-react';
import type {
  AarizEmotion,
  ChatMessage,
  DialogueChoice,
  DialogueSession,
  FriendshipTier,
  MissionDef,
} from '../game/types';
import { generateLocalAarizReply } from '../game/story';
import { gameAudio } from '../game/audio';
import { apiUrl } from '../game/apiConfig';

interface DialogueOverlayProps {
  session: DialogueSession;
  chatHistory: ChatMessage[];
  aiSourceMode: 'unknown' | 'live' | 'local';
  companionContext: {
    location: string;
    nearLandmark: string;
    timeOfDay: string;
    weather: string;
    activeMissionTitle: string;
    activeMissionObjective: string;
    friendshipScore: number;
    friendshipTier: string;
    inVehicle: string | null;
    memories: string[];
    inventory: string[];
    twistRevealed: boolean;
    subhanFound: boolean;
  };
  activeMission: MissionDef | null;
  onClose: () => void;
  onChoice: (choice: DialogueChoice) => void;
  onCompleteAction: (action: string) => void;
  onNewChatMessage: (msg: ChatMessage, emotion?: AarizEmotion, friendshipDelta?: number, memoryTag?: string) => void;
}

export function DialogueOverlay({
  session,
  chatHistory,
  aiSourceMode,
  companionContext,
  activeMission,
  onClose,
  onChoice,
  onCompleteAction,
  onNewChatMessage,
}: DialogueOverlayProps) {
  const [lineIdx, setLineIdx] = useState(session.lineIndex);
  const [freeInput, setFreeInput] = useState('');
  const [sending, setSending] = useState(false);
  const [localReplyOverride, setLocalReplyOverride] = useState<{ speakerName: string; text: string; emotion?: AarizEmotion } | null>(null);
  const [replyCounter, setReplyCounter] = useState(0);
  const [liveBadge, setLiveBadge] = useState<'unknown' | 'live' | 'local'>(aiSourceMode);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLineIdx(session.lineIndex);
    setLocalReplyOverride(null);
  }, [session]);

  useEffect(() => {
    setLiveBadge(aiSourceMode);
  }, [aiSourceMode]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, sending]);

  const currentLine = session.lines[Math.min(lineIdx, session.lines.length - 1)];
  const displaySpeaker = localReplyOverride?.speakerName || currentLine.speakerName;
  const displayText = localReplyOverride?.text || currentLine.text;
  const displayEmotion = localReplyOverride?.emotion || currentLine.emotion;

  const isAarizLine = !localReplyOverride ? currentLine.speaker === 'aariz' : true;
  const speakerColor =
    isAarizLine
      ? 'text-[#5cd1c6]'
      : currentLine.speaker === 'subhan'
        ? 'text-[#9bd07c]'
        : currentLine.speaker === 'mira'
          ? 'text-[#e89a7a]'
          : 'text-[#e8b96a]';

  const handleAdvance = () => {
    if (localReplyOverride) {
      setLocalReplyOverride(null);
      if (lineIdx + 1 < session.lines.length) {
        setLineIdx(lineIdx + 1);
      } else {
        if (session.onCompleteAction) onCompleteAction(session.onCompleteAction);
        onClose();
      }
      return;
    }

    if (currentLine.action) {
      onCompleteAction(currentLine.action);
      onClose();
      return;
    }

    if (lineIdx + 1 < session.lines.length) {
      setLineIdx(lineIdx + 1);
      const next = session.lines[lineIdx + 1];
      gameAudio.playVoiceBlip(next.speaker);
    } else {
      if (session.onCompleteAction) onCompleteAction(session.onCompleteAction);
      onClose();
    }
  };

  const handleSelectChoice = (choice: DialogueChoice) => {
    onChoice(choice);
    if (choice.aarizReply) {
      setLocalReplyOverride({
        speakerName: 'Aariz',
        text: choice.aarizReply.text,
        emotion: choice.aarizReply.emotion,
      });
      gameAudio.playVoiceBlip('aariz');
    } else if (choice.action) {
      onCompleteAction(choice.action);
      onClose();
    } else {
      handleAdvance();
    }
  };

  const sendFreeMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = freeInput.trim();
    if (!text || sending) return;
    setFreeInput('');
    setSending(true);

    const playerMsg: ChatMessage = {
      id: `p_${Date.now()}`,
      role: 'player',
      text,
      timestamp: Date.now(),
    };
    onNewChatMessage(playerMsg);

    const historyForApi = [...chatHistory, playerMsg].slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    try {
      const res = await fetch(apiUrl('/api/companion'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyForApi,
          context: companionContext,
        }),
      });
      if (!res.ok) throw new Error('offline');
      const data = (await res.json()) as {
        available: boolean;
        reply?: string;
        emotion?: AarizEmotion;
        friendshipDelta?: number;
        memoryTag?: string;
      };
      if (!data.available || !data.reply) throw new Error('fallback');

      setLiveBadge('live');
      const aarizMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'aariz',
        text: data.reply,
        emotion: data.emotion || 'warm',
        source: 'live',
        timestamp: Date.now(),
      };
      onNewChatMessage(aarizMsg, data.emotion || 'warm', data.friendshipDelta || 1, data.memoryTag || '');
      setLocalReplyOverride({ speakerName: 'Aariz', text: data.reply, emotion: data.emotion || 'warm' });
      gameAudio.playVoiceBlip('aariz');
    } catch {
      // Transparent local fallback when live Gemini API isn't configured/reachable
      setLiveBadge('local');
      const local = generateLocalAarizReply(
        text,
        {
          locationName: companionContext.location,
          activeMission,
          friendshipTier: companionContext.friendshipTier as FriendshipTier,
          inVehicleName: companionContext.inVehicle,
          weather: companionContext.weather,
          memories: companionContext.memories,
          twistRevealed: companionContext.twistRevealed,
        },
        replyCounter
      );
      setReplyCounter((c) => c + 1);
      const aarizMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'aariz',
        text: local.reply,
        emotion: local.emotion,
        source: 'local',
        timestamp: Date.now(),
      };
      onNewChatMessage(aarizMsg, local.emotion, local.friendshipDelta, local.memoryTag);
      setLocalReplyOverride({ speakerName: 'Aariz', text: local.reply, emotion: local.emotion });
      gameAudio.playVoiceBlip('aariz');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4 pointer-events-none">
      <div className="w-full max-w-2xl bg-[#0c131c]/96 border border-white/15 rounded-lg p-5 pointer-events-auto animate-fade-in-up">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-semibold ${speakerColor}`}>{displaySpeaker}</span>
              {displayEmotion && (
                <>
                  <span className="text-[#5e6e7f]" aria-hidden="true">·</span>
                  <span className="text-xs text-[#9cb0c2] capitalize">{displayEmotion}</span>
                </>
              )}
              {session.allowFreeChat && (
                <>
                  <span className="text-[#5e6e7f]" aria-hidden="true">·</span>
                  <span className="text-[11px] text-[#8da0b3]">
                    {liveBadge === 'live' ? 'Live AI Companion' : 'Local Context Dialogue'}
                  </span>
                </>
              )}
            </div>
            <p className="mt-2 text-sm md:text-[15px] text-[#f2f0ea] leading-relaxed">
              {displayText}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-[#9db0c2] hover:text-white cursor-pointer shrink-0"
            aria-label="Close dialogue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Story Choices */}
        {!localReplyOverride && currentLine.choices && currentLine.choices.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            {currentLine.choices.map((ch, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSelectChoice(ch)}
                className="text-left px-3.5 py-2.5 rounded border border-white/12 bg-white/4 hover:bg-[#e8b96a]/15 hover:border-[#e8b96a]/50 text-xs md:text-sm text-[#eef2f6] transition-colors cursor-pointer"
              >
                {ch.label}
              </button>
            ))}
          </div>
        )}

        {/* Free-text chat with Aariz */}
        {session.allowFreeChat && (
          <div className="mt-4 pt-3 border-t border-white/10">
            {chatHistory.length > 0 && (
              <div className="max-h-28 overflow-y-auto space-y-1.5 mb-2.5 pr-1">
                {chatHistory.slice(-4).map((m) => (
                  <div key={m.id} className="text-xs leading-snug">
                    <span className={m.role === 'aariz' ? 'text-[#5cd1c6] font-medium' : 'text-[#e8b96a] font-medium'}>
                      {m.role === 'aariz' ? 'Aariz: ' : 'Muzammil: '}
                    </span>
                    <span className="text-[#cfd7e1]">{m.text}</span>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
            )}
            <form onSubmit={sendFreeMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={freeInput}
                onChange={(e) => setFreeInput(e.target.value)}
                placeholder="Say anything to Aariz… (hello, tell a joke, need a hint)"
                className="flex-1 bg-[#141e2a] border border-white/12 rounded px-3 py-2 text-xs text-[#f2f4f7] placeholder-[#7f91a3] focus:outline-none focus:border-[#5cd1c6]/60"
                disabled={sending}
              />
              <button
                type="submit"
                disabled={sending || !freeInput.trim()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#5cd1c6] text-[#0b1017] text-xs font-semibold hover:bg-[#73dcd2] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Thinking…' : 'Send'}
              </button>
            </form>
          </div>
        )}

        {/* Continue / Close Footer */}
        {(!currentLine.choices || localReplyOverride) && (
          <div className="mt-4 flex items-center justify-between">
            <span className="text-[11px] text-[#7f91a3]">
              Friendship: {companionContext.friendshipTier} ({companionContext.friendshipScore}/100)
            </span>
            <button
              type="button"
              onClick={handleAdvance}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#e8b96a] text-[#0b1017] text-xs font-semibold hover:bg-[#f0c982] cursor-pointer whitespace-nowrap shrink-0"
            >
              {lineIdx + 1 < session.lines.length || localReplyOverride ? 'Continue' : 'Close'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
