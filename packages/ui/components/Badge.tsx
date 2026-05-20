import React from 'react';

/**
 * Badge component - Small status indicator
 * @example
 * <Badge variant="success">Active</Badge>
 * <Badge variant="error" size="lg">Failed</Badge>
 * <Badge variant="warning" icon={<Icon />}>Pending</Badge>
 */
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Visual style variant */
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info' | 'hint' | 'math' | 'science' | 'coding' | 'physics' | 'data';
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Dot-only style (no text) */
  dot?: boolean;
  /** Optional icon displayed before the text */
  icon?: React.ReactNode;
  /** Pill style (fully rounded) */
  pill?: boolean;
}

/**
 * Badge component for status indicators and labels
 * Supports various semantic and subject colors from design tokens
 */
export function Badge({
  variant = 'default',
  size = 'md',
  dot = false,
  icon,
  pill = false,
  children,
  className = '',
  ...props
}: BadgeProps) {
  const baseStyles = `
    inline-flex items-center gap-1
    font-body font-medium
    transition-colors
  `.replace(/\s+/g, ' ').trim();

  const variantStyles = {
    default: 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]',
    success: 'bg-[var(--success-bg)] text-[var(--success-text)] border border-[var(--success-border)]',
    error: 'bg-[var(--error-bg)] text-[var(--error-text)] border border-[var(--error-border)]',
    warning: 'bg-[var(--warning-bg)] text-[var(--warning-text)] border border-[var(--warning-border)]',
    info: 'bg-[var(--info-bg)] text-[var(--info-text)] border border-[var(--info-border)]',
    hint: 'bg-[var(--hint-bg)] text-[var(--hint-text)] border border-[var(--hint-border)]',
    math: 'bg-[var(--math-100)] text-[var(--math-700)] border border-[var(--math-200)]',
    science: 'bg-[var(--science-100)] text-[var(--science-700)] border border-[var(--science-200)]',
    coding: 'bg-[var(--coding-100)] text-[var(--coding-700)] border border-[var(--coding-200)]',
    physics: 'bg-[var(--physics-100)] text-[var(--physics-700)] border border-[var(--physics-200)]',
    data: 'bg-[var(--data-100)] text-[var(--data-700)] border border-[var(--data-200)]',
  };

  const sizeStyles = {
    sm: 'text-xs px-1.5 py-0.5',
    md: 'text-sm px-2 py-1',
    lg: 'text-base px-3 py-1.5',
  };

  const dotColors = {
    default: 'bg-[var(--text-muted)]',
    success: 'bg-[var(--success)]',
    error: 'bg-[var(--error)]',
    warning: 'bg-[var(--warning)]',
    info: 'bg-[var(--info)]',
    hint: 'bg-[var(--hint)]',
    math: 'bg-[var(--math-500)]',
    science: 'bg-[var(--science-500)]',
    coding: 'bg-[var(--coding-500)]',
    physics: 'bg-[var(--physics-500)]',
    data: 'bg-[var(--data-500)]',
  };

  if (dot && !children) {
    return (
      <span
        className={`
          ${baseStyles}
          ${variantStyles[variant]}
          ${pill ? 'rounded-full px-2' : 'rounded-[var(--radius-md)] px-2'}
          ${className}
        `.replace(/\s+/g, ' ').trim()}
        {...props}
      >
        <span
          className={`
            inline-block w-2 h-2
            ${dotColors[variant]}
            ${pill ? 'rounded-full' : 'rounded'}
          `.replace(/\s+/g, ' ').trim()}
          aria-hidden="true"
        />
      </span>
    );
  }

  return (
    <span
      className={`
        ${baseStyles}
        ${variantStyles[variant]}
        ${sizeStyles[size]}
        ${pill ? 'rounded-full' : 'rounded-[var(--radius-md)]'}
        ${className}
      `.replace(/\s+/g, ' ').trim()}
      {...props}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      {dot && (
        <span
          className={`
            inline-block w-1.5 h-1.5
            ${dotColors[variant]}
            ${pill ? 'rounded-full' : 'rounded'}
          `.replace(/\s+/g, ' ').trim()}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}