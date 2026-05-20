import React, { useEffect, useRef } from 'react';

/**
 * Modal component - Dialog with header, content, and footer slots
 * @example
 * <Modal isOpen={true} onClose={handleClose} title="Confirm Action">
 *   <p>Are you sure you want to continue?</p>
 *   <template slot="footer">
 *     <Button variant="outline" onClick={handleClose}>Cancel</Button>
 *     <Button variant="primary" onClick={handleConfirm}>Confirm</Button>
 *   </template>
 * </Modal>
 */
export interface ModalProps {
  /** Whether the modal is open */
  isOpen: boolean;
  /** Callback when modal requests to close */
  onClose: () => void;
  /** Modal title displayed in header */
  title?: React.ReactNode;
  /** Modal content */
  children: React.ReactNode;
  /** Footer content (typically action buttons) */
  footer?: React.ReactNode;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  /** Whether clicking the overlay closes the modal */
  closeOnOverlayClick?: boolean;
  /** Whether pressing Escape closes the modal */
  closeOnEscape?: boolean;
  /** Hide the close button */
  hideCloseButton?: boolean;
  /** Additional className for the content container */
  contentClassName?: string;
}

/**
 * Modal component with header, content, and footer slots
 * Supports multiple sizes and keyboard/click to close
 * Uses CSS custom properties for all styling
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  closeOnOverlayClick = true,
  closeOnEscape = true,
  hideCloseButton = false,
  contentClassName = '',
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  // Handle escape key
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  // Handle focus trap and body scroll lock
  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement as HTMLElement;
      document.body.style.overflow = 'hidden';

      // Focus the modal content
      setTimeout(() => {
        modalRef.current?.focus();
      }, 0);
    } else {
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const sizeStyles = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    full: 'max-w-[95vw] max-h-[95vh]',
  };

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (closeOnOverlayClick && e.target === e.currentTarget) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={`
        fixed inset-0 z-[var(--z-modal)]
        flex items-center justify-center p-[var(--space-4)]
        bg-[var(--bg-overlay)]
        animate-in fade-in duration-[var(--duration-normal)]
      `.replace(/\s+/g, ' ').trim()}
      onClick={handleOverlayClick}
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
        tabIndex={-1}
        className={`
          w-full ${sizeStyles[size]}
          bg-[var(--bg-card)]
          rounded-[var(--radius-xl)]
          shadow-[var(--shadow-xl)]
          overflow-hidden
          animate-in zoom-in-95 duration-[var(--duration-normal)]
          focus:outline-none
          ${contentClassName}
        `.replace(/\s+/g, ' ').trim()}
      >
        {title && (
          <div
            className={`
              flex items-center justify-between
              px-[var(--space-5)] py-[var(--space-4)]
              border-b border-[var(--border-light)]
            `.replace(/\s+/g, ' ').trim()}
          >
            <h2
              id="modal-title"
              className={`
                text-lg font-semibold
                text-[var(--text-primary)]
                font-body
              `.replace(/\s+/g, ' ').trim()}
            >
              {title}
            </h2>
            {!hideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className={`
                  p-[var(--space-1)]
                  rounded-[var(--radius-md)]
                  text-[var(--text-muted)]
                  hover:text-[var(--text-primary)]
                  hover:bg-[var(--bg-tertiary)]
                  transition-colors
                  focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-gold)]
                `.replace(/\s+/g, ' ').trim()}
                aria-label="Close modal"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M15 5L5 15M5 5L15 15"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </div>
        )}
        <div className={`
          px-[var(--space-5)] py-[var(--space-4)]
          text-[var(--text-primary)]
          font-body
          overflow-y-auto
          max-h-[60vh]
        `.replace(/\s+/g, ' ').trim()}>
          {children}
        </div>
        {footer && (
          <div
            className={`
              flex items-center justify-end gap-[var(--space-3)]
              px-[var(--space-5)] py-[var(--space-4)]
              border-t border-[var(--border-light)]
              bg-[var(--bg-secondary)]
            `.replace(/\s+/g, ' ').trim()}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}