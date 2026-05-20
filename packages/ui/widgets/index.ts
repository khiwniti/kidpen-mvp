/**
 * UI Widgets Package
 *
 * Exports all generative UI widgets and the registry dispatcher.
 */

// Registry and types
export {
  registerWidget,
  unregisterWidget,
  DispatchWidget,
  isWidgetRegistered,
  getRegisteredWidgets,
  type WidgetDef,
  type SetBuilderProps,
  type MultipleChoiceVisualProps,
  type NumberLineProps,
  type VennDiagramProps,
} from './registry';

// Widget components (auto-register on import)
export { SetBuilderComponent } from './SetBuilder';
export { MultipleChoiceVisualComponent } from './MultipleChoiceVisual';
export { NumberLineComponent } from './NumberLine';
export { VennDiagramComponent } from './VennDiagram';

// Default fallback
export { FallbackWidget } from './registry';