import { useCallback, useEffect, useRef, useState } from 'react';
import { BeyondTheSilenceEngine } from './game/engine';
import type {
  AarizEmotion,
  ChatMessage,
  CutsceneSequence,
  DialogueChoice,
  DialogueSession,
  HudSnapshot,
  PuzzleType,
  WeatherMode,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { GameHUD } from './components/GameHUD';
import { DialogueOverlay } from './components/DialogueOverlay';
import { PuzzleModal } from './components/PuzzleModal';
import { WorldMapModal } from './components/WorldMapModal';
import { JournalInventoryModal } from './components/JournalInventoryModal';
import { MobileControls } from './components/MobileControls';
import { SettingsModal } from './components/SettingsModal';
import { loadSettings, shouldShowTouchControls, type GraphicsSettings } from './game/quality';
import { App as CapApp } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';

type OverlayMode = null | 'map' | 'journal_missions' | 'journal_inventory' | 'settings';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BeyondTheSilenceEngine | null>(null);

  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [dialogue, setDialogue] = useState<DialogueSession | null>(null);
  const [puzzle, setPuzzle] = useState<PuzzleType | null>(null);
  const [cutscene, setCutscene] = useState<{ seq: CutsceneSequence; index: number } | null>(null);
  const [overlay, setOverlay] = useState<OverlayMode>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [settings, setSettings] = useState<GraphicsSettings>(() => loadSettings());

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new BeyondTheSilenceEngine(mount, {
      onHudUpdate: (nextSnap) => {
        setSnap(nextSnap);
        if (nextSnap.phase !== 'cutscene') {
          setCutscene(null);
        }
      },
      onOpenDialogue: (session) => {
        setOverlay(null);
        setPuzzle(null);
        setDialogue(session);
        setChatHistory(engine.getChatHistory());
        engine.setDialogueOpen(true);
      },
      onOpenPuzzle: (p) => {
        setOverlay(null);
        setDialogue(null);
        setPuzzle(p);
        engine.setPuzzleOpen(true);
      },
      onStartCutscene: (seq) => {
        setOverlay(null);
        setDialogue(null);
        setPuzzle(null);
        setCutscene({ seq, index: engine.getCutsceneFrameIndex() });
      },
    });
    engineRef.current = engine;

    // Immersive fullscreen & hardware back button on Capacitor Android (safe no-op on web/desktop)
    void StatusBar.hide().catch(() => {});
    const backHandle = CapApp.addListener('backButton', () => {
      setOverlay((cur) => (cur ? null : cur));
      setDialogue((cur) => {
        if (cur) engineRef.current?.setDialogueOpen(false);
        return null;
      });
      setPuzzle((cur) => {
        if (cur) engineRef.current?.setPuzzleOpen(false);
        return null;
      });
    });

    return () => {
      void backHandle.then((h) => h.remove()).catch(() => {});
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global UI shortcuts (M, J, I, Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (!snap || snap.phase !== 'playing') return;

      if (e.code === 'Escape') {
        if (overlay) setOverlay(null);
        else if (dialogue) {
          setDialogue(null);
          engineRef.current?.setDialogueOpen(false);
        } else if (puzzle) {
          setPuzzle(null);
          engineRef.current?.setPuzzleOpen(false);
        }
      } else if (e.code === 'KeyM' && !dialogue && !puzzle) {
        setOverlay((cur) => (cur === 'map' ? null : 'map'));
      } else if (e.code === 'KeyJ' && !dialogue && !puzzle) {
        setOverlay((cur) => (cur === 'journal_missions' ? null : 'journal_missions'));
      } else if (e.code === 'KeyI' && !dialogue && !puzzle) {
        setOverlay((cur) => (cur === 'journal_inventory' ? null : 'journal_inventory'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap, overlay, dialogue, puzzle]);

  const handleCloseDialogue = useCallback(() => {
    setDialogue(null);
    engineRef.current?.setDialogueOpen(false);
  }, []);

  const handleChoice = useCallback((choice: DialogueChoice) => {
    if (choice.friendshipDelta || choice.memoryTag) {
      engineRef.current?.adjustFriendship(choice.friendshipDelta || 0, choice.memoryTag);
    }
    if (choice.aarizReply) {
      engineRef.current?.showAarizReaction(choice.aarizReply.text, choice.aarizReply.emotion);
    }
  }, []);

  const handleCompleteAction = useCallback((action: string) => {
    engineRef.current?.handleDialogueAction(action);
  }, []);

  const handleNewChatMessage = useCallback(
    (msg: ChatMessage, emotion?: AarizEmotion, friendshipDelta?: number, memoryTag?: string) => {
      engineRef.current?.appendChatMessage(msg);
      setChatHistory(engineRef.current?.getChatHistory() || []);
      if (msg.role === 'aariz' && emotion) {
        engineRef.current?.showAarizReaction(msg.text, emotion);
      }
      if (friendshipDelta || memoryTag) {
        engineRef.current?.adjustFriendship(friendshipDelta || 0, memoryTag);
      }
    },
    []
  );

  const handlePuzzleSolved = useCallback((p: PuzzleType) => {
    setPuzzle(null);
    engineRef.current?.setPuzzleOpen(false);
    engineRef.current?.solvePuzzle(p);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1017]">
      {/* Isolated WebGL canvas mount container (never torn down by React state updates) */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Title Screen over live rotating Solmere world */}
      {snap && snap.phase === 'title' && (
        <TitleScreen
          hasSave={snap.hasSave}
          loadingState={snap.loadingState}
          onNewGame={() => engineRef.current?.startNewGame()}
          onContinue={() => engineRef.current?.continueGame()}
          onOpenSettings={() => setOverlay('settings')}
        />
      )}

      {/* Cinematic Letterbox Cutscenes */}
      {cutscene && snap?.phase === 'cutscene' && (
        <CutsceneOverlay
          sequence={cutscene.seq}
          frameIndex={cutscene.index}
          onAdvance={() => engineRef.current?.advanceCutscene()}
          onSkip={() => engineRef.current?.skipCutscene()}
        />
      )}

      {/* Active Gameplay HUD */}
      {snap && snap.phase === 'playing' && !dialogue && !puzzle && !overlay && (() => {
        const showTouch = shouldShowTouchControls(settings.touchMode);
        return (
          <>
            <GameHUD
              snap={snap}
              onOpenMap={() => setOverlay('map')}
              onOpenJournal={() => setOverlay('journal_missions')}
              onOpenInventory={() => setOverlay('journal_inventory')}
              onOpenChat={() => engineRef.current?.openQuickChatWithAariz()}
              onToggleCamera={() => engineRef.current?.toggleCameraMode()}
              onToggleMute={() => engineRef.current?.toggleMute()}
              onSave={() => engineRef.current?.saveToStorage()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onOpenSettings={() => setOverlay('settings')}
              showPerfOverlay={settings.showPerfOverlay}
              touchActive={showTouch}
            />
            {showTouch && (
              <MobileControls
                inVehicle={Boolean(snap.inVehicle)}
                hasInteractPrompt={Boolean(snap.interactPrompt)}
                onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
                onLookDelta={(dx, dy) => engineRef.current?.setVirtualLookDelta(dx, dy)}
                onSprint={(on) => engineRef.current?.setVirtualSprint(on)}
                onBrake={(on) => engineRef.current?.setVirtualBrake(on)}
                onJump={() => engineRef.current?.triggerJump()}
                onInteract={() => engineRef.current?.triggerInteract()}
                onToggleCamera={() => engineRef.current?.toggleCameraMode()}
                onOpenChat={() => engineRef.current?.openQuickChatWithAariz()}
                onOpenMap={() => setOverlay('map')}
                onOpenJournal={() => setOverlay('journal_missions')}
                onOpenInventory={() => setOverlay('journal_inventory')}
                onHorn={() => engineRef.current?.triggerHorn()}
              />
            )}
          </>
        );
      })()}

      {/* Branching Dialogue & Live AI Aariz Chat */}
      {dialogue && snap && (
        <DialogueOverlay
          session={dialogue}
          chatHistory={chatHistory}
          aiSourceMode={snap.aiSourceMode}
          companionContext={
            engineRef.current?.getCompanionContext() || {
              location: snap.locationName,
              nearLandmark: snap.regionName,
              timeOfDay: snap.timeLabel,
              weather: snap.weather,
              activeMissionTitle: snap.activeMission?.title || 'Solmere',
              activeMissionObjective: snap.activeMission?.objective || 'Explore',
              friendshipScore: snap.friendshipScore,
              friendshipTier: snap.friendshipTier,
              inVehicle: snap.inVehicle?.name || null,
              memories: snap.memories,
              inventory: snap.inventory.map((i) => i.name),
              twistRevealed: Boolean(snap.flags['twist_revealed']),
              subhanFound: Boolean(snap.flags['subhan_found']),
            }
          }
          activeMission={snap.activeMission}
          onClose={handleCloseDialogue}
          onChoice={handleChoice}
          onCompleteAction={handleCompleteAction}
          onNewChatMessage={handleNewChatMessage}
        />
      )}

      {/* Tactile Puzzle Modals */}
      {puzzle && (
        <PuzzleModal
          puzzle={puzzle}
          onClose={() => {
            setPuzzle(null);
            engineRef.current?.setPuzzleOpen(false);
          }}
          onSolved={handlePuzzleSolved}
        />
      )}

      {/* Full World Map & Fast Travel */}
      {overlay === 'map' && snap && (
        <WorldMapModal
          snap={snap}
          onClose={() => setOverlay(null)}
          onFastTravel={(id) => engineRef.current?.fastTravel(id)}
        />
      )}

      {/* Journal, Inventory, Aariz Bond & Atmosphere Settings */}
      {(overlay === 'journal_missions' || overlay === 'journal_inventory') && snap && (
        <JournalInventoryModal
          initialTab={overlay === 'journal_inventory' ? 'inventory' : 'missions'}
          snap={snap}
          onClose={() => setOverlay(null)}
          onSetWeather={(w: WeatherMode) => engineRef.current?.setWeather(w)}
          onSetTime={(h: number) => engineRef.current?.setTimeOfDay(h)}
          onNewGame={() => engineRef.current?.startNewGame()}
        />
      )}

      {/* Multi-Platform Graphics & Controls Settings */}
      {overlay === 'settings' && (
        <SettingsModal
          settings={settings}
          perfStats={snap?.perfStats}
          onUpdate={(partial) => {
            if (engineRef.current) {
              engineRef.current.setGraphicsSettings(partial);
              setSettings(engineRef.current.getGraphicsSettings());
              return;
            }
            setSettings((prev) => ({ ...prev, ...partial }));
          }}
          onToggleFullscreen={() => engineRef.current?.toggleFullscreen()}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}
