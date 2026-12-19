import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { FixtureIcon } from './FixtureIcons';

const MINI_R = 17;
const MINI_C = 2 * Math.PI * MINI_R;
const HOLD_DELAY_MS = 230;
const RAMP_SPEED_PER_SEC = 0.55;
const MIN_BRIGHTNESS = 0.05;
const MAX_BRIGHTNESS = 1.0;

function DockFixtureButton({
  fixture,
  isOn,
  brightness,
  isMobile,
  isMorning = false,
  hovered,
  onHoverChange,
  onToggle,
  onSetBrightness,
  onDimmingActiveChange,
}) {
  const [isHolding, setIsHolding] = useState(false);
  const [holdDirection, setHoldDirection] = useState(1);

  const holdTimerRef = useRef(null);
  const rafRef = useRef(null);
  const lastFrameRef = useRef(0);
  const didHoldRef = useRef(false);
  const activePointerIdRef = useRef(null);
  const nextDirectionRef = useRef(1);
  const brightnessRef = useRef(brightness);
  const isOnRef = useRef(isOn);

  useEffect(() => {
    brightnessRef.current = brightness;
  }, [brightness]);

  useEffect(() => {
    isOnRef.current = isOn;
  }, [isOn]);

  const stopHoldLoop = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (didHoldRef.current) {
      nextDirectionRef.current = -nextDirectionRef.current;
      onDimmingActiveChange?.(fixture.id, false);
    }
    setIsHolding(false);
  };

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startRampLoop = (dir) => {
    lastFrameRef.current = performance.now();

    const step = (now) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      const next = Math.min(
        MAX_BRIGHTNESS,
        Math.max(MIN_BRIGHTNESS, brightnessRef.current + dir * RAMP_SPEED_PER_SEC * dt)
      );
      brightnessRef.current = next;
      onSetBrightness(fixture.id, next, true);

      if ((dir > 0 && next < MAX_BRIGHTNESS) || (dir < 0 && next > MIN_BRIGHTNESS)) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    didHoldRef.current = false;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }

    holdTimerRef.current = setTimeout(() => {
      didHoldRef.current = true;
      setIsHolding(true);
      onDimmingActiveChange?.(fixture.id, true);

      let dir = nextDirectionRef.current;
      if (brightnessRef.current >= MAX_BRIGHTNESS - 0.01) dir = -1;
      if (brightnessRef.current <= MIN_BRIGHTNESS + 0.01) dir = 1;
      nextDirectionRef.current = dir;
      setHoldDirection(dir);

      if (!isOnRef.current) {
        onSetBrightness(fixture.id, brightnessRef.current, true);
      }
      startRampLoop(dir);
    }, HOLD_DELAY_MS);
  };

  const handlePointerUp = (e) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const wasHold = didHoldRef.current;
    stopHoldLoop();

    if (!wasHold) {
      onToggle(fixture.id);
    }
  };

  const handlePointerCancel = () => {
    activePointerIdRef.current = null;
    stopHoldLoop();
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    if (!isOnRef.current && delta <= 0) return;
    const next = Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, brightnessRef.current + delta));
    onSetBrightness(fixture.id, next, true);
  };

  const pct = Math.round(brightness * 100);
  const dashOffset = MINI_C * (1 - (isOn ? brightness : 0));
  const showFloatingBadge = isHolding || (!isMobile && hovered);

  return (
    <div
      className="relative flex items-center justify-center"
      onMouseEnter={() => !isMobile && onHoverChange(fixture.id)}
      onMouseLeave={() => !isMobile && onHoverChange(null)}
      onWheel={handleWheel}
    >
      {/* Floating Readout Pill (desktop hover OR active tap-and-hold dimming on mobile/desktop) */}
      {showFloatingBadge && (
        <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-zinc-950/90 backdrop-blur-md border border-white/14 text-[11px] text-zinc-100 whitespace-nowrap pointer-events-none shadow-xl flex items-center gap-1.5 z-40">
          {isHolding && (
            <span className="text-[9px] leading-none text-amber-200/95">
              {holdDirection > 0 ? '▲' : '▼'}
            </span>
          )}
          <span>{fixture.shortName}</span>
          <span className="font-mono text-[10px] tabular-nums text-zinc-300">
            {isOn ? `${pct}%` : 'OFF'}
          </span>
          {!isMobile && !isHolding && (
            <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-zinc-300">
              {fixture.shortcut}
            </span>
          )}
        </div>
      )}

      <motion.button
        type="button"
        whileHover={isMobile ? undefined : { scale: 1.06 }}
        animate={{ scale: isHolding ? 1.08 : 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle(fixture.id);
          }
        }}
        aria-label={`Toggle or hold to dim ${fixture.name}`}
        aria-pressed={isOn}
        className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer select-none touch-none ${
          isOn
            ? 'text-amber-100 bg-amber-400/12'
            : isMorning
            ? 'text-zinc-100/90 hover:text-white hover:bg-white/10'
            : 'text-zinc-300 hover:text-zinc-100 hover:bg-white/6'
        }`}
      >
        {/* Mini Circular Progress Ring */}
        <svg
          width="38"
          height="38"
          viewBox="0 0 38 38"
          className="absolute inset-0 m-auto pointer-events-none"
        >
          <circle
            cx="19"
            cy="19"
            r={MINI_R}
            fill="none"
            stroke={isMorning ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)'}
            strokeWidth="1.25"
          />
          {isOn && (
            <circle
              cx="19"
              cy="19"
              r={MINI_R}
              fill="none"
              stroke={fixture.accent}
              strokeWidth={isHolding ? '2' : '1.5'}
              strokeLinecap="round"
              strokeDasharray={MINI_C}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 19 19)"
              style={{
                filter: `drop-shadow(0 0 ${isHolding ? '6px' : '4px'} ${fixture.accent})`,
                transition: isHolding ? 'none' : 'stroke-dashoffset 120ms ease-out',
              }}
            />
          )}
        </svg>

        <FixtureIcon
          id={fixture.id}
          variant={isMobile ? 'mobile' : 'desktop'}
          className="w-[17px] h-[17px] relative z-10"
        />

        {/* Active Warm Dot */}
        <span
          className={`absolute bottom-1 w-1 h-1 rounded-full transition-opacity ${
            isOn ? 'opacity-100 bg-amber-300 shadow-[0_0_6px_#fcd34d]' : 'opacity-0'
          }`}
        />
      </motion.button>
    </div>
  );
}

export function ControlDock({
  fixtures,
  lightStates,
  allOn,
  moonlight,
  muted,
  isMobile = false,
  hasDayMode = false,
  isMorning = false,
  timePhase = 'night',
  onToggleFixture,
  onSetBrightness,
  onDimmingActiveChange,
  onToggleMaster,
  onSetMoonlight,
  onToggleMute,
  onToggleTimeOfDay,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const lastMoonRef = useRef(isMobile ? 0.2 : 0.25);

  const handleMoonClick = () => {
    if (moonlight > 0.01) {
      lastMoonRef.current = moonlight;
      onSetMoonlight(0);
    } else {
      onSetMoonlight(lastMoonRef.current || (isMobile ? 0.2 : 0.25));
    }
  };

  const handleMoonWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    onSetMoonlight(Math.min(1, Math.max(0, moonlight + delta)));
  };

  const fixtureButtons = fixtures.map((fixture) => {
    const { isOn, brightness } = lightStates[fixture.id];
    return (
      <DockFixtureButton
        key={fixture.id}
        fixture={fixture}
        isOn={isOn}
        brightness={brightness}
        isMobile={isMobile}
        isMorning={isMorning}
        hovered={hoveredId === fixture.id}
        onHoverChange={setHoveredId}
        onToggle={onToggleFixture}
        onSetBrightness={onSetBrightness}
        onDimmingActiveChange={onDimmingActiveChange}
      />
    );
  });

  if (isMobile) {
    const isDayActive = isMorning || timePhase === 'dimming-to-day';
    const dayLabel =
      timePhase === 'dimming-to-day'
        ? 'Dawn…'
        : isMorning
        ? 'Morning'
        : 'Night';

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed bottom-0 left-1/2 -translate-x-1/2 z-30 w-full max-w-[56.25dvh] flex flex-col gap-2.5 px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] rounded-t-[26px] rounded-b-none backdrop-blur-md border-t border-x border-b-0 shadow-[0_-10px_32px_rgba(0,0,0,0.45)] transition-colors duration-700 ${
          isMorning
            ? 'bg-zinc-950/58 border-white/22'
            : 'bg-zinc-950/28 border-white/14'
        }`}
      >
        {/* Row 1: 5 Fixture Toggles (tap to toggle, press-and-hold to dim) + Master Power */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center justify-between flex-1 gap-1">
            {fixtureButtons}
          </div>

          <div
            className={`w-px h-5 mx-1 shrink-0 transition-colors ${
              isMorning ? 'bg-white/22' : 'bg-white/14'
            }`}
          />

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMaster}
            aria-label={allOn ? 'Turn all lights off' : 'Turn all lights on'}
            aria-pressed={allOn}
            className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
              allOn
                ? 'border-amber-300/50 bg-amber-400/18 text-amber-200 shadow-[0_0_16px_rgba(245,185,113,0.22)]'
                : isMorning
                ? 'border-white/24 bg-white/10 text-zinc-100'
                : 'border-white/15 bg-white/6 text-zinc-200'
            }`}
          >
            <FixtureIcon id="power" className="w-[17px] h-[17px]" />
          </motion.button>
        </div>

        {/* Row 2: Night <-> Morning Switch + Ambient Night Dimmer + Audio Mute */}
        <div
          className={`flex items-center justify-between gap-2 pt-2 border-t transition-colors ${
            isMorning ? 'border-white/16' : 'border-white/10'
          }`}
        >
          {/* Night <-> Morning Toggle Pill */}
          {hasDayMode && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onToggleTimeOfDay}
              aria-label={isDayActive ? 'Switch to night scene' : 'Switch to morning sunlight'}
              aria-pressed={isDayActive}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-medium tracking-wide transition-all cursor-pointer shrink-0 ${
                isDayActive
                  ? 'border-amber-200/55 bg-amber-200/24 text-amber-50 shadow-[0_0_14px_rgba(253,224,150,0.24)]'
                  : 'border-white/14 bg-white/[0.06] text-zinc-200'
              }`}
            >
              <FixtureIcon
                id={isDayActive ? 'sun' : 'moon'}
                className={`w-3.5 h-3.5 ${isDayActive ? 'text-amber-200' : 'text-blue-200'}`}
              />
              <span>{dayLabel}</span>
            </motion.button>
          )}

          {/* Ambient Night Dimmer */}
          <div
            className={`flex items-center gap-2 flex-1 px-3 py-1.5 rounded-full border transition-all ${
              isMorning
                ? 'bg-white/[0.08] border-white/16 opacity-70'
                : 'bg-white/[0.05] border-white/10 opacity-100'
            }`}
            onWheel={handleMoonWheel}
          >
            <button
              type="button"
              onClick={handleMoonClick}
              aria-label="Toggle ambient night light"
              className={`transition-colors cursor-pointer shrink-0 ${
                moonlight > 0.01
                  ? 'text-blue-200'
                  : isMorning
                  ? 'text-zinc-200'
                  : 'text-zinc-400'
              }`}
            >
              <FixtureIcon id="moon" className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={Math.round(moonlight * 100)}
              onChange={(e) => onSetMoonlight(Number(e.target.value) / 100)}
              aria-label="Ambient night intensity"
              className="moon-slider flex-1 min-w-0"
            />
            <span
              className={`text-[10px] font-mono tabular-nums w-7 text-right shrink-0 ${
                isMorning ? 'text-zinc-100' : 'text-zinc-300'
              }`}
            >
              {Math.round(moonlight * 100)}%
            </span>
          </div>

          {/* Compact Mobile Audio Mute Toggle */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute switch sound' : 'Mute switch sound'}
            aria-pressed={muted}
            className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
              muted
                ? isMorning
                  ? 'border-white/14 bg-white/[0.05] text-zinc-400'
                  : 'border-white/10 bg-white/[0.04] text-zinc-500'
                : isMorning
                ? 'border-white/18 bg-white/[0.08] text-zinc-100'
                : 'border-white/12 bg-white/[0.05] text-zinc-300'
            }`}
          >
            <FixtureIcon id={muted ? 'volume-off' : 'volume-on'} className="w-3.5 h-3.5" />
          </motion.button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-2 rounded-full bg-zinc-950/72 backdrop-blur-md border shadow-[0_14px_40px_rgba(0,0,0,0.65)] transition-colors duration-700 ${
        isMorning ? 'border-white/20' : 'border-white/12'
      }`}
    >
      {/* 5 Individual Fixture Buttons (click to toggle, hold or scroll to dim) */}
      <div className="flex items-center gap-1">{fixtureButtons}</div>

      {/* Subtle Divider */}
      <div className={`w-px h-5 mx-1 ${isMorning ? 'bg-white/20' : 'bg-white/12'}`} />

      {/* Global Master Power Button */}
      <div
        className="relative flex items-center justify-center"
        onMouseEnter={() => setHoveredId('master')}
        onMouseLeave={() => setHoveredId(null)}
      >
        {hoveredId === 'master' && (
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-zinc-950/90 backdrop-blur-md border border-white/12 text-[11px] text-zinc-100 whitespace-nowrap pointer-events-none shadow-xl flex items-center gap-1.5">
            <span>{allOn ? 'All Lights Off' : 'All Lights On'}</span>
            <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-zinc-300">
              Space
            </span>
          </div>
        )}
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.93 }}
          onClick={onToggleMaster}
          aria-label={allOn ? 'Turn all lights off' : 'Turn all lights on'}
          aria-pressed={allOn}
          className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            allOn
              ? 'border-amber-300/50 bg-amber-400/15 text-amber-200 shadow-[0_0_16px_rgba(245,185,113,0.22)]'
              : isMorning
              ? 'border-white/22 bg-white/8 text-zinc-100 hover:text-white hover:border-white/35'
              : 'border-white/12 bg-white/4 text-zinc-300 hover:text-white hover:border-white/25'
          }`}
        >
          <FixtureIcon id="power" className="w-[17px] h-[17px]" />
        </motion.button>
      </div>

      {/* Subtle Divider */}
      <div className={`w-px h-5 mx-1 ${isMorning ? 'bg-white/20' : 'bg-white/12'}`} />

      {/* Ambient Moonlight Dimmer (Independent of Master Power) */}
      <div
        className={`flex items-center gap-2 px-2 py-1 rounded-full bg-white/[0.03] border border-white/8 transition-opacity ${
          isMorning ? 'opacity-65' : 'opacity-100'
        }`}
        onWheel={handleMoonWheel}
        title="Ambient Moonlight (independent of Master Power — drag or scroll)"
      >
        <button
          type="button"
          onClick={handleMoonClick}
          aria-label="Toggle ambient moonlight"
          className={`transition-colors cursor-pointer ${
            moonlight > 0.01
              ? 'text-blue-200'
              : isMorning
              ? 'text-zinc-300 hover:text-white'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <FixtureIcon id="moon" className="w-3.5 h-3.5" />
        </button>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={Math.round(moonlight * 100)}
          onChange={(e) => onSetMoonlight(Number(e.target.value) / 100)}
          aria-label="Moonlight intensity"
          className="moon-slider w-16"
        />
        <span
          className={`text-[10px] font-mono tabular-nums w-7 text-right ${
            isMorning ? 'text-zinc-200' : 'text-zinc-400'
          }`}
        >
          {Math.round(moonlight * 100)}%
        </span>
      </div>

      {/* Night <-> Morning Toggle Pill */}
      {hasDayMode && (() => {
        const isDayActive = isMorning || timePhase === 'dimming-to-day';
        const dayLabel =
          timePhase === 'dimming-to-day'
            ? 'Dawn…'
            : isMorning
            ? 'Morning'
            : 'Night';
        return (
          <div
            className="relative flex items-center justify-center"
            onMouseEnter={() => setHoveredId('day')}
            onMouseLeave={() => setHoveredId(null)}
          >
            {hoveredId === 'day' && (
              <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-zinc-950/90 backdrop-blur-md border border-white/12 text-[11px] text-zinc-100 whitespace-nowrap pointer-events-none shadow-xl flex items-center gap-1.5">
                <span>{isDayActive ? 'Switch to Night' : 'Summer Morning'}</span>
                <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-zinc-300">
                  D
                </span>
              </div>
            )}
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              onClick={onToggleTimeOfDay}
              aria-label={isDayActive ? 'Switch to night scene' : 'Switch to morning sunlight'}
              aria-pressed={isDayActive}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium tracking-wide transition-all cursor-pointer shrink-0 ${
                isDayActive
                  ? 'border-amber-200/55 bg-amber-200/24 text-amber-50 shadow-[0_0_14px_rgba(253,224,150,0.24)]'
                  : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:text-white hover:border-white/25'
              }`}
            >
              <FixtureIcon
                id={isDayActive ? 'sun' : 'moon'}
                className={`w-3.5 h-3.5 ${isDayActive ? 'text-amber-200' : 'text-blue-200'}`}
              />
              <span>{dayLabel}</span>
            </motion.button>
          </div>
        );
      })()}

      {/* Audio Mute Toggle (with unified custom glass hover pill) */}
      <div
        className="relative flex items-center justify-center"
        onMouseEnter={() => setHoveredId('mute')}
        onMouseLeave={() => setHoveredId(null)}
      >
        {hoveredId === 'mute' && (
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-zinc-950/90 backdrop-blur-md border border-white/12 text-[11px] text-zinc-100 whitespace-nowrap pointer-events-none shadow-xl flex items-center gap-1.5">
            <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
            <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-zinc-300">
              M
            </span>
          </div>
        )}
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.93 }}
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute switch sound' : 'Mute switch sound'}
          aria-pressed={muted}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? isMorning
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-zinc-600 hover:text-zinc-300'
              : isMorning
              ? 'text-zinc-200 hover:text-white'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <FixtureIcon id={muted ? 'volume-off' : 'volume-on'} className="w-3.5 h-3.5" />
        </motion.button>
      </div>

      {/* Whisper-Subtle Keyboard Shortcut Legend (to the right of the desktop dock) */}
      <div
        aria-hidden="true"
        className={`hidden lg:flex items-center gap-2.5 absolute left-full ml-4 whitespace-nowrap pointer-events-none select-none font-mono text-[9px] tracking-[0.14em] uppercase transition-opacity duration-500 ${
          isMorning ? 'text-white/45' : 'text-white/26'
        }`}
        style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.8)' }}
      >
        <span>1–5 Lights</span>
        <span className="opacity-45">·</span>
        <span>Space All</span>
        <span className="opacity-45">·</span>
        <span>D Day</span>
        <span className="opacity-45">·</span>
        <span>M Mute</span>
      </div>
    </motion.div>
  );
}
