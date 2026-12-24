import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { assetUrl } from '../../config/siteConfig';

export default function ReelPreloader({ onComplete }) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState('logo'); // 'logo' | 'loading' | 'done'
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setProgress(100);
      setPhase('done');
      onComplete?.();
      return undefined;
    }

    // Step 1: Show logo & brand name first (~550ms)
    const startBarTimer = setTimeout(() => {
      setPhase('loading');
    }, 550);

    return () => clearTimeout(startBarTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (phase !== 'loading') return undefined;

    // Step 2: Smoothly fill the horizontal loading bar 0% -> 100% (~1150ms)
    const start = performance.now();
    const duration = 1150;
    let rafId;
    let exitTimer;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const pct = Math.round(eased * 100);
      setProgress(pct);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        // Trigger turntable entrance right as curtain begins lifting upward
        exitTimer = setTimeout(() => {
          setPhase('done');
          onComplete?.();
        }, 180);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(exitTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <AnimatePresence>
      {phase !== 'done' && (
        <motion.div
          className="rl-preloader"
          role="status"
          aria-live="polite"
          initial={{ y: '0%' }}
          exit={{
            y: '-100%',
            transition: { duration: 0.72, ease: [0.76, 0, 0.24, 1] },
          }}
        >
          <motion.div
            className="rl-preloader-glow"
            animate={{ scale: [0.88, 1.16, 1], opacity: [0.65, 1, 0.85] }}
            transition={{ duration: 1.4, ease: 'easeInOut' }}
            aria-hidden="true"
          />

          <div className="rl-preloader-core">
            {/* Logo & Name appear FIRST */}
            <motion.img
              src={assetUrl('image.png')}
              alt="AOTMS ERP"
              className="rl-preloader-logo"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
              initial={{ scale: 0.65, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 18 }}
            />

            <motion.span
              className="rl-preloader-sub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.14 }}
            >
              ROYAL DUM KITCHEN
            </motion.span>

            <motion.span
              className="rl-preloader-brand"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.22 }}
            >
              AOTMS ERP
            </motion.span>

            {/* Loading Bar appears RIGHT AFTER logo & name */}
            <motion.div
              className="rl-preloader-bar-wrap"
              initial={{ opacity: 0, scaleX: 0.7 }}
              animate={{
                opacity: phase === 'loading' ? 1 : 0,
                scaleX: phase === 'loading' ? 1 : 0.7,
              }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="rl-preloader-bar-track">
                <div
                  className="rl-preloader-bar-fill"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="rl-preloader-pct">{progress}%</span>
            </motion.div>
          </div>

          <div className="rl-preloader-caption">
            <span className="rl-preloader-dot" aria-hidden="true" />
            <span>
              {phase === 'loading' ? 'SETTING THE TABLE...' : 'SEALING THE HANDI...'}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
