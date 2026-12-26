import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { useAuthStore } from './store/useAuthStore';
import { useDataStore } from './store/useDataStore';
import { useTrackingStore } from './store/useTrackingStore';
import { isSupabaseConfigured } from './lib/supabase';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AuthLenis, LenisManager } from './components/layout/LenisProvider';
import { PageSkeleton } from './components/ui/Skeleton';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';

// Code-splitting agar initial load di HP jauh lebih ringan
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })));
const RecordPage = lazy(() => import('./pages/RecordPage').then((m) => ({ default: m.RecordPage })));
const ProgramsPage = lazy(() => import('./pages/ProgramsPage').then((m) => ({ default: m.ProgramsPage })));
const YouPage = lazy(() => import('./pages/YouPage').then((m) => ({ default: m.YouPage })));

export default function App() {
  const { user, initialized, initAuth } = useAuthStore();
  const loadUserData = useDataStore((s) => s.loadUserData);
  const syncNow = useDataStore((s) => s.syncNow);
  const trackingStatus = useTrackingStore((s) => s.status);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      await loadUserData(user.id);
      // Akun cloud: tarik data terbaru sekali setelah login/muat ulang
      if (!cancelled && !user.isLocalDemo && isSupabaseConfigured) {
        await syncNow(user.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.isLocalDemo, loadUserData, syncNow]);

  // Cegah kehilangan sesi GPS aktif jika pengguna tidak sengaja menutup/refresh tab
  useEffect(() => {
    if (trackingStatus !== 'recording' && trackingStatus !== 'paused') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [trackingStatus]);

  if (!initialized) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-canvas pt-10">
          <PageSkeleton />
        </div>
      </MotionConfig>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          <AuthLenis />
          <AuthPage />
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <LenisManager />
          <Routes>
            <Route
              path="/"
              element={
                <AppShell>
                  <HomePage />
                </AppShell>
              }
            />
            <Route
              path="/map"
              element={
                <AppShell>
                  <Suspense fallback={<PageSkeleton />}>
                    <MapPage />
                  </Suspense>
                </AppShell>
              }
            />
            <Route
              path="/record"
              element={
                <AppShell hideHeader hideBottomNav>
                  <Suspense fallback={<PageSkeleton />}>
                    <RecordPage />
                  </Suspense>
                </AppShell>
              }
            />
            <Route
              path="/programs"
              element={
                <AppShell>
                  <Suspense fallback={<PageSkeleton />}>
                    <ProgramsPage />
                  </Suspense>
                </AppShell>
              }
            />
            <Route
              path="/you"
              element={
                <AppShell>
                  <Suspense fallback={<PageSkeleton />}>
                    <YouPage />
                  </Suspense>
                </AppShell>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
