import type { Transition } from 'framer-motion';

/**
 * Calibrated monochrome motion tokens for Eastud.
 * Crisp deceleration, compositor-only properties (transform & opacity), zero wait-lag.
 */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_SNAP = [0.16, 1, 0.3, 1] as const;

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 560,
  damping: 40,
  mass: 0.65,
};

export const SPRING_DRAWER: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 36,
  mass: 0.8,
};

export const SPRING_MODAL: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
  mass: 0.72,
};

export const SPRING_POP: Transition = {
  type: 'spring',
  stiffness: 620,
  damping: 26,
};

export const ROUTE_TRANSITION: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

export const cardEntrance = (delay = 0) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, delay, ease: EASE_OUT },
});

export const revealInView = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.16 as const },
  transition: { duration: 0.3, delay, ease: EASE_OUT },
});
