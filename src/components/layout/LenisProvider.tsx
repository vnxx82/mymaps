import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';

/**
 * Hook internal: SATU instance Lenis untuk window scroll.
 * - Menghormati prefers-reduced-motion (termasuk saat preferensi diubah).
 * - Lerp saja agar wheel tetap responsif; scroll sentuh dibiarkan native.
 * - Area scroll internal memakai `data-lenis-prevent`.
 * - Cleanup loop rAF dan instance saat tidak aktif / unmount.
 */
function useWindowLenis(enabled: boolean) {
  const lenisRef = useRef<Lenis | null>(null);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return;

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
      if (disposed || motionQuery.matches) {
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
        lenisRef.current.raf(time);
        rafIdRef.current = requestAnimationFrame(raf);
      };
      rafIdRef.current = requestAnimationFrame(raf);
    };

    start();
    motionQuery.addEventListener('change', start);

    return () => {
      disposed = true;
      motionQuery.removeEventListener('change', start);
      stop();
    };
  }, [enabled]);

  return lenisRef;
}

/**
 * Mengelola SATU instance Lenis global untuk aplikasi yang memakai router.
 * - Otomatis nonaktif pada halaman peta layar penuh (/map, /record).
 * - Reset posisi scroll saat berpindah route (kecuali hash anchor).
 */
export function LenisManager() {
  const location = useLocation();
  const isFullscreenMap =
    location.pathname === '/map' || location.pathname === '/record';
  const lenisRef = useWindowLenis(!isFullscreenMap);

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
  }, [lenisRef, location.pathname, location.hash]);

  return null;
}

/**
 * Instance Lenis untuk halaman di luar router (halaman Masuk).
 * Hanya dirender saat belum login, sehingga tidak pernah ada dua instance aktif.
 */
export function AuthLenis() {
  useWindowLenis(true);
  return null;
}
