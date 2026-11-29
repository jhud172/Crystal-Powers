import { useCallback, useEffect, useRef, useState } from "react";
import type { ThemeId } from "../data/site";

export type AppearanceChange = {
  before: ThemeId;
  from: ThemeId;
  target: ThemeId;
  phase: "entering" | "covering" | "waiting" | "revealing";
  duration: number;
  reverting: boolean;
};

export const appearanceMotion = { cover: 420, reveal: 850 };

export function useAppearanceTransition(initial: () => ThemeId, reduced: boolean) {
  const [theme, setVisibleTheme] = useState(initial);
  const [savedTheme, saveTheme] = useState(theme);
  const [change, setChange] = useState<AppearanceChange | null>(null);
  const current = useRef<AppearanceChange | null>(null);

  const advance = useCallback((next: AppearanceChange | null) => {
    current.current = next;
    setChange(next);
  }, []);

  const setTheme = useCallback((target: ThemeId) => {
    if (target === theme || current.current) return;
    advance({
      before: theme, from: theme, target, phase: "entering",
      duration: 1500 + Math.floor(Math.random() * 1501), reverting: false
    });
  }, [theme, advance]);

  function cancel() {
    const active = current.current;
    if (!active || active.reverting) return;
    advance({
      ...active, from: theme, target: active.before, phase: "covering",
      duration: 900, reverting: true
    });
  }

  useEffect(() => {
    if (!change) return;
    if (change.phase === "entering") {
      let painted = 0;
      const frame = requestAnimationFrame(() => {
        painted = requestAnimationFrame(() => {
          if (current.current === change) advance({ ...change, phase: "covering" });
        });
      });
      return () => { cancelAnimationFrame(frame); cancelAnimationFrame(painted); };
    }
    const delay = change.phase === "waiting" ? change.duration : reduced ? 0
      : change.phase === "covering" ? appearanceMotion.cover : appearanceMotion.reveal;
    const timer = window.setTimeout(() => {
      if (current.current !== change) return;
      if (change.phase === "covering") {
        advance({ ...change, phase: "waiting" });
      } else if (change.phase === "waiting") {
        setVisibleTheme(change.target);
        advance({ ...change, phase: "revealing" });
      } else {
        saveTheme(change.target);
        advance(null);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [change, reduced, advance]);

  return { theme, savedTheme, change, setTheme, cancel };
}
