import { appearanceOptions } from "../data/site";
import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { appearanceMotion, type AppearanceChange } from "./useAppearanceTransition";
import "../styles/base/appearance-transition.css";

export function AppearanceTransition({ change, reduced, onCancel }: {
  change: AppearanceChange;
  reduced: boolean;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const status = change.reverting ? "Reverting changes"
    : change.phase === "revealing" ? "Appearance applied" : "Applying appearance";
  const targetLabel = appearanceOptions.find(option => option.id === change.target)?.label;
  const veilTheme = change.phase === "entering" || change.phase === "covering" ? change.from : change.target;
  const durations = {
    "--appearance-wait": change.duration + "ms",
    "--appearance-cover": appearanceMotion.cover + "ms",
    "--appearance-reveal": appearanceMotion.reveal + "ms"
  } as CSSProperties;

  useLayoutEffect(() => {
    const modal = dialog.current;
    const previous = document.activeElement;
    modal?.showModal();
    return () => {
      modal?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog ref={dialog} className="appearance-transition" data-phase={change.phase} data-reduced={reduced}
      aria-labelledby="appearance-transition-heading" style={durations}
      onCancel={event => { event.preventDefault(); onCancel(); }}>
      <div className="appearance-veil appearance-palette" data-sample-theme={veilTheme} aria-hidden="true" />
      <div className="appearance-transition-panel appearance-palette" data-sample-theme={change.target}>
        <h2 id="appearance-transition-heading" role="status">{status}</h2>
        <p>{targetLabel}</p>
        <div className="appearance-swatch" aria-hidden="true"><span /><span /><span /></div>
        <div className="appearance-progress" aria-hidden="true"><span key={change.reverting ? "revert" : "apply"} /></div>
        <button type="button" autoFocus aria-disabled={change.reverting} onClick={onCancel}>
          {change.reverting ? "Reverting…" : "Cancel"}
        </button>
      </div>
    </dialog>, document.body
  );
}
