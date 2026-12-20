import { Workflow, WorkflowExecutionLog } from '../../types/workflow';

export interface WorkflowExecutionContext {
  workflow: Workflow;
  triggerEvent: string;
  triggerRecord?: Record<string, any>;
  previousRecord?: Record<string, any>;
  variables: Record<string, any>;
  log: WorkflowExecutionLog;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
  onOpenMessageBox?: (title: string, message: string) => void;
}

export type AddWorkflowStepFn = (
  status: 'success' | 'failed' | 'skipped' | 'info',
  details: string,
  output?: any,
  customInput?: any
) => void;
