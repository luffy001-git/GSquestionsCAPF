import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { computeActiveMilestoneIndex } from '../lib/scrollPhysics';

export const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;

interface ScrollProgressRibbonProps {
  gardenIsLight: boolean;
}

/**
 * Razor-thin 2px scroll progress ribbon nested flush along the bottom edge
 * of the sticky header (adds zero vertical height, preserving the mobile cap).
 */
export const ScrollProgressRibbon: React.FC<ScrollProgressRibbonProps> = ({
  gardenIsLight,
}) => {
  const { scrollYProgress } = useScroll();
  const smoothScaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-[-1px] h-[2px] overflow-hidden"
    >
      <motion.div
        style={{ scaleX: smoothScaleX, transformOrigin: '0% 50%' }}
        className={`h-full w-full will-change-transform ${
          gardenIsLight
            ? 'bg-gradient-to-r from-[#254D34]/55 via-[#254D34] to-[#264962]'
            : 'bg-gradient-to-r from-[#A8DFBA]/45 via-[#A8DFBA] to-[#8BC4E8]'
        }`}
      />
    </div>
  );
};

interface ScrollToTopCompassProps {
  gardenIsLight: boolean;
  hidden?: boolean;
}

/**
 * Minimal floating return-to-top button encircled by a live SVG scroll-progress ring.
 * Appears only after scrolling past 320px and hides during active quiz sessions.
 */
export const ScrollToTopCompass: React.FC<ScrollToTopCompassProps> = ({
  gardenIsLight,
  hidden = false,
}) => {
  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 30,
    restDelta: 0.001,
  });
  const [visible, setVisible] = useState(false);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const next = latest > 320;
    if (next !== visible) setVisible(next);
  });

  const handleClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {visible && !hidden && (
        <motion.button
          type="button"
          onClick={handleClick}
          aria-label="Scroll back to top"
          initial={{ opacity: 0, y: 16, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.9 }}
          transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
          whileHover={{ y: -2, scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          className={`fixed bottom-[74px] md:bottom-7 right-4 sm:right-6 z-20 h-11 w-11 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-md shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#254D34] ${
            gardenIsLight
              ? 'bg-[#FAF9F6]/88 text-[#23211E] border border-[#E6E2DA]'
              : 'bg-[#171219]/84 text-[#FAF3F4] border border-white/18'
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 44 44"
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          >
            <circle
              cx="22"
              cy="22"
              r="19.5"
              fill="none"
              strokeWidth="2"
              className={gardenIsLight ? 'stroke-[#E6E2DA]/80' : 'stroke-white/14'}
            />
            <motion.circle
              cx="22"
              cy="22"
              r="19.5"
              fill="none"
              strokeWidth="2.6"
              strokeLinecap="round"
              style={{ pathLength: smoothProgress }}
              className={gardenIsLight ? 'stroke-[#254D34]' : 'stroke-[#A8DFBA]'}
            />
          </svg>
          <ArrowUp className="relative w-4 h-4" aria-hidden="true" />
        </motion.button>
      )}
    </AnimatePresence>
  );
};

interface HeroParallaxFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Scroll-linked compositor depth wrapper for editorial hero cards.
 * Gently translates, scales, and recedes the hero as the user scrolls past it.
 */
export const HeroParallaxFrame: React.FC<HeroParallaxFrameProps> = ({
  children,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  const y = useTransform(smoothProgress, [0, 1], [0, 26]);
  const scale = useTransform(smoothProgress, [0, 1], [1, 0.972]);
  const opacity = useTransform(smoothProgress, [0, 1], [1, 0.8]);

  return (
    <div ref={ref} className={className}>
      <motion.div
        style={{ y, scale, opacity, transformOrigin: '50% 0%' }}
        className="will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
};

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
  yOffset?: number;
}

/**
 * Butter-smooth scroll entrance primitive (transform + opacity only).
 * Above-the-fold sections can pass `immediate` to guarantee zero-latency visibility.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delay = 0,
  immediate = false,
  yOffset = 14,
}) => {
  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0.96, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay, ease: EDITORIAL_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset, scale: 0.99 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.05, margin: '0px 0px -16px 0px' }}
      transition={{ duration: 0.42, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export interface DayMilestoneItem {
  day: number;
  label: string;
}

interface DayMilestoneRailProps {
  milestones: ReadonlyArray<DayMilestoneItem>;
  gardenIsLight: boolean;
  onJumpToDay: (day: number) => void;
}

/**
 * Wide-screen (xl+) precision scrubber rail floating softly on the right edge
 * of the 50-Day Calendar. Highlights scroll position and jumps smoothly to any week.
 */
export const DayMilestoneRail: React.FC<DayMilestoneRailProps> = ({
  milestones,
  gardenIsLight,
  onJumpToDay,
}) => {
  const { scrollYProgress } = useScroll();
  const [activeIdx, setActiveIdx] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setActiveIdx(computeActiveMilestoneIndex(latest, milestones.length));
    setIsVisible(latest > 0.04 && latest < 0.99);
  });

  if (milestones.length < 2) return null;

  return (
    <nav
      aria-label="Jump to calendar milestone"
      className={`hidden xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-20 flex-col items-end gap-2.5 transition-opacity duration-300 ${
        isVisible ? 'opacity-100' : 'opacity-45 hover:opacity-100'
      }`}
    >
      {milestones.map((m, idx) => {
        const isActive = idx === activeIdx;
        return (
          <button
            key={m.day}
            type="button"
            onClick={() => onJumpToDay(m.day)}
            aria-label={`Scroll to ${m.label}`}
            aria-current={isActive ? 'true' : undefined}
            className="group flex items-center gap-2 py-1 pl-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#254D34] rounded"
          >
            <span
              className={`font-mono text-[10px] tracking-tight px-1.5 py-0.5 rounded-md backdrop-blur-sm transition-all duration-200 ${
                isActive
                  ? gardenIsLight
                    ? 'opacity-100 translate-x-0 bg-[#FAF9F6]/85 text-[#254D34] font-semibold border border-[#E6E2DA]/80'
                    : 'opacity-100 translate-x-0 bg-[#171219]/82 text-[#A8DFBA] font-semibold border border-white/14'
                  : gardenIsLight
                    ? 'opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 bg-[#FAF9F6]/85 text-[#5E5952] border border-[#E6E2DA]/70'
                    : 'opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 bg-[#171219]/82 text-[#D8CCD0] border border-white/12'
              }`}
            >
              {m.label}
            </span>
            <span
              aria-hidden="true"
              className={`block h-[2px] rounded-full transition-all duration-300 ${
                isActive
                  ? gardenIsLight
                    ? 'w-7 bg-[#254D34]'
                    : 'w-7 bg-[#A8DFBA]'
                  : gardenIsLight
                    ? 'w-3.5 bg-[#23211E]/28 group-hover:w-5 group-hover:bg-[#254D34]/65'
                    : 'w-3.5 bg-white/30 group-hover:w-5 group-hover:bg-[#A8DFBA]/75'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
};

interface ScrollCardStaggerItemProps {
  children: React.ReactNode;
  delay: number;
  immediate: boolean;
  className?: string;
}

/**
 * Diagonal cascade card wrapper tuned for fast 60/120fps scrolling on grids.
 * Keeps top rows visible immediately with zero-latency availability.
 */
export const ScrollCardStaggerItem: React.FC<ScrollCardStaggerItemProps> = ({
  children,
  delay,
  immediate,
  className = '',
}) => {
  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 1, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: Math.min(0.12, delay), ease: EDITORIAL_EASE }}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.985 }}
        className={`h-full will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.975 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.04, margin: '0px 0px 24px 0px' }}
      transition={{ duration: 0.38, delay, ease: EDITORIAL_EASE }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      className={`h-full will-change-transform ${className}`}
    >
      {children}
    </motion.div>
  );
};
