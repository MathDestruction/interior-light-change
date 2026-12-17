import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { FixtureIcon } from './FixtureIcons';

const MINI_R = 17;
const MINI_C = 2 * Math.PI * MINI_R;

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
  onToggleMaster,
  onSetMoonlight,
  onToggleMute,
  onToggleTimeOfDay,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const lastMoonRef = useRef(isMobile ? 0.55 : 0.25);

  const handleDockWheel = (e, fixture) => {
    e.preventDefault();
    const state = lightStates[fixture.id];
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    if (!state.isOn && delta <= 0) return;
    const next = Math.min(1, Math.max(0.05, state.brightness + delta));
    onSetBrightness(fixture.id, next, true);
  };

  const handleMoonClick = () => {
    if (moonlight > 0.01) {
      lastMoonRef.current = moonlight;
      onSetMoonlight(0);
    } else {
      onSetMoonlight(lastMoonRef.current || (isMobile ? 0.55 : 0.25));
    }
  };

  const handleMoonWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    onSetMoonlight(Math.min(1, Math.max(0, moonlight + delta)));
  };

  const fixtureButtons = fixtures.map((fixture) => {
    const { isOn, brightness } = lightStates[fixture.id];
    const pct = Math.round(brightness * 100);
    const dashOffset = MINI_C * (1 - (isOn ? brightness : 0));

    return (
      <div
        key={fixture.id}
        className="relative flex items-center justify-center"
        onMouseEnter={() => !isMobile && setHoveredId(fixture.id)}
        onMouseLeave={() => !isMobile && setHoveredId(null)}
        onWheel={(e) => handleDockWheel(e, fixture)}
      >
        {/* Subtle Floating Tooltip (desktop hover) */}
        {!isMobile && hoveredId === fixture.id && (
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-zinc-950/90 backdrop-blur-md border border-white/12 text-[11px] text-zinc-100 whitespace-nowrap pointer-events-none shadow-xl flex items-center gap-1.5">
            <span>{fixture.shortName}</span>
            <span className="font-mono text-[10px] text-zinc-400">
              {isOn ? `${pct}%` : 'OFF'}
            </span>
            <span className="text-[9px] font-mono px-1 rounded bg-white/10 text-zinc-300">
              {fixture.shortcut}
            </span>
          </div>
        )}

        <motion.button
          type="button"
          whileHover={isMobile ? undefined : { scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => onToggleFixture(fixture.id)}
          aria-label={`Toggle ${fixture.name}`}
          aria-pressed={isOn}
          className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isOn
              ? 'text-amber-100 bg-amber-400/12'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/6'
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
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1.25"
            />
            {isOn && (
              <circle
                cx="19"
                cy="19"
                r={MINI_R}
                fill="none"
                stroke={fixture.accent}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray={MINI_C}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 19 19)"
                style={{
                  filter: `drop-shadow(0 0 4px ${fixture.accent})`,
                  transition: 'stroke-dashoffset 120ms ease-out',
                }}
              />
            )}
          </svg>

          <FixtureIcon id={fixture.id} className="w-[17px] h-[17px] relative z-10" />

          {/* Active Warm Dot */}
          <span
            className={`absolute bottom-1 w-1 h-1 rounded-full transition-opacity ${
              isOn ? 'opacity-100 bg-amber-300 shadow-[0_0_6px_#fcd34d]' : 'opacity-0'
            }`}
          />
        </motion.button>
      </div>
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
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[356px] flex flex-col gap-2 px-3 py-2.5 rounded-[26px] bg-zinc-950/76 backdrop-blur-md border border-white/12 shadow-[0_16px_42px_rgba(0,0,0,0.72)]"
      >
        {/* Row 1: 5 Fixture Toggles + Master Power */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center justify-between flex-1 gap-0.5">
            {fixtureButtons}
          </div>

          <div className="w-px h-5 bg-white/12 mx-1 shrink-0" />

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMaster}
            aria-label={allOn ? 'Turn all lights off' : 'Turn all lights on'}
            aria-pressed={allOn}
            className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
              allOn
                ? 'border-amber-300/50 bg-amber-400/15 text-amber-200 shadow-[0_0_16px_rgba(245,185,113,0.22)]'
                : 'border-white/12 bg-white/4 text-zinc-300'
            }`}
          >
            <FixtureIcon id="power" className="w-[17px] h-[17px]" />
          </motion.button>
        </div>

        {/* Row 2: Night <-> Morning Switch + Ambient Night Dimmer + Audio Mute */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/8">
          {/* Night <-> Morning Toggle Pill */}
          {hasDayMode && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onToggleTimeOfDay}
              aria-label={isDayActive ? 'Switch to night scene' : 'Switch to morning sunlight'}
              aria-pressed={isDayActive}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium tracking-wide transition-all cursor-pointer shrink-0 ${
                isDayActive
                  ? 'border-amber-200/45 bg-amber-200/18 text-amber-100 shadow-[0_0_14px_rgba(253,224,150,0.22)]'
                  : 'border-white/12 bg-white/[0.04] text-zinc-300'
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
            className={`flex items-center gap-1.5 flex-1 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/8 transition-opacity ${
              isMorning ? 'opacity-45' : 'opacity-100'
            }`}
            onWheel={handleMoonWheel}
          >
            <button
              type="button"
              onClick={handleMoonClick}
              aria-label="Toggle ambient night light"
              className={`transition-colors cursor-pointer shrink-0 ${
                moonlight > 0.01 ? 'text-blue-200' : 'text-zinc-500'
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
            <span className="text-[10px] font-mono tabular-nums text-zinc-400 w-7 text-right shrink-0">
              {Math.round(moonlight * 100)}%
            </span>
          </div>

          {/* Audio Mute Toggle */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute switch sound' : 'Mute switch sound'}
            className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              muted ? 'text-zinc-600' : 'text-zinc-400'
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
      className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-2 rounded-full bg-zinc-950/72 backdrop-blur-md border border-white/12 shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
    >
      {/* 5 Individual Fixture Buttons */}
      <div className="flex items-center gap-1">{fixtureButtons}</div>

      {/* Subtle Divider */}
      <div className="w-px h-5 bg-white/12 mx-1" />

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
              : 'border-white/12 bg-white/4 text-zinc-300 hover:text-white hover:border-white/25'
          }`}
        >
          <FixtureIcon id="power" className="w-[17px] h-[17px]" />
        </motion.button>
      </div>

      {/* Subtle Divider */}
      <div className="w-px h-5 bg-white/12 mx-1" />

      {/* Ambient Moonlight Dimmer (Independent of Master Power) */}
      <div
        className="flex items-center gap-2 px-2 py-1 rounded-full bg-white/[0.03] border border-white/8"
        onWheel={handleMoonWheel}
        title="Ambient Moonlight (independent of Master Power — drag or scroll)"
      >
        <button
          type="button"
          onClick={handleMoonClick}
          aria-label="Toggle ambient moonlight"
          className={`transition-colors cursor-pointer ${
            moonlight > 0.01 ? 'text-blue-200' : 'text-zinc-500 hover:text-zinc-300'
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
        <span className="text-[10px] font-mono tabular-nums text-zinc-400 w-7 text-right">
          {Math.round(moonlight * 100)}%
        </span>
      </div>

      {/* Audio Mute Toggle */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.93 }}
        onClick={onToggleMute}
        aria-label={muted ? 'Unmute switch sound' : 'Mute switch sound'}
        title={muted ? 'Unmute switch audio (M)' : 'Mute switch audio (M)'}
        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          muted ? 'text-zinc-600 hover:text-zinc-300' : 'text-zinc-400 hover:text-zinc-100'
        }`}
      >
        <FixtureIcon id={muted ? 'volume-off' : 'volume-on'} className="w-3.5 h-3.5" />
      </motion.button>
    </motion.div>
  );
}
