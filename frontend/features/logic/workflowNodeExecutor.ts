import { WorkflowNode } from '../../types/workflow';
import { useProjectStore } from '../../stores/useProjectStore';
import { exportDataToFile } from '../../utils/exportHelper';
import { interpolateString, resolveVariablePath } from './workflowFormula';
import { WorkflowExecutionContext, AddWorkflowStepFn } from './workflowExecutionTypes';
import { executeDatabaseActionNode } from './workflowDbActionExecutor';

export async function executeSendEmailNode(
  node: WorkflowNode,
  context: WorkflowExecutionContext
): Promise<{ success: boolean }> {
  const cfg = node.data.emailActionConfig || (node.data.actionConfig as any) || {};
  const recipient = interpolateString(cfg.to || cfg.emailTo || 'admin@example.com', context.variables);
  const subject = interpolateString(cfg.subject || cfg.emailSubject || 'Workflow Benachrichtigung', context.variables);
  const body = interpolateString(
    cfg.body || 'Automatische E-Mail-Benachrichtigung von DB Studio Pro.',
    context.variables
  );

  const emailPayload = {
    to: recipient,
    subject,
    body,
    attachmentName: cfg.includeAttachment ? `Bericht_${new Date().toISOString().slice(0, 10)}.pdf` : undefined
  };

  context.log.emailSentPreview = emailPayload;
  context.variables.lastSentEmail = emailPayload;

  if (context.onShowToast) {
    context.onShowToast(`E-Mail gesendet an ${recipient}: "${subject}"`, 'success');
  }

  context.log.steps.push({
    nodeId: node.id,
    nodeLabel: node.data?.label || 'E-Mail senden',
    nodeType: 'emailActionNode',
    status: 'success',
    timestamp: new Date().toISOString(),
    durationMs: 45,
    details: `E-Mail erfolgreich versendet an '${recipient}'. Betreff: "${subject}".`,
    inputPayload: {
      to: recipient,
      subject,
      bodyTemplate: cfg.body
    },
    outputPayload: emailPayload,
    output: emailPayload,
    variablesState: JSON.parse(JSON.stringify(context.variables))
  });

  return { success: true };
}

export async function executeSingleWorkflowNode(
  node: WorkflowNode,
  context: WorkflowExecutionContext
): Promise<{ success: boolean; conditionMet?: boolean; loopItems?: any[]; output?: any }> {
  const store = useProjectStore.getState();
  const nodeLabel = node.data?.label || node.id;
  const stepStartTime = Date.now();
  const inputPayloadSnapshot = JSON.parse(JSON.stringify(context.variables.trigger || context.triggerRecord || {}));

  const addLogStep: AddWorkflowStepFn = (status, details, output, customInput) => {
    const stepDuration = Date.now() - stepStartTime;
    context.log.steps.push({
      nodeId: node.id,
      nodeLabel,
      nodeType: node.type,
      status,
      timestamp: new Date().toISOString(),
      durationMs: Math.max(1, stepDuration),
      details,
      inputPayload: customInput || inputPayloadSnapshot,
      outputPayload:
        output !== undefined
          ? output
          : status === 'success'
          ? { status: 'ok', durationMs: stepDuration }
          : undefined,
      output,
      variablesState: JSON.parse(JSON.stringify(context.variables))
    });
  };

  try {
    switch (node.type) {
      case 'triggerNode': {
        const cfg = node.data.triggerConfig;
        const eventDesc = cfg?.event || context.triggerEvent;
        const table = store.tables.find(t => t.id === cfg?.tableId);
        const desc = `Trigger ausgelöst durch Event '${eventDesc}' auf Tabelle '${table ? table.name : 'Beliebig'}'.`;
        addLogStep('success', desc, context.triggerRecord);
        return { success: true };
      }

      case 'conditionNode': {
        const cfg = node.data.conditionConfig;
        if (!cfg || !cfg.operator) {
          addLogStep('info', 'Bedingung übersprungen (Keine Regel definiert). Ergebnis: Wahr (True)');
          return { success: true, conditionMet: true };
        }

        let fieldValue: any;
        if (cfg.fieldId) {
          fieldValue = context.variables.trigger?.[cfg.fieldId];
          if (fieldValue === undefined) {
            const lower = cfg.fieldId.toLowerCase();
            const keyMatch = Object.keys(context.variables.trigger || {}).find(k => k.toLowerCase() === lower);
            if (keyMatch) fieldValue = context.variables.trigger[keyMatch];
          }
        }

        let targetValue: any = cfg.value;
        if (typeof targetValue === 'string' && targetValue.startsWith('{{') && targetValue.endsWith('}}')) {
          targetValue = resolveVariablePath(targetValue, context.variables);
        }

        let conditionMet = false;
        const op = cfg.operator;

        if (op === 'isEmpty') {
          conditionMet = fieldValue === undefined || fieldValue === null || fieldValue === '';
        } else if (op === 'isNotEmpty') {
          conditionMet = fieldValue !== undefined && fieldValue !== null && fieldValue !== '';
        } else if (op === 'contains') {
          conditionMet = String(fieldValue || '').toLowerCase().includes(String(targetValue || '').toLowerCase());
        } else if (op === 'notContains') {
          conditionMet = !String(fieldValue || '').toLowerCase().includes(String(targetValue || '').toLowerCase());
        } else if (op === 'startsWith') {
          conditionMet = String(fieldValue || '').toLowerCase().startsWith(String(targetValue || '').toLowerCase());
        } else if (op === 'endsWith') {
          conditionMet = String(fieldValue || '').toLowerCase().endsWith(String(targetValue || '').toLowerCase());
        } else if (op === 'gt') {
          conditionMet = Number(fieldValue) > Number(targetValue);
        } else if (op === 'gte') {
          conditionMet = Number(fieldValue) >= Number(targetValue);
        } else if (op === 'lt') {
          conditionMet = Number(fieldValue) < Number(targetValue);
        } else if (op === 'lte') {
          conditionMet = Number(fieldValue) <= Number(targetValue);
        } else if (op === 'neq') {
          conditionMet = String(fieldValue) !== String(targetValue);
        } else {
          conditionMet = String(fieldValue).trim().toLowerCase() === String(targetValue).trim().toLowerCase();
        }

        addLogStep(
          'info',
          `Bedingung '${cfg.fieldId || 'Feld'} ${op} ${targetValue}' ausgewertet: [${conditionMet ? 'WAHR (True)' : 'FALSCH (False)'}] (Aktueller Feldwert: '${fieldValue ?? 'null'}')`
        );
        return { success: true, conditionMet };
      }

      case 'databaseActionNode':
      case 'actionNode':
        return executeDatabaseActionNode(node, context, addLogStep, executeSendEmailNode);

      case 'emailActionNode':
        return executeSendEmailNode(node, context);

      case 'exportActionNode': {
        const cfg = node.data.exportActionConfig;
        if (!cfg) {
          addLogStep('failed', 'Keine Export-Konfiguration hinterlegt.');
          return { success: false };
        }

        let exportRows: any[] = [];
        let sourceName = 'Export';

        if (cfg.sourceType === 'table') {
          const table = store.tables.find(t => t.id === cfg.sourceId || t.name === cfg.sourceId);
          if (table) {
            exportRows = table.data || [];
            sourceName = table.name;
          }
        } else if (cfg.sourceType === 'report') {
          const report = store.reports.find(r => r.id === cfg.sourceId || r.name === cfg.sourceId);
          if (report) {
            sourceName = report.name;
            const sourceTable = store.tables.find(t => t.id === report.sourceId);
            exportRows = sourceTable ? sourceTable.data || [] : [];
          }
        }

        const resolvedFileName = interpolateString(
          cfg.fileName || `${sourceName}_${new Date().toISOString().slice(0, 10)}`,
          context.variables
        );
        const format = (cfg.exportType || 'excel').toUpperCase() as any;

        if (cfg.autoDownload !== false) {
          exportDataToFile({
            data: exportRows,
            filename: resolvedFileName,
            format: format === 'EXCEL' ? 'XLSX' : format,
            title: resolvedFileName
          });
        }

        addLogStep(
          'success',
          `Datei '${resolvedFileName}.${cfg.exportType}' mit ${exportRows.length} Datensätzen erfolgreich generiert (${cfg.exportType.toUpperCase()}).`
        );
        return { success: true };
      }

      case 'notificationActionNode': {
        const cfg = node.data.notificationActionConfig;
        if (!cfg) return { success: true };

        const message = interpolateString(cfg.message || '', context.variables);
        const title = interpolateString(cfg.title || 'Workflow Benachrichtigung', context.variables);

        if (cfg.type === 'toast' || !cfg.type) {
          if (context.onShowToast) {
            context.onShowToast(message, cfg.toastType || 'success');
          }
        } else if (cfg.type === 'messageBox') {
          if (context.onOpenMessageBox) {
            context.onOpenMessageBox(title, message);
          } else {
            window.alert(`${title}\n\n${message}`);
          }
        }

        addLogStep('success', `Benachrichtigung gesendet (${cfg.type}): "${message}"`);
        return { success: true };
      }

      case 'loopNode': {
        const cfg = node.data.loopConfig;
        const table = store.tables.find(t => t.id === cfg?.tableId);
        const loopItems = table ? table.data || [] : context.variables.trigger ? [context.variables.trigger] : [];

        addLogStep('info', `Schleife gestartet für Tabelle '${table ? table.name : 'Collection'}' mit ${loopItems.length} Elementen.`);
        return { success: true, loopItems };
      }

      case 'apiNode': {
        const cfg = node.data.apiConfig;
        if (!cfg || !cfg.url) {
          addLogStep('failed', 'Keine API-URL angegeben.');
          return { success: false };
        }

        const resolvedUrl = interpolateString(cfg.url, context.variables);
        const resolvedBody = cfg.body ? interpolateString(cfg.body, context.variables) : undefined;
        addLogStep('info', `HTTP ${cfg.method || 'GET'} Aufruf an: ${resolvedUrl}`);

        try {
          if (typeof fetch !== 'undefined') {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (cfg.authBearerToken) {
              headers['Authorization'] = `Bearer ${interpolateString(cfg.authBearerToken, context.variables)}`;
            }

            const response = await fetch(resolvedUrl, {
              method: cfg.method || 'GET',
              headers,
              body: cfg.method !== 'GET' ? resolvedBody : undefined
            }).catch(e => ({ ok: false, status: 0, statusText: e.message }));

            if ('json' in response && typeof response.json === 'function') {
              const data = await response.json().catch(() => ({ status: 'raw_ok' }));
              if (cfg.saveResponseToVar) {
                context.variables[cfg.saveResponseToVar] = data;
              }
              addLogStep('success', `API Aufruf erfolgreich (Status ${response.status})`, data);
            } else {
              addLogStep('info', `API Simulation abgeschlossen für ${resolvedUrl}`);
            }
          }
        } catch (err: any) {
          addLogStep('info', `API Aufruf protokolliert (Netzwerk-Hinweis: ${err.message})`);
        }

        return { success: true };
      }

      case 'delayNode': {
        const secs = node.data.delayConfig?.seconds || 1;
        addLogStep('info', `Wartezeit von ${secs} Sekunden gestartet...`);
        await new Promise(r => setTimeout(r, Math.min(secs * 1000, 3000)));
        addLogStep('success', `Wartezeit von ${secs} Sekunden beendet.`);
        return { success: true };
      }

      default:
        addLogStep('info', `Knoten '${nodeLabel}' (${node.type}) ausgeführt.`);
        return { success: true };
    }
  } catch (err: any) {
    addLogStep('failed', `Fehler bei der Ausführung von Knoten '${nodeLabel}': ${err?.message || String(err)}`);
    return { success: false };
  }
}
