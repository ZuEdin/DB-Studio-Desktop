export type PluginRibbonTargetTab =
  | 'plugins'
  | 'home'
  | 'create'
  | 'external'
  | 'pages'
  | 'projekte'
  | 'security'
  | 'deploy'
  | 'table_design'
  | 'query_design'
  | 'form_design'
  | 'report_design'
  | 'workflow_design'
  | 'er_diagram'
  | 'page_design';

export type PluginEventType =
  | 'FORM_BEFORE_SAVE'
  | 'FORM_AFTER_SAVE'
  | 'FORM_FIELD_CHANGE'
  | 'PRINT_REPORT'
  | 'FORM_PRINT';

export type PluginActionType =
  | 'script'
  | 'toast'
  | 'open_url'
  | 'open_view'
  | 'open_plugin_view';

export type PluginPermissions = {
  allowProjectRead: boolean;
  allowProjectWrite: boolean;
  allowUiNavigation: boolean;
  allowNetwork: boolean;
  allowCliExecution: boolean;
};

export type PluginRibbonButton = {
  id: string;
  label: string;
  icon: string;
  targetTab: PluginRibbonTargetTab;
  groupName: string;
  order: number;
  size: 'large' | 'small';
  actionType: PluginActionType;
  actionPayload: string;
  tooltip?: string;
};

export type PluginEventHook = {
  id: string;
  event: PluginEventType;
  enabled: boolean;
  script: string;
  description?: string;
};

export type DbStudioPlugin = {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  enabled: boolean;
  installedAt: string;
  source?: 'catalog' | 'file' | 'custom';
  permissions?: PluginPermissions;
  signature?: string;
  buttons: PluginRibbonButton[];
  hooks: PluginEventHook[];
};
