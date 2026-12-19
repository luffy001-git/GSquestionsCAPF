import React from 'react';

interface State {
  hasError: boolean;
  isChunkError: boolean;
}

const CHUNK_LOAD_ERROR_PATTERN =
  /failed to fetch dynamically imported module|loading chunk|importing a module script failed/i;

function isDynamicImportError(error: Error | null | undefined): boolean {
  if (!error) return false;
  return CHUNK_LOAD_ERROR_PATTERN.test(error.message || '') || error.name === 'ChunkLoadError';
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, isChunkError: isDynamicImportError(error) };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error?.name || 'RenderError');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E6E2DA] rounded-2xl p-8 space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#23211E]">
              {this.state.isChunkError ? 'App updated — please reload' : 'Something went wrong'}
            </h1>
            <p className="text-sm text-[#5E5952] leading-relaxed">
              {this.state.isChunkError
                ? 'A newer version of the study workspace is available, or a module request was interrupted. Reloading will fetch the latest files while keeping your saved progress safe.'
                : 'The study interface encountered an unexpected interruption. Your saved quiz drafts and completed attempts remain safely stored.'}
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
