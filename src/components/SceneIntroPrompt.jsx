import React, { useEffect, useState } from 'react';

/**
 * Editorial scene intro prompt positioned just above the bottom control dock:
 * 1. Title sweeps in with a warm luminous beam + expanding amber hairline.
 * 2. Subtext slowly resolves out of a soft blur (Variation 1 style).
 * 3. Holds cleanly for ~4 seconds, then gently dissolves out (or dismisses
 *    early if the user interacts with any light).
 */
export function SceneIntroPrompt({
  sceneId,
  title,
  subtitle,
  isMobile,
  hasInteracted,
}) {
  const [titleState, setTitleState] = useState('idle'); // 'idle' | 'in' | 'out'
  const [ruleState, setRuleState] = useState('idle');
  const [subState, setSubState] = useState('idle');
  const [done, setDone] = useState(false);

  // Trigger choreographed intro sequence when the scene becomes ready
  useEffect(() => {
    setTitleState('idle');
    setRuleState('idle');
    setSubState('idle');
    setDone(false);

    let raf2 = null;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setTitleState('in');
      });
    });

    const tRule = setTimeout(() => setRuleState('in'), 550);
    const tSub = setTimeout(() => setSubState('in'), 850);
    // Hold ~4 seconds after subtext settles (~2350ms -> 6350ms), then fade out smoothly
    const tOut = setTimeout(() => {
      setTitleState('out');
      setRuleState('out');
      setSubState('out');
    }, 6350);
    const tDone = setTimeout(() => setDone(true), 7450);

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      clearTimeout(tRule);
      clearTimeout(tSub);
      clearTimeout(tOut);
      clearTimeout(tDone);
    };
  }, [sceneId]);

  // If the user interacts early, gently fade out immediately
  useEffect(() => {
    if (!hasInteracted || done) return;
    setTitleState('out');
    setRuleState('out');
    setSubState('out');
    const t = setTimeout(() => setDone(true), 1050);
    return () => clearTimeout(t);
  }, [hasInteracted, done]);

  if (done) return null;

  return (
    <div
      aria-live="polite"
      className={
        isMobile
          ? 'fixed bottom-[calc(126px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-20 w-full max-w-[56.25dvh] px-5 flex flex-col items-center text-center pointer-events-none select-none'
          : 'absolute bottom-[82px] left-1/2 -translate-x-1/2 z-20 px-6 flex flex-col items-center text-center pointer-events-none select-none whitespace-nowrap'
      }
    >
      <div
        className={`intro-title-sweep text-[22px] sm:text-[24px] leading-tight mb-2 ${
          titleState === 'in' ? 'is-in' : titleState === 'out' ? 'is-out' : ''
        }`}
      >
        {title}
      </div>

      <div
        className={`intro-hairline mb-2 ${
          ruleState === 'in' ? 'is-in' : ruleState === 'out' ? 'is-out' : ''
        }`}
      />

      <div
        className={`intro-sub-blur text-[9.5px] sm:text-[10px] uppercase tracking-[0.21em] text-[#f5e0c2]/78 ${
          subState === 'in' ? 'is-in' : subState === 'out' ? 'is-out' : ''
        }`}
        style={{ textShadow: '0 1px 14px rgba(0, 0, 0, 0.92)' }}
      >
        {subtitle}
      </div>
    </div>
  );
}
