import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MyMaps ErrorBoundary:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, message: '' });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="w-full max-w-md surface-card rounded-2xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-ink">Halaman Gagal Dimuat</h1>
              <p className="text-xs text-muted leading-relaxed">
                Kemungkinan koneksi sempat terputus atau fitur peta (WebGL) belum didukung perangkat ini.
                Data tersimpan lokalmu tetap aman.
              </p>
              {this.state.message && (
                <p className="text-[11px] font-mono text-muted bg-subtle rounded-lg px-3 py-2 mt-2 break-words">
                  {this.state.message}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleGoHome}
                className="btn-press py-2.5 rounded-xl border border-hairline text-xs font-semibold text-ink cursor-pointer"
              >
                Ke Beranda
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-press inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-accent text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Muat Ulang
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
