import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while loading this view.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) message = String(parsed.error);
    } catch {
      if (error.message && error.message.length < 240) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[70vh] flex-col items-center justify-center bg-[#080809] px-6 py-20 text-center text-[#f3ede2]">
          <div className="max-w-md border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-8">
            <AlertTriangle size={28} strokeWidth={1.6} className="mx-auto text-[#d8c39a]" />
            <h1 className="mt-4 font-display text-[28px] font-normal text-[#f3ede2]">
              Unable to Display This Page
            </h1>
            <p className="mt-3 text-[13.5px] leading-relaxed text-[#a69e90]">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  try {
                    if ('caches' in window) {
                      const keys = await caches.keys();
                      await Promise.all(keys.map((k) => caches.delete(k)));
                    }
                    if ('serviceWorker' in navigator) {
                      const regs = await navigator.serviceWorker.getRegistrations();
                      await Promise.all(regs.map((r) => r.unregister()));
                    }
                  } catch {
                    // Continue with reload even if cache cleanup fails
                  }
                  window.location.reload();
                }}
                className="btn-champagne inline-flex h-11 cursor-pointer items-center justify-center gap-2 px-6 text-[12px] font-semibold uppercase tracking-[0.12em]"
              >
                <RefreshCw size={14} strokeWidth={1.8} />
                <span>Reload Page</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.href = '/';
                }}
                className="btn-outline-luxury inline-flex h-11 cursor-pointer items-center justify-center px-6 text-[12px] font-semibold uppercase tracking-[0.12em]"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
