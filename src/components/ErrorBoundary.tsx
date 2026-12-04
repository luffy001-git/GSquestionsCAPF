import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering this view.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E6E2DA] rounded-2xl p-8 space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#23211E]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#5E5952] leading-relaxed">
              The study interface encountered an unexpected interruption. Your saved quiz drafts and
              completed attempts remain safely stored.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1D3E2A] cursor-pointer"
            >
              Reload Study Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
