'use client';

/**
 * ================================================================
 * ERROR BOUNDARY — Graceful Error Handling
 * ================================================================
 *
 * Catches React component errors and displays a fallback UI.
 * Logs errors to Sentry for debugging.
 *
 * @see apps/web/components/error-fallback.tsx for the fallback UI
 */

import { Component, type ReactNode, type ErrorInfo } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error Boundary Component
 * Catches errors in child component tree and renders fallback UI
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log to console in development
    console.error('ErrorBoundary caught an error:', error, errorInfo);

    // Send to Sentry in production
    if (process.env.NODE_ENV === 'production') {
      // Use dynamic import to avoid bundling Sentry in client
      import('@sentry/nextjs').then((Sentry) => {
        Sentry.captureException(error, {
          extra: {
            componentStack: errorInfo.componentStack,
          },
        });
      });
    }
  }

  render() {
    if (this.state.hasError) {
      // Return custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Default error fallback UI
      return (
        <div className="min-h-screen flex items-center justify-center p-8 bg-bg-primary">
          <div className="max-w-md text-center space-y-6">
            <div className="text-6xl">😵</div>
            <h1 className="text-2xl font-display font-bold text-text-primary">
              เกิดข้อผิดพลาด
            </h1>
            <p className="text-text-secondary font-body">
              ขออภัย มีบางอย่างผิดพลาด กรุณาลองใหม่อีกครั้ง
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 rounded-lg bg-brand-gold text-text-inverse font-display font-semibold hover:bg-brand-gold-dark transition-colors"
            >
              รีเฟรชหน้า
            </button>
            <p className="text-xs text-text-muted font-mono">
              {this.state.error?.message}
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}