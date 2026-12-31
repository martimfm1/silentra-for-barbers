'use client';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

type SpotlightProps = {
  gradientFirst?: string;
  gradientSecond?: string;
  gradientThird?: string;
  translateY?: number;
  width?: number;
  height?: number;
  smallWidth?: number;
  duration?: number;
  xOffset?: number;
};

export const Spotlight = ({
  gradientFirst = 'radial-gradient(68.54% 68.72% at 55.02% 31.46%, hsla(210, 100%, 85%, .08) 0, hsla(210, 100%, 55%, .02) 50%, hsla(210, 100%, 45%, 0) 80%)',
  gradientSecond = 'radial-gradient(50% 50% at 50% 50%, hsla(210, 100%, 85%, .06) 0, hsla(210, 100%, 55%, .02) 80%, transparent 100%)',
  gradientThird = 'radial-gradient(50% 50% at 50% 50%, hsla(210, 100%, 85%, .04) 0, hsla(210, 100%, 45%, .02) 80%, transparent 100%)',
  translateY = -350,
  width = 560,
  height = 1380,
  smallWidth = 240,
  duration = 7,
  xOffset = 100,
}: SpotlightProps = {}) => {
  const reducedMotion = useReducedMotion();
  const [windowWidth, setWindowWidth] = useState(0);

  useEffect(() => {
    function handleResize() {
      setWindowWidth(window.innerWidth);
    }

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const responsiveWidth =
    windowWidth === 0
      ? width
      : windowWidth < 768
        ? width * 0.6
        : windowWidth < 1024
          ? width * 0.8
          : width;
  const responsiveHeight =
    windowWidth === 0
      ? height
      : windowWidth < 768
        ? height * 0.65
        : windowWidth < 1024
          ? height * 0.85
          : height;
  const responsiveSmallWidth =
    windowWidth === 0
      ? smallWidth
      : windowWidth < 768
        ? smallWidth * 0.6
        : windowWidth < 1024
          ? smallWidth * 0.8
          : smallWidth;
  const responsiveTranslateY =
    windowWidth === 0
      ? translateY
      : windowWidth < 768
        ? translateY * 0.65
        : translateY;
  const responsiveXOffset =
    windowWidth === 0
      ? xOffset
      : windowWidth < 768
        ? xOffset * 0.5
        : xOffset * 0.8;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{
        opacity: 1,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              duration: 0.3,
              ease: [0.16, 1, 0.3, 1],
            }
      }
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <motion.div
        animate={
          reducedMotion
            ? { x: 0 }
            : { x: [0, responsiveXOffset, 0] }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }
        }
        className="absolute top-0 left-0 w-screen h-screen z-40 pointer-events-none"
      >
        <div
          style={{
            transform: `translateY(${responsiveTranslateY}px) rotate(-45deg)`,
            background: gradientFirst,
            width: `${responsiveWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 left-0`}
        />

        <div
          style={{
            transform: 'rotate(-45deg) translate(5%, -50%)',
            background: gradientSecond,
            width: `${responsiveSmallWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 left-0 origin-top-left`}
        />

        <div
          style={{
            transform: 'rotate(-45deg) translate(-180%, -70%)',
            background: gradientThird,
            width: `${responsiveSmallWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 left-0 origin-top-left`}
        />
      </motion.div>

      <motion.div
        animate={
          reducedMotion
            ? { x: 0 }
            : { x: [0, -responsiveXOffset, 0] }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }
        }
        className="absolute top-0 right-0 w-screen h-screen z-40 pointer-events-none"
      >
        <div
          style={{
            transform: `translateY(${responsiveTranslateY}px) rotate(45deg)`,
            background: gradientFirst,
            width: `${responsiveWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 right-0`}
        />

        <div
          style={{
            transform: 'rotate(45deg) translate(-5%, -50%)',
            background: gradientSecond,
            width: `${responsiveSmallWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 right-0 origin-top-right`}
        />

        <div
          style={{
            transform: 'rotate(45deg) translate(180%, -70%)',
            background: gradientThird,
            width: `${responsiveSmallWidth}px`,
            height: `${responsiveHeight}px`,
          }}
          className={`absolute top-0 right-0 origin-top-right`}
        />
      </motion.div>
    </motion.div>
  );
};
