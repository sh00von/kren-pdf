import React from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("UI ErrorBoundary caught:", error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6 bg-[var(--bg-app)] text-[var(--text-primary)]">
          <div className="w-full max-w-md p-5 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-rose-400">
              <AlertTriangle className="w-4 h-4" />
              <span>Something went wrong</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] break-words">
              {this.state.message}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: "" })}
                className="btn-press flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)]"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Reload View</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
