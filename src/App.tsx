/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Trophy, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { BlitzGameEngine } from './game/engine';
import { GameHud } from './components/GameHud';
import { TouchControls } from './components/TouchControls';
import {
  HERO_DEFS,
  HERO_ORDER,
  loadSavedRecord,
  type Difficulty,
  type HudSnapshot,
} from './game/types';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  cameraMode: 'tps',
  autoFire: true,
  muted: false,
  pointerLocked: false,
  difficulty: 'veteran',
  blueScore: 0,
  redScore: 0,
  timeRemaining: 150,
  activeHero: 'nooby',
  activeHp: 225,
  activeMaxHp: 225,
  activeShield: 0,
  activeAmmo: 28,
  activeMagSize: 28,
  activeReloadProgress: 0,
  abilityCooldownLeft: 0,
  abilityCooldownMax: 8.5,
  abilityActiveLeft: 0,
  respawnWait: 0,
  hitFlash: 0,
  damageFlash: 0,
  elimBanner: '',
  targets: [],
  squad: HERO_ORDER.map((id, index) => ({
    index,
    heroId: id,
    name: HERO_DEFS[id].name,
    role: HERO_DEFS[id].role,
    accentHex: HERO_DEFS[id].accentHex,
    hp: HERO_DEFS[id].maxHp,
    maxHp: HERO_DEFS[id].maxHp,
    alive: true,
    respawnTimer: 0,
    isActive: index === 0,
  })),
  killFeed: [],
  stats: { eliminations: 0, deaths: 0, damageDealt: 0, targetsDestroyed: 0 },
  savedRecord: loadSavedRecord(),
  isTargetLocked: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BlitzGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouch, setShowTouch] = useState<boolean>(() => detectTouchDevice());
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('veteran');

  useEffect(() => {
    const mount = mountRef.current;
    const overlay = overlayRef.current;
    if (!mount || !overlay) return;

    const engine = new BlitzGameEngine(mount, overlay, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePlay = () => {
    engineRef.current?.startMatch(selectedDifficulty);
  };

  const abilityReady = hud.abilityCooldownLeft <= 0.05;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0f172a] text-white">
      {/* Isolated WebGL Three.js Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* 60fps 2D Canvas Overlay (Crosshair, World Health Bars, Damage Numbers, Minimap) */}
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
      />

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-between p-6 sm:p-10"
          style={{
            background:
              'linear-gradient(105deg, rgba(15,23,42,0.82) 0%, rgba(15,23,42,0.48) 48%, rgba(15,23,42,0.12) 100%)',
          }}
        >
          {/* Top corner mute + record */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-xs font-semibold tracking-wide text-slate-200 tabular-nums">
              <span>Best {hud.savedRecord.bestScore}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Wins {hud.savedRecord.wins}</span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 bg-[#0f172a]/75 text-white hover:bg-[#1e293b]"
              aria-label="Toggle Mute"
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          {/* Main Title Lockup & CTA */}
          <div className="my-auto max-w-xl">
            {/* Bespoke Inline SVG Title Lockup */}
            <svg
              viewBox="0 0 460 116"
              className="w-full max-w-[440px] drop-shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
              role="img"
              aria-label="Blocky Blitz"
            >
              <defs>
                <linearGradient id="bbGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
                <linearGradient id="bbSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#bae6fd" />
                </linearGradient>
              </defs>
              {/* Blocky brick emblem icon */}
              <g transform="translate(4, 14)">
                <rect x="0" y="14" width="54" height="58" rx="6" fill="#2563eb" stroke="#0f172a" strokeWidth="5" />
                <rect x="12" y="2" width="30" height="14" rx="4" fill="#facc15" stroke="#0f172a" strokeWidth="4" />
                <rect x="12" y="28" width="9" height="12" rx="2" fill="#0f172a" />
                <rect x="33" y="28" width="9" height="12" rx="2" fill="#0f172a" />
                <path d="M14 50 Q27 63 40 50" fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
              </g>
              <text
                x="76"
                y="56"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="54"
                fill="url(#bbSky)"
                stroke="#0f172a"
                strokeWidth="7"
                paintOrder="stroke"
                letterSpacing="2"
              >
                BLOCKY
              </text>
              <text
                x="78"
                y="104"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="56"
                fill="url(#bbGold)"
                stroke="#0f172a"
                strokeWidth="7"
                paintOrder="stroke"
                letterSpacing="4"
              >
                BLITZ
              </text>
            </svg>

            <p className="mt-3 max-w-md text-sm font-medium text-slate-200 sm:text-base">
              4-hero blocky arena duels. Destroy rival shields and cores, switch squads mid-fight, and flip between TPS and FPS anytime.
            </p>

            {/* Difficulty selector */}
            <div className="mt-5 flex items-center gap-1.5">
              {(['rookie', 'veteran', 'ace'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDifficulty(d)}
                  className={`rounded-md px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                    selectedDifficulty === d
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0f172a]/70 text-slate-300 border border-white/20 hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            {/* Primary Start CTA */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePlay}
                className="flex items-center gap-2.5 rounded-xl border-2 border-amber-200 bg-amber-400 px-8 py-3.5 font-display text-xl font-bold tracking-wider text-slate-950 shadow-[0_6px_0_#b45309] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
              >
                <Play className="h-6 w-6 fill-slate-950" />
                PLAY
              </button>
            </div>

            {/* Compact 4-Hero Squad Preview */}
            <div className="mt-6 grid max-w-md grid-cols-4 gap-2">
              {HERO_ORDER.map((id) => {
                const h = HERO_DEFS[id];
                return (
                  <div
                    key={id}
                    className="rounded-lg border border-white/20 bg-[#0f172a]/75 px-2.5 py-2"
                  >
                    <div
                      className="h-1.5 w-6 rounded-sm"
                      style={{ backgroundColor: h.accentHex }}
                    />
                    <div className="mt-1 font-display text-xs font-bold text-white">{h.name}</div>
                    <div className="text-[10px] font-medium text-slate-300">{h.role}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Flat Control Hint Line */}
          <div className="text-xs font-medium text-slate-200/90">
            {showTouch
              ? 'Left Stick Move · Swipe Right Aim · Fire / Jump / Ability Buttons · Tap 1–4 Switch Squad'
              : 'WASD Move · Mouse Aim · Auto/LMB Fire · Space Jump · E Ability · 1–4/Q Switch · V FPS/TPS · Esc Pause'}
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud.phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            engineRef={engineRef}
            showTouch={showTouch}
            onToggleTouch={() => setShowTouch((v) => !v)}
          />
          {showTouch && (
            <TouchControls
              engineRef={engineRef}
              abilityReady={abilityReady}
              abilityCooldownLeft={hud.abilityCooldownLeft}
            />
          )}
        </>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border-2 border-white/20 bg-[#0f172a] p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">Paused</h2>
            <p className="mt-1 text-sm text-slate-300">
              Score {hud.blueScore} – {hud.redScore} · {hud.cameraMode.toUpperCase()} view
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPhasePaused(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-display text-lg font-bold text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-5 w-5 fill-slate-950" /> Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch(hud.difficulty)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-slate-800 py-2.5 font-display text-base font-bold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" /> Restart Match
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full rounded-xl border border-white/15 bg-transparent py-2.5 font-display text-sm font-bold text-slate-300 hover:bg-slate-800/60 hover:text-white"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT MODAL */}
      {(hud.phase === 'victory' || hud.phase === 'defeat') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/75 p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-white/20 bg-[#0f172a] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-slate-800">
              {hud.phase === 'victory' ? (
                <Trophy className="h-8 w-8 text-amber-400" />
              ) : (
                <ShieldAlert className="h-8 w-8 text-rose-400" />
              )}
            </div>
            <h2
              className={`mt-3 font-display text-4xl font-bold tracking-wide ${
                hud.phase === 'victory' ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {hud.phase === 'victory' ? 'Victory' : 'Defeat'}
            </h2>

            <div className="mt-4 flex items-center justify-center gap-6 rounded-xl bg-slate-900 py-3 font-display text-3xl font-bold tabular-nums">
              <span className="text-sky-400">{hud.blueScore}</span>
              <span className="text-slate-600">—</span>
              <span className="text-rose-400">{hud.redScore}</span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-800/80 py-2">
                <div className="font-display text-xl font-bold text-white tabular-nums">
                  {hud.stats.eliminations}
                </div>
                <div className="text-[11px] font-medium text-slate-400">KO</div>
              </div>
              <div className="rounded-lg bg-slate-800/80 py-2">
                <div className="font-display text-xl font-bold text-white tabular-nums">
                  {hud.stats.targetsDestroyed}
                </div>
                <div className="text-[11px] font-medium text-slate-400">Cores</div>
              </div>
              <div className="rounded-lg bg-slate-800/80 py-2">
                <div className="font-display text-xl font-bold text-white tabular-nums">
                  {hud.stats.damageDealt}
                </div>
                <div className="text-[11px] font-medium text-slate-400">Damage</div>
              </div>
            </div>

            <div className="mt-3 text-xs font-medium text-slate-400 tabular-nums">
              Best {hud.savedRecord.bestScore} · Wins {hud.savedRecord.wins} / {hud.savedRecord.matches}
            </div>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handlePlay}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-display text-lg font-bold text-slate-950 hover:bg-amber-300"
              >
                <RotateCcw className="h-5 w-5" /> Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="rounded-xl border border-white/20 bg-slate-800 px-5 py-3 font-display text-base font-bold text-white hover:bg-slate-700"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
