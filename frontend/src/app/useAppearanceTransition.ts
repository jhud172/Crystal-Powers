import { useCallback, useEffect, useRef, useState } from "react";
import type { ThemeId } from "../data/site";

export type AppearanceChange = {
  preference: ThemeId | null;
  before: ThemeId;
  from: ThemeId;
  target: ThemeId;
  phase: "entering" | "covering" | "waiting" | "revealing";
  duration: number;
  reverting: boolean;
};

export const appearanceMotion = { cover: 180, reveal: 260 };

export function useAppearanceTransition(initial: () => ThemeId | null, systemTheme: ThemeId, reduced: boolean) {
  const [savedTheme, saveTheme] = useState(initial);
  const [change, setChange] = useState<AppearanceChange | null>(null);
  const current = useRef<AppearanceChange | null>(null);
  // Freeze the preview during the transition. A cancelled change resumes the
  // original preference, including any device change while the dialog was open.
  const theme = change ? (change.phase === "revealing" ? change.target : change.from) : savedTheme ?? systemTheme;

  const advance = useCallback((next: AppearanceChange | null) => {
    current.current = next;
    setChange(next);
  }, []);

  const setTheme = useCallback((preference: ThemeId | null) => {
    if (preference === savedTheme || current.current) return;
    const target = preference ?? systemTheme;
    if (reduced || target === theme) {
      saveTheme(preference);
      return;
    }
    advance({
      preference, before: theme, from: theme, target, phase: "entering",
      duration: 100, reverting: false
    });
  }, [theme, savedTheme, systemTheme, reduced, advance]);

  function cancel() {
    const active = current.current;
    if (!active || active.reverting) return;
    advance({
      ...active, from: theme, target: active.before, phase: "covering",
      duration: 80, reverting: true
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
    const delay = reduced ? 0 : change.phase === "waiting" ? change.duration
      : change.phase === "covering" ? appearanceMotion.cover : appearanceMotion.reveal;
    const timer = window.setTimeout(() => {
      if (current.current !== change) return;
      if (change.phase === "covering") {
        advance({ ...change, phase: "waiting" });
      } else if (change.phase === "waiting") {
        advance({ ...change, phase: "revealing" });
      } else {
        if (!change.reverting) saveTheme(change.preference);
        advance(null);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [change, reduced, advance]);

  return { theme, savedTheme, change, setTheme, cancel };
}
