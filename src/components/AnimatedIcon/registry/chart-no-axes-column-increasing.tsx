"use client";

import type { Variants } from "framer-motion";
import { motion, useAnimation } from "framer-motion";
import type { HTMLAttributes } from "react";
import { forwardRef, useCallback, useImperativeHandle, useRef } from "react";



export interface ChartNoAxesColumnIncreasingIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

interface ChartNoAxesColumnIncreasingIconProps
  extends HTMLAttributes<HTMLSpanElement> {
  size?: number;
}

const LINE_VARIANTS: Variants = {
  visible: { pathLength: 1, opacity: 1, scaleY: 1 },
  hidden: { pathLength: 0, opacity: 0 },
};

const ChartNoAxesColumnIncreasingIcon = forwardRef<
  ChartNoAxesColumnIncreasingIconHandle,
  ChartNoAxesColumnIncreasingIconProps
>(({ onMouseEnter, onMouseLeave, className, size = 28, ...props }, ref) => {
  const controls = useAnimation();
  const isControlledRef = useRef(false);

  useImperativeHandle(ref, () => {
    isControlledRef.current = true;

    return {
      startAnimation: () => controls.start((i) => ({ scaleY: [1, 0.35, 1], transition: { delay: i * 0.1, duration: 0.55 } })),
      stopAnimation: () => controls.start("visible"),
    };
  });

  const handleMouseEnter = useCallback(
    async (e: React.MouseEvent<HTMLSpanElement>) => {
      if (isControlledRef.current) {
        onMouseEnter?.(e);
      } else {
        await controls.start((i) => ({ scaleY: [1, 0.35, 1], transition: { delay: i * 0.1, duration: 0.55 } }));
      }
    },
    [controls, onMouseEnter]
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLSpanElement>) => {
      if (isControlledRef.current) {
        onMouseLeave?.(e);
      } else {
        controls.start("visible");
      }
    },
    [controls, onMouseLeave]
  );

  return (
    <span
      className={className}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      {...props}
    >
      <svg
        fill="none"
        height={size}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        <motion.path
          animate={controls}
          custom={0}
          d="M6 20v-4"
          initial="visible"
          style={{ originY: 1 }}
          variants={LINE_VARIANTS}
        />
        <motion.path
          animate={controls}
          custom={1}
          d="M12 20v-10"
          initial="visible"
          style={{ originY: 1 }}
          variants={LINE_VARIANTS}
        />
        <motion.path
          animate={controls}
          custom={2}
          d="M18 20v-16"
          initial="visible"
          style={{ originY: 1 }}
          variants={LINE_VARIANTS}
        />
      </svg>
    </span>
  );
});

ChartNoAxesColumnIncreasingIcon.displayName = "ChartNoAxesColumnIncreasingIcon";

export { ChartNoAxesColumnIncreasingIcon };
