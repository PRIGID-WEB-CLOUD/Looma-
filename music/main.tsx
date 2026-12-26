import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MusicManagerApp } from './MusicManagerApp';
import '../src/index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class MusicAppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while loading Looma Music.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[LoomaMusic] Uncaught render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-white/10 p-6 space-y-4 text-center">
            <h1 className="font-display text-xl font-bold text-white">
              Looma Music ran into an issue
            </h1>
            <p className="text-sm text-slate-300">{this.state.message}</p>
            <div className="flex items-center justify-center pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[40px] px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold cursor-pointer transition-colors"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <MusicAppErrorBoundary>
      <MusicManagerApp />
    </MusicAppErrorBoundary>
  );
}
