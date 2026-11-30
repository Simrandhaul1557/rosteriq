"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@frontend/lib/utils";

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "down" | "left" | "right" | "none";
  distance?: number;
  scale?: number;
  blur?: number;
  duration?: number;
  amount?: number;
};

const ease = [0.22, 1, 0.36, 1] as const;

export function Reveal({
  children,
  className,
  delay = 0,
  direction = "up",
  distance = 20,
  scale = 1,
  blur = 0,
  duration = 0.65,
  amount = 0.18,
}: RevealProps) {
  const reduceMotion = useReducedMotion();
  const hidden = {
    opacity: 0,
    x: direction === "left" ? distance : direction === "right" ? -distance : 0,
    y: direction === "up" ? distance : direction === "down" ? -distance : 0,
    scale,
    filter: blur > 0 ? `blur(${blur}px)` : "blur(0px)",
  };

  return (
    <motion.div
      className={cn("reveal-safe", className)}
      data-reveal=""
      style={reduceMotion ? { opacity: 1, transform: "none", filter: "none" } : undefined}
      initial={reduceMotion ? false : hidden}
      whileInView={
        reduceMotion
          ? undefined
          : { opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" }
      }
      viewport={{ once: true, amount }}
      transition={{ duration, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

type StaggerProps = {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delay?: number;
  amount?: number;
};

export function Stagger({
  children,
  className,
  stagger = 0.08,
  delay = 0.04,
  amount = 0.16,
}: StaggerProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={cn("reveal-safe", className)}
      data-stagger=""
      style={reduceMotion ? { opacity: 1, transform: "none" } : undefined}
      initial={reduceMotion ? false : "hidden"}
      whileInView={reduceMotion ? undefined : "visible"}
      viewport={{ once: true, amount }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger, delayChildren: delay },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

type StaggerItemProps = {
  children: ReactNode;
  className?: string;
  direction?: "up" | "left" | "right" | "none";
  distance?: number;
};

export function StaggerItem({
  children,
  className,
  direction = "up",
  distance = 20,
}: StaggerItemProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={cn("reveal-safe", className)}
      data-stagger-item=""
      style={reduceMotion ? { opacity: 1, transform: "none" } : undefined}
      variants={{
        hidden: {
          opacity: 1,
          x: direction === "left" ? distance : direction === "right" ? -distance : 0,
          y: direction === "up" ? distance : 0,
          scale: 0.985,
        },
        visible: {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          transition: { duration: 0.6, ease },
        },
      }}
    >
      {children}
    </motion.div>
  );
}
