import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { MAINNET_URL } from './utils/constants';
import { Analytics } from '@vercel/analytics/react';

import '@solana/wallet-adapter-react-ui/styles.css';

import { Lobby } from './components/Lobby';
import { BiddingRound } from './components/BiddingRound';
import { RevealPhase } from './components/RevealPhase';
import { GameOver } from './components/GameOver';
import { Onboarding } from './components/Onboarding';
import { Leaderboard } from './components/Leaderboard';
import { useAIGame } from './hooks/useAIGame';
import { useBlitzGame } from './hooks/useBlitzGame';

const PHASE_ORDER = ['lobby', 'bidding', 'reveal', 'gameover', 'leaderboard'] as const;
type Phase = typeof PHASE_ORDER[number];

// ── GAME MODE CONTEXT ──
type GameMode = 'pvp' | 'ai';
type GameModeCtx = {
  mode: GameMode;
  setMode: (m: GameMode) => void;
  aiGame: ReturnType<typeof useAIGame>;
  gameId: number;
  setGameId: (id: number) => void;
};
export const GameModeContext = createContext<GameModeCtx>(null as any);
export const useGameMode = () => useContext(GameModeContext);

// Simple ping sound using Web Audio API
function playPing() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch { }
}

function Embers() {
  const [embers, setEmbers] = useState<any[]>([]);
  useEffect(() => {
    const newEmbers = [];
    for (let i = 0; i < 30; i++) {
      const size = Math.random() * 3 + 1;
      newEmbers.push({
        id: i,
        left: `${Math.random() * 100}%`,
        width: `${size}px`,
        height: `${size}px`,
        animationDuration: `${6 + Math.random() * 10}s`,
        animationDelay: `${Math.random() * 8}s`,
        drift: (Math.random() - 0.5) * 2,
        bg: Math.random() > 0.5 ? '#e8b84b' : '#9945ff',
        shadow: `0 0 ${size * 2}px ${Math.random() > 0.5 ? '#e8b84b' : '#9945ff'}`
      });
    }
    setEmbers(newEmbers);
  }, []);

  return (
    <div className="embers" id="embers">
      {embers.map(e => (
        <div key={e.id} className="ember" style={{
          left: e.left,
          width: e.width,
          height: e.height,
          animationDuration: e.animationDuration,
          animationDelay: e.animationDelay,
          '--drift': e.drift,
          background: e.bg,
          boxShadow: e.shadow
        } as any} />
      ))}
    </div>
  )
}

function GameApp() {
  const { connected } = useWallet();
  const [phase, setPhase] = useState<Phase>('lobby');
  const [highestPhase, setHighestPhase] = useState<number>(0);
  const [mode, setMode] = useState<GameMode>('ai'); // Default to AI for instant play
  const [gameId, setGameId] = useState<number>(Date.now() % 1_000_000_000);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const aiGame = useAIGame();
  const pvpGame = useBlitzGame(mode === 'pvp' ? gameId.toString() : undefined);

  useEffect(() => {
    const hasSeen = localStorage.getItem('blitz_onboarding_seen');
    if (!hasSeen) {
      setShowOnboarding(true);
    }
  }, []);

  const handleCloseOnboarding = () => {
    localStorage.setItem('blitz_onboarding_seen', 'true');
    setShowOnboarding(false);
  };

  const handleSetPhase = useCallback((newPhase: string) => {
    const idx = PHASE_ORDER.indexOf(newPhase as Phase);
    if (idx === -1) return;

    setPhase(newPhase as Phase);

    // Update highestPhase, but if we move back to bidding, 
    // we lock subsequent phases until reveal is triggered.
    setHighestPhase(prev => {
      if (newPhase === 'bidding') return 1;
      if (idx > prev) {
        playPing();
        return idx;
      }
      return prev;
    });
  }, []);

  // Reset when wallet disconnects
  useEffect(() => {
    if (!connected) {
      setPhase('lobby');
      setHighestPhase(0);
    }
  }, [connected]);

  const phaseLabels = [
    { key: 'lobby', step: 'PHASE I', icon: '⚔', label: 'LOBBY' },
    { key: 'bidding', step: 'PHASE II', icon: '🔮', label: 'BIDDING' },
    { key: 'reveal', step: 'PHASE III', icon: '👁', label: 'REVEAL' },
    { key: 'gameover', step: 'PHASE IV', icon: '👑', label: 'GAME OVER' },
    { key: 'leaderboard', step: 'PHASE V', icon: '🏆', label: 'LEGENDS' }
  ];

  return (
    <GameModeContext.Provider value={{ mode, setMode, aiGame, gameId, setGameId }}>
      <Embers />
      <div className="app">

        {/* HEADER */}
        <header>
          <div className="logo">⚔ BLITZ ⚔</div>
          <div className="tagline">SEALED-BID BATTLE ROYALE</div>
          <div>
            <div className="chain-badge">
              <div className="sol-dot"></div>
              POWERED BY SOLANA + MAGICBLOCK TEE
            </div>
          </div>

          {/* MODE TOGGLE + WALLET */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginTop: '20px', alignItems: 'center' }}>
            <div className="mode-toggle">
              <button
                className={`mode-btn ${mode === 'ai' ? 'active' : ''}`}
                onClick={() => { setMode('ai'); setPhase('lobby'); setHighestPhase(0); }}
              >
                🤖 AI ARENA
              </button>
              <button
                className={`mode-btn ${mode === 'pvp' ? 'active' : ''}`}
                onClick={() => { setMode('pvp'); setPhase('lobby'); setHighestPhase(0); }}
              >
                ⚔ PVP MODE
              </button>
            </div>
            <WalletMultiButton style={{ fontFamily: 'var(--pixel)', fontSize: '8px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', padding: '10px 20px', height: 'auto', lineHeight: '1' }} />
          </div>
        </header>

        {/* NAV TABS */}
        <nav className="nav-tabs">
          {phaseLabels.map((tab, idx) => {
            const currentIdx = PHASE_ORDER.indexOf(phase);
            const isGameActive = ['bidding', 'reveal'].includes(phase);
            const isIdleTab = ['lobby', 'leaderboard'].includes(tab.key);

            let isLocked = false;

            if (isGameActive) {
              // During a game round, lock idle navigation
              if (isIdleTab) {
                isLocked = true;
              } else {
                // Enforce linear flow for game phases
                isLocked = idx > highestPhase || (phase !== tab.key && idx < currentIdx);
              }
            } else if (phase === 'gameover') {
              // After game ends, but still in GameOver:
              // Allow Leaderboard and Lobby, but lock active game phases
              if (!isIdleTab && tab.key !== 'gameover') {
                isLocked = true;
              }
            } else {
              // IDLE (Lobby or Leaderboard)
              // Lock game phases
              if (!isIdleTab) {
                isLocked = true;
              }
            }

            const isActive = phase === tab.key;

            return (
              <button
                key={tab.key}
                className={`tab-btn ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                onClick={() => !isLocked && setPhase(tab.key as Phase)}
                disabled={isLocked}
                title={isLocked ? 'Navigation restricted' : ''}
              >
                <span className="tab-step">{tab.step}</span>
                {isLocked ? '🔒' : tab.icon} {tab.label}
              </button>
            );
          })}
        </nav>

        {/* SCREENS */}
        <div className="screen-container">
          {phase === 'lobby' && <Lobby setPhase={handleSetPhase} />}
          {phase === 'bidding' && (
            <BiddingRound
              key={`bidding-${mode}-${mode === 'ai' ? aiGame.currentRound : pvpGame.game?.currentRound || 0}`}
              setPhase={handleSetPhase}
              isActive={phase === 'bidding'}
            />
          )}
          {phase === 'reveal' && (
            <RevealPhase
              key={`reveal-${mode}-${mode === 'ai' ? aiGame.currentRound : pvpGame.game?.currentRound || 0}`}
              setPhase={handleSetPhase}
            />
          )}
          {phase === 'gameover' && (
            <GameOver
              key={`gameover-${mode}-${mode === 'ai' ? aiGame.currentRound : pvpGame.game?.currentRound || 0}`}
              setPhase={handleSetPhase}
              onLeaderboard={() => handleSetPhase('leaderboard')}
            />
          )}
          {phase === 'leaderboard' && <Leaderboard />}
        </div>

      </div>
      {showOnboarding && <Onboarding onClose={handleCloseOnboarding} />}
    </GameModeContext.Provider>
  );
}

function App() {
  const wallets = [
    new PhantomWalletAdapter(),
    new SolflareWalletAdapter(),
  ];

  return (
    <ConnectionProvider endpoint={MAINNET_URL}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <GameApp />
          <Analytics />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export default App;
