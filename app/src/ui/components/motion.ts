import { useAnimate, useReducedMotion, type Transition, type Variants } from 'motion/react';

/** Shared easing: a soft "ease-out-quint" that suits the warm, unhurried feel of theme B. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Page transitions: fade + 14px slide, 0.35s. */
export const PAGE_SLIDE_PX = 14;
export const pageTransition: Transition = { duration: 0.35, ease: EASE_OUT };
export const pageVariants: Variants = {
  initial: { opacity: 0, y: PAGE_SLIDE_PX },
  enter: { opacity: 1, y: 0, transition: pageTransition },
  exit: { opacity: 0, y: -PAGE_SLIDE_PX / 2, transition: { ...pageTransition, duration: 0.2 } },
};

/** Spring used by bottom sheets and other "physical" movement. */
export const sheetSpring: Transition = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 };

/** List entrance: children appear one after another, 70ms apart. */
export const STAGGER_S = 0.07;
export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: STAGGER_S, delayChildren: 0.05 } },
};
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT } },
};

/**
 * Horizontal shake for invalid input. Attach `scope` as the ref of the element to shake and call `shake()`.
 * With reduced motion it pulses opacity instead of moving.
 */
export function useShake<T extends Element = HTMLDivElement>() {
  const [scope, animate] = useAnimate<T>();
  const reduce = useReducedMotion();
  const shake = () => {
    if (!scope.current) return;
    if (reduce) void animate(scope.current, { opacity: [1, 0.55, 1] }, { duration: 0.3 });
    else void animate(scope.current, { x: [0, -9, 9, -7, 7, -4, 4, 0] }, { duration: 0.45, ease: 'easeOut' });
  };
  return [scope, shake] as const;
}
