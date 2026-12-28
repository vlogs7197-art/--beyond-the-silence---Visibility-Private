import { useState } from 'react';
import { Check, CloudRain, Heart, Sun, Sunset, X } from 'lucide-react';
import { MISSIONS } from '../game/story';
import type { HudSnapshot, WeatherMode } from '../game/types';

interface JournalInventoryModalProps {
  initialTab: 'missions' | 'inventory' | 'aariz' | 'world';
  snap: HudSnapshot;
  onClose: () => void;
  onSetWeather: (w: WeatherMode) => void;
  onSetTime: (hour: number) => void;
  onNewGame: () => void;
}

export function JournalInventoryModal({
  initialTab,
  snap,
  onClose,
  onSetWeather,
  onSetTime,
  onNewGame,
}: JournalInventoryModalProps) {
  const [tab, setTab] = useState<'missions' | 'inventory' | 'aariz' | 'world'>(initialTab);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/80 px-4">
      <div className="w-full max-w-3xl bg-[#0c131c] border border-white/15 rounded-lg p-6 max-h-[84vh] flex flex-col animate-fade-in-up">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['missions', 'Missions'],
                ['inventory', `Items (${snap.inventory.length})`],
                ['aariz', 'Aariz Bond'],
                ['world', 'Atmosphere'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === id
                    ? 'bg-[#e8b96a] text-[#0b1017]'
                    : 'text-[#aebbc9] hover:text-white hover:bg-white/6'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-[#9db0c2] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 pr-1 space-y-3">
          {tab === 'missions' &&
            MISSIONS.map((m) => {
              const done = snap.completedMissionIds.includes(m.id);
              const active = snap.activeMission?.id === m.id;
              return (
                <div
                  key={m.id}
                  className={`p-3.5 rounded border ${
                    active
                      ? 'bg-[#1a222b] border-[#e8b96a]/55'
                      : done
                        ? 'bg-white/3 border-white/8 opacity-75'
                        : 'bg-white/2 border-white/8 opacity-55'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#f3f5f8]">
                      {String(m.number).padStart(2, '0')}. {m.title}
                    </span>
                    <span className="text-[11px] text-[#9eb0c2]">
                      {done ? (
                        <span className="flex items-center gap-1 text-[#5cd1c6]">
                          <Check className="w-3.5 h-3.5" /> Done
                        </span>
                      ) : active ? (
                        <span className="text-[#e8b96a]">Active</span>
                      ) : (
                        `Act ${m.act}`
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-[#b7c4d1] mt-1 leading-relaxed">{m.summary}</p>
                </div>
              );
            })}

          {tab === 'inventory' &&
            (snap.inventory.length === 0 ? (
              <p className="text-sm text-[#95a6b8] py-8 text-center">
                No items collected yet. Explore Solmere to gather keys, fuses, cassettes, and shards.
              </p>
            ) : (
              snap.inventory.map((item) => (
                <div key={item.id} className="p-3.5 rounded border border-white/10 bg-white/4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#f3f5f8]">{item.name}</span>
                    <span className="text-[11px] text-[#e8b96a] capitalize">{item.category}</span>
                  </div>
                  <p className="text-xs text-[#b8c6d4] mt-1">{item.description}</p>
                  {item.transcript && (
                    <p className="mt-2 pt-2 border-t border-white/10 text-xs italic text-[#d8e1ea] leading-relaxed">
                      {item.transcript}
                    </p>
                  )}
                </div>
              ))
            ))}

          {tab === 'aariz' && (
            <div className="space-y-4">
              <div className="p-4 rounded border border-[#5cd1c6]/30 bg-[#102024]">
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-[#5cd1c6]">
                    <Heart className="w-4 h-4" /> Friendship with Aariz
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#eef2f6]">
                    {snap.friendshipTier} · {snap.friendshipScore}/100
                  </span>
                </div>
                <div className="w-full h-2 rounded bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#5cd1c6] transition-all"
                    style={{ width: `${snap.friendshipScore}%` }}
                  />
                </div>
                <p className="mt-2.5 text-xs text-[#bdd2d4] leading-relaxed">
                  Mood: <span className="capitalize text-white">{snap.aarizEmotion}</span> · Dialogue Engine:{' '}
                  {snap.aiSourceMode === 'live' ? 'Live Gemini AI Connected' : 'Local Context-Aware Dialogue'}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#e8b96a] mb-2">Shared Memories Remembered</h3>
                {snap.memories.length === 0 ? (
                  <p className="text-xs text-[#95a6b8]">
                    Talk with Aariz, make choices, and solve mysteries together to build lasting memories.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {snap.memories.map((mem, idx) => (
                      <li key={idx} className="text-xs text-[#dce4ec] px-3 py-2 rounded bg-white/4 border border-white/8">
                        {mem}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-[#e8b96a] mb-2.5">Weather</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['clear', 'Clear', <Sun className="w-3.5 h-3.5" />],
                      ['golden', 'Golden Dusk', <Sunset className="w-3.5 h-3.5" />],
                      ['mist', 'Valley Mist', <CloudRain className="w-3.5 h-3.5" />],
                      ['rain', 'Mountain Rain', <CloudRain className="w-3.5 h-3.5" />],
                    ] as const
                  ).map(([w, label, icon]) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSetWeather(w)}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded border text-xs cursor-pointer ${
                        snap.weather === w
                          ? 'bg-[#e8b96a] text-[#0b1017] border-[#e8b96a] font-semibold'
                          : 'bg-white/4 border-white/10 text-[#dce4ec] hover:bg-white/10'
                      }`}
                    >
                      {icon}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#e8b96a] mb-2">
                  Time of Day · <span className="font-mono tabular-nums">{snap.timeLabel}</span>
                </h3>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.1}
                  value={snap.timeOfDay}
                  onChange={(e) => onSetTime(Number(e.target.value))}
                  className="w-full accent-[#e8b96a] cursor-pointer"
                />
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                <p className="text-xs text-[#9eb0c2]">
                  Controls: WASD move/drive · Shift sprint · Space jump/brake · E interact · V camera · T chat · M map
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNewGame();
                  }}
                  className="px-3.5 py-1.5 rounded border border-[#e0897c]/40 text-xs text-[#e0897c] hover:bg-[#e0897c]/12 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Restart Story
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
