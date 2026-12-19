import { animate, stagger } from 'animejs';

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function animateEntrance(
  targets: Element | Element[] | NodeListOf<Element>,
  options?: { delay?: number; duration?: number }
) {
  if (prefersReducedMotion()) return;
  animate(targets, {
    opacity: [0, 1],
    translateY: [8, 0],
    duration: options?.duration ?? 280,
    delay: options?.delay ?? stagger(45),
    ease: 'outCubic',
  });
}

export function animateCount(
  target: { value: number },
  from: number,
  to: number,
  onUpdate: (value: number) => void,
  duration = 420
) {
  if (prefersReducedMotion()) {
    onUpdate(to);
    return;
  }
  target.value = from;
  animate(target, {
    value: [from, to],
    duration,
    ease: 'outCubic',
    onUpdate: (self) => {
      const current = self.targets[0] as { value?: number };
      onUpdate(Number(current.value ?? to));
    },
  });
}

export function animateDelta(target: Element) {
  if (prefersReducedMotion()) return;
  animate(target, {
    opacity: [0, 1, 0],
    translateY: [5, 0, -2],
    scale: [0.96, 1, 1],
    duration: 760,
    ease: 'outCubic',
  });
}
