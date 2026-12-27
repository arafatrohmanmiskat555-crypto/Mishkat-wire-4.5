import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'thread';
  onReset?: () => void;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : 'Unexpected display error.';
    return { hasError: true, errorMessage: message };
  }

  public componentDidCatch(error: unknown): void {
    // Keep UI alive instead of falling through to a blank/black screen
    if (typeof console !== 'undefined' && console.error) {
      console.error(`[MISKAT WIRE ${this.props.scope || 'app'} boundary]`, error);
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isThread = this.props.scope === 'thread';
    return (
      <div
        className={`${
          isThread ? 'h-full w-full' : 'fixed inset-0 h-[100dvh] w-full'
        } flex items-center justify-center p-6 text-white`}
        style={{
          backgroundColor: '#07081e',
          backgroundImage:
            'radial-gradient(65% 45% at 20% 20%, rgba(168, 38, 245, 0.3), transparent 70%), radial-gradient(65% 45% at 85% 80%, rgba(0, 140, 255, 0.25), transparent 70%)',
        }}
      >
        <div className="w-full max-w-sm rounded-3xl border border-purple-400/45 bg-[#0c0e2a]/92 p-6 text-center shadow-[0_12px_40px_rgba(0,0,0,0.5)] space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-purple-500/20 border border-purple-400/50 flex items-center justify-center text-2xl">
            ⚠️
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-white">
              {this.props.fallbackTitle || (isThread ? 'চ্যাট স্ক্রিনে সাময়িক সমস্যা' : 'অ্যাপে সাময়িক সমস্যা হয়েছে')}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              চিন্তা করবেন না — আপনার সব মেসেজ, কন্টাক্ট ও অ্যাকাউন্ট সম্পূর্ণ নিরাপদ আছে। নিচের বাটনে চাপ দিয়ে আবার খুলুন।
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] text-rose-200/85 bg-rose-950/50 border border-rose-400/30 rounded-xl px-3 py-1.5 break-words">
                {this.state.errorMessage.slice(0, 140)}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full h-11 rounded-full bg-gradient-to-r from-[#a826f5] via-[#6d4aff] to-[#00b4ff] text-white text-sm font-bold cursor-pointer hover:brightness-110 transition"
            >
              {isThread ? 'ইনবক্সে ফিরুন (Back to Inbox)' : 'আবার চেষ্টা করুন (Retry)'}
            </button>
            {!isThread && (
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full h-10 rounded-full border border-cyan-400/45 bg-white/5 text-cyan-200 text-xs font-semibold cursor-pointer hover:bg-white/10 transition"
              >
                অ্যাপ রিলোড করুন (Reload App)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
