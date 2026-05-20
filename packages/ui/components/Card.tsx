import React from 'react';

/**
 * Card component - Container with shadow and radius variants
 * @example
 * <Card variant="elevated" padding="lg">Content</Card>
 * <Card variant="outlined" radius="xl">Bordered Card</Card>
 */
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Visual style variant */
  variant?: 'elevated' | 'flat' | 'outlined';
  /** Border radius size */
  radius?: 'sm' | 'md' | 'lg' | 'xl';
  /** Padding size */
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Interactive card (clickable) */
  interactive?: boolean;
  /** Header content */
  header?: React.ReactNode;
  /** Footer content */
  footer?: React.ReactNode;
}

/**
 * Card component using design tokens
 * Supports elevated, flat, and outlined variants with various radius options
 */
export function Card({
  variant = 'elevated',
  radius = 'lg',
  padding = 'md',
  interactive = false,
  header,
  footer,
  children,
  className = '',
  ...props
}: CardProps) {
  const baseStyles = `
    bg-[var(--bg-card)]
    font-body
    transition-all duration-[var(--duration-normal)]
  `.replace(/\s+/g, ' ').trim();

  const variantStyles = {
    elevated: 'shadow-[var(--shadow-md)]',
    flat: 'shadow-[var(--shadow-xs)]',
    outlined: 'border-2 border-[var(--border-default)]',
  };

  const radiusStyles = {
    sm: 'rounded-[var(--radius-sm)]',
    md: 'rounded-[var(--radius-md)]',
    lg: 'rounded-[var(--radius-lg)]',
    xl: 'rounded-[var(--radius-xl)]',
  };

  const paddingStyles = {
    none: '',
    sm: 'p-[var(--space-3)]',
    md: 'p-[var(--space-4)]',
    lg: 'p-[var(--space-6)]',
  };

  const interactiveStyles = interactive
    ? 'cursor-pointer hover:shadow-[var(--shadow-lg)] hover:translate-y-[-2px] active:translate-y-[0]'
    : '';

  return (
    <div
      className={`
        ${baseStyles}
        ${variantStyles[variant]}
        ${radiusStyles[radius]}
        ${interactiveStyles}
        ${className}
      `.replace(/\s+/g, ' ').trim()}
      {...props}
    >
      {header && (
        <div className="border-b border-[var(--border-light)] px-[var(--space-4)] py-[var(--space-3)]">
          {header}
        </div>
      )}
      <div className={paddingStyles[padding]}>{children}</div>
      {footer && (
        <div className="border-t border-[var(--border-light)] px-[var(--space-4)] py-[var(--space-3)]">
          {footer}
        </div>
      )}
    </div>
  );
}