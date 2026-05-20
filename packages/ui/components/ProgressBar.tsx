import React from 'react';

/**
 * ProgressBar component - Progress indicator with animation
 * @example
 * <ProgressBar value={75} max={100} />
 * <ProgressBar value={50} variant="success" showLabel />
 * <ProgressBar value={30} variant="circle" size="lg" />
 */
export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current progress value */
  value: number;
  /** Maximum value (default 100) */
  max?: number;
  /** Visual style variant */
  variant?: 'linear' | 'circle';
  /** Color variant */
  color?: 'default' | 'success' | 'error' | 'warning' | 'brand';
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Whether to show the percentage label */
  showLabel?: boolean;
  /** Whether to animate on mount */
  animated?: boolean;
  /** Label text to display instead of percentage */
  label?: string;
  /** Whether to show the value text (e.g., "3/5 questions") */
  displayValue?: string;
}

/**
 * ProgressBar component for displaying progress
 * Supports linear and circular variants with multiple color options
 * Uses CSS custom properties from tokens.css
 */
export function ProgressBar({
  value,
  max = 100,
  variant = 'linear',
  color = 'brand',
  size = 'md',
  showLabel = false,
  animated = true,
  label,
  displayValue,
  className = '',
  ...props
}: ProgressBarProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);

  const colorStyles = {
    default: 'bg-[var(--text-secondary)]',
    success: 'bg-[var(--success)]',
    error: 'bg-[var(--error)]',
    warning: 'bg-[var(--warning)]',
    brand: 'bg-[var(--brand-gold)]',
  };

  const trackColor = 'bg-[var(--border-default)]';

  const sizeStyles = {
    linear: {
      sm: 'h-1',
      md: 'h-2',
      lg: 'h-3',
    },
    circle: {
      sm: 'w-8 h-8 text-xs',
      md: 'w-12 h-12 text-sm',
      lg: 'w-16 h-16 text-base',
    },
  };

  if (variant === 'circle') {
    const strokeWidth = {
      sm: 3,
      md: 4,
      lg: 5,
    };
    const radius = {
      sm: 12,
      md: 18,
      lg: 24,
    };
    const circumference = 2 * Math.PI * radius[size];
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    return (
      <div
        className={`
          relative inline-flex items-center justify-center
          ${sizeStyles.circle[size]}
          ${className}
        `.replace(/\s+/g, ' ').trim()}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label || `Progress: ${percentage}%`}
        {...props}
      >
        <svg className="w-full h-full -rotate-90" viewBox="0 0 48 48">
          {/* Background track */}
          <circle
            cx="24"
            cy="24"
            r={radius[size]}
            fill="none"
            stroke="var(--border-default)"
            strokeWidth={strokeWidth[size]}
          />
          {/* Progress */}
          <circle
            cx="24"
            cy="24"
            r={radius[size]}
            fill="none"
            stroke={color === 'brand' ? 'var(--brand-gold)' : color === 'success' ? 'var(--success)' : color === 'error' ? 'var(--error)' : color === 'warning' ? 'var(--warning)' : 'var(--text-secondary)'}
            strokeWidth={strokeWidth[size]}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className={animated ? 'transition-all duration-[var(--duration-slow)]' : ''}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          {showLabel ? (
            <span className="font-body font-semibold text-[var(--text-primary)]">
              {displayValue || `${Math.round(percentage)}%`}
            </span>
          ) : displayValue ? (
            <span className="font-body text-[var(--text-secondary)]">
              {displayValue}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full" {...props}>
      {(showLabel || label || displayValue) && (
        <div
          className={`
            flex justify-between items-center mb-[var(--space-1)]
            font-body
          `.replace(/\s+/g, ' ').trim()}
        >
          <span className="text-sm text-[var(--text-secondary)]">
            {label}
          </span>
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {displayValue || `${Math.round(percentage)}%`}
          </span>
        </div>
      )}
      <div
        className={`
          w-full
          ${trackColor}
          rounded-full
          overflow-hidden
          ${sizeStyles.linear[size]}
        `.replace(/\s+/g, ' ').trim()}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label || `Progress: ${percentage}%`}
      >
        <div
          className={`
            h-full
            ${colorStyles[color]}
            rounded-full
            ${animated ? 'transition-all duration-[var(--duration-slow)] ease-[var(--ease-smooth)]' : ''}
          `.replace(/\s+/g, ' ').trim()}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}