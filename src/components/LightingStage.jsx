import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BASE_LQIP_DATA_URI, MOBILE_BASE_LQIP_DATA_URI } from '../config/lqip';
import { HotspotDimmer } from './HotspotDimmer';
import { ControlDock } from './ControlDock';
import { SceneIntroPrompt } from './SceneIntroPrompt';
import { SceneTitleWatermark, StudioWatermark } from './StudioWatermark';

const LOADER_SIZE = 74;
const LOADER_CENTER = LOADER_SIZE / 2;
const LOADER_R = 30;
const LOADER_C = 2 * Math.PI * LOADER_R;

function getIsUltrawideViewport() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(min-aspect-ratio: 1601/900)').matches;
}

/**
 * Reusable 2K scene compositing stack (base + moonlight + 5 fixture delta pairs + morning overlay).
 * Shared by both the crisp 16:9 foreground stage and the live-reactive ultrawide blurred wings
 * so every light toggle, dim, and Night <-> Morning transition stays 100% in sync.
 */
function SceneLayers({
  scene,
  fixtures,
  lightStates,
  dimmingMap,
  moonlight,
  isMobile,
  isMorning,
  isSlowDimming,
  candleBaseRef = null,
  candleBoostRef = null,
  decorative = false,
}) {
  return (
    <>
      {/* Base Dark Room Layer (2K) */}
      <img
        src={scene.baseSrc}
        alt={decorative ? '' : scene.baseAlt}
        aria-hidden={decorative ? 'true' : undefined}
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Controllable Ambient Night / Moonlight Delta Layer */}
      <img
        src={scene.moonlight.deltaSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          opacity: moonlight,
          transition: 'opacity 140ms ease-out',
        }}
        className="additive-layer absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* 5 Independent Additive Fixture Delta Layers (0–50% normal pass, 50–100% bright pass crossfade or filmic boost) */}
      {fixtures.map((fixture) => {
        const { isOn, brightness } = lightStates[fixture.id];
        const isActivelyDimming = Boolean(dimmingMap[fixture.id]);
        const hasBrightPass = Boolean(fixture.brightDeltaSrc);
        const isForegroundCandle = !decorative && fixture.id === 'candle';

        let rawBase = 0;
        let rawBoost = 0;

        if (hasBrightPass) {
          if (isOn) {
            if (brightness <= 0.5) {
              rawBase = brightness * 2;
              rawBoost = 0;
            } else {
              const t = (brightness - 0.5) * 2;
              rawBase = 1 - t;
              rawBoost = t;
            }
          }
        } else {
          rawBase = isOn ? Math.min(1, brightness * 2) : 0;
          rawBoost = isOn ? Math.max(0, (brightness - 0.5) * 2) * 0.85 : 0;
        }

        const duration = isActivelyDimming
          ? '55ms'
          : isSlowDimming
          ? '1100ms'
          : isOn
          ? '700ms'
          : '500ms';
        const transition = `opacity ${duration} cubic-bezier(0.4, 0, 0.2, 1)`;

        return (
          <React.Fragment key={fixture.id}>
            <img
              ref={isForegroundCandle ? candleBaseRef : undefined}
              src={fixture.deltaSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              style={{
                opacity: rawBase,
                willChange: 'opacity',
                transition,
              }}
              className="additive-layer absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
            <img
              ref={isForegroundCandle ? candleBoostRef : undefined}
              src={hasBrightPass ? fixture.brightDeltaSrc : fixture.deltaSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              style={
                hasBrightPass
                  ? {
                      opacity: rawBoost,
                      willChange: 'opacity',
                      transition,
                    }
                  : {
                      opacity: rawBoost,
                      mixBlendMode: 'screen',
                      filter: 'blur(1.2px)',
                      willChange: 'opacity',
                      transition,
                    }
              }
              className={
                hasBrightPass
                  ? 'additive-layer absolute inset-0 w-full h-full object-cover pointer-events-none'
                  : 'absolute inset-0 w-full h-full object-cover pointer-events-none'
              }
            />
          </React.Fragment>
        );
      })}

      {/* 2K Soft Morning Sunlight Overlay (gentle, silky Night <-> Morning fade) */}
      {scene.morningSrc && (
        <img
          src={scene.morningSrc}
          alt={
            decorative
              ? ''
              : isMobile
              ? 'Mid-century conservatory in soft morning sunlight'
              : 'Lakeside living room on a sunny summer morning'
          }
          aria-hidden={decorative ? 'true' : undefined}
          draggable={false}
          style={{
            opacity: isMorning ? 1 : 0,
            transition: `opacity ${isMorning ? '2800ms' : '2200ms'} cubic-bezier(0.37, 0, 0.63, 1)`,
            willChange: 'opacity',
          }}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}
    </>
  );
}

export function LightingStage({
  scene,
  ready,
  loadProgress = 0,
  fixtures,
  lightStates,
  dimmingMap,
  allOn,
  moonlight,
  muted,
  hasInteracted,
  hasTappedInScene = false,
  isMorning = false,
  isSlowDimming = false,
  timePhase = 'night',
  onToggleFixture,
  onSetBrightness,
  onDimmingActiveChange,
  onToggleMaster,
  onSetMoonlight,
  onToggleMute,
  onToggleTimeOfDay,
}) {
  const [isUltrawideViewport, setIsUltrawideViewport] = useState(getIsUltrawideViewport);
  const candleBaseRef = useRef(null);
  const candleBoostRef = useRef(null);

  const isMobile = Boolean(scene.isMobile);
  const showUltrawideWings = !isMobile && isUltrawideViewport;
  const lqipSrc = isMobile ? MOBILE_BASE_LQIP_DATA_URI : BASE_LQIP_DATA_URI;

  useEffect(() => {
    const mq = window.matchMedia('(min-aspect-ratio: 1601/900)');
    const onChange = (e) => setIsUltrawideViewport(e.matches);
    setIsUltrawideViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const candleFixture = fixtures.find((f) => f.id === 'candle');
  const candleHasBrightPass = Boolean(candleFixture?.brightDeltaSrc);
  const candleState = lightStates.candle;
  const candleOn = Boolean(candleState?.isOn) && !isMorning;
  const candleBrightness = candleState?.brightness ?? 0.5;
  const candleDimming = Boolean(dimmingMap.candle);
  const candleParamsRef = useRef({
    brightness: candleBrightness,
    hasBrightPass: candleHasBrightPass,
  });

  useEffect(() => {
    candleParamsRef.current = {
      brightness: candleBrightness,
      hasBrightPass: candleHasBrightPass,
    };
  }, [candleBrightness, candleHasBrightPass]);

  // Organic candle flame dance: drives ONLY the two foreground candle <img> elements via refs
  // so zero React re-renders occur on LightingStage, other fixtures, UI, or ultrawide wings.
  useEffect(() => {
    const baseEl = candleBaseRef.current;
    const boostEl = candleBoostRef.current;

    if (!candleOn || candleDimming || isSlowDimming) {
      return;
    }

    let rafId = null;
    let lastUpdate = 0;

    const startFlicker = () => {
      if (baseEl) baseEl.style.transitionDuration = '95ms';
      if (boostEl) boostEl.style.transitionDuration = '95ms';

      const tick = (now) => {
        if (now - lastUpdate >= 50) {
          lastUpdate = now;
          const t = now * 0.001;
          const raw =
            0.45 * Math.sin(t * 5.1) +
            0.32 * Math.sin(t * 11.7 + 1.1) +
            0.23 * Math.sin(t * 21.3 + 2.6);
          const breeze = 0.5 + 0.5 * Math.sin(t * 1.35 + 0.7);
          const signed = raw * (0.65 + 0.35 * breeze);

          const flickerBase = Math.min(1, Math.max(0.74, 0.9 + signed * 0.14));
          const flickerBoost = Math.max(0, 0.18 + signed * 0.34);

          const { brightness, hasBrightPass } = candleParamsRef.current;
          let rawBase = 0;
          let rawBoost = 0;
          if (hasBrightPass) {
            if (brightness <= 0.5) {
              rawBase = brightness * 2;
              rawBoost = 0;
            } else {
              const blend = (brightness - 0.5) * 2;
              rawBase = 1 - blend;
              rawBoost = blend;
            }
          } else {
            rawBase = Math.min(1, brightness * 2);
            rawBoost = Math.max(0, (brightness - 0.5) * 2) * 0.85;
          }

          const nextBase = rawBase * flickerBase;
          const nextBoost = Math.min(
            1,
            rawBoost + flickerBoost * (hasBrightPass ? 0.45 : 1) * Math.min(1, brightness * 1.6)
          );

          if (candleBaseRef.current) {
            candleBaseRef.current.style.opacity = String(nextBase);
          }
          if (candleBoostRef.current) {
            candleBoostRef.current.style.opacity = String(nextBoost);
          }
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    };

    const settleTimer = setTimeout(startFlicker, 720);

    return () => {
      clearTimeout(settleTimer);
      if (rafId) cancelAnimationFrame(rafId);
      if (candleBaseRef.current) candleBaseRef.current.style.transitionDuration = '';
      if (candleBoostRef.current) candleBoostRef.current.style.transitionDuration = '';
    };
  }, [candleOn, candleDimming, isSlowDimming, scene.id]);

  const clampedProgress = Math.max(0, Math.min(1, loadProgress));
  const loaderDashOffset = LOADER_C * (1 - clampedProgress);
  const loaderPct = Math.round(clampedProgress * 100);

  const sharedSceneProps = {
    scene,
    fixtures,
    lightStates,
    dimmingMap,
    moonlight,
    isMobile,
    isMorning,
    isSlowDimming,
  };

  return (
    <div
      className={`relative w-screen h-[100dvh] bg-[#0a0a0a] flex justify-center overflow-hidden select-none ${
        isMobile ? 'items-start' : 'items-center'
      }`}
    >
      {/* Locked 9:16 Mobile Stage (anchored to top) OR Locked 16:9 Desktop Architectural Stage */}
      <div
        className={
          isMobile
            ? 'relative w-full max-w-[56.25dvh] max-h-[100dvh] aspect-[9/16] bg-[#08080a] overflow-hidden shadow-[0_0_120px_rgba(0,0,0,0.95)]'
            : showUltrawideWings
            ? 'relative w-full max-w-[177.778vh] aspect-video overflow-visible'
            : 'relative w-full max-w-[177.778vh] aspect-video bg-[#08080a] overflow-hidden shadow-[0_0_120px_rgba(0,0,0,0.95)]'
        }
        style={{ isolation: 'isolate' }}
      >
        {/* Ultrawide Live-Reactive Edge-Mirrored Progressive Blur (desktop > 16:9 only) */}
        {showUltrawideWings && (
          <motion.div
            initial={false}
            animate={{ opacity: ready ? 1 : 0 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
          >
            {/* Continuous 3-panel strip [Mirrored Left | Center | Mirrored Right]
                with a subtle starting blur so the 16:9 edge melts naturally outward */}
            <div
              className="absolute inset-0"
              style={{
                filter: 'blur(2.5px) brightness(0.95)',
                willChange: 'filter',
              }}
            >
              {/* Left Mirrored Wing */}
              <div
                className="absolute top-0 bottom-0 right-full w-full"
                style={{ transform: 'scaleX(-1)', isolation: 'isolate' }}
              >
                <SceneLayers {...sharedSceneProps} decorative />
              </div>

              {/* Center Subtle-Blur Underlay (sits beneath feathered 16:9 edges) */}
              <div className="absolute inset-0" style={{ isolation: 'isolate' }}>
                <SceneLayers {...sharedSceneProps} decorative />
              </div>

              {/* Right Mirrored Wing */}
              <div
                className="absolute top-0 bottom-0 left-full w-full"
                style={{ transform: 'scaleX(-1)', isolation: 'isolate' }}
              >
                <SceneLayers {...sharedSceneProps} decorative />
              </div>
            </div>

            {/* Progressive Gradient Blur Overlays: subtle near 16:9 edge -> deep blur at screen edges */}
            {(['left', 'right']).map((side) => {
              const dir = side === 'left' ? 'to left' : 'to right';
              return (
                <div
                  key={side}
                  className={`fixed top-0 bottom-0 pointer-events-none ${
                    side === 'left' ? 'left-0' : 'right-0'
                  }`}
                  style={{
                    width: 'calc(50vw - min(50vw, 88.889vh) + 36px)',
                  }}
                >
                  {/* Band 1: Widened inner softness to dissolve mirrored window/timber seams */}
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: 'blur(6px)',
                      WebkitBackdropFilter: 'blur(6px)',
                      maskImage: `linear-gradient(${dir}, transparent 0%, black 26%, black 100%)`,
                      WebkitMaskImage: `linear-gradient(${dir}, transparent 0%, black 26%, black 100%)`,
                    }}
                  />
                  {/* Band 2: Mid-wing depth of field */}
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: 'blur(14px)',
                      WebkitBackdropFilter: 'blur(14px)',
                      maskImage: `linear-gradient(${dir}, transparent 12%, black 56%, black 100%)`,
                      WebkitMaskImage: `linear-gradient(${dir}, transparent 12%, black 56%, black 100%)`,
                    }}
                  />
                  {/* Band 3: Strong outer-edge atmospheric blur */}
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: 'blur(24px)',
                      WebkitBackdropFilter: 'blur(24px)',
                      maskImage: `linear-gradient(${dir}, transparent 42%, black 92%, black 100%)`,
                      WebkitMaskImage: `linear-gradient(${dir}, transparent 42%, black 92%, black 100%)`,
                    }}
                  />
                  {/* Gentle darkening vignette toward outer screen bezel */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(${dir}, transparent 16%, rgba(6,6,8,0.48) 100%)`,
                    }}
                  />
                </div>
              );
            })}
          </motion.div>
        )}

        {/* Full-Resolution 2K Scene Stack (fades in smoothly as frosted LQIP resolves) */}
        <motion.div
          initial={false}
          animate={{ opacity: ready ? 1 : 0 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          className={`absolute inset-0 ${showUltrawideWings ? 'ultrawide-edge-feather' : ''}`}
          style={{ isolation: 'isolate' }}
        >
          <SceneLayers
            {...sharedSceneProps}
            candleBaseRef={candleBaseRef}
            candleBoostRef={candleBoostRef}
          />
          {/* Soft bottom-edge dissolve on 9:16 mobile stage so tall phones have no hard seam */}
          {isMobile && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-16 pointer-events-none bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/45 to-transparent"
            />
          )}
        </motion.div>

        {/* Zero-Latency Frosted LQIP Loading Overlay & Circular Progress Ring */}
        <AnimatePresence>
          {!ready && (
            <motion.div
              key={`lqip-loader-${scene.id}`}
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 z-40 flex items-center justify-center bg-[#08080a] overflow-hidden"
            >
              {/* Inline Room Placeholder with Soft Glassmorphic Blur */}
              <motion.img
                src={lqipSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                initial={{ scale: 1.04, filter: 'blur(7px) brightness(1.18)' }}
                animate={{ scale: 1.03, filter: 'blur(7px) brightness(1.18)' }}
                exit={{ scale: 1.0, filter: 'blur(0px) brightness(1)' }}
                transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
              {/* Subtle Frosted Glass Sheen */}
              <div className="absolute inset-0 bg-white/[0.02] pointer-events-none" />

              {/* Minimal Architectural Circular Loading Ring */}
              <motion.div
                initial={{ opacity: 0.9, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 flex flex-col items-center px-6 py-5 rounded-2xl bg-black/28 backdrop-blur-md border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
              >
                <div
                  style={{ width: LOADER_SIZE, height: LOADER_SIZE }}
                  className="relative flex items-center justify-center"
                >
                  <svg
                    width={LOADER_SIZE}
                    height={LOADER_SIZE}
                    viewBox={`0 0 ${LOADER_SIZE} ${LOADER_SIZE}`}
                    className="drop-shadow-[0_2px_14px_rgba(0,0,0,0.8)]"
                  >
                    <circle
                      cx={LOADER_CENTER}
                      cy={LOADER_CENTER}
                      r={LOADER_R}
                      fill="rgba(8, 8, 10, 0.35)"
                      stroke="rgba(255, 255, 255, 0.16)"
                      strokeWidth="1"
                    />
                    <circle
                      cx={LOADER_CENTER}
                      cy={LOADER_CENTER}
                      r={LOADER_R}
                      fill="none"
                      stroke="rgba(245, 198, 138, 0.9)"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeDasharray={LOADER_C}
                      strokeDashoffset={loaderDashOffset}
                      transform={`rotate(-90 ${LOADER_CENTER} ${LOADER_CENTER})`}
                      style={{
                        transition: 'stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                        filter: 'drop-shadow(0 0 6px rgba(245, 185, 113, 0.45))',
                      }}
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-medium tabular-nums tracking-tight text-white/90">
                    {loaderPct}%
                  </span>
                </div>
                <span className="mt-3 text-[10px] uppercase tracking-[0.22em] text-zinc-300/70">
                  Loading Scene
                </span>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Controls (mounted once 2K scene is ready) */}
        {ready && (
          <>
            {/* Whisper-Subtle Frosted-Glass Top-Left Studio Watermark */}
            <StudioWatermark isMobile={isMobile} />

            {/* Top-Right Room Title Watermark (fades in once bottom intro dismisses) */}
            <SceneTitleWatermark
              title={scene.title}
              visible={hasInteracted}
              isMobile={isMobile}
            />

            {/* In-Scene Circular Dimmer Hotspots */}
            {fixtures.map((fixture) => {
              const { isOn, brightness } = lightStates[fixture.id];
              return (
                <HotspotDimmer
                  key={fixture.id}
                  fixture={fixture}
                  isOn={isOn}
                  brightness={brightness}
                  isMobile={isMobile}
                  showInvitePulse={!hasTappedInScene && !isMorning && fixture.id === 'pendant'}
                  onToggle={onToggleFixture}
                  onSetBrightness={onSetBrightness}
                  onDimmingActiveChange={onDimmingActiveChange}
                />
              );
            })}

            {/* Desktop Editorial Scene Intro (above floating dock) */}
            {!isMobile && (
              <SceneIntroPrompt
                sceneId={scene.id}
                title={scene.title}
                subtitle={scene.subtitle}
                isMobile={false}
                hasInteracted={hasInteracted}
              />
            )}

            {/* Desktop Floating Control Dock (inside 16:9 stage) */}
            {!isMobile && (
              <ControlDock
                fixtures={fixtures}
                lightStates={lightStates}
                allOn={allOn}
                moonlight={moonlight}
                muted={muted}
                isMobile={false}
                hasDayMode={Boolean(scene.morningSrc)}
                isMorning={isMorning}
                timePhase={timePhase}
                onToggleFixture={onToggleFixture}
                onSetBrightness={onSetBrightness}
                onDimmingActiveChange={onDimmingActiveChange}
                onToggleMaster={onToggleMaster}
                onSetMoonlight={onSetMoonlight}
                onToggleMute={onToggleMute}
                onToggleTimeOfDay={onToggleTimeOfDay}
              />
            )}
          </>
        )}
      </div>

      {/* Mobile Editorial Scene Intro + Bottom-Anchored Full-Width Control Dock */}
      {ready && isMobile && (
        <>
          <SceneIntroPrompt
            sceneId={scene.id}
            title={scene.title}
            subtitle={scene.subtitle}
            isMobile={true}
            hasInteracted={hasInteracted}
          />
          <ControlDock
            fixtures={fixtures}
            lightStates={lightStates}
            allOn={allOn}
            moonlight={moonlight}
            muted={muted}
            isMobile={true}
            hasDayMode={Boolean(scene.morningSrc)}
            isMorning={isMorning}
            timePhase={timePhase}
            onToggleFixture={onToggleFixture}
            onSetBrightness={onSetBrightness}
            onDimmingActiveChange={onDimmingActiveChange}
            onToggleMaster={onToggleMaster}
            onSetMoonlight={onSetMoonlight}
            onToggleMute={onToggleMute}
            onToggleTimeOfDay={onToggleTimeOfDay}
          />
        </>
      )}
    </div>
  );
}
