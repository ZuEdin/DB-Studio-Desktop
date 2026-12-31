import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, Query, Field } from '../../../types/index';
import { X, TableProperties, CheckCircle2, AlertCircle, ArrowRight, Key, Clock, Database, Sparkles, Code } from 'lucide-react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import type { MakeTableQuery } from '../../../types';
import { modes, prompts } from '../utils/makeTable';
import { formatTimestampSuffix } from '../utils/tableBackups';
import { useAuthStore } from '../../../stores/useAuthStore';
import { canManageDefinition, projectRoles } from '../utils/makeTableAccess';
import type { MakeTableGrant } from '../../../types';

interface MakeTableWizardProps {
  definition?: MakeTableQuery;
  onSaveDefinition?: (definition: MakeTableQuery) => void;
  tables: Table[];
  queries: Query[];
  onClose: () => void;
  onOpenTable?: (id: string) => void;
  initialSourceId?: string;
  initialSourceType?: 'table' | 'query';
}

export const MakeTableWizard: React.FC<MakeTableWizardProps> = ({ 
  tables, 
  queries, 
  onClose,
  initialSourceId,
  onOpenTable,
  definition,
  onSaveDefinition,
  initialSourceType
}) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();
  const user = useAuthStore(s => s.user);
  const roles = projectRoles(tables);
  const [grants, setGrants] = useState<MakeTableGrant[]>(definition?.roleGrants ?? []);
  const canEdit = canManageDefinition(tables, user, definition);
  const setPermission = (role: {id: string; name: string}, right: 'execute' | 'overwrite' | 'backups', enabled: boolean) => {
    setGrants(previous => {
      const current = previous.find(g => g.roleId === role.id && g.roleName === role.name);
      const others = previous.filter(g => g.roleId !== role.id);
      if (right === 'execute' && !enabled) return others;
      return [...others, { roleId: role.id, roleName: role.name, execute: true,
        overwrite: current?.overwrite ?? false, backups: current?.backups ?? false, [right]: enabled }];
    });
  };

  const [step, setStep] = useState<1 | 2>(1);
  const [isTemporary, setIsTemporary] = useState(!!definition?.tempScope);
  const [tempScope, setTempScope] = useState<'session' | 'transaction' | 'global'>(definition?.tempScope ?? 'session');
  const [saveDefinition, setSaveDefinition] = useState(!!definition);
  const [queryName, setQueryName] = useState(definition?.name ?? '');
  const [targetId, setTargetId] = useState(definition?.targetId ?? '');
  const [mode, setMode] = useState<MakeTableQuery['mode']>(definition?.mode ?? 'recreate');
  const [defaults, setDefaults] = useState(definition?.parameterDefaults ?? {});
  const [allowEmpty, setAllowEmpty] = useState(definition?.allowEmpty ?? false);
  const [directRun, setDirectRun] = useState(definition?.directRun ?? false);
  const [appendTimestamp, setAppendTimestamp] = useState(definition?.appendTimestamp ?? false);
  const [backup, setBackup] = useState<NonNullable<MakeTableQuery['backup']>>(definition?.backup ?? 'ask');
  const [backupLimit, setBackupLimit] = useState<NonNullable<MakeTableQuery['backupLimit']>>(definition?.backupLimit ?? 5);
  const existing = tables.find(t => t.id === targetId);
  
  const makeDefaultName = (temp = isTemporary) => temp
    ? t('queries_ex.make_table_wizard.default_temp_prefix') + Math.floor(Math.random() * 1000)
    : t('queries_ex.make_table_wizard.default_perm_prefix') + formatTimestampSuffix();

  const [newTableName, setNewTableName] = useState(() => definition?.targetName ?? makeDefaultName(!!definition?.tempScope));
  const [sourceType, setSourceType] = useState<'table' | 'query'>(
    definition?.sourceType ?? (initialSourceType === 'table' && tables.length ? 'table' : queries.length ? 'query' : 'table')
  );
  const [sourceId, setSourceId] = useState(
    () => {
      if (definition) return definition.sourceId;
      const sources = sourceType === 'query' ? queries : tables;
      return sources.find(source => source.id === initialSourceId)?.id ?? sources[0]?.id ?? '';
    }
  );
  
  // Selected field IDs to copy
  const [selectedFieldNames, setSelectedFieldNames] = useState<string[]>([]);
  const [primaryKeyFieldName, setPrimaryKeyFieldName] = useState<string>('');
  const [openAfterCreation, setOpenAfterCreation] = useState(true);

  const selectedSourceTable = canEdit && sourceType === 'table' ? tables.find(t => t.id === sourceId) : null;
  const selectedSourceQuery = canEdit && sourceType === 'query' ? queries.find(q => q.id === sourceId) : null;

  // Available fields from source
  const availableFields = React.useMemo(() => {
    if (selectedSourceTable) {
      return selectedSourceTable.fields.map(f => ({ 
        id: f.id, 
        name: f.name, 
        type: f.type,
        fieldName: f.name,
        tableName: selectedSourceTable.name
      }));
    }
    if (selectedSourceQuery && 'columns' in selectedSourceQuery) {
      let sampleResults: Record<string, any>[] = [];
      try {
        sampleResults = store.executeQuery(selectedSourceQuery) || [];
      } catch (err) {
        console.warn("Could not execute query for field schema preview", err);
      }
      const sampleRow = sampleResults.length > 0 ? sampleResults[0] : null;

      const visibleCols = selectedSourceQuery.columns.filter(c => c.show !== false);
      const colsToUse = visibleCols.length > 0 ? visibleCols : selectedSourceQuery.columns;

      const fieldsList = colsToUse.map(c => {
        const displayName = (c.alias && c.alias.trim()) ? c.alias.trim() : (c.fieldName || (c.isCalculated ? t('queries_ex.make_table_wizard.calculated') : t('queries_ex.make_table_wizard.column_fallback')));
        
        let fieldType: any = 'VARCHAR';
        
        // 1. Try source table type
        if (c.tableName && c.fieldName) {
          const srcTbl = tables.find(t => t.name.toLowerCase() === c.tableName?.toLowerCase() || t.id === c.tableId);
          const srcField = srcTbl?.fields.find(f => f.name.toLowerCase() === c.fieldName.toLowerCase() || f.id === c.fieldId);
          if (srcField) {
            fieldType = srcField.type;
          }
        }

        // 2. Try inspecting actual data in sampleRow
        if (sampleRow) {
          const val = sampleRow[displayName] ?? 
            (c.fieldName ? sampleRow[c.fieldName] : undefined) ?? 
            (c.alias ? sampleRow[c.alias] : undefined);
            
          if (val !== undefined && val !== null && val !== '') {
            if (typeof val === 'number') {
              fieldType = Number.isInteger(val) ? 'INTEGER' : 'DECIMAL';
            } else if (typeof val === 'boolean') {
              fieldType = 'BOOLEAN';
            } else if (typeof val === 'string') {
              if (/^\d{4}-\d{2}-\d{2}/.test(val) || /^\d{2}\.\d{2}\.\d{4}/.test(val)) {
                fieldType = 'DATE';
              } else if (/^-?\d+(\.\d+)?$/.test(val.trim())) {
                fieldType = val.includes('.') ? 'DECIMAL' : 'INTEGER';
              }
            }
          }
        }

        return {
          id: c.id,
          name: displayName,
          type: fieldType,
          fieldName: c.fieldName,
          alias: c.alias,
          tableName: c.tableName,
          isCalculated: c.isCalculated,
          originalCol: c
        };
      });

      // Also if sampleRow has keys that were not in colsToUse (e.g. from dynamic SELECT * or Crosstab), include them
      if (sampleRow) {
        Object.keys(sampleRow).forEach(k => {
          if (!fieldsList.some(f => f.name.toLowerCase() === k.toLowerCase())) {
            const val = sampleRow[k];
            let inferredType: any = 'VARCHAR';
            if (typeof val === 'number') inferredType = Number.isInteger(val) ? 'INTEGER' : 'DECIMAL';
            else if (typeof val === 'boolean') inferredType = 'BOOLEAN';
            else if (typeof val === 'string' && (/^\d{4}-\d{2}-\d{2}/.test(val) || /^\d{2}\.\d{2}\.\d{4}/.test(val))) inferredType = 'DATE';

            fieldsList.push({
              id: `dyn_${k}`,
              name: k,
              type: inferredType,
              fieldName: k,
              alias: k,
              tableName: '',
              isCalculated: false,
              originalCol: undefined as any
            });
          }
        });
      }

      return fieldsList;
    }
    return [];
  }, [selectedSourceTable, selectedSourceQuery, tables, store]);

  React.useEffect(() => {
    const saved = definition?.sourceId === sourceId ? definition.projection : undefined;
    const names = availableFields.map(f => f.name);
    setSelectedFieldNames(saved ? saved.map(f => f.name).filter(name => names.includes(name)) : names);
    setPrimaryKeyFieldName(saved ? saved.find(f => f.primary)?.name ?? '' : names[0] || '');
  }, [sourceId, sourceType, definition]);

  const handleToggleTemp = (temp: boolean) => {
    setIsTemporary(temp);
    if (temp) {
      if (!newTableName.startsWith('#') && !newTableName.startsWith('temp_')) {
        setNewTableName(`temp_${newTableName}`);
      }
    } else {
      if (newTableName.startsWith('#')) {
        setNewTableName(newTableName.replace(/^#+/, ''));
      } else if (newTableName.startsWith('temp_')) {
        setNewTableName(newTableName.replace(/^temp_/, ''));
      }
    }
  };

  const toggleFieldSelection = (fieldName: string) => {
    if (selectedFieldNames.includes(fieldName)) {
      setSelectedFieldNames(selectedFieldNames.filter(n => n !== fieldName));
    } else {
      setSelectedFieldNames([...selectedFieldNames, fieldName]);
    }
  };

  const generatedSql = React.useMemo(() => {
    const srcName = sourceType === 'table' ? (selectedSourceTable?.name || '…') : (selectedSourceQuery?.name || '…');
    const cols = selectedFieldNames.length > 0 ? selectedFieldNames.join(', ') : '*';
    if (isTemporary) {
      return `-- TEMP (${tempScope.toUpperCase()} Scope)\nCREATE TEMPORARY TABLE "${newTableName}" AS\nSELECT ${cols}\nFROM "${srcName}";`;
    }
    return `-- SELECT INTO\nSELECT ${cols}\nINTO "${newTableName}"\nFROM "${srcName}";`;
  }, [newTableName, sourceType, selectedSourceTable, selectedSourceQuery, selectedFieldNames, isTemporary, tempScope]);

  const handleExecute = () => {
    if (!canManageDefinition(useProjectStore.getState().tables, useAuthStore.getState().user, definition)) {
      ui.addToast(t('actionQueries.denied'), 'error');
      return;
    }
    if (!newTableName.trim()) return;
    if (saveDefinition && onSaveDefinition) {
      const name = queryName.trim() || t('actionQueries.defaultName', { name: newTableName.trim() });
      const reject = (message: string) => ui.addToast(message, 'error');
      if (store.queries.some(q => q.id !== definition?.id && q.name.toLowerCase() === name.toLowerCase()))
        return reject(t('actionQueries.duplicate'));
      if (!selectedSourceTable && !selectedSourceQuery) return reject(t('actionQueries.source'));
      if (existing && sourceId === existing.id) return reject(t('actionQueries.self'));
      if (existing && mode === 'recreate' && (!definition || existing.createdByQueryId !== definition.id))
        return reject(t('actionQueries.owner'));
      if (tables.some(t => t.id !== targetId && t.name.toLowerCase() === newTableName.trim().toLowerCase()))
        return reject(t('actionQueries.collision'));
      onSaveDefinition({
        type: 'MAKE_TABLE', id: definition?.id ?? crypto.randomUUID(), name, sourceId, sourceType,
        roleGrants: roles.length || definition?.roleGrants !== undefined
          ? grants.filter(g => roles.some(role => role.id === g.roleId && role.name === g.roleName))
          : undefined,
        targetName: existing?.name ?? newTableName.trim(), targetId: targetId || crypto.randomUUID(),
        appendTimestamp,
        mode, allowEmpty, directRun, backup, backupLimit, tempScope: isTemporary ? tempScope : undefined,
        parameterDefaults: Object.fromEntries(prompts(selectedSourceQuery ?? undefined).map(k => [k, defaults[k] ?? ''])),
        projection: availableFields.filter(f => selectedFieldNames.includes(f.name))
          .map(f => ({ name: f.name, type: f.type, primary: f.name === primaryKeyFieldName }))
      });
      onClose();
      return;
    }

    let sourceRows: Record<string, any>[] = [];
    if (selectedSourceTable) {
      sourceRows = selectedSourceTable.data || [];
    } else if (selectedSourceQuery) {
      try {
        sourceRows = store.executeQuery(selectedSourceQuery) || [];
      } catch (err) {
        ui.addToast(String(err), 'error');
        return;
      }
    }

    // Build new fields list
    const newFields: Field[] = availableFields
      .filter(f => selectedFieldNames.includes(f.name))
      .map(f => ({
        id: crypto.randomUUID(),
        name: f.name,
        type: (f.type || 'VARCHAR') as any,
        isPrimaryKey: f.name === primaryKeyFieldName,
        isAutoIncrement: f.name === primaryKeyFieldName && (f.type === 'INTEGER' || f.name.toLowerCase() === 'id')
      }));

    if (newFields.length === 0) {
      ui.addToast(t('queries_ex.make_table_wizard.select_at_least_one'), 'error');
      return;
    }

    // Helper to safely extract field values from row across all naming styles, aliases and prefixes
    const extractFieldValue = (row: Record<string, any>, targetName: string, fieldDef: any, idx: number) => {
      // 1. Direct key match
      if (row[targetName] !== undefined && row[targetName] !== null) {
        return row[targetName];
      }

      // 2. Exact case-insensitive match
      const targetLower = targetName.toLowerCase();
      for (const [k, v] of Object.entries(row)) {
        if (k.toLowerCase() === targetLower && v !== undefined && v !== null) {
          return v;
        }
      }

      // 3. Match normalized (without spaces, underscores, dots or hyphens)
      const targetNorm = targetLower.replace(/[\s_\.-]/g, '');
      for (const [k, v] of Object.entries(row)) {
        if (k.toLowerCase().replace(/[\s_\.-]/g, '') === targetNorm && v !== undefined && v !== null) {
          return v;
        }
      }

      // 4. Suffix match (e.g. "Rechnungen.Falligdatum", "Kunden.Zahlungsstatus")
      for (const [k, v] of Object.entries(row)) {
        const kLower = k.toLowerCase();
        if ((kLower.endsWith('.' + targetLower) || kLower.endsWith('_' + targetLower)) && v !== undefined && v !== null) {
          return v;
        }
      }

      // 5. Query column alias or fieldName fallback
      if (fieldDef?.originalCol) {
        const col = fieldDef.originalCol;
        if (col.alias && row[col.alias] !== undefined && row[col.alias] !== null) return row[col.alias];
        if (col.fieldName && row[col.fieldName] !== undefined && row[col.fieldName] !== null) return row[col.fieldName];
        if (col.tableName && col.fieldName && row[`${col.tableName}.${col.fieldName}`] !== undefined) {
          return row[`${col.tableName}.${col.fieldName}`];
        }
      }

      if (fieldDef?.fieldName && row[fieldDef.fieldName] !== undefined && row[fieldDef.fieldName] !== null) {
        return row[fieldDef.fieldName];
      }

      // 6. If primary key and no value, auto-generate sequential ID
      if (fieldDef?.isPrimaryKey || targetName === primaryKeyFieldName) {
        return idx + 1;
      }

      return '';
    };

    // Filter and map source row data to selected fields
    const newTableData = sourceRows.map((row, idx) => {
      const cleanRow: Record<string, any> = {};
      newFields.forEach(field => {
        const fieldMeta = availableFields.find(af => af.name === field.name);
        cleanRow[field.name] = extractFieldValue(row, field.name, fieldMeta, idx);
      });
      return cleanRow;
    });

    const newTable: Table = {
      id: crypto.randomUUID(),
      name: newTableName.trim(),
      description: t('queries_ex.make_table_wizard.desc_template', {
        type: isTemporary ? t('queries_ex.make_table_wizard.temp_table_label') : t('queries_ex.make_table_wizard.perm_table_label'),
        source: sourceType === 'table' ? selectedSourceTable?.name : selectedSourceQuery?.name,
        date: new Date().toLocaleDateString(),
      }),
      fields: newFields,
      data: newTableData,
      isTemporary,
      tempScope: isTemporary ? tempScope : undefined
    };

    store.addTable(newTable);
    ui.addToast(
      t('queries_ex.make_table_wizard.toast_created', {
        prefix: isTemporary ? t('queries_ex.make_table_wizard.toast_temp_prefix') : t('queries_ex.make_table_wizard.toast_perm_prefix'),
        name: newTable.name,
        rows: newTableData.length,
        fields: newFields.length,
      }),
      'success'
    );

    if (openAfterCreation) {
      if (onOpenTable) onOpenTable(newTable.id);
      else {
        ui.setActiveObject(newTable);
        ui.setCurrentView({ type: 'table_data', tableId: newTable.id });
      }
    }

    onClose();
  };

  if (!canEdit) return (
    <div className="fixed inset-0 z-[300] grid place-items-center bg-black/50">
      <div className="rounded bg-white p-5 text-slate-900">
        <p role="alert">{t('actionQueries.denied')}</p>
        <button className="mt-4 rounded border p-2" onClick={onClose}>{t('queries.common.close')}</button>
      </div>
    </div>
  );
  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[300] flex items-center justify-center animate-in fade-in duration-150 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-3xl border border-slate-300 dark:border-slate-800 flex flex-col h-[650px] overflow-hidden text-slate-800 dark:text-slate-100">
        
        {/* Header */}
        <div className="flex justify-between items-center p-5 bg-teal-700 border-b border-teal-800 text-white shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <TableProperties className="text-teal-200" /> {t('queries_ex.make_table_wizard.title')}
            </h2>
            <p className="text-teal-100 text-sm mt-1">
              {t('queries_ex.make_table_wizard.subtitle')}
            </p>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="text-teal-200 hover:text-white transition-colors cursor-pointer p-1 rounded">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 bg-slate-50 dark:bg-slate-950/50 p-6 overflow-y-auto">
          {step === 1 && (
            <div className="space-y-5 animate-in slide-in-from-right-4">
              
              {/* Type toggle: Permanent vs Temporary */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xs">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">
                  {t('queries_ex.make_table_wizard.persistence_label')}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleTemp(false)}
                    className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      !isTemporary
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-2 ring-teal-500/20 font-medium'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Database className={`shrink-0 mt-0.5 ${!isTemporary ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`} size={20} />
                    <div>
                      <div className="font-bold text-sm">{t('queries_ex.make_table_wizard.perm_title')}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('queries_ex.make_table_wizard.perm_desc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleTemp(true)}
                    className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      isTemporary
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/20 font-medium'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Clock className={`shrink-0 mt-0.5 ${isTemporary ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} size={20} />
                    <div>
                      <div className="font-bold text-sm flex items-center gap-1.5">
                        {t('queries_ex.make_table_wizard.temp_title')}
                        <span className="px-1.5 py-0.2 bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 text-[10px] rounded font-mono font-bold">{t('queries_ex.make_table_wizard.temp_badge')}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('queries_ex.make_table_wizard.temp_desc')}
                      </div>
                    </div>
                  </button>
                </div>

                {isTemporary && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-xs">
                    <span className="font-semibold text-slate-600 dark:text-slate-400">{t('queries_ex.make_table_wizard.scope_label')}</span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input 
                        type="radio" 
                        name="tempScope" 
                        checked={tempScope === 'session'} 
                        onChange={() => setTempScope('session')}
                        className="text-amber-600 focus:ring-amber-500 cursor-pointer"
                      />
                      <span>{t('queries_ex.make_table_wizard.scope_session')}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input 
                        type="radio" 
                        name="tempScope" 
                        checked={tempScope === 'transaction'} 
                        onChange={() => setTempScope('transaction')}
                        className="text-amber-600 focus:ring-amber-500 cursor-pointer"
                      />
                      <span>{t('queries_ex.make_table_wizard.scope_transaction')}</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Table Name */}
              {onSaveDefinition && (
                <section className="space-y-3 rounded-lg border border-teal-500/40 p-3 text-sm">
                  <label className="flex items-center gap-2 font-semibold">
                    <input type="checkbox" checked={saveDefinition} disabled={!!definition}
                      onChange={e => setSaveDefinition(e.target.checked)} />
                    {t('actionQueries.save')}
                  </label>
                  {saveDefinition && <>
                    <label className="block">{t('actionQueries.name')}
                      <input className="mt-1 w-full rounded border bg-transparent p-2" value={queryName}
                        placeholder={t('actionQueries.defaultName', { name: newTableName })} onChange={e => setQueryName(e.target.value)} />
                    </label>
                    <label className="block">{t('actionQueries.target')}
                      <select className="mt-1 w-full rounded border p-2 dark:bg-slate-800" value={existing?.id ?? ''}
                        onChange={e => {
                          const target = tables.find(t => t.id === e.target.value);
                          setTargetId(e.target.value);
                          setNewTableName(target?.name ?? makeDefaultName());
                        }}>
                        <option value="">{t('actionQueries.newTable')}</option>
                        {tables.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </label>
                    <label className="block">{t('actionQueries.when')}
                      <select className="mt-1 w-full rounded border p-2 dark:bg-slate-800" value={mode}
                        onChange={e => setMode(e.target.value as MakeTableQuery['mode'])}>
                        {Object.entries(modes).map(([id, title]) => <option value={id} key={id}>{t(title)}</option>)}
                      </select>
                    </label>
                    {(mode === 'replace' || mode === 'recreate') && <label className="flex gap-2">
                      <input type="checkbox" checked={allowEmpty} onChange={e => setAllowEmpty(e.target.checked)} />
                      {t('actionQueries.empty')}
                    </label>}
                    <label className="flex gap-2">
                      <input type="checkbox" checked={directRun} onChange={e => setDirectRun(e.target.checked)} />
                      {t('actionQueries.direct')}
                    </label>
                    <label className="flex gap-2">
                      <input type="checkbox" checked={appendTimestamp} onChange={e => setAppendTimestamp(e.target.checked)} />
                      {t('dialogText.runnerJsConsole.makeTableAppendTimestamp')}
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label>{t('actionQueries.backups')}
                        <select className="mt-1 w-full rounded border p-2 dark:bg-slate-800" value={backup}
                          onChange={e => setBackup(e.target.value as typeof backup)}>
                          {['ask','always','never'].map(id => <option key={id} value={id}>{t('actionQueries.' + id)}</option>)}
                        </select>
                      </label>
                      {backup !== 'never' && <label>{t('actionQueries.keep')}
                        <select className="mt-1 w-full rounded border p-2 dark:bg-slate-800" value={backupLimit}
                          onChange={e => setBackupLimit(Number(e.target.value) as typeof backupLimit)}>
                          {[1,5,10].map(limit => <option key={limit}>{limit}</option>)}
                        </select>
                      </label>}
                    </div>
                    {roles.length > 0 && <fieldset className="space-y-2 border-t pt-2">
                      <legend className="font-semibold">{t('actionQueries.roles')}</legend>
                      <p className="text-xs">{t('actionQueries.roleHint')}</p>
                      <table className="w-full text-center text-xs">
                        <thead><tr><th/><th>{t('actionQueries.run')}</th><th>{t('actionQueries.overwrite')}</th>
                          <th>{t('actionQueries.manageBackups')}</th></tr></thead>
                        <tbody>{roles.filter(role => !['admin', 'administrator'].includes(role.name.toLowerCase())).map(role => {
                          const grant = grants.find(g => g.roleId === role.id && g.roleName === role.name);
                          const labels = { execute: t('actionQueries.run'), overwrite: t('actionQueries.overwrite'), backups: t('actionQueries.manageBackups') };
                          return <tr key={role.id} className="border-t">
                            <th className="p-2 text-left" scope="row">{role.name}</th>
                            {(['execute','overwrite','backups'] as const).map(right => <td key={right}>
                              <input type="checkbox" aria-label={role.name + ' · ' + labels[right]}
                                disabled={right !== 'execute' && !grant?.execute}
                                checked={!!grant?.[right]} onChange={e => setPermission(role, right, e.target.checked)} />
                            </td>)}
                          </tr>;
                        })}</tbody>
                      </table>
                    </fieldset>}
                    {prompts(selectedSourceQuery ?? undefined).map(key => <label key={key} className="block">
                      {t('actionQueries.param', { key })}
                      <input className="ml-2 rounded border bg-transparent p-1" value={defaults[key] ?? ''}
                        onChange={e => setDefaults({ ...defaults, [key]: e.target.value })} />
                    </label>)}
                  </>}
                </section>
              )}
              {!(saveDefinition && existing) && (
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isTemporary ? t('queries_ex.make_table_wizard.new_table_name_temp') : t('queries_ex.make_table_wizard.new_table_name_perm')}
                </label>
                <div className="relative">
                  <input 
                    type="text"
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg p-2.5 text-sm font-semibold focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 outline-none"
                    value={newTableName}
                    onChange={e => setNewTableName(e.target.value)}
                    placeholder={isTemporary ? '#temp_abfrage_ergebnis' : 'Kunden_2026_Archiv'}
                  />
                  {isTemporary && (
                    <span className="absolute right-3 top-2.5 px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 text-xs font-mono font-bold rounded">
                      TEMP
                    </span>
                  )}
                </div>
              </div>
              )}

              {/* Source Type & Source Object */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">{t('queries_ex.make_table_wizard.source_type_label')}</label>
                  <select 
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                    value={sourceType}
                    onChange={e => { setSourceType(e.target.value as any); setSourceId(''); }}
                  >
                    <option value="query">{t('queries_ex.make_table_wizard.source_query')}</option>
                    <option value="table">{t('queries_ex.make_table_wizard.source_table')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">{t('queries_ex.make_table_wizard.select_source_label')}</label>
                  <select 
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none font-medium"
                    value={sourceId}
                    onChange={e => setSourceId(e.target.value)}
                  >
                    <option value="">{t('queries_ex.append_wizard.please_select')}</option>
                    {sourceType === 'table' ? (
                      tables.map(tbl => <option key={tbl.id} value={tbl.id}>{t('queries_ex.delete_wizard.table_option', { name: tbl.name, rows: tbl.data?.length || 0 })}</option>)
                    ) : (
                      queries.map(q => <option key={q.id} value={q.id}>{q.name}</option>)
                    )}
                  </select>
                </div>
              </div>

              {/* SQL Statement Preview Box */}
              {!saveDefinition && <div className="bg-slate-900 text-slate-200 p-3 rounded-lg font-mono text-xs overflow-x-auto border border-slate-800 shadow-inner">
                <div className="text-slate-400 text-[10px] uppercase font-bold flex items-center gap-1.5 mb-1.5">
                  <Code size={12} className="text-teal-400" /> {t('queries_ex.make_table_wizard.sql_preview_label')}
                </div>
                <pre className="text-teal-300 font-mono whitespace-pre-wrap">{generatedSql}</pre>
              </div>}

            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 animate-in slide-in-from-right-4 h-full flex flex-col">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100">{t('queries_ex.make_table_wizard.cols_pk_heading')}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('queries_ex.make_table_wizard.cols_pk_subtitle')}
                  </p>
                </div>
                <span className="text-xs bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-semibold px-2.5 py-1 rounded-full">
                  {t('queries_ex.make_table_wizard.cols_selected_badge', { selected: selectedFieldNames.length, total: availableFields.length })}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xs overflow-hidden flex-1 flex flex-col">
                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700 sticky top-0">
                      <tr>
                        <th className="p-3 text-center w-12 border-r border-slate-200 dark:border-slate-700">{t('queries_ex.make_table_wizard.col_incl')}</th>
                        <th className="p-3 text-left border-r border-slate-200 dark:border-slate-700">{t('queries_ex.make_table_wizard.col_name')}</th>
                        <th className="p-3 text-left border-r border-slate-200 dark:border-slate-700">{t('queries_ex.make_table_wizard.col_type')}</th>
                        <th className="p-3 text-center w-36">{t('queries_ex.make_table_wizard.col_pk')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {availableFields.map(field => {
                        const isSelected = selectedFieldNames.includes(field.name);
                        const isPK = primaryKeyFieldName === field.name;

                        return (
                          <tr key={field.id} className={isSelected ? 'bg-teal-50/30 dark:bg-teal-950/20' : 'bg-slate-50/50 dark:bg-slate-900/50 opacity-60'}>
                            <td className="p-3 text-center border-r border-slate-100 dark:border-slate-800">
                              <input 
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleFieldSelection(field.name)}
                                className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500 cursor-pointer"
                              />
                            </td>
                            <td className="p-3 border-r border-slate-100 dark:border-slate-800 font-semibold text-slate-800 dark:text-slate-200">
                              {field.name}
                            </td>
                            <td className="p-3 border-r border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                              <span className="border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800 font-mono">
                                {field.type}
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => setPrimaryKeyFieldName(isPK ? '' : field.name)}
                                className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 mx-auto transition-colors cursor-pointer ${
                                  isPK 
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/80 dark:text-amber-200 border border-amber-300 dark:border-amber-700' 
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                <Key size={12} className={isPK ? 'text-amber-600 dark:text-amber-300' : ''} /> {isPK ? t('queries_ex.make_table_wizard.pk_set') : t('queries_ex.make_table_wizard.pk_set_btn')}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {!saveDefinition && <div className="flex items-center gap-2 pt-1">
                <input 
                  type="checkbox"
                  id="openAfterCreation"
                  checked={openAfterCreation}
                  onChange={e => setOpenAfterCreation(e.target.checked)}
                  className="rounded text-teal-600 focus:ring-teal-500 cursor-pointer"
                />
                <label htmlFor="openAfterCreation" className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  {t('queries_ex.make_table_wizard.open_after_creation')}
                </label>
              </div>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
          {step === 2 ? (
            <button onClick={() => setStep(1)} className="px-5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium border border-slate-300 dark:border-slate-700 cursor-pointer">
              {t('queries_ex.append_wizard.back')}
            </button>
          ) : (
            <button onClick={onClose} className="px-5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium border border-slate-300 dark:border-slate-700 cursor-pointer">
              {t('queries.common.cancel')}
            </button>
          )}

          {step === 1 && (
            <button 
              onClick={() => setStep(2)}
              disabled={!newTableName.trim() || !sourceId}
              className="bg-teal-600 hover:bg-teal-700 text-white px-6 py-2 rounded-lg font-bold shadow-sm flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {t('queries_ex.append_wizard.next')} <ArrowRight size={18}/>
            </button>
          )}

          {step === 2 && (
            <button 
              onClick={handleExecute}
              disabled={selectedFieldNames.length === 0}
              className={`${
                isTemporary 
                  ? 'bg-amber-600 hover:bg-amber-700' 
                  : 'bg-emerald-600 hover:bg-emerald-700'
              } text-white px-6 py-2 rounded-lg font-bold shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
            >
              <CheckCircle2 size={18}/> {saveDefinition ? t('queries_ex.update_wizard.save_query') : isTemporary ? t('queries_ex.make_table_wizard.create_temp_btn') : t('queries_ex.make_table_wizard.create_perm_btn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

