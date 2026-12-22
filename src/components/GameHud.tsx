import React from 'react';
import { Eye, Pause, Volume2, VolumeX, Crosshair, Smartphone, Zap, Shield } from 'lucide-react';
import type { BlitzGameEngine } from '../game/engine';
import { HERO_DEFS, type HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  engineRef: React.MutableRefObject<BlitzGameEngine | null>;
  showTouch: boolean;
  onToggleTouch: () => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({ hud, engineRef, showTouch, onToggleTouch }) => {
  const heroDef = HERO_DEFS[hud.activeHero];
  const hpPct = Math.max(0, Math.min(100, (hud.activeHp / Math.max(1, hud.activeMaxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.activeShield / 180) * 100));
  const abilityReady = hud.abilityCooldownLeft <= 0.05;
  const abilityPct = abilityReady
    ? 100
    : Math.max(0, Math.min(100, (1 - hud.abilityCooldownLeft / hud.abilityCooldownMax) * 100));

  const blueTargets = hud.targets.filter((t) => t.team === 'blue');
  const redTargets = hud.targets.filter((t) => t.team === 'red');

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle full-screen hit/damage vignette (no backdrop-filter) */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at center, transparent 52%, rgba(220,38,38,${(
              hud.damageFlash * 0.65
            ).toFixed(3)}) 100%)`,
          }}
        />
      )}
      {hud.hitFlash > 0.02 && (
        <div
          className="absolute inset-0 border-4 border-amber-300/70"
          style={{ opacity: Math.min(1, hud.hitFlash * 1.4) }}
        />
      )}

      {/* Top-Center Scoreboard */}
      <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 sm:gap-3">
        {/* Blue Score + Targets */}
        <div className="flex items-center gap-2 rounded-lg border border-blue-400/40 bg-[#0f172a]/85 px-3 py-1.5 shadow-lg">
          <div className="hidden items-center gap-1 sm:flex">
            {blueTargets.map((t) => (
              <span
                key={t.id}
                className={`block border ${t.kind === 'main' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'} ${
                  t.alive
                    ? 'border-sky-200 bg-blue-500'
                    : 'border-slate-600 bg-slate-800/70 opacity-40'
                }`}
                title={`${t.label} ${t.alive ? 'Intact' : 'Destroyed'}`}
              />
            ))}
          </div>
          <span className="font-display text-xl font-bold text-sky-400 tabular-nums sm:text-2xl">
            {hud.blueScore}
          </span>
        </div>

        {/* Clock */}
        <div className="rounded-lg border border-white/20 bg-[#0f172a]/90 px-3 py-1.5 text-center shadow-lg">
          <div
            className={`font-display text-lg font-bold tracking-wider tabular-nums sm:text-xl ${
              hud.timeRemaining <= 25 ? 'text-amber-400' : 'text-white'
            }`}
          >
            {formatClock(hud.timeRemaining)}
          </div>
        </div>

        {/* Red Score + Targets */}
        <div className="flex items-center gap-2 rounded-lg border border-red-400/40 bg-[#0f172a]/85 px-3 py-1.5 shadow-lg">
          <span className="font-display text-xl font-bold text-rose-400 tabular-nums sm:text-2xl">
            {hud.redScore}
          </span>
          <div className="hidden items-center gap-1 sm:flex">
            {redTargets.map((t) => (
              <span
                key={t.id}
                className={`block border ${t.kind === 'main' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'} ${
                  t.alive
                    ? 'border-rose-200 bg-red-500'
                    : 'border-slate-600 bg-slate-800/70 opacity-40'
                }`}
                title={`${t.label} ${t.alive ? 'Intact' : 'Destroyed'}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Top-Right Compact Utility Controls */}
      <div className="pointer-events-auto absolute top-3 right-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => engineRef.current?.toggleCameraMode()}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-[#0f172a]/80 px-2.5 text-xs font-bold text-white hover:bg-[#1e293b] whitespace-nowrap shrink-0"
          title="Toggle Camera (V)"
        >
          <Eye className="h-3.5 w-3.5 text-sky-300" />
          <span className="font-display uppercase">{hud.cameraMode}</span>
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.toggleAutoFire()}
          className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap shrink-0 ${
            hud.autoFire
              ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
              : 'border-white/20 bg-[#0f172a]/80 text-white/70'
          }`}
          title="Toggle Auto-Fire (F)"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{hud.autoFire ? 'Auto' : 'Manual'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTouch}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 ${
            showTouch
              ? 'border-sky-400/70 bg-sky-500/25 text-sky-200'
              : 'border-white/20 bg-[#0f172a]/80 text-white/75'
          }`}
          title="Toggle Touch Controls"
        >
          <Smartphone className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.toggleMute()}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0f172a]/80 text-white hover:bg-[#1e293b] shrink-0"
          title="Mute Audio (M)"
        >
          {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => engineRef.current?.setPhasePaused(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0f172a]/80 text-white hover:bg-[#1e293b] shrink-0"
          title="Pause (Esc)"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Kill Feed (below minimap on top-left) */}
      <div className="absolute top-[154px] left-4 hidden flex-col gap-1 sm:flex">
        {hud.killFeed.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-1.5 rounded bg-[#0f172a]/80 px-2 py-0.5 text-[11px] font-bold tracking-wide"
          >
            <span className={item.killerTeam === 'blue' ? 'text-sky-300' : 'text-rose-300'}>
              {item.killerName}
            </span>
            <span className="text-slate-400">▸</span>
            <span
              className={
                item.isTarget
                  ? 'text-amber-300'
                  : item.victimTeam === 'blue'
                    ? 'text-sky-300'
                    : 'text-rose-300'
              }
            >
              {item.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Center-Top Elimination Banner */}
      {hud.elimBanner && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 rounded-lg border border-amber-300/70 bg-[#0f172a]/90 px-4 py-1.5 shadow-xl">
          <span className="font-display text-sm font-bold tracking-wider text-amber-300 sm:text-base whitespace-nowrap">
            {hud.elimBanner}
          </span>
        </div>
      )}

      {/* Bottom-Left Active Hero Status */}
      <div className="absolute bottom-3 left-3 hidden w-56 rounded-lg border border-white/20 bg-[#0f172a]/85 p-2.5 shadow-xl sm:block">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <span
              className="h-3 w-3 rounded-sm"
              style={{ backgroundColor: heroDef.accentHex }}
            />
            <span className="font-display text-base font-bold tracking-wide text-white">
              {heroDef.name}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-300">{heroDef.weaponName}</span>
        </div>

        {/* HP Bar */}
        <div className="mt-2 h-3 w-full overflow-hidden rounded-sm bg-slate-800">
          <div
            className="h-full transition-transform duration-100"
            style={{
              width: '100%',
              transformOrigin: 'left',
              transform: `scaleX(${hpPct / 100})`,
              backgroundColor: hpPct > 35 ? '#22c55e' : '#ef4444',
            }}
          />
        </div>
        <div className="mt-1 flex items-center justify-between text-xs font-bold tabular-nums">
          <span className="text-white">
            {hud.activeHp} <span className="text-slate-400">/ {hud.activeMaxHp}</span>
          </span>
          {hud.activeShield > 0 && (
            <span className="flex items-center gap-1 text-sky-300">
              <Shield className="h-3 w-3" /> {hud.activeShield}
            </span>
          )}
        </div>

        {hud.activeShield > 0 && (
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${shieldPct}%` }}
            />
          </div>
        )}

        {/* Ability & Ammo Row */}
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerAbility()}
            className={`pointer-events-auto flex flex-1 items-center justify-between rounded px-2 py-1 text-[11px] font-bold ${
              abilityReady
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1">
              <Zap className="h-3 w-3" /> {heroDef.abilityKey}
            </span>
            <span className="tabular-nums">
              {abilityReady ? 'READY' : `${Math.ceil(hud.abilityCooldownLeft)}s`}
            </span>
          </button>

          <div className="text-right font-display text-sm font-bold tabular-nums text-white">
            {hud.activeReloadProgress > 0 ? (
              <span className="text-amber-300">RLD</span>
            ) : (
              <>
                {hud.activeAmmo}
                <span className="text-xs text-slate-400">/{hud.activeMagSize}</span>
              </>
            )}
          </div>
        </div>
        <div className="mt-1 h-1 w-full overflow-hidden rounded-sm bg-slate-800">
          <div
            className="h-full bg-amber-400"
            style={{ width: `${abilityPct}%` }}
          />
        </div>
      </div>

      {/* Bottom-Center 4-Hero Instant Squad Switch Bar (FRAG Signature!) */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 sm:gap-2">
        {hud.squad.map((slot) => {
          const slotHpPct = Math.max(0, Math.min(100, (slot.hp / Math.max(1, slot.maxHp)) * 100));
          return (
            <button
              key={slot.heroId}
              type="button"
              onClick={() => engineRef.current?.switchHero(slot.index)}
              disabled={!slot.alive}
              className={`relative flex w-[76px] flex-col rounded-lg border-2 px-2 py-1.5 text-left transition-transform active:scale-95 sm:w-[92px] ${
                slot.isActive
                  ? 'border-amber-300 bg-[#0f172a]/95 shadow-lg -translate-y-0.5'
                  : slot.alive
                    ? 'border-white/25 bg-[#0f172a]/80 hover:border-white/55'
                    : 'border-slate-700 bg-slate-950/75 opacity-55'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className="font-display text-[11px] font-bold tracking-wide text-white truncate"
                >
                  {slot.name}
                </span>
                <span className="font-display text-[10px] font-bold text-slate-400">
                  {slot.index + 1}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                {slot.alive ? (
                  <div
                    className="h-full"
                    style={{
                      width: `${slotHpPct}%`,
                      backgroundColor: slot.accentHex,
                    }}
                  />
                ) : (
                  <div className="h-full w-full bg-rose-500/40" />
                )}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-slate-300 tabular-nums">
                {slot.alive ? slot.role : `${Math.ceil(slot.respawnTimer)}s`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Subtle Pointer-Lock Tip (PC desktop only) */}
      {!showTouch && !hud.pointerLocked && hud.phase === 'playing' && (
        <div className="absolute right-3 bottom-3 hidden rounded bg-[#0f172a]/75 px-2.5 py-1 text-[11px] font-semibold text-slate-200 sm:block">
          Click arena to lock mouse · Q switch · V cam
        </div>
      )}
    </div>
  );
};
