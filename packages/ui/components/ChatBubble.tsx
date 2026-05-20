import React from 'react';

/**
 * ChatBubble component - Message bubble for chat interface
 * @example
 * <ChatBubble message="Hello!" sender="user" />
 * <ChatBubble message="Hi there!" sender="assistant" timestamp="2:30 PM" />
 */
export interface ChatBubbleProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Message content */
  message: string;
  /** Who sent the message */
  sender: 'user' | 'assistant' | 'system';
  /** Timestamp to display */
  timestamp?: string;
  /** Whether the message is being sent (typing animation) */
  sending?: boolean;
  /** Optional status indicator */
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'error';
  /** Avatar element for assistant messages */
  avatar?: React.ReactNode;
  /** Retry callback for failed messages */
  onRetry?: () => void;
}

/**
 * ChatBubble component for displaying chat messages
 * Supports user, assistant, and system message styles
 * Uses CSS custom properties from tokens.css
 */
export function ChatBubble({
  message,
  sender,
  timestamp,
  sending = false,
  status,
  avatar,
  onRetry,
  className = '',
  ...props
}: ChatBubbleProps) {
  const isUser = sender === 'user';
  const isSystem = sender === 'system';

  const containerStyles = `
    flex
    ${isUser ? 'justify-end' : 'justify-start'}
    ${isSystem ? 'justify-center' : ''}
    ${className}
  `.replace(/\s+/g, ' ').trim();

  const bubbleBaseStyles = `
    max-w-[80%] sm:max-w-[70%] lg:max-w-[60%]
    px-[var(--space-4)] py-[var(--space-3)]
    font-body text-base
    break-words
    transition-all duration-[var(--duration-fast)]
  `.replace(/\s+/g, ' ').trim();

  const bubbleVariantStyles = {
    user: `
      bg-[var(--brand-gold)] text-[var(--text-primary)]
      rounded-[var(--radius-xl)] rounded-br-[var(--radius-sm)]
    `,
    assistant: `
      bg-[var(--bg-elevated)] text-[var(--text-primary)]
      shadow-[var(--shadow-sm)]
      rounded-[var(--radius-xl)] rounded-bl-[var(--radius-sm)]
    `,
    system: `
      bg-transparent text-[var(--text-muted)] text-sm italic
      border border-[var(--border-light)]
      rounded-[var(--radius-md)]
    `,
  };

  const statusIcons = {
    sending: (
      <svg className="animate-pulse w-4 h-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="2" fill="currentColor" />
      </svg>
    ),
    sent: (
      <svg className="w-4 h-4 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    delivered: (
      <svg className="w-4 h-4 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    read: (
      <svg className="w-4 h-4 text-[var(--brand-gold)]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    error: (
      <svg className="w-4 h-4 text-[var(--error)]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
        <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  };

  if (isSystem) {
    return (
      <div className={containerStyles} {...props}>
        <div className={`${bubbleBaseStyles} ${bubbleVariantStyles.system}`}>
          {message}
        </div>
      </div>
    );
  }

  return (
    <div className={containerStyles} {...props}>
      {!isUser && avatar && (
        <div className="flex-shrink-0 mr-2">{avatar}</div>
      )}
      <div className="flex flex-col">
        <div
          className={`${bubbleBaseStyles} ${bubbleVariantStyles[sender]}`}
          role="article"
          aria-label={`${sender} message: ${message}`}
        >
          {sending ? (
            <span className="flex items-center gap-2">
              <span className="animate-bounce" style={{ animationDelay: '0ms' }}>.</span>
              <span className="animate-bounce" style={{ animationDelay: '150ms' }}>.</span>
              <span className="animate-bounce" style={{ animationDelay: '300ms' }}>.</span>
            </span>
          ) : (
            message
          )}
        </div>
        <div
          className={`
            flex items-center gap-1 mt-[var(--space-1)]
            ${isUser ? 'justify-end' : 'justify-start'}
            text-xs text-[var(--text-muted)]
          `.replace(/\s+/g, ' ').trim()}
        >
          {timestamp && <span>{timestamp}</span>}
          {status && statusIcons[status]}
          {status === 'error' && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-[var(--error)] hover:underline ml-1"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}