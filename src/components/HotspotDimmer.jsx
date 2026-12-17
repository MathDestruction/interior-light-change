import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const RING_SIZE = 66;
const CENTER = RING_SIZE / 2;
const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const HOLD_DELAY_MS = 230;
const RAMP_SPEED_PER_SEC = 0.55; // Full 0% -> 100% sweep in ~1.8s
const MIN_BRIGHTNESS = 0.05;
const MAX_BRIGHTNESS = 1.0;

export function HotspotDimmer({
  fixture,
  isOn,
  brightness,
  isMobile = false,
  onToggle,
  onSetBrightness,
  onDimmingActiveChange,
}) {
  const [hovered, setHovered] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [touchFlash, setTouchFlash] = useState(false);
  const [holdDirection, setHoldDirection] = useState(1);
  const [rippleKey, setRippleKey] = useState(0);

  const hitZoneRef = useRef(null);
  const holdTimerRef = useRef(null);
  const touchFlashTimerRef = useRef(null);
  const rafRef = useRef(null);
  const lastFrameRef = useRef(0);
  const didHoldRef = useRef(false);
  const activePointerIdRef = useRef(null);

  // Persists across holds so clicking and holding again reverses direction
  const nextDirectionRef = useRef(1);
  const brightnessRef = useRef(brightness);
  const isOnRef = useRef(isOn);

  useEffect(() => {
    brightnessRef.current = brightness;
  }, [brightness]);

  useEffect(() => {
    isOnRef.current = isOn;
  }, [isOn]);

  // Non-passive wheel listener so hovering & scrolling adjusts brightness cleanly
  useEffect(() => {
    const el = hitZoneRef.current;
    if (!el) return;

    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const current = brightnessRef.current;

      if (!isOnRef.current) {
        if (delta > 0) {
          const nextVal = Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, current + delta));
          onSetBrightness(fixture.id, nextVal, true);
        }
        return;
      }

      const nextVal = Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, current + delta));
      onSetBrightness(fixture.id, nextVal, true);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [fixture.id, onSetBrightness]);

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
      // Flip direction for the next click-and-hold gesture
      nextDirectionRef.current = -nextDirectionRef.current;
      onDimmingActiveChange(fixture.id, false);
    }
    setIsHolding(false);
  };

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (touchFlashTimerRef.current) clearTimeout(touchFlashTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerTouchFlash = () => {
    if (touchFlashTimerRef.current) clearTimeout(touchFlashTimerRef.current);
    setTouchFlash(true);
    touchFlashTimerRef.current = setTimeout(() => setTouchFlash(false), 1050);
  };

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

      // Keep loop alive while held unless pinned at boundary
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
      onDimmingActiveChange(fixture.id, true);

      // Pick smart direction if already pinned at min or max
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
      setRippleKey((k) => k + 1);
      if (isMobile || e.pointerType === 'touch') {
        triggerTouchFlash();
      }
      onToggle(fixture.id);
    }
  };

  const handlePointerCancel = () => {
    activePointerIdRef.current = null;
    stopHoldLoop();
  };

  // Circular progress arc + tab coordinates (starts at 12 o'clock, sweeps clockwise)
  const displayProgress = Math.max(0, Math.min(1, brightness));
  const dashOffset = CIRCUMFERENCE * (1 - displayProgress);
  const angleRad = -Math.PI / 2 + displayProgress * 2 * Math.PI;
  const tabX = CENTER + RADIUS * Math.cos(angleRad);
  const tabY = CENTER + RADIUS * Math.sin(angleRad);
  const pct = Math.round(displayProgress * 100);
  const isVisible = hovered || isHolding || touchFlash;

  return (
    <div
      ref={hitZoneRef}
      role="button"
      tabIndex={0}
      aria-label={`${fixture.name} (${isOn ? `${pct}%` : 'Off'}) — ${isMobile ? 'tap to toggle, hold to dim' : 'click to toggle, hold or scroll to dim'}`}
      aria-pressed={isOn}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRippleKey((k) => k + 1);
          onToggle(fixture.id);
        }
      }}
      style={{
        left: `${fixture.x}%`,
        top: `${fixture.y}%`,
        width: `${fixture.hitWidth}%`,
        height: `${fixture.hitHeight}%`,
      }}
      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center cursor-pointer select-none touch-none outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-full"
    >
      <motion.div
        initial={false}
        animate={{
          opacity: isVisible ? 1 : 0,
          scale: isHolding ? 1.07 : isVisible ? 1 : 0.88,
        }}
        transition={{
          type: 'spring',
          stiffness: 380,
          damping: 28,
          opacity: { duration: 0.2 },
        }}
        style={{ width: RING_SIZE, height: RING_SIZE }}
        className="relative flex items-center justify-center pointer-events-none"
      >
        {/* Subtle Fixture Title Above the Ring */}
        <span className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-sm border border-white/10 text-[10px] font-normal tracking-wider text-white/85 whitespace-nowrap shadow-sm">
          {fixture.name}
        </span>

        {/* Click Ripple Pulse */}
        <AnimatePresence>
          {rippleKey > 0 && (
            <motion.span
              key={rippleKey}
              initial={{ scale: 0.85, opacity: 0.75 }}
              animate={{ scale: 1.65, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              style={{ width: RING_SIZE, height: RING_SIZE }}
              className="absolute inset-0 rounded-full border border-white/80 pointer-events-none"
            />
          )}
        </AnimatePresence>

        {/* Circular Progress Ring + Moving Tab */}
        <svg
          width={RING_SIZE}
          height={RING_SIZE}
          viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
          className="overflow-visible drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]"
        >
          {/* Thin Base Track Circle */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="rgba(10, 10, 12, 0.22)"
            stroke="rgba(255, 255, 255, 0.32)"
            strokeWidth="1"
          />

          {/* Circular Progress Arc */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke={isOn ? fixture.accent : 'rgba(255, 255, 255, 0.65)'}
            strokeWidth={isHolding ? '2.2' : '1.6'}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
            style={{
              filter: isOn ? `drop-shadow(0 0 6px ${fixture.accent})` : 'none',
            }}
          />

          {/* Small Circular Tab Riding Along the Frame */}
          <circle
            cx={tabX}
            cy={tabY}
            r={isHolding ? 4.3 : 3.4}
            fill={isOn ? '#ffffff' : 'rgba(255, 255, 255, 0.88)'}
            stroke={isOn ? fixture.accent : 'rgba(10, 10, 12, 0.7)'}
            strokeWidth="1.25"
            style={{
              filter: isOn
                ? `drop-shadow(0 0 6px ${fixture.accent})`
                : 'drop-shadow(0 1px 3px rgba(0,0,0,0.8))',
            }}
          />
        </svg>

        {/* Hold Direction Arrow (pinned near top of ring so center readout never shifts) */}
        {isHolding && (
          <span className="absolute top-[11px] left-1/2 -translate-x-1/2 text-[8px] leading-none text-amber-200/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            {holdDirection > 0 ? '▲' : '▼'}
          </span>
        )}

        {/* Fixed Center Readout */}
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-medium tracking-tight tabular-nums text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {isOn ? `${pct}%` : 'OFF'}
        </span>

        {/* Subtle Static Micro-Hint Below the Ring */}
        <span className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 text-[9px] tracking-wide text-white/50 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          {isMobile ? 'Tap to toggle · Hold to dim' : 'Click, hold or scroll to dim'}
        </span>
      </motion.div>
    </div>
  );
}
