'use client';

import { motion, useReducedMotion } from 'motion/react';

export default function AgendaLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="relative pt-5 w-full sm:pt-7 min-w-0">
      <motion.div
        key="agenda"
        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: reduceMotion ? 0.01 : 0.3,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="min-w-0"
      >
        {children}
      </motion.div>
    </div>
  );
}
