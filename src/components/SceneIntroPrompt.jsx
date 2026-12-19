import React, { useEffect, useState } from 'react';

/**
 * Editorial scene intro prompt positioned just above the bottom control dock:
 * 1. Title sweeps in with a warm luminous beam + expanding amber hairline.
 * 2. Subtext slowly resolves out of a soft blur.
 * 3. Gently blurs and fades away once the user interacts, handing off to the
 *    top-right corner watermark title so dock tooltips always have clear space.
 */
export function SceneIntroPrompt({
  sceneId,
  title,
  subtitle,
  isMobile,
  hasInteracted = false,
}) {
  const [titleState, setTitleState] = useState('idle'); // 'idle' | 'in' | 'out'
  const [ruleState, setRuleState] = useState('idle');
  const [subState, setSubState] = useState('idle');

  // Trigger choreographed entrance sequence when the scene becomes ready
  useEffect(() => {
    if (hasInteracted) {
      setTitleState('out');
      setRuleState('out');
      setSubState('out');
      return;
    }

    setTitleState('idle');
    setRuleState('idle');
    setSubState('idle');

    let raf2 = null;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setTitleState('in');
      });
    });

    const tRule = setTimeout(() => setRuleState('in'), 550);
    const tSub = setTimeout(() => setSubState('in'), 850);

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      clearTimeout(tRule);
      clearTimeout(tSub);
    };
  }, [sceneId, hasInteracted]);

  const titleClass =
    titleState === 'in' ? 'is-in' : titleState === 'out' ? 'is-out' : '';
  const ruleClass =
    ruleState === 'in' ? 'is-in' : ruleState === 'out' ? 'is-out' : '';
  const subClass =
    subState === 'in' ? 'is-in' : subState === 'out' ? 'is-out' : '';

  return (
    <div
      aria-live="polite"
      aria-hidden={hasInteracted ? 'true' : undefined}
      className={
        isMobile
          ? 'fixed bottom-[calc(118px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-20 w-full max-w-[56.25dvh] px-5 flex flex-col items-center text-center pointer-events-none select-none'
          : 'absolute bottom-[82px] left-1/2 -translate-x-1/2 z-20 px-6 flex flex-col items-center text-center pointer-events-none select-none whitespace-nowrap'
      }
    >
      <div
        className={`intro-title-sweep leading-tight ${
          isMobile ? 'text-[17px] mb-1' : 'text-[22px] sm:text-[24px] mb-2'
        } ${titleClass}`}
      >
        {title}
      </div>

      <div
        className={`intro-hairline ${
          isMobile ? 'mb-1 scale-x-75' : 'mb-2'
        } ${ruleClass}`}
      />

      <div
        className={`intro-sub-blur uppercase text-[#f5e0c2]/78 ${
          isMobile
            ? 'text-[8px] tracking-[0.17em]'
            : 'text-[9.5px] sm:text-[10px] tracking-[0.21em]'
        } ${subClass}`}
        style={{ textShadow: '0 1px 14px rgba(0, 0, 0, 0.92)' }}
      >
        {subtitle}
      </div>
    </div>
  );
}
