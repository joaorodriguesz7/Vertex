"use client";

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";

export const VERTEX_EASE = [0.22, 1, 0.36, 1] as const;
export const VERTEX_SPRING = {
  type: "spring",
  stiffness: 460,
  damping: 36,
  mass: 0.72,
} as const;

interface EditorialRevealProps extends HTMLMotionProps<"div"> {
  delay?: number;
  y?: number;
}

export function EditorialReveal({
  children,
  delay = 0,
  y = 10,
  className,
  ...props
}: EditorialRevealProps) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children as React.ReactNode}</div>;
  }
  return (
    <motion.div
      initial={{ y }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3, delay, ease: VERTEX_EASE }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.04,
            delayChildren: 0.02,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      variants={{
        hidden: { y: 8 },
        visible: {
          y: 0,
          transition: { duration: 0.26, ease: VERTEX_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
