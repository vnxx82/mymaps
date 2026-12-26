import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';

/**
 * Mengelola SATU instance Lenis global untuk smooth scrolling yang responsif.
 * - Otomatis nonaktif pada halaman peta layar penuh (/map, /record).
 * - Otomatis menghormati prefers-reduced-motion (termasuk saat preferensi diubah).
 * - Memakai lerp saja (tanpa durasi tetap) agar wheel tidak terasa lamban.
 * - Scroll sentuh dibiarkan native; area scroll internal memakai `data-lenis-prevent`.
 * - Reset posisi scroll saat berpindah route (kecuali hash anchor).
 */
export function LenisManager() {
  const location = useLocation();
  const lenisRef = useRef<Lenis | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const isFullscreenMap =
    location.pathname === '/map' || location.pathname === '/record';

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;

    const stop = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };

    const start = () => {
      if (disposed || isFullscreenMap || motionQuery.matches) {
        stop();
        return;
      }
      if (lenisRef.current) return;

      const lenis = new Lenis({
        lerp: 0.13,
        smoothWheel: true,
        syncTouch: false,
        touchMultiplier: 1,
        anchors: true,
        prevent: (node) =>
          Boolean(
            node.closest('[data-lenis-prevent]') ||
              node.closest('.maplibregl-map')
          ),
      });
      lenisRef.current = lenis;

      const raf = (time: number) => {
        if (!lenisRef.current) return;
        lenis.raf(time);
        rafIdRef.current = requestAnimationFrame(raf);
      };
      rafIdRef.current = requestAnimationFrame(raf);
    };

    start();
    const handleMotionChange = () => start();
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      disposed = true;
      motionQuery.removeEventListener('change', handleMotionChange);
      stop();
    };
  }, [isFullscreenMap]);

  // Reset scroll ke atas (atau anchor hash) saat pindah halaman
  useEffect(() => {
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(el, { offset: -64 });
        } else {
          el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        return;
      }
    }
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  return null;
}
