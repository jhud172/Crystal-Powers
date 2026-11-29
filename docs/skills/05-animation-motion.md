# 05 - Animation And Motion

## Purpose

Use for scroll reveal, cursor aura, tilt, route transitions, CSS transitions, GSAP, Motion, or animation planning.

## Responsibilities

- CSS: simple hover, focus, and lightweight transitions.
- Active motion policy and cancellable public cues: `hooks/useMotionPolicy.ts`, `features/experience/ExperienceContext.tsx` and `MotionScope.tsx`. Unused legacy reveal/cursor/tilt helpers were removed after import tracing; do not recreate duplicate global listeners.
- GSAP: coordinated timelines and ScrollTrigger only if explicitly installed/authorised.
- Motion: mount, unmount, layout, and route transitions only if explicitly installed/authorised.
- React Three Fiber: 3D scene animation.

## Rules

- No animation without purpose.
- Keep pill buttons stationary on hover. Use surface, outline, or contained icon feedback so the hit target stays under the pointer.
- No long page-entry delay, scroll-jacking, inaccessible pinned sections, permanent large-area blur, or continuous animation on every page.
- Reduced-motion fallback is required.
- Simplify mobile timelines.
- Disable pointer effects on coarse-pointer devices.
- Do not update React state on every pointer move.
- Avoid duplicate listeners and duplicate ScrollTrigger registration.
- Clean up timelines, observers, listeners, timers, and route transitions.
- Critical content must remain visible without animation.

## Document

For each animation, document trigger, duration, easing, cleanup, mobile behaviour, reduced-motion behaviour, and failure fallback.

## Section sliders

Use `SectionSlider` for adjacent content panels with a shared tab row. A single horizontal rail passes intervening panels in either direction. Offscreen panels stay inert, the viewport follows the selected panel’s height, and reduced motion switches immediately. Pages can control the selected ID through their URL when sections need direct links.

## Validation

Verify no duplicate global listeners, no hidden critical content, no reduced-motion regression, and no new main-bundle growth without justification.
