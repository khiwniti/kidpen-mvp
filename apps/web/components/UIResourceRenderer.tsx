/**
 * UIResourceRenderer
 *
 * Dispatches MCP `ui://` resource identifiers to the appropriate widget
 * registered in the widget registry.
 *
 * Resources follow the format: `ui://<type>/<id>` or just `<type>:<id>`
 */

'use client';

import React from 'react';
import {
  DispatchWidget,
  WidgetDef,
  registerWidget,
  SetBuilderComponent,
  MultipleChoiceVisualComponent,
  NumberLineComponent,
  VennDiagramComponent,
} from '@ui/widgets';

// Ensure all widgets are registered
// (They self-register on import, but this ensures they're loaded)
const _registered = [
  SetBuilderComponent,
  MultipleChoiceVisualComponent,
  NumberLineComponent,
  VennDiagramComponent,
];
void _registered;

export interface UIResource {
  /** Full resource identifier, e.g., "ui://SetBuilder/123" or "math_canvas:456" */
  id: string;
  /** Optional schema version for typed widgets */
  schema_version?: string;
  /** Widget type extracted from the ID */
  type: string;
  /** Props extracted from ID or provided explicitly */
  props: Record<string, unknown>;
}

/**
 * Parse a UI resource identifier into components.
 *
 * Supports formats:
 * - `ui://SetBuilder/123` → { type: 'SetBuilder', id: '123' }
 * - `math_canvas:456` → { type: 'math_canvas', id: '456' }
 * - `SetBuilder` → { type: 'SetBuilder', id: undefined }
 */
export function parseUIResource(resourceId: string): {
  type: string;
  id?: string;
} {
  if (resourceId.startsWith('ui://')) {
    const parts = resourceId.slice(5).split('/');
    return { type: parts[0], id: parts[1] };
  }

  if (resourceId.includes(':')) {
    const [type, id] = resourceId.split(':');
    return { type, id };
  }

  return { type: resourceId, id: undefined };
}

/**
 * Build a WidgetDef from a UI resource and context.
 *
 * Uses the resource type to look up schema_version defaults and
 * maps resource-specific IDs to widget props.
 */
export function buildWidgetDef(
  resource: UIResource,
  allResources?: UIResource[],
): WidgetDef {
  const { type } = resource;

  // Map resource types to schema versions
  const schemaVersions: Record<string, string> = {
    SetBuilder: '1.0',
    MultipleChoiceVisual: '1.0',
    NumberLine: '1.0',
    VennDiagram: '1.0',
    math_canvas: '1.0',
    visual_step: '1.0',
    practice_quiz: '1.0',
    hint_trigger: '1.0',
  };

  // Map resource types to default props based on ID patterns
  const baseProps: Record<string, Record<string, unknown>> = {
    math_canvas: (id) => ({
      equation_id: id,
      interactive: true,
    }),
    visual_step: (id) => ({
      step_id: id,
    }),
    practice_quiz: (id) => ({
      quiz_id: id,
    }),
    hint_trigger: (id) => ({
      hint_id: id,
    }),
  };

  const schema_version = resource.schema_version ?? schemaVersions[type] ?? '1.0';
  const props = resource.props;

  // If no explicit props, try to derive from ID
  if (Object.keys(props).length === 0 && resource.id) {
    const deriver = baseProps[type];
    if (deriver) {
      Object.assign(props, deriver(resource.id));
    }
  }

  return {
    type,
    schema_version,
    props,
  };
}

interface UIResourceRendererProps {
  /** List of UI resource identifiers to render */
  resources: string[] | UIResource[];
  /** Optional default className applied to each widget */
  className?: string;
  /** Show a fallback for unrecognized types */
  showUnknown?: boolean;
  /** Called when a widget emits a completion event */
  onWidgetComplete?: (type: string, result: unknown) => void;
}

interface RenderedResource {
  key: string;
  resource: UIResource;
  widgetDef: WidgetDef;
}

/**
 * Renders a list of UI resources as interactive widgets.
 *
 * Example:
 * ```tsx
 * <UIResourceRenderer
 *   resources={['ui://SetBuilder/123', 'math_canvas:456']}
 *   onWidgetComplete={(type, result) => console.log(type, result)}
 * />
 * ```
 */
export function UIResourceRenderer({
  resources,
  className,
  showUnknown = true,
  onWidgetComplete,
}: UIResourceRendererProps): React.ReactElement | null {
  if (!resources || resources.length === 0) {
    return null;
  }

  // Parse and build widget defs
  const renderedResources: RenderedResource[] = resources.map((r, i) => {
    const resource: UIResource =
      typeof r === 'string'
        ? { id: r, type: parseUIResource(r).type, props: {} }
        : r;

    return {
      key: resource.id ?? `${resource.type}-${i}`,
      resource,
      widgetDef: buildWidgetDef(resource, resources as UIResource[]),
    };
  });

  return (
    <div className={`flex flex-col gap-3 ${className ?? ''}`}>
      {renderedResources.map(({ key, widgetDef }) => (
        <DispatchWidget
          key={key}
          widget={widgetDef}
          fallback={
            showUnknown
              ? undefined
              : () => (
                  <div className="hidden" />
                )
          }
        />
      ))}
    </div>
  );
}

export default UIResourceRenderer;