import React, { useRef, useState } from 'react';
import { Crosshair, ArrowUp, Zap, RotateCw } from 'lucide-react';
import type { BlitzGameEngine } from '../game/engine';

interface TouchControlsProps {
  engineRef: React.MutableRefObject<BlitzGameEngine | null>;
  abilityReady: boolean;
  abilityCooldownLeft: number;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  engineRef,
  abilityReady,
  abilityCooldownLeft,
}) => {
  const joyOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [firing, setFiring] = useState(false);

  const MAX_JOY = 42;

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyOriginRef.current) return;
    const t = e.changedTouches[0];
    joyOriginRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
    setKnobOffset({ x: 0, y: 0 });
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const origin = joyOriginRef.current;
    if (!origin) return;
    const t = Array.from(e.changedTouches).find((item) => item.identifier === origin.id);
    if (!t) return;
    const dx = t.clientX - origin.x;
    const dy = t.clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_JOY);
    const nx = dist > 0.1 ? (dx / dist) * clamped : 0;
    const ny = dist > 0.1 ? (dy / dist) * clamped : 0;
    setKnobOffset({ x: nx, y: ny });
    engineRef.current?.setTouchMove(nx / MAX_JOY, ny / MAX_JOY);
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const origin = joyOriginRef.current;
    if (!origin) return;
    const ended = Array.from(e.changedTouches).some((item) => item.identifier === origin.id);
    if (!ended) return;
    joyOriginRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setTouchMove(0, 0);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookOriginRef.current) return;
    const t = e.changedTouches[0];
    lookOriginRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const origin = lookOriginRef.current;
    if (!origin) return;
    const t = Array.from(e.changedTouches).find((item) => item.identifier === origin.id);
    if (!t) return;
    const dx = t.clientX - origin.x;
    const dy = t.clientY - origin.y;
    origin.x = t.clientX;
    origin.y = t.clientY;
    engineRef.current?.addLookDelta(dx * 1.45, dy * 1.35);
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const origin = lookOriginRef.current;
    if (!origin) return;
    const ended = Array.from(e.changedTouches).some((item) => item.identifier === origin.id);
    if (ended) lookOriginRef.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Invisible right-half swipe-to-aim area (clears top HUD and bottom squad bar) */}
      <div
        className="pointer-events-auto absolute top-14 right-0 bottom-20 left-[38%]"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Left Virtual Move Joystick */}
      <div
        className="pointer-events-auto absolute bottom-20 left-5 z-20 flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/35 bg-[#0f172a]/50 sm:bottom-24 sm:left-7"
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
      >
        <div
          className="h-12 w-12 rounded-full border-2 border-white/80 bg-white/30 shadow-lg"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
        />
      </div>

      {/* Right Action Cluster */}
      <div className="pointer-events-auto absolute right-5 bottom-20 z-20 flex flex-col items-end gap-3 sm:right-7 sm:bottom-24">
        <div className="flex items-center gap-3">
          {/* Reload */}
          <button
            type="button"
            aria-label="Reload"
            onTouchStart={(e) => {
              e.stopPropagation();
              engineRef.current?.triggerReload();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white/30 bg-[#0f172a]/70 text-white active:scale-95"
          >
            <RotateCw className="h-5 w-5" />
          </button>

          {/* Ability */}
          <button
            type="button"
            aria-label="Use Ability"
            onTouchStart={(e) => {
              e.stopPropagation();
              engineRef.current?.triggerAbility();
            }}
            className={`relative flex h-14 w-14 items-center justify-center rounded-xl border-2 font-display text-sm font-bold active:scale-95 ${
              abilityReady
                ? 'border-amber-300 bg-amber-500/85 text-slate-950'
                : 'border-white/25 bg-[#0f172a]/70 text-white/60'
            }`}
          >
            {abilityReady ? (
              <Zap className="h-6 w-6" />
            ) : (
              <span className="tabular-nums">{Math.ceil(abilityCooldownLeft)}</span>
            )}
          </button>
        </div>

        <div className="flex items-end gap-3">
          {/* Jump */}
          <button
            type="button"
            aria-label="Jump"
            onTouchStart={(e) => {
              e.stopPropagation();
              engineRef.current?.triggerJump();
            }}
            className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-sky-300/70 bg-sky-600/75 text-white active:scale-95"
          >
            <ArrowUp className="h-7 w-7" />
          </button>

          {/* Fire */}
          <button
            type="button"
            aria-label="Fire"
            onTouchStart={(e) => {
              e.stopPropagation();
              setFiring(true);
              engineRef.current?.setTouchFire(true);
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              setFiring(false);
              engineRef.current?.setTouchFire(false);
            }}
            onTouchCancel={(e) => {
              e.stopPropagation();
              setFiring(false);
              engineRef.current?.setTouchFire(false);
            }}
            className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 text-white shadow-xl transition-transform ${
              firing
                ? 'scale-95 border-amber-200 bg-red-500'
                : 'border-red-300/80 bg-red-600/85'
            }`}
          >
            <Crosshair className="h-9 w-9" />
          </button>
        </div>
      </div>
    </div>
  );
};
