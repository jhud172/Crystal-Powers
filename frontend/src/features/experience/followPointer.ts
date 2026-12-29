const actions = ".liquid-primary, .studio-button, .admin-primary, .studio-header-contact, .home-try, .docks-primary, .docks-secondary, .product-signin-primary, .product-signin-secondary";

/** One passive pointer stream for both a card and its nested action. No idle loop. */
export function followPointer(root: HTMLElement) {
  const pointer = window.matchMedia("(hover: hover) and (pointer: fine) and (forced-colors: none)");
  let card: HTMLElement | null = null;
  let action: HTMLElement | null = null;
  let x = 0, y = 0, frame = 0, last = 0, lightX = 0, lightY = 0;
  const track = (target: Element | null) => {
    const next = target?.closest<HTMLElement>("[data-spotlight]") ?? null;
    if (card !== next) {
      card?.style.removeProperty("--spotlight-x");
      card?.style.removeProperty("--spotlight-y");
      card = next;
    }
    const button = target?.closest<HTMLElement>(actions);
    const enabled = button && !button.matches(':disabled, [aria-disabled="true"]') ? button : null;
    if (action !== enabled) {
      // Keep the final light position through the opacity fade.
      action?.removeAttribute("data-edge-lit");
      action = enabled;
      last = 0;
    }
  };
  const draw = (now: number) => {
    frame = 0;
    const bounds = card?.getBoundingClientRect();
    const rect = action?.getBoundingClientRect();
    if (card && bounds) {
      card.style.setProperty("--spotlight-x", `${x - bounds.left}px`);
      card.style.setProperty("--spotlight-y", `${y - bounds.top}px`);
    }
    if (!action || !rect) return;
    const tx = x - rect.left, ty = y - rect.top;
    const amount = last ? 1 - Math.exp((last - now) / 32) : 1;
    last = now;
    lightX += (tx - lightX) * amount;
    lightY += (ty - lightY) * amount;
    action.style.setProperty("--edge-x", `${lightX.toFixed(1)}px`);
    action.style.setProperty("--edge-y", `${lightY.toFixed(1)}px`);
    action.toggleAttribute("data-edge-lit", true);
    if (Math.max(Math.abs(tx - lightX), Math.abs(ty - lightY)) > .25) frame = requestAnimationFrame(draw);
  };
  const schedule = () => {
    if ((card || action) && !frame) frame = requestAnimationFrame(draw);
  };
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    track(null);
  };
  const move = (event: PointerEvent) => {
    if (!pointer.matches || event.pointerType !== "mouse") return;
    x = event.clientX;
    y = event.clientY;
    track(event.target instanceof Element ? event.target : null);
    schedule();
  };
  const scroll = () => {
    if (!action && !card) return;
    const target = document.elementFromPoint(x, y);
    track(root.contains(target) ? target : null);
    schedule();
  };
  root.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerleave", clear);
  root.addEventListener("pointercancel", clear);
  window.addEventListener("blur", clear);
  window.addEventListener("scroll", scroll, { passive: true, capture: true });
  pointer.addEventListener("change", clear);
  return () => {
    clear();
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerleave", clear);
    root.removeEventListener("pointercancel", clear);
    window.removeEventListener("blur", clear);
    window.removeEventListener("scroll", scroll, true);
    pointer.removeEventListener("change", clear);
  };
}
