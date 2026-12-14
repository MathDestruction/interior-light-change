import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ALL_PRELOAD_IMAGES,
  FIXTURES,
  MOONLIGHT_CONFIG,
} from './config/fixtures';
import { LightingStage } from './components/LightingStage';
import { playSwitchClick } from './utils/switchAudio';

function createInitialLightStates() {
  return Object.fromEntries(
    FIXTURES.map((f) => [
      f.id,
      {
        isOn: false,
        brightness: f.defaultBrightness, // 50% default strength
      },
    ])
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [lightStates, setLightStates] = useState(createInitialLightStates);
  const [dimmingMap, setDimmingMap] = useState({});
  const [moonlight, setMoonlight] = useState(MOONLIGHT_CONFIG.defaultBrightness);
  const [muted, setMuted] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Preload & decode 2K base_off + all 6 delta maps while driving the blurred LQIP progress ring
  useEffect(() => {
    let cancelled = false;
    let settleTimer = null;
    let loaded = 0;
    const total = ALL_PRELOAD_IMAGES.length;
    const startTime = performance.now();
    const MIN_DISPLAY_MS = 450;

    const markOneLoaded = () => {
      if (cancelled) return;
      loaded += 1;
      setLoadProgress(loaded / total);
      if (loaded >= total) {
        const elapsed = performance.now() - startTime;
        const waitMs = Math.max(260, MIN_DISPLAY_MS - elapsed);
        settleTimer = setTimeout(() => {
          if (!cancelled) setReady(true);
        }, waitMs);
      }
    };

    ALL_PRELOAD_IMAGES.forEach((src) => {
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
  }, []);

  const allOn = useMemo(
    () => FIXTURES.every((f) => lightStates[f.id].isOn),
    [lightStates]
  );

  const handleToggleFixture = useCallback(
    (id) => {
      setHasInteracted(true);
      const fixture = FIXTURES.find((f) => f.id === id);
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
    [muted]
  );

  const handleSetBrightness = useCallback(
    (id, brightness, ensureOn = false) => {
      setHasInteracted(true);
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
    []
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
    setLightStates((prev) => {
      const currentlyAllOn = FIXTURES.every((f) => prev[f.id].isOn);
      const targetOn = !currentlyAllOn;
      playSwitchClick({ fixtureId: 'master', turningOn: targetOn, muted });
      const next = {};
      for (const f of FIXTURES) {
        next[f.id] = {
          ...prev[f.id],
          isOn: targetOn,
        };
      }
      return next;
    });
  }, [muted]);

  const handleSetMoonlight = useCallback((value) => {
    setHasInteracted(true);
    setMoonlight(Math.min(1, Math.max(0, value)));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  // Keyboard shortcuts: 1-5 toggle fixtures, Space toggles Master Power, M toggles Mute
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key >= '1' && e.key <= '5') {
        const fixture = FIXTURES[Number(e.key) - 1];
        if (fixture) handleToggleFixture(fixture.id);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleToggleMaster();
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFixture, handleToggleMaster, handleToggleMute]);

  return (
    <LightingStage
      ready={ready}
      loadProgress={loadProgress}
      fixtures={FIXTURES}
      lightStates={lightStates}
      dimmingMap={dimmingMap}
      allOn={allOn}
      moonlight={moonlight}
      muted={muted}
      hasInteracted={hasInteracted}
      onToggleFixture={handleToggleFixture}
      onSetBrightness={handleSetBrightness}
      onDimmingActiveChange={handleDimmingActiveChange}
      onToggleMaster={handleToggleMaster}
      onSetMoonlight={handleSetMoonlight}
      onToggleMute={handleToggleMute}
    />
  );
}
