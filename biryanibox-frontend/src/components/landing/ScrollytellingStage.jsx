import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { EXPLODED_CALLOUTS, SCROLL_BEATS } from '../../data/landingData';
import { assetUrl } from '../../config/siteConfig';

const DESKTOP_FRAMES = 145;
const MOBILE_FRAMES = 73;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes smooth fade-in / fade-out opacity for each scroll beat
 * with gentle overlapping cross-dissolves and no abrupt pops.
 */
function getBeatState(progress, [start, end], isFirst, isLast) {
  const span = end - start;
  const fadeInEnd = start + span * 0.22;
  const fadeOutStart = end - span * 0.22;

  let opacity = 0;
  let translateY = 0;

  if (isFirst) {
    if (progress <= fadeOutStart) {
      opacity = 1;
      translateY = 0;
    } else if (progress < end) {
      const t = (progress - fadeOutStart) / (end - fadeOutStart);
      opacity = 1 - t;
      translateY = -18 * t;
    }
    return { opacity: clamp(opacity, 0, 1), translateY };
  }

  if (isLast) {
    if (progress >= start) {
      const t = clamp((progress - start) / (span * 0.35), 0, 1);
      opacity = t;
      translateY = 20 * (1 - t);
    }
    return { opacity: clamp(opacity, 0, 1), translateY };
  }

  if (progress >= start && progress <= end) {
    if (progress < fadeInEnd) {
      const t = (progress - start) / (fadeInEnd - start);
      opacity = t;
      translateY = 18 * (1 - t);
    } else if (progress > fadeOutStart) {
      const t = (progress - fadeOutStart) / (end - fadeOutStart);
      opacity = 1 - t;
      translateY = -16 * t;
    } else {
      opacity = 1;
      translateY = 0;
    }
  }

  return { opacity: clamp(opacity, 0, 1), translateY };
}

export default function ScrollytellingStage({ onOrderNow, onExploreMenu }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const framesRef = useRef([]);
  const targetFrameRef = useRef(0);
  const currentFrameRef = useRef(0);
  const lastDrawnRef = useRef(-1);
  const rafRef = useRef(null);

  const [progress, setProgress] = useState(0);
  const [loadedFraction, setLoadedFraction] = useState(0);
  const [firstFrameReady, setFirstFrameReady] = useState(false);

  const [deviceConfig, setDeviceConfig] = useState(() => {
    if (typeof window === 'undefined') {
      return { isMobile: false, lowPower: false };
    }
    const isMobile = window.innerWidth < 768;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const lowMem = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2;
    return { isMobile, lowPower: Boolean(reducedMotion || lowMem) };
  });

  useEffect(() => {
    const onResize = () => {
      const isMobile = window.innerWidth < 768;
      setDeviceConfig((prev) => (prev.isMobile === isMobile ? prev : { ...prev, isMobile }));
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const totalFrames = deviceConfig.isMobile ? MOBILE_FRAMES : DESKTOP_FRAMES;
  const basePath = deviceConfig.isMobile ? 'frames/mobile' : 'frames/desktop';

  const frameUrl = (index) =>
    assetUrl(`${basePath}/frame_${String(clamp(index, 0, totalFrames - 1)).padStart(3, '0')}.webp`);

  // Progressive prioritized preloader
  useEffect(() => {
    if (deviceConfig.lowPower) {
      setFirstFrameReady(true);
      setLoadedFraction(1);
      return;
    }

    let cancelled = false;
    const cache = new Array(totalFrames).fill(null);
    framesRef.current = cache;
    lastDrawnRef.current = -1;

    let loadedCount = 0;

    // Interleaved load order: frame 0 -> milestones -> coarse pass -> remaining frames
    const order = [0];
    const milestones = new Set([0]);
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < totalFrames; i += step) {
        if (!milestones.has(i)) {
          milestones.add(i);
          order.push(i);
        }
      }
      if (step === 1) break;
    }

    const loadSingle = (idx) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (!cancelled) {
            cache[idx] = img;
            loadedCount += 1;
            if (idx === 0) setFirstFrameReady(true);
            if (loadedCount % 8 === 0 || loadedCount === totalFrames) {
              setLoadedFraction(loadedCount / totalFrames);
            }
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = frameUrl(idx);
      });

    (async () => {
      await loadSingle(0);
      const batchSize = 6;
      for (let i = 1; i < order.length; i += batchSize) {
        if (cancelled) break;
        const slice = order.slice(i, i + batchSize);
        await Promise.all(slice.map(loadSingle));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [basePath, totalFrames, deviceConfig.lowPower]);

  // Draw current interpolated frame onto crisp Retina canvas
  useEffect(() => {
    if (deviceConfig.lowPower) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, deviceConfig.isMobile ? 1.5 : 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        lastDrawnRef.current = -1;
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    const drawBestFrame = (desiredIdx) => {
      const cache = framesRef.current;
      let img = cache[desiredIdx];

      if (!img) {
        for (let offset = 1; offset < totalFrames; offset++) {
          if (desiredIdx - offset >= 0 && cache[desiredIdx - offset]) {
            img = cache[desiredIdx - offset];
            break;
          }
          if (desiredIdx + offset < totalFrames && cache[desiredIdx + offset]) {
            img = cache[desiredIdx + offset];
            break;
          }
        }
      }

      if (!img) return false;

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.fillStyle = '#FBF7EF';
      ctx.fillRect(0, 0, cw, ch);

      const imgAspect = img.naturalWidth / img.naturalHeight;
      const viewW = canvas.clientWidth || window.innerWidth;
      const viewH = canvas.clientHeight || window.innerHeight;
      const isCompact = viewW < 1180;
      const isPortrait = viewW < viewH;

      let drawH = ch * (isCompact ? 0.56 : 0.72);
      let drawW = drawH * imgAspect;
      const maxW = cw * (isPortrait ? 1.08 : isCompact ? 0.94 : 0.76);
      if (drawW > maxW) {
        drawW = maxW;
        drawH = drawW / imgAspect;
      }

      const dx = (cw - drawW) * 0.5;
      const dy = (ch - drawH) * (isPortrait ? 0.25 : isCompact ? 0.2 : 0.22);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      return img === cache[desiredIdx];
    };

    const tick = () => {
      const target = targetFrameRef.current;
      const current = currentFrameRef.current;
      const diff = target - current;

      if (Math.abs(diff) > 0.04) {
        currentFrameRef.current = current + diff * 0.22;
      } else {
        currentFrameRef.current = target;
      }

      const rounded = clamp(Math.round(currentFrameRef.current), 0, totalFrames - 1);
      if (rounded !== lastDrawnRef.current) {
        const isExact = drawBestFrame(rounded);
        if (isExact) {
          lastDrawnRef.current = rounded;
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [totalFrames, deviceConfig.isMobile, deviceConfig.lowPower, firstFrameReady]);

  // Scroll progress tracking
  useEffect(() => {
    const updateScroll = () => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = el.offsetHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const raw = clamp(-rect.top / scrollable, 0, 1);
      setProgress(raw);
      targetFrameRef.current = raw * (totalFrames - 1);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, [totalFrames]);

  const calloutsOpacity = useMemo(() => {
    if (progress < 0.64 || progress > 0.86) return 0;
    if (progress < 0.69) return (progress - 0.64) / 0.05;
    if (progress > 0.81) return (0.86 - progress) / 0.05;
    return 1;
  }, [progress]);

  const activeBeatIndex = useMemo(() => {
    const idx = SCROLL_BEATS.findIndex(
      (beat, i) =>
        progress >= beat.range[0] &&
        (progress < beat.range[1] || (i === SCROLL_BEATS.length - 1 && progress <= 1))
    );
    return idx === -1 ? 0 : idx;
  }, [progress]);

  const jumpToBeat = (range) => {
    const el = stageRef.current;
    if (!el) return;
    const scrollable = el.offsetHeight - window.innerHeight;
    const targetProgress = (range[0] + range[1]) * 0.5;
    const top = el.offsetTop + scrollable * targetProgress;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <section id="top" ref={stageRef} className="bb-stage" aria-label="Biryani Box Interactive Reveal">
      <div className="bb-sticky-viewport">
        <img
          src={frameUrl(0)}
          alt="Biryani Box signature porcelain handi with saffron basmati, marinated meat, egg, gold leaf, and raita"
          fetchpriority="high"
          decoding="async"
          className={`bb-fallback-hero ${firstFrameReady && !deviceConfig.lowPower ? 'is-hidden' : ''}`}
        />

        {!deviceConfig.lowPower && (
          <canvas
            ref={canvasRef}
            className="bb-stage-canvas"
            aria-label="Scroll-linked 360 separation of Biryani Box signature handi"
          />
        )}

        {/* Discreet exploded-diagram layer callouts at 65-85% */}
        <div
          className="bb-callouts-layer"
          style={{ opacity: calloutsOpacity }}
          aria-hidden={calloutsOpacity < 0.1}
        >
          {EXPLODED_CALLOUTS.map((item) => (
            <div
              key={item.label}
              className={`bb-callout bb-callout--${item.side}`}
              style={{ top: item.top }}
            >
              <span className="bb-callout-line" />
              <div className="bb-callout-copy">
                <span className="bb-callout-title">{item.label}</span>
                <span className="bb-callout-detail">{item.detail}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Editorial Storytelling Beats */}
        <div className="bb-beats-overlay">
          {SCROLL_BEATS.map((beat, idx) => {
            const { opacity, translateY } = getBeatState(
              progress,
              beat.range,
              idx === 0,
              idx === SCROLL_BEATS.length - 1
            );
            const interactive = opacity > 0.25 && beat.showCtas;

            return (
              <div
                key={beat.id}
                className={`bb-beat bb-beat--${beat.align}`}
                style={{
                  opacity,
                  transform: `translate3d(0, ${translateY}px, 0)`,
                  pointerEvents: interactive ? 'auto' : 'none',
                }}
                aria-hidden={opacity < 0.08}
              >
                <span className="bb-eyebrow">{beat.eyebrow}</span>
                {beat.isHero ? (
                  <h1 className="bb-beat-headline bb-beat-headline--hero">{beat.headline}</h1>
                ) : (
                  <h2 className="bb-beat-headline">{beat.headline}</h2>
                )}
                <p className="bb-beat-sub">{beat.subcopy}</p>

                {beat.isHero && (
                  <div className="bb-scroll-cue" aria-hidden="true">
                    <span>Scroll to reveal</span>
                    <ArrowDown size={13} strokeWidth={1.6} />
                  </div>
                )}

                {beat.showCtas && (
                  <div className="bb-beat-ctas">
                    <button type="button" className="bb-btn-primary" onClick={onOrderNow}>
                      <span>Order Now</span>
                      <ArrowRight size={15} strokeWidth={1.75} />
                    </button>
                    <button type="button" className="bb-btn-secondary" onClick={onExploreMenu}>
                      Explore the Menu
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Subtle chapter rail on right edge */}
        <div className="bb-chapter-rail" aria-label="Story chapters">
          {SCROLL_BEATS.map((beat, idx) => (
            <button
              key={beat.id}
              type="button"
              className={`bb-chapter-tick ${idx === activeBeatIndex ? 'is-active' : ''}`}
              onClick={() => jumpToBeat(beat.range)}
              title={beat.headline}
              aria-label={`Jump to ${beat.headline}`}
            />
          ))}
        </div>

        {/* Subtle progressive preloader pill if sequence is still buffering */}
        {!deviceConfig.lowPower && loadedFraction < 0.99 && (
          <div className="bb-preload-pill" aria-hidden="true">
            <span className="bb-preload-bar" style={{ width: `${Math.round(loadedFraction * 100)}%` }} />
          </div>
        )}
      </div>
    </section>
  );
}
