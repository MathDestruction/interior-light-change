import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DESKTOP_SCENE, MOBILE_SCENE } from './config/fixtures';
import { LightingStage } from './components/LightingStage';
import { playSwitchClick } from './utils/switchAudio';

function getIsPortraitViewport() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-aspect-ratio: 1/1)').matches;
}

function createInitialLightStates(fixtures) {
  return Object.fromEntries(
    fixtures.map((f) => [
      f.id,
      {
        isOn: false,
        brightness: f.defaultBrightness, // 50% default strength
      },
    ])
  );
}

export default function App() {
  const [isMobileViewport, setIsMobileViewport] = useState(getIsPortraitViewport);
  const scene = isMobileViewport ? MOBILE_SCENE : DESKTOP_SCENE;
  const fixtures = scene.fixtures;

  const [ready, setReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [lightStates, setLightStates] = useState(() => createInitialLightStates(fixtures));
  const [dimmingMap, setDimmingMap] = useState({});
  const [moonlight, setMoonlight] = useState(scene.moonlight.defaultBrightness);
  const [muted, setMuted] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [hasTappedInScene, setHasTappedInScene] = useState(false);

  // Night <-> Morning choreographed transition state (active on scenes with morningSrc)
  const [isMorning, setIsMorning] = useState(false);
  const [isSlowDimming, setIsSlowDimming] = useState(false);
  const [timePhase, setTimePhase] = useState('night'); // 'night' | 'dimming-to-day' | 'morning' | 'fading-to-night'
  const savedNightLightsRef = useRef(null);
  const transitionTimersRef = useRef([]);

  const clearTransitionTimers = useCallback(() => {
    for (const id of transitionTimersRef.current) {
      clearTimeout(id);
    }
    transitionTimersRef.current = [];
  }, []);

  // Listen for viewport aspect-ratio changes (portrait = 9:16 mobile, landscape = 16:9 desktop)
  useEffect(() => {
    const mq = window.matchMedia('(max-aspect-ratio: 1/1)');
    const onChange = (e) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Reset scene-specific defaults when switching between desktop and mobile scenes
  useEffect(() => {
    clearTransitionTimers();
    setMoonlight(scene.moonlight.defaultBrightness);
    setIsMorning(false);
    setIsSlowDimming(false);
    setTimePhase('night');
    savedNightLightsRef.current = null;
  }, [scene.id, scene.moonlight.defaultBrightness, clearTransitionTimers]);

  // Tier 1: Preload & decode essential night base + primary delta maps before revealing the stage
  useEffect(() => {
    let cancelled = false;
    let settleTimer = null;
    let loaded = 0;
    const urls = scene.preloadImages;
    const total = urls.length;
    const startTime = performance.now();
    const MIN_DISPLAY_MS = 450;

    setReady(false);
    setLoadProgress(0);

    const markOneLoaded = () => {
      if (cancelled) return;
      loaded += 1;
      setLoadProgress(loaded / total);
      if (loaded >= total) {
        const elapsed = performance.now() - startTime;
        const waitMs = Math.max(240, MIN_DISPLAY_MS - elapsed);
        settleTimer = setTimeout(() => {
          if (!cancelled) setReady(true);
        }, waitMs);
      }
    };

    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
      const done = () => {
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {}).finally(markOneLoaded);
        } else {
          markOneLoaded();
        }
      };
      if (img.complete && img.naturalWidth > 0) {
        done();
      } else {
        img.onload = done;
        img.onerror = markOneLoaded;
      }
    });

    return () => {
      cancelled = true;
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [scene]);

  // Tier 2: Immediately background-preload morning + bright delta passes once the night stage is live
  useEffect(() => {
    if (!ready || !scene.deferredImages?.length) return;
    let cancelled = false;

    const preloadDeferred = () => {
      if (cancelled) return;
      scene.deferredImages.forEach((src) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {});
        }
      });
    };

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(preloadDeferred, { timeout: 300 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }

    const timerId = setTimeout(preloadDeferred, 60);
    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [ready, scene]);

  useEffect(() => () => clearTransitionTimers(), [clearTransitionTimers]);

  const allOn = useMemo(
    () => fixtures.every((f) => lightStates[f.id]?.isOn),
    [fixtures, lightStates]
  );

  // If the user directly turns on/adjusts a lamp during Morning mode, smoothly exit Morning mode
  const exitMorningImmediately = useCallback(() => {
    clearTransitionTimers();
    setIsMorning(false);
    setIsSlowDimming(false);
    setTimePhase('night');
    savedNightLightsRef.current = null;
  }, [clearTransitionTimers]);

  const handleToggleFixture = useCallback(
    (id, options = {}) => {
      setHasInteracted(true);
      if (options.fromScene) {
        setHasTappedInScene(true);
      }
      if (isMorning || timePhase === 'dimming-to-day') {
        exitMorningImmediately();
      }
      const fixture = fixtures.find((f) => f.id === id);
      setLightStates((prev) => {
        const current = prev[id];
        const nextIsOn = !current.isOn;
        playSwitchClick({
          fixtureId: id,
          turningOn: nextIsOn,
          soundUrl: fixture?.soundUrl ?? null,
          muted,
        });
        return {
          ...prev,
          [id]: {
            ...current,
            isOn: nextIsOn,
          },
        };
      });
    },
    [fixtures, muted, isMorning, timePhase, exitMorningImmediately]
  );

  const handleSetBrightness = useCallback(
    (id, brightness, ensureOn = false, options = {}) => {
      setHasInteracted(true);
      if (options.fromScene) {
        setHasTappedInScene(true);
      }
      if (ensureOn && (isMorning || timePhase === 'dimming-to-day')) {
        exitMorningImmediately();
      }
      const clamped = Math.min(1, Math.max(0.05, brightness));
      setLightStates((prev) => {
        const current = prev[id];
        const nextIsOn = ensureOn ? true : current.isOn;
        return {
          ...prev,
          [id]: {
            isOn: nextIsOn,
            brightness: clamped,
          },
        };
      });
    },
    [isMorning, timePhase, exitMorningImmediately]
  );

  const handleDimmingActiveChange = useCallback((id, active) => {
    setDimmingMap((prev) => {
      if (Boolean(prev[id]) === active) return prev;
      return { ...prev, [id]: active };
    });
  }, []);

  /**
   * Global Master Toggle Rule:
   * - If ALL lights are OFF -> turn ALL ON
   * - If SOME lights are ON (mixed) -> turn ALL ON first
   * - If ALL lights are ON -> turn ALL OFF
   */
  const handleToggleMaster = useCallback(() => {
    setHasInteracted(true);
    if (isMorning || timePhase === 'dimming-to-day') {
      exitMorningImmediately();
    }
    setLightStates((prev) => {
      const currentlyAllOn = fixtures.every((f) => prev[f.id].isOn);
      const targetOn = !currentlyAllOn;
      playSwitchClick({ fixtureId: 'master', turningOn: targetOn, muted });
      const next = {};
      for (const f of fixtures) {
        next[f.id] = {
          ...prev[f.id],
          isOn: targetOn,
        };
      }
      return next;
    });
  }, [fixtures, muted, isMorning, timePhase, exitMorningImmediately]);

  const handleSetMoonlight = useCallback(
    (value) => {
      setHasInteracted(true);
      if (isMorning || timePhase === 'dimming-to-day') {
        exitMorningImmediately();
      }
      setMoonlight(Math.min(1, Math.max(0, value)));
    },
    [isMorning, timePhase, exitMorningImmediately]
  );

  const handleToggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  /**
   * Choreographed Night <-> Morning Switch:
   * - Night -> Morning: slowly dim out all active interior lights (~1.1s), then
   *   gently brighten the scene into soft directional morning sunlight (~1.6s).
   * - Morning -> Night: fade morning sunlight back into night (~1.3s), then
   *   warmly restore any lights that were on before switching to day.
   */
  const handleToggleTimeOfDay = useCallback(() => {
    if (!scene.morningSrc) return;
    setHasInteracted(true);
    clearTransitionTimers();

    const goingToMorning = !(isMorning || timePhase === 'dimming-to-day');

    if (goingToMorning) {
      const anyOn = fixtures.some((f) => lightStates[f.id]?.isOn);
      if (anyOn) {
        savedNightLightsRef.current = Object.fromEntries(
          fixtures.map((f) => [f.id, { ...lightStates[f.id] }])
        );
        setTimePhase('dimming-to-day');
        setIsSlowDimming(true);

        // Phase 1: slowly dim all active interior lights out
        setLightStates((prev) => {
          const next = {};
          for (const f of fixtures) {
            next[f.id] = { ...prev[f.id], isOn: false };
          }
          return next;
        });

        // Phase 2: gently overlap sunrise fade as the last embers dim out
        const t1 = setTimeout(() => {
          setIsMorning(true);
          setTimePhase('morning');
        }, 850);
        const t2 = setTimeout(() => {
          setIsSlowDimming(false);
        }, 3650);
        transitionTimersRef.current = [t1, t2];
      } else {
        savedNightLightsRef.current = null;
        setIsMorning(true);
        setTimePhase('morning');
      }
    } else {
      // Morning -> Night
      setTimePhase('fading-to-night');
      setIsMorning(false);

      const saved = savedNightLightsRef.current;
      const hadSavedOn = saved && fixtures.some((f) => saved[f.id]?.isOn);

      if (hadSavedOn) {
        const t1 = setTimeout(() => {
          setIsSlowDimming(true);
          setLightStates((prev) => {
            const next = {};
            for (const f of fixtures) {
              next[f.id] = saved[f.id] ? { ...saved[f.id] } : prev[f.id];
            }
            return next;
          });
        }, 1250);
        const t2 = setTimeout(() => {
          setIsSlowDimming(false);
          setTimePhase('night');
        }, 2500);
        transitionTimersRef.current = [t1, t2];
      } else {
        const t1 = setTimeout(() => {
          setTimePhase('night');
        }, 2200);
        transitionTimersRef.current = [t1];
      }
    }
  }, [scene.morningSrc, clearTransitionTimers, isMorning, timePhase, fixtures, lightStates]);

  // Keyboard shortcuts: 1-5 toggle fixtures, Space toggles Master Power, M toggles Mute, D toggles Day/Night
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key >= '1' && e.key <= '5') {
        const fixture = fixtures[Number(e.key) - 1];
        if (fixture) handleToggleFixture(fixture.id);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleToggleMaster();
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      } else if (e.key.toLowerCase() === 'd' && scene.morningSrc) {
        handleToggleTimeOfDay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    fixtures,
    scene.morningSrc,
    handleToggleFixture,
    handleToggleMaster,
    handleToggleMute,
    handleToggleTimeOfDay,
  ]);

  return (
    <LightingStage
      scene={scene}
      ready={ready}
      loadProgress={loadProgress}
      fixtures={fixtures}
      lightStates={lightStates}
      dimmingMap={dimmingMap}
      allOn={allOn}
      moonlight={moonlight}
      muted={muted}
      hasInteracted={hasInteracted}
      hasTappedInScene={hasTappedInScene}
      isMorning={isMorning}
      isSlowDimming={isSlowDimming}
      timePhase={timePhase}
      onToggleFixture={handleToggleFixture}
      onSetBrightness={handleSetBrightness}
      onDimmingActiveChange={handleDimmingActiveChange}
      onToggleMaster={handleToggleMaster}
      onSetMoonlight={handleSetMoonlight}
      onToggleMute={handleToggleMute}
      onToggleTimeOfDay={handleToggleTimeOfDay}
    />
  );
}
