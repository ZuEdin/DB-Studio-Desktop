import {
  Workflow,
  WorkflowNode,
  WorkflowExecutionLog,
  WorkflowTriggerEvent
} from '../../types/workflow';
import { useProjectStore } from '../../stores/useProjectStore';
import { WorkflowExecutionContext } from './workflowExecutionTypes';
import { executeSingleWorkflowNode } from './workflowNodeExecutor';

export { evaluateWorkflowFormula, resolveVariablePath, interpolateString } from './workflowFormula';
export type { WorkflowExecutionContext } from './workflowExecutionTypes';
export { WorkflowDebugSession } from './WorkflowDebugSession';
export type { WorkflowDebugStepEvent } from './WorkflowDebugSession';

export class WorkflowExecutionEngine {
  public static async executeWorkflow(
    workflow: Workflow,
    triggerEvent: WorkflowTriggerEvent | 'onManual',
    payloadRecord?: Record<string, any>,
    previousRecord?: Record<string, any>,
    options?: {
      onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
      onOpenMessageBox?: (title: string, message: string) => void;
    }
  ): Promise<WorkflowExecutionLog> {
    const startTime = Date.now();
    const logId = 'exec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);

    const log: WorkflowExecutionLog = {
      id: logId,
      workflowId: workflow.id,
      workflowName: workflow.name,
      triggerEvent,
      triggeredBy: triggerEvent === 'onManual' ? 'Benutzer (Testlauf)' : `Event: ${triggerEvent}`,
      startedAt: new Date().toISOString(),
      status: 'running',
      steps: []
    };

    const context: WorkflowExecutionContext = {
      workflow,
      triggerEvent,
      triggerRecord: payloadRecord || {},
      previousRecord: previousRecord || {},
      variables: {
        trigger: payloadRecord || {},
        previous: previousRecord || {},
        system: {
          now: new Date().toISOString(),
          date: new Date().toLocaleDateString('de-DE'),
          time: new Date().toLocaleTimeString('de-DE'),
          appName: 'DB Studio Pro'
        }
      },
      log,
      onShowToast: options?.onShowToast,
      onOpenMessageBox: options?.onOpenMessageBox
    };

    try {
      const triggerNodes = workflow.nodes.filter(
        n => (n.type as string) === 'triggerNode' || (n.type as string) === 'trigger' || (n.data as any)?.isTrigger
      );
      const startNodes = triggerNodes.length > 0 ? triggerNodes : [workflow.nodes[0]].filter(Boolean);

      if (startNodes.length === 0) {
        log.status = 'failed';
        log.steps.push({
          nodeId: 'root',
          nodeLabel: 'Trigger Suche',
          nodeType: 'system',
          status: 'failed',
          timestamp: new Date().toISOString(),
          details: 'Kein Trigger oder Start-Knoten im Workflow gefunden.'
        });
      } else {
        for (const startNode of startNodes) {
          await this.executeNodeChain(startNode, workflow, context, new Set<string>());
        }
        log.status = 'success';
      }
    } catch (error: any) {
      log.status = 'failed';
      log.steps.push({
        nodeId: 'engine_error',
        nodeLabel: 'Engine Fehler',
        nodeType: 'system',
        status: 'failed',
        timestamp: new Date().toISOString(),
        details: `Ausführungsfehler: ${error?.message || String(error)}`
      });
      console.error('[WorkflowEngine] Execution failed:', error);
    }

    log.completedAt = new Date().toISOString();
    log.durationMs = Date.now() - startTime;

    const store = useProjectStore.getState();
    const updatedWorkflows = (store.workflows || []).map(w => {
      if (w.id === workflow.id) {
        const existingLogs = w.executionLogs || [];
        return {
          ...w,
          lastExecutedAt: log.completedAt,
          lastExecutionStatus: log.status === 'success' ? 'success' : 'failed',
          executionLogs: [log, ...existingLogs.slice(0, 19)]
        } as Workflow;
      }
      return w;
    });
    store.setWorkflows(updatedWorkflows);

    return log;
  }

  private static async executeNodeChain(
    currentNode: WorkflowNode,
    workflow: Workflow,
    context: WorkflowExecutionContext,
    visited: Set<string>
  ): Promise<void> {
    if (!currentNode) return;

    if (visited.has(currentNode.id)) {
      context.log.steps.push({
        nodeId: currentNode.id,
        nodeLabel: currentNode.data?.label || currentNode.id,
        nodeType: currentNode.type,
        status: 'skipped',
        timestamp: new Date().toISOString(),
        details: 'Zyklus erkannt: Knoten wurde bereits in diesem Durchlauf ausgeführt.'
      });
      return;
    }
    visited.add(currentNode.id);

    const stepResult = await this.executeSingleNode(currentNode, context);
    const outgoingEdges = workflow.edges.filter(e => e.source === currentNode.id);

    if (currentNode.type === 'conditionNode') {
      const conditionPassed = Boolean(stepResult.conditionMet);
      const trueEdge = outgoingEdges.find(
        e => e.label === 'True' || e.label === 'Ja' || e.label === 'Wahr' || e.sourceHandle === 'true' || e.sourceHandle === 'handle-true'
      );
      const falseEdge = outgoingEdges.find(
        e => e.label === 'False' || e.label === 'Nein' || e.label === 'Falsch' || e.sourceHandle === 'false' || e.sourceHandle === 'handle-false'
      );
      const targetEdge = conditionPassed ? trueEdge || outgoingEdges[0] : falseEdge || outgoingEdges[1];
      if (targetEdge) {
        const nextNode = workflow.nodes.find(n => n.id === targetEdge.target);
        if (nextNode) {
          await this.executeNodeChain(nextNode, workflow, context, new Set(visited));
        }
      }
    } else if (currentNode.type === 'loopNode') {
      const loopRecords: any[] = stepResult.loopItems || [];
      const loopBodyEdge =
        outgoingEdges.find(e => e.label === 'Each' || e.label === 'Schleife' || e.sourceHandle === 'body' || e.sourceHandle === 'loop') ||
        outgoingEdges[0];
      const afterLoopEdge =
        outgoingEdges.find(e => e.label === 'After' || e.label === 'Fertig' || e.sourceHandle === 'after' || e.sourceHandle === 'done') ||
        (outgoingEdges.length > 1 ? outgoingEdges[1] : null);

      if (loopBodyEdge && loopRecords.length > 0) {
        const bodyNode = workflow.nodes.find(n => n.id === loopBodyEdge.target);
        if (bodyNode) {
          const varName = currentNode.data.loopConfig?.variableName || 'item';
          for (const item of loopRecords) {
            context.variables.loop = { ...(context.variables.loop || {}), [varName]: item, item };
            await this.executeNodeChain(bodyNode, workflow, context, new Set(visited));
          }
        }
      }

      if (afterLoopEdge) {
        const afterNode = workflow.nodes.find(n => n.id === afterLoopEdge.target);
        if (afterNode) {
          await this.executeNodeChain(afterNode, workflow, context, new Set(visited));
        }
      }
    } else {
      for (const edge of outgoingEdges) {
        const nextNode = workflow.nodes.find(n => n.id === edge.target);
        if (nextNode) {
          await this.executeNodeChain(nextNode, workflow, context, new Set(visited));
        }
      }
    }
  }

  public static async executeSingleNode(
    node: WorkflowNode,
    context: WorkflowExecutionContext
  ): Promise<{ success: boolean; conditionMet?: boolean; loopItems?: any[]; output?: any }> {
    return executeSingleWorkflowNode(node, context);
  }

  public static triggerTableEvent(
    event: WorkflowTriggerEvent,
    tableId: string,
    record?: Record<string, any>,
    previousRecord?: Record<string, any>,
    callbacks?: {
      onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
      onOpenMessageBox?: (title: string, message: string) => void;
    }
  ): void {
    const store = useProjectStore.getState();
    const activeWorkflows = (store.workflows || []).filter(w => w.active);

    for (const wf of activeWorkflows) {
      const matchingTrigger = wf.nodes.find(n => {
        if (n.type !== 'triggerNode') return false;
        const cfg = n.data.triggerConfig;
        if (!cfg) return false;
        if (cfg.event !== event) return false;
        if (cfg.tableId && cfg.tableId !== tableId) return false;
        return true;
      });

      if (matchingTrigger) {
        console.log(`[WorkflowEngine] Auto-triggering workflow '${wf.name}' for event '${event}' on table '${tableId}'`);
        this.executeWorkflow(wf, event, record, previousRecord, callbacks);
      }
    }
  }
}
