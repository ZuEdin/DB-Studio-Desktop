import { WorkflowNode } from '../../types/workflow';
import { Table } from '../../types/index';
import { useProjectStore } from '../../stores/useProjectStore';
import { evaluateWorkflowFormula, resolveVariablePath } from './workflowFormula';
import { WorkflowExecutionContext, AddWorkflowStepFn } from './workflowExecutionTypes';

export async function executeDatabaseActionNode(
  node: WorkflowNode,
  context: WorkflowExecutionContext,
  addLogStep: AddWorkflowStepFn,
  executeSendEmail: (node: WorkflowNode, context: WorkflowExecutionContext) => Promise<{ success: boolean }>
): Promise<{ success: boolean; output?: any }> {
  const store = useProjectStore.getState();
  const dbCfg = node.data.databaseActionConfig || (node.data.actionConfig as any) || {};
  const actionType = dbCfg.actionType;
  const targetTableId = dbCfg.targetTableId || (dbCfg as any).tableId;
  const table = store.tables.find(t => t.id === targetTableId || t.name === targetTableId);

  if (!table && actionType !== 'sendEmail') {
    addLogStep('failed', `Zieltabelle mit ID '${targetTableId}' nicht gefunden.`);
    return { success: false };
  }

  if (actionType === 'sendEmail') {
    return executeSendEmail(node, context);
  }

  if (actionType === 'createRecord' && table) {
    const newRecord: Record<string, any> = {
      id: 'rec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6)
    };

    if (dbCfg.fieldMappings && dbCfg.fieldMappings.length > 0) {
      for (const mapping of dbCfg.fieldMappings) {
        if (mapping.valueMode === 'static') {
          newRecord[mapping.fieldId] = mapping.staticValue;
        } else if (mapping.valueMode === 'variable' && mapping.variableName) {
          newRecord[mapping.fieldId] = resolveVariablePath(mapping.variableName, context.variables);
        } else if (mapping.valueMode === 'formula' && mapping.formulaExpression) {
          newRecord[mapping.fieldId] = evaluateWorkflowFormula(mapping.formulaExpression, {
            ...context.variables.trigger,
            ...context.variables.loop?.item,
            ...newRecord
          });
        }
      }
    } else {
      for (const field of table.fields) {
        if (context.variables.trigger?.[field.id] !== undefined) {
          newRecord[field.id] = context.variables.trigger[field.id];
        } else if (context.variables.trigger?.[field.name] !== undefined) {
          newRecord[field.id] = context.variables.trigger[field.name];
        }
      }
    }

    const updatedTable: Table = {
      ...table,
      data: [...(table.data || []), newRecord]
    };
    store.setTables(store.tables.map(t => (t.id === table.id ? updatedTable : t)));

    context.variables.createdRecord = newRecord;
    addLogStep('success', `Neuen Datensatz in Tabelle '${table.name}' erfolgreich angelegt (ID: ${newRecord.id}).`, newRecord);
    return { success: true, output: newRecord };
  }

  if (actionType === 'updateRecord' && table) {
    const recordsToUpdate = table.data || [];
    let updatedCount = 0;

    const updatedData = recordsToUpdate.map(row => {
      let shouldUpdate = false;
      if (dbCfg.filterCondition?.fieldId) {
        const rowVal = row[dbCfg.filterCondition.fieldId];
        let targetVal = dbCfg.filterCondition.value;
        if (typeof targetVal === 'string' && targetVal.startsWith('{{')) {
          targetVal = resolveVariablePath(targetVal, context.variables);
        }
        shouldUpdate = String(rowVal) === String(targetVal);
      } else if (context.variables.trigger?.id) {
        shouldUpdate = String(row.id) === String(context.variables.trigger.id);
      }

      if (!shouldUpdate) return row;

      updatedCount++;
      const updatedRow = { ...row };

      if (dbCfg.fieldMappings && dbCfg.fieldMappings.length > 0) {
        for (const mapping of dbCfg.fieldMappings) {
          if (mapping.valueMode === 'static') {
            updatedRow[mapping.fieldId] = mapping.staticValue;
          } else if (mapping.valueMode === 'variable' && mapping.variableName) {
            updatedRow[mapping.fieldId] = resolveVariablePath(mapping.variableName, context.variables);
          } else if (mapping.valueMode === 'formula' && mapping.formulaExpression) {
            updatedRow[mapping.fieldId] = evaluateWorkflowFormula(mapping.formulaExpression, {
              ...context.variables.trigger,
              ...row
            });
          }
        }
      }

      return updatedRow;
    });

    const updatedTable: Table = { ...table, data: updatedData };
    store.setTables(store.tables.map(t => (t.id === table.id ? updatedTable : t)));

    addLogStep('success', `${updatedCount} Datensatz/Datensätze in Tabelle '${table.name}' aktualisiert.`);
    return { success: true };
  }

  if (actionType === 'deleteRecord' && table) {
    let targetId = context.variables.trigger?.id;
    if (dbCfg.filterCondition?.fieldId) {
      let condVal = dbCfg.filterCondition.value;
      if (typeof condVal === 'string' && condVal.startsWith('{{')) {
        condVal = resolveVariablePath(condVal, context.variables);
      }
      const found = (table.data || []).find(r => String(r[dbCfg.filterCondition!.fieldId!]) === String(condVal));
      if (found) targetId = found.id;
    }

    if (!targetId) {
      addLogStep('info', `Löschaktion übersprungen: Kein passender Datensatz in '${table.name}' identifiziert.`);
      return { success: true };
    }

    const updatedTable: Table = {
      ...table,
      data: (table.data || []).filter(r => r.id !== targetId)
    };
    store.setTables(store.tables.map(t => (t.id === table.id ? updatedTable : t)));

    addLogStep('success', `Datensatz mit ID '${targetId}' aus Tabelle '${table.name}' gelöscht.`);
    return { success: true };
  }

  if (actionType === 'calculateField' && table) {
    const targetField = dbCfg.targetFieldId;
    const formula = dbCfg.formula || '';
    let affected = 0;

    const updatedData = (table.data || []).map(row => {
      const calcVal = evaluateWorkflowFormula(formula, row);
      affected++;
      return { ...row, [targetField || 'result']: calcVal };
    });

    const updatedTable: Table = { ...table, data: updatedData };
    store.setTables(store.tables.map(t => (t.id === table.id ? updatedTable : t)));

    addLogStep('success', `Formel '${formula}' für ${affected} Datensätze in Spalte '${targetField}' berechnet.`);
    return { success: true };
  }

  addLogStep('info', `Aktion '${actionType}' ausgeführt.`);
  return { success: true };
}
