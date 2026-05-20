import React from 'react';

/**
 * Input component - Text input with label and error state
 * @example
 * <Input label="Email" placeholder="Enter your email" />
 * <Input label="Password" type="password" error="Invalid password" />
 */
export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Label text displayed above the input */
  label?: string;
  /** Helper text displayed below the input */
  helperText?: string;
  /** Error message - displays input in error state */
  error?: string;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Full width input */
  fullWidth?: boolean;
  /** Icon to display before the input */
  iconLeft?: React.ReactNode;
  /** Icon to display after the input */
  iconRight?: React.ReactNode;
}

/**
 * Input component with label, helper text, and error states
 * Uses CSS custom properties from tokens.css for all styling
 */
export function Input({
  label,
  helperText,
  error,
  size = 'md',
  fullWidth = true,
  iconLeft,
  iconRight,
  id,
  className = '',
  disabled,
  ...props
}: InputProps) {
  const inputId = id || `input-${Math.random().toString(36).substr(2, 9)}`;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const baseStyles = `
    w-full
    bg-[var(--bg-input)]
    font-body
    transition-all duration-[var(--duration-fast)]
    focus:outline-none focus:ring-2 focus:ring-offset-0
    disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[var(--bg-tertiary)]
  `.replace(/\s+/g, ' ').trim();

  const sizeStyles = {
    sm: 'text-sm px-3 py-1.5 min-h-[2rem] text-base',
    md: 'text-base px-4 py-2 min-h-[2.5rem]',
    lg: 'text-lg px-5 py-3 min-h-[3rem]',
  };

  const stateStyles = error
    ? 'border-2 border-[var(--error)] focus:ring-[var(--error)] focus:border-[var(--error)]'
    : 'border-2 border-[var(--border-default)] focus:ring-[var(--brand-gold-light)] focus:border-[var(--brand-gold)]';

  const iconPadding = {
    left: iconLeft ? (size === 'sm' ? 'pl-9' : size === 'lg' ? 'pl-12' : 'pl-10') : '',
    right: iconRight ? (size === 'sm' ? 'pr-9' : size === 'lg' ? 'pr-12' : 'pr-10') : '',
  };

  const labelStyles = `
    block text-sm font-medium mb-[var(--space-1)]
    text-[var(--text-primary)]
  `.replace(/\s+/g, ' ').trim();

  const helperErrorStyles = error
    ? 'text-sm text-[var(--error)]'
    : 'text-sm text-[var(--text-muted)]';

  return (
    <div className={fullWidth ? 'w-full' : 'inline-block'}>
      {label && (
        <label htmlFor={inputId} className={labelStyles}>
          {label}
        </label>
      )}
      <div className="relative">
        {iconLeft && (
          <span
            className={`
              absolute left-3 top-1/2 -translate-y-1/2
              text-[var(--text-muted)]
              pointer-events-none
            `.replace(/\s+/g, ' ').trim()}
            aria-hidden="true"
          >
            {iconLeft}
          </span>
        )}
        <input
          id={inputId}
          className={`
            ${baseStyles}
            ${sizeStyles[size]}
            ${stateStyles}
            ${iconPadding.left}
            ${iconPadding.right}
            rounded-[var(--radius-md)]
            ${className}
          `.replace(/\s+/g, ' ').trim()}
          disabled={disabled}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          {...props}
        />
        {iconRight && (
          <span
            className={`
              absolute right-3 top-1/2 -translate-y-1/2
              text-[var(--text-muted)]
              pointer-events-none
            `.replace(/\s+/g, ' ').trim()}
            aria-hidden="true"
          >
            {iconRight}
          </span>
        )}
      </div>
      {(error || helperText) && (
        <p
          id={error ? errorId : helperId}
          className={`mt-[var(--space-1)] ${helperErrorStyles}`}
          role={error ? 'alert' : undefined}
        >
          {error || helperText}
        </p>
      )}
    </div>
  );
}