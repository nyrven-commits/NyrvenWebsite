import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-light-background px-lg text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
          <div className="flex w-full max-w-[480px] flex-col gap-lg rounded-lg border border-light-border-strong bg-light-surface p-2xl shadow-xl dark:border-dark-border-strong dark:bg-dark-surface">
            <div className="flex items-center gap-md">
              <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#FF4D6D]/30 bg-[#FF4D6D]/10 text-[#FF4D6D]">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  error
                </span>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#FF4D6D]">
                  SYSTEM RECOVERY
                </p>
                <h1 className="font-display text-[20px] font-bold tracking-[-0.02em]">
                  Something went wrong.
                </h1>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
              {this.state.message}
            </p>
            <div className="flex flex-wrap items-center gap-md pt-xs">
              <button
                type="button"
                onClick={this.handleReset}
                className="nyrven-primary-btn inline-flex h-[40px] items-center justify-center rounded-md bg-light-primary px-lg text-[13px] font-semibold text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                Try Again
              </button>
              <Link
                to="/"
                onClick={this.handleReset}
                className="nyrven-btn inline-flex h-[40px] items-center justify-center rounded-md border border-light-border px-lg text-[13px] font-medium text-light-text-secondary hover:border-light-border-strong hover:text-light-on-surface dark:border-dark-border dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:text-dark-on-surface"
              >
                Back to Home
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
