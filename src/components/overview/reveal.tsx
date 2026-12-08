"use client";
import { motion } from "framer-motion";
import type { ReactNode } from "react";

export function Stagger({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-50px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }}>
      {children}
    </motion.div>
  );
}

export function Item({ children, className = "", bg }: { children: ReactNode; className?: string; bg?: string }) {
  return (
    <motion.div className={className} style={bg ? { background: bg } : undefined}
      variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" } } }}>
      {children}
    </motion.div>
  );
}
