/**
 * useChatStream — SSE Client Hook for kidpen.space
 *
 * Consumes the /v1/chat/stream SSE endpoint with:
 * - Automatic reconnection using Last-Event-ID
 * - Per-frame typed handlers (text, widget, mastery, safety, done, error)
 * - Cleanup on unmount
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export type FrameType = 'text' | 'widget' | 'mastery' | 'safety' | 'done' | 'error' | 'connected';

export interface SSEFrame<T = unknown> {
  id: string;
  type: FrameType;
  data: T;
}

export interface TextFrameData {
  content: string;
  trace_id?: string;
}

export interface WidgetFrameData {
  type: string; // e.g., 'SetBuilder', 'MultipleChoice'
  props: Record<string, unknown>;
  schema_version: string;
}

export interface MasteryFrameData {
  mastery: {
    p_mastery: number;
    scaffolding_level: string;
    attempts: number;
  };
  trace_id: string;
}

export interface SafetyFrameData {
  flag: boolean;
  reason?: string;
  trace_id: string;
}

export interface DoneFrameData {
  trace_id: string;
  session_id: string;
}

export interface ErrorFrameData {
  code: string;
  message_th: string;
  detail?: string;
}

interface UseChatStreamOptions {
  /** Called for each text frame (streaming chunks) */
  onText?: (content: string, frame: SSEFrame<TextFrameData>) => void;
  /** Called for each widget frame */
  onWidget?: (widget: WidgetFrameData, frame: SSEFrame<WidgetFrameData>) => void;
  /** Called when mastery state is updated */
  onMastery?: (mastery: MasteryFrameData['mastery'], frame: SSEFrame<MasteryFrameData>) => void;
  /** Called when safety flag is raised */
  onSafety?: (safety: SafetyFrameData, frame: SSEFrame<SafetyFrameData>) => void;
  /** Called when stream completes successfully */
  onDone?: (data: DoneFrameData, frame: SSEFrame<DoneFrameData>) => void;
  /** Called on error */
  onError?: (error: ErrorFrameData, frame: SSEFrame<ErrorFrameData>) => void;
  /** Called on each frame regardless of type */
  onFrame?: <T>(frame: SSEFrame<T>) => void;
  /** Reconnect on errors (default: true) */
  autoReconnect?: boolean;
  /** Max reconnection attempts (default: 5) */
  maxReconnectAttempts?: number;
  /** Base delay for exponential backoff in ms (default: 1000) */
  reconnectBaseDelay?: number;
}

interface UseChatStreamReturn {
  /** Current accumulated text (convenience) */
  accumulatedText: string;
  /** Connection state */
  isConnected: boolean;
  /** Error state */
  error: ErrorFrameData | null;
  /** Start the stream */
  startStream: (params: {
    sessionId: string;
    message: string;
    kcId?: string;
    scaffoldingLevel?: string;
    traceId?: string;
  }) => void;
  /** Abort the current stream */
  abortStream: () => void;
  /** Reset state */
  reset: () => void;
}

/**
 * Hook to consume the chat SSE stream with typed handlers and reconnection.
 */
export function useChatStream(options: UseChatStreamOptions = {}): UseChatStreamReturn {
  const {
    onText,
    onWidget,
    onMastery,
    onSafety,
    onDone,
    onError,
    onFrame,
    autoReconnect = true,
    maxReconnectAttempts = 5,
    reconnectBaseDelay = 1000,
  } = options;

  const [accumulatedText, setAccumulatedText] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<ErrorFrameData | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const reconnectCountRef = useRef(0);
  const lastEventIdRef = useRef<string | null>(null);
  const pendingStreamParamsRef = useRef<{
    sessionId: string;
    message: string;
    kcId?: string;
    scaffoldingLevel?: string;
    traceId?: string;
  } | null>(null);

  const reset = useCallback(() => {
    setAccumulatedText('');
    setError(null);
    reconnectCountRef.current = 0;
    lastEventIdRef.current = null;
  }, []);

  const abortStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const startStream = useCallback(
    async (params: {
      sessionId: string;
      message: string;
      kcId?: string;
      scaffoldingLevel?: string;
      traceId?: string;
    }) => {
      abortStream();
      reset();
      pendingStreamParamsRef.current = params;

      const { sessionId, message, kcId, scaffoldingLevel = 'Guided', traceId } = params;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      reconnectCountRef.current = 0;

      const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
      const url = `${apiBase}/v1/chat/stream`;

      const body: Record<string, unknown> = {
        session_id: sessionId,
        message,
        kc_id: kcId,
        scaffolding_level: scaffoldingLevel,
        trace_id: traceId,
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // Add Last-Event-ID for reconnection support
      if (lastEventIdRef.current) {
        headers['Last-Event-ID'] = lastEventIdRef.current;
      }

      try {
        setIsConnected(true);

        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('No response body');
        }

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line.startsWith('id:')) {
              lastEventIdRef.current = line.slice(3).trim();
            }
          }

          const dataLines: string[] = [];
          let currentId = lastEventIdRef.current ?? '';
          let eventType = 'message';

          for (const line of lines) {
            if (line.startsWith('id:')) {
              currentId = line.slice(3).trim();
            } else if (line.startsWith('event:')) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5));
            }
          }

          for (const dataLine of dataLines) {
            if (!dataLine.trim()) continue;

            try {
              const data = JSON.parse(dataLine);
              const frame: SSEFrame = { id: currentId, type: eventType as FrameType, data };

              onFrame?.(frame);

              switch (eventType) {
                case 'connected':
                  setIsConnected(true);
                  reconnectCountRef.current = 0;
                  break;

                case 'text': {
                  const textData = data as TextFrameData;
                  setAccumulatedText((prev) => prev + textData.content);
                  onText?.(textData.content, frame as SSEFrame<TextFrameData>);
                  break;
                }

                case 'widget': {
                  const widgetData = data as WidgetFrameData;
                  onWidget?.(widgetData, frame as SSEFrame<WidgetFrameData>);
                  break;
                }

                case 'mastery': {
                  const masteryData = data as MasteryFrameData;
                  onMastery?.(masteryData.mastery, frame as SSEFrame<MasteryFrameData>);
                  break;
                }

                case 'safety': {
                  const safetyData = data as SafetyFrameData;
                  onSafety?.(safetyData, frame as SSEFrame<SafetyFrameData>);
                  break;
                }

                case 'done': {
                  const doneData = data as DoneFrameData;
                  onDone?.(doneData, frame as SSEFrame<DoneFrameData>);
                  setIsConnected(false);
                  break;
                }

                case 'error': {
                  const errorData = data as ErrorFrameData;
                  setError(errorData);
                  onError?.(errorData, frame as SSEFrame<ErrorFrameData>);
                  break;
                }
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          // Expected abort - do nothing
          return;
        }

        setIsConnected(false);

        // Attempt reconnection
        if (autoReconnect && reconnectCountRef.current < maxReconnectAttempts) {
          const delay = reconnectBaseDelay * Math.pow(2, reconnectCountRef.current);
          reconnectCountRef.current += 1;

          // Wait with backoff then retry
          await new Promise((resolve) => setTimeout(resolve, delay));

          // Retry with same params
          if (pendingStreamParamsRef.current && !abortControllerRef.current?.signal.aborted) {
            startStream(pendingStreamParamsRef.current);
          }
        }
      }
    },
    [abortStream, reset, autoReconnect, maxReconnectAttempts, reconnectBaseDelay, onText, onWidget, onMastery, onSafety, onDone, onError, onFrame]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortStream();
    };
  }, [abortStream]);

  return {
    accumulatedText,
    isConnected,
    error,
    startStream,
    abortStream,
    reset,
  };
}

export type { UseChatStreamOptions, UseChatStreamReturn };
export default useChatStream;