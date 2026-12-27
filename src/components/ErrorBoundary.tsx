import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Eastud ErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F8] dark:bg-[#0A0A0B] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 text-center">
          <div className="mx-auto w-11 h-11 rounded-lg bg-red-50 dark:bg-red-950/40 text-[#EF4444] flex items-center justify-center mb-4">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#111113] dark:text-zinc-100">
            Something went wrong
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Eastud
          </button>
        </div>
      </div>
    );
  }
}
