import React from 'react';

/**
 * Button component with multiple variants supporting Thai typography
 * @example
 * <Button variant="primary">Get Started</Button>
 * <Button variant="secondary" size="lg">Learn More</Button>
 * <Button variant="outline" disabled>Cannot Click</Button>
 */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style variant */
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  /** Size of the button */
  size?: 'sm' | 'md' | 'lg';
  /** Whether the button is in a loading state */
  loading?: boolean;
  /** Full width button */
  fullWidth?: boolean;
  /** Icon element to display before text */
  iconLeft?: React.ReactNode;
  /** Icon element to display after text */
  iconRight?: React.ReactNode;
}

/**
 * Button component with multiple variants using design tokens
 * Consumes CSS custom properties from tokens.css for all styling
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  iconLeft,
  iconRight,
  children,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  const baseStyles = `
    inline-flex items-center justify-center gap-2
    font-body font-semibold
    rounded-[var(--radius-lg)]
    transition-all
    focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
    disabled:opacity-50 disabled:cursor-not-allowed
  `.replace(/\s+/g, ' ').trim();

  const variantStyles = {
    primary: `
      bg-[var(--brand-gold)] text-[var(--text-primary)]
      shadow-[var(--shadow-button)] hover:shadow-[var(--shadow-button-hover)]
      hover:translate-y-[-1px] active:translate-y-[1px] active:shadow-[var(--shadow-button-active)]
      focus-visible:ring-[var(--brand-gold)]
    `,
    secondary: `
      bg-[var(--brand-secondary)] text-[var(--text-inverse)]
      shadow-[var(--shadow-button)] hover:shadow-[var(--shadow-button-hover)]
      hover:translate-y-[-1px] active:translate-y-[1px] active:shadow-[var(--shadow-button-active)]
      focus-visible:ring-[var(--brand-secondary)]
    `,
    outline: `
      bg-transparent border-2 border-[var(--brand-gold)] text-[var(--brand-gold-dark)]
      hover:bg-[var(--brand-gold-light)] active:bg-[var(--brand-gold-light)]
      focus-visible:ring-[var(--brand-gold)]
    `,
    ghost: `
      bg-transparent text-[var(--text-secondary)]
      hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-tertiary)]
      focus-visible:ring-[var(--border-default)]
    `,
  };

  const sizeStyles = {
    sm: 'text-sm px-3 py-1.5 min-h-[2rem]',
    md: 'text-base px-4 py-2 min-h-[2.5rem]',
    lg: 'text-lg px-6 py-3 min-h-[3rem]',
  };

  return (
    <button
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      disabled={disabled || loading}
      aria-disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading && (
        <svg
          className="animate-spin h-4 w-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {!loading && iconLeft && <span aria-hidden="true">{iconLeft}</span>}
      {children}
      {!loading && iconRight && <span aria-hidden="true">{iconRight}</span>}
    </button>
  );
}