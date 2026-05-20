/**
 * Generative UI Widget Registry
 *
 * Typed dispatcher for MCP `ui://` resources sent as widget frames.
 * Routes to the correct widget component based on `type` + `schema_version`.
 * Has graceful fallback for unknown widget types.
 */

import React from 'react';

// ============================================================
// Widget Types
// ============================================================

export interface SetBuilderProps {
  /** Available number options to select from */
  options: number[];
  /** Whether the widget is locked (submitted) */
  locked?: boolean;
  /** Callback when user submits their selection */
  onComplete?: (selected: number[]) => void;
}

export interface MultipleChoiceVisualProps {
  /** Question text */
  question: string;
  /** Available choices */
  choices: string[];
  /** Whether to show explanation */
  showExplanation?: boolean;
  /** Correct choice index (hidden from student) */
  correctIndex?: number;
  /** Callback when user selects */
  onSelect?: (selectedIndex: number) => void;
}

export interface NumberLineProps {
  /** Min value on the line */
  min: number;
  /** Max value on the line */
  max: number;
  /** Step between marks */
  step?: number;
  /** Pre-marked points (for inequalities, etc.) */
  markedPoints?: Array<{ value: number; label?: string }>;
  /** Callback when user places a point */
  onPointPlace?: (value: number) => void;
  /** Locked state */
  locked?: boolean;
}

export interface VennDiagramProps {
  /** Number of circles (2 or 3) */
  circleCount?: 2 | 3;
  /** Labels for each circle */
  labels?: string[];
  /** Elements to place in the diagram */
  elements: Array<{
    id: string;
    label: string;
    /** For 2-circle: 'left' | 'right' | 'both' | 'neither' */
    /** For 3-circle: 'a' | 'b' | 'c' | 'ab' | 'ac' | 'bc' | 'abc' | 'none' */
    region: string;
  }>;
  /** Whether the diagram is interactive */
  interactive?: boolean;
  /** Callback when element is placed */
  onElementPlace?: (elementId: string, region: string) => void;
}

// Widget definition for registry
export interface WidgetDef {
  type: string;
  schema_version: string;
  props: Record<string, unknown>;
}

// ============================================================
// Registry Entry
// ============================================================

type WidgetComponent<T extends Record<string, unknown> = Record<string, unknown>> = React.ComponentType<T>;

interface RegistryEntry {
  component: WidgetComponent<Record<string, unknown>>;
  schema_versions: string[];
}

const registry = new Map<string, RegistryEntry>();

// ============================================================
// Default Fallback Widget
// ============================================================

interface FallbackWidgetProps {
  type: string;
  schema_version?: string;
  message?: string;
}

function FallbackWidget({ type, schema_version, message }: FallbackWidgetProps) {
  return (
    <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm">
      <p className="font-medium text-amber-800">Widget not available</p>
      <p className="text-amber-600 mt-1">
        {message || `The widget "${type}" is not supported in this version.`}
      </p>
      {schema_version && (
        <p className="text-amber-500 text-xs mt-1">Schema version: {schema_version}</p>
      )}
    </div>
  );
}

// ============================================================
// Registry Functions
// ============================================================

/**
 * Register a widget type with one or more schema versions.
 *
 * @param type - Widget type identifier (e.g., 'SetBuilder')
 * @param component - React component to render
 * @param schema_versions - Supported schema versions (oldest first)
 */
export function registerWidget(
  type: string,
  component: WidgetComponent<Record<string, unknown>>,
  schema_versions: string[] = ['1.0'],
): void {
  registry.set(type.toLowerCase(), {
    component,
    schema_versions,
  });
}

/**
 * Unregister a widget type.
 */
export function unregisterWidget(type: string): void {
  registry.delete(type.toLowerCase());
}

/**
 * Resolve a schema version to the closest registered version.
 * Returns oldest version if exact match not found (forward compat).
 */
function resolveSchemaVersion(
  type: string,
  requestedVersion: string,
): string | null {
  const entry = registry.get(type.toLowerCase());
  if (!entry) return null;

  const versions = entry.schema_versions;

  // Exact match
  if (versions.includes(requestedVersion)) {
    return requestedVersion;
  }

  // Find closest older version (backward compat)
  const older = versions.filter((v) => v <= requestedVersion).pop();
  if (older) return older;

  // If no older version, use oldest (forward compat, might degrade gracefully)
  return versions[0] ?? null;
}

// ============================================================
// Dispatcher
// ============================================================

export interface DispatchOptions {
  /** Widget definition from SSE frame */
  widget: WidgetDef;
  /** Optional override props (merged with widget.props) */
  overrideProps?: Record<string, unknown>;
  /** Fallback component (defaults to FallbackWidget) */
  fallback?: React.ComponentType<FallbackWidgetProps>;
  /** Additional CSS class */
  className?: string;
}

/**
 * Dispatch a widget definition to the appropriate component.
 *
 * Usage:
 * ```tsx
 * const frame = frames.find(f => f.type === 'widget');
 * if (frame) {
 *   return (
 *     <DispatchWidget
 *       widget={frame.data}
 *       className="mt-4"
 *     />
 *   );
 * }
 * ```
 */
export function DispatchWidget({
  widget,
  overrideProps,
  fallback: CustomFallback,
  className,
}: DispatchOptions): React.ReactElement {
  const { type, schema_version = '1.0', props } = widget;
  const Fallback = CustomFallback ?? FallbackWidget;

  const entry = registry.get(type.toLowerCase());

  if (!entry) {
    return (
      <Fallback
        type={type}
        schema_version={schema_version}
        message={`Unknown widget type: ${type}`}
      />
    );
  }

  const resolvedVersion = resolveSchemaVersion(type, schema_version);

  if (!resolvedVersion) {
    return (
      <Fallback
        type={type}
        schema_version={schema_version}
        message={`No compatible schema version for ${type}`}
      />
    );
  }

  const mergedProps = { ...props, ...overrideProps };

  // Create element with the registered component
  const Component = entry.component;

  return (
    <div className={className}>
      <Component {...mergedProps} />
    </div>
  );
}

/**
 * Check if a widget type is registered.
 */
export function isWidgetRegistered(type: string): boolean {
  return registry.has(type.toLowerCase());
}

/**
 * Get list of all registered widget types.
 */
export function getRegisteredWidgets(): string[] {
  return Array.from(registry.keys());
}

// ============================================================
// Auto-Register Marker
// ============================================================

/**
 * Marker for auto-registration via webpack/Vite.
 * Widgets should import this and call registerWidget at module load time.
 */
export const registryMarker = Symbol.for('kidpen.widget.registry');