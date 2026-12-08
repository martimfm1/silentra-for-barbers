export const SILENTRA_MOTION = {
  duration: {
    micro: 100,
    small: 100,
    enter: 300,
    exit: 200,
    sheetEnter: 300,
    sheetExit: 200,
    layout: 300,
    screen: 400,
    stagger: 40,
  },
  easing: {
    enter: 'out(4)',
    exit: 'in(3)',
    standard: 'out(3)',
  },
} as const;

export type SilentraMotionDuration = keyof typeof SILENTRA_MOTION.duration;
