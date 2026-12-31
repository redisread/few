import { motion, useReducedMotion } from "motion/react";

export function WardrobeStage({ label = "正在打开 Few 衣橱…" }: { label?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <main className="wardrobe-stage" role="status" aria-live="polite" aria-label={label}>
      <div className="wardrobe-stage-orbit" aria-hidden="true">
        <motion.div
          className="wardrobe-stage-hanger"
          initial={{ rotate: -5, y: 0 }}
          animate={reducedMotion ? { rotate: 0, y: 0 } : { rotate: 5, y: -5 }}
          transition={{ duration: 1.8, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
        >
          <svg viewBox="0 0 80 62" fill="none">
            <title>衣橱启幕</title>
            <path
              d="M40 9c0-6 9-6 9 0 0 5-6 6-9 9L8 38c-4 3-2 11 4 11h56c6 0 8-8 4-11L40 18"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
        <motion.div
          className="wardrobe-stage-card wardrobe-stage-card-one"
          initial={{ opacity: 0, y: 16, rotate: -7 }}
          animate={{ opacity: 1, y: 0, rotate: -4 }}
          transition={{ delay: 0.12, duration: 0.65, type: "spring", stiffness: 180, damping: 16 }}
        >
          <svg viewBox="0 0 100 120" fill="none" aria-hidden="true">
            <path d="M28 28 40 17l10 8 12-8 10 11v68H28Z" stroke="currentColor" strokeWidth="2" />
            <path d="M40 17v28l10 7 10-7V17" stroke="currentColor" strokeWidth="2" />
          </svg>
        </motion.div>
        <motion.div
          className="wardrobe-stage-card wardrobe-stage-card-two"
          initial={{ opacity: 0, y: 22, rotate: 8 }}
          animate={{ opacity: 1, y: 0, rotate: 5 }}
          transition={{ delay: 0.24, duration: 0.65, type: "spring", stiffness: 180, damping: 16 }}
        >
          <svg viewBox="0 0 100 120" fill="none" aria-hidden="true">
            <path d="M28 12h45l9 98H56L49 50l-6 60H18Z" stroke="currentColor" strokeWidth="2" />
            <path d="M28 24h45M49 13v25" stroke="currentColor" strokeWidth="2" />
          </svg>
        </motion.div>
        <motion.div
          className="wardrobe-stage-card wardrobe-stage-card-three"
          initial={{ opacity: 0, y: 28, rotate: -2, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
          transition={{ delay: 0.36, duration: 0.7, type: "spring", stiffness: 170, damping: 17 }}
        >
          <svg viewBox="0 0 100 120" fill="none" aria-hidden="true">
            <path d="m30 28 20-12 20 12-5 80H35Z" stroke="currentColor" strokeWidth="2" />
            <path d="M50 16v30M30 28l20 18 20-18" stroke="currentColor" strokeWidth="2" />
          </svg>
        </motion.div>
      </div>
      <p className="wardrobe-stage-label">{label}</p>
      <div className="wardrobe-stage-progress" aria-hidden="true">
        <span />
      </div>
    </main>
  );
}
