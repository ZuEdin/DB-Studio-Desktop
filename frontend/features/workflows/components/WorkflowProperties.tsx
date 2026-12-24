import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Node } from '@xyflow/react';
import { Table, Report } from '../../../types/index';
import { 
  Settings, 
  Database, 
  Mail, 
  FileSpreadsheet, 
  Bell, 
  HelpCircle, 
  RotateCcw, 
  Globe, 
  Clock, 
  Code2, 
  Plus, 
  Trash2, 
  Info,
  Sparkles,
  Zap,
  Variable,
  Bug
} from 'lucide-react';
import { 
  WorkflowFieldMapping, 
  WorkflowNodeData,
  WorkflowTriggerConfig,
  WorkflowDatabaseActionConfig,
  WorkflowEmailActionConfig,
  WorkflowExportActionConfig,
  WorkflowNotificationActionConfig,
  WorkflowConditionConfig,
  WorkflowLoopConfig,
  WorkflowApiConfig,
  WorkflowDelayConfig,
  WorkflowJsScriptConfig
} from '../../../types/workflow';
import { CRON_PRESETS, describeCronExpression } from '../../scheduler/utils/cronHelper';

interface WorkflowPropertiesProps {
  node: Node | undefined;
  tables: Table[];
  reports?: Report[];
  onUpdate: (data: any) => void;
}

export const WorkflowProperties: React.FC<WorkflowPropertiesProps> = ({ 
  node, 
  tables, 
  reports = [], 
  onUpdate 
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'config' | 'variables'>('config');

  if (!node) {
    return (
      <div className="w-80 bg-white border-l border-slate-200 flex flex-col shrink-0 items-center justify-center p-8 text-center text-slate-400" id="workflow-properties-empty">
        <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mb-4 border border-slate-100 text-slate-300">
          <Settings size={24} />
        </div>
        <h4 className="font-bold text-slate-700 text-sm">{t('workflows.properties.empty_title')}</h4>
        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
          {t('workflows.properties.empty_desc')}
        </p>
      </div>
    );
  }

  const nodeData = (node.data || {}) as WorkflowNodeData;
  const currentTable = tables.find(t => 
    t.id === nodeData.triggerConfig?.tableId || 
    t.id === nodeData.databaseActionConfig?.targetTableId ||
    t.id === nodeData.loopConfig?.tableId
  );

  const insertVariable = (varName: string) => {
    navigator.clipboard?.writeText(`{{${varName}}}`);
  };

  // ----------------------------------------------------
  // 1. TRIGGER PROPERTIES
  // ----------------------------------------------------
  const renderTriggerProperties = () => {
    const config: WorkflowTriggerConfig = nodeData.triggerConfig || { event: 'onCreate' };
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.trigger.event_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
            value={config.event || 'onCreate'}
            onChange={(e) => onUpdate({ triggerConfig: { ...config, event: e.target.value as any } })}
          >
            <option value="onCreate">{t('workflows.properties.trigger.onCreate')}</option>
            <option value="onUpdate">{t('workflows.properties.trigger.onUpdate')}</option>
            <option value="onDelete">{t('workflows.properties.trigger.onDelete')}</option>
            <option value="onFieldChange">{t('workflows.properties.trigger.onFieldChange')}</option>
            <option value="onSchedule">{t('workflows.properties.trigger.onSchedule')}</option>
            <option value="onManual">{t('workflows.properties.trigger.onManual')}</option>
            <option value="onFormSubmit">{t('workflows.properties.trigger.onFormSubmit')}</option>
          </select>
        </div>

        {config.event !== 'onSchedule' && config.event !== 'onManual' && (
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              {t('workflows.properties.trigger.table_label')}
            </label>
            <select 
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
              value={config.tableId || ''}
              onChange={(e) => onUpdate({ triggerConfig: { ...config, tableId: e.target.value } })}
            >
              <option value="">{t('workflows.properties.trigger.all_tables')}</option>
              {tables.map(tTable => (
                <option key={tTable.id} value={tTable.id}>{t('workflows.properties.trigger.table_option', { name: tTable.name, count: tTable.fields.length })}</option>
              ))}
            </select>
          </div>
        )}

        {config.event === 'onFieldChange' && currentTable && (
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              {t('workflows.properties.trigger.field_label')}
            </label>
            <select 
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
              value={config.fieldId || ''}
              onChange={(e) => onUpdate({ triggerConfig: { ...config, fieldId: e.target.value } })}
            >
              <option value="">{t('workflows.properties.trigger.field_placeholder')}</option>
              {currentTable.fields.map(f => (
                <option key={f.id} value={f.id}>{f.name} ({f.type})</option>
              ))}
            </select>
          </div>
        )}

        {config.event === 'onSchedule' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {t('workflows.properties.trigger.cron_preset_label')}
              </label>
              <select
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none mb-2"
                value={config.cronExpression || '0 8 * * *'}
                onChange={(e) => onUpdate({ triggerConfig: { ...config, cronExpression: e.target.value } })}
              >
                {CRON_PRESETS.map((preset) => (
                  <option key={preset.expression} value={preset.expression}>
                    {preset.label} ({preset.expression})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {t('workflows.properties.trigger.cron_custom_label')}
              </label>
              <input 
                type="text"
                placeholder={t('workflows.properties.trigger.cron_custom_placeholder')}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                value={config.cronExpression || ''}
                onChange={(e) => onUpdate({ triggerConfig: { ...config, cronExpression: e.target.value } })}
              />
              <div className="mt-1.5 p-2 bg-indigo-50/70 border border-indigo-100 rounded text-[11px] text-indigo-900 flex items-start gap-1.5">
                <Info size={13} className="text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{t('workflows.properties.trigger.cron_meaning')}</strong> {describeCronExpression(config.cronExpression || '0 8 * * *')}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ----------------------------------------------------
  // 2. DATABASE ACTION PROPERTIES
  // ----------------------------------------------------
  const renderDatabaseProperties = () => {
    const config: WorkflowDatabaseActionConfig = nodeData.databaseActionConfig || (nodeData.actionConfig as any) || { actionType: 'createRecord' };
    const targetTable = tables.find(t => t.id === config.targetTableId);
    const mappings: WorkflowFieldMapping[] = config.fieldMappings || [];

    const handleAddMapping = (fieldId: string) => {
      const updated = [...mappings, {
        fieldId,
        valueMode: 'variable' as const,
        variableName: `trigger.${fieldId}`
      }];
      onUpdate({ databaseActionConfig: { ...config, fieldMappings: updated } });
    };

    const handleRemoveMapping = (index: number) => {
      const updated = mappings.filter((_, i) => i !== index);
      onUpdate({ databaseActionConfig: { ...config, fieldMappings: updated } });
    };

    const handleUpdateMapping = (index: number, partial: Partial<WorkflowFieldMapping>) => {
      const updated = mappings.map((m, i) => i === index ? { ...m, ...partial } : m);
      onUpdate({ databaseActionConfig: { ...config, fieldMappings: updated } });
    };

    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.db.action_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
            value={config.actionType || 'createRecord'}
            onChange={(e) => onUpdate({ databaseActionConfig: { ...config, actionType: e.target.value as any } })}
          >
            <option value="createRecord">{t('workflows.properties.db.action_create')}</option>
            <option value="updateRecord">{t('workflows.properties.db.action_update')}</option>
            <option value="deleteRecord">{t('workflows.properties.db.action_delete')}</option>
            <option value="calculateField">{t('workflows.properties.db.action_calc')}</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.db.target_table_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
            value={config.targetTableId || ''}
            onChange={(e) => onUpdate({ databaseActionConfig: { ...config, targetTableId: e.target.value } })}
          >
            <option value="">{t('workflows.properties.db.target_table_placeholder')}</option>
            {tables.map(tTable => (
              <option key={tTable.id} value={tTable.id}>{t('workflows.properties.trigger.table_option', { name: tTable.name, count: tTable.fields.length })}</option>
            ))}
          </select>
        </div>

        {/* Create / Update Field Mappings */}
        {(config.actionType === 'createRecord' || config.actionType === 'updateRecord') && targetTable && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {t('workflows.properties.db.mappings_title', { count: mappings.length })}
              </label>
              <select
                className="text-[10px] bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 rounded px-1.5 py-1 outline-none cursor-pointer"
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddMapping(e.target.value);
                    e.target.value = '';
                  }
                }}
                defaultValue=""
              >
                <option value="" disabled>{t('workflows.properties.db.add_field_placeholder')}</option>
                {targetTable.fields.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            {mappings.length === 0 ? (
              <div className="p-3 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400">
                {t('workflows.properties.db.no_mappings')}
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {mappings.map((m, idx) => {
                  const targetField = targetTable.fields.find(f => f.id === m.fieldId);
                  return (
                    <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs">
                      <div className="flex items-center justify-between font-bold text-slate-700">
                        <span>{targetField ? targetField.name : m.fieldId}</span>
                        <button title={t('sharedBtns.remove')}
                          type="button"
                          onClick={() => handleRemoveMapping(idx)}
                          className="text-slate-400 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          className="bg-white border border-slate-200 rounded p-1 text-[11px] outline-none"
                          value={m.valueMode}
                          onChange={(e) => handleUpdateMapping(idx, { valueMode: e.target.value as any })}
                        >
                          <option value="variable">{t('workflows.properties.db.mode_variable')}</option>
                          <option value="formula">{t('workflows.properties.db.mode_formula')}</option>
                          <option value="static">{t('workflows.properties.db.mode_static')}</option>
                        </select>

                        <div className="col-span-2">
                          {m.valueMode === 'variable' && (
                            <input
                              type="text"
                              placeholder="trigger.kunde_name"
                              className="w-full bg-white border border-slate-200 rounded p-1 text-[11px] font-mono outline-none"
                              value={m.variableName || ''}
                              onChange={(e) => handleUpdateMapping(idx, { variableName: e.target.value })}
                            />
                          )}
                          {m.valueMode === 'formula' && (
                            <input
                              type="text"
                              placeholder="[Menge] * [Einzelpreis]"
                              className="w-full bg-white border border-slate-200 rounded p-1 text-[11px] font-mono outline-none"
                              value={m.formulaExpression || ''}
                              onChange={(e) => handleUpdateMapping(idx, { formulaExpression: e.target.value })}
                            />
                          )}
                          {m.valueMode === 'static' && (
                            <input
                              type="text"
                              placeholder={t('workflows.properties.db.static_placeholder')}
                              className="w-full bg-white border border-slate-200 rounded p-1 text-[11px] outline-none"
                              value={m.staticValue || ''}
                              onChange={(e) => handleUpdateMapping(idx, { staticValue: e.target.value })}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Calculate Formula Field */}
        {config.actionType === 'calculateField' && targetTable && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {t('workflows.properties.db.calc_target_col')}
              </label>
              <select 
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
                value={config.targetFieldId || ''}
                onChange={(e) => onUpdate({ databaseActionConfig: { ...config, targetFieldId: e.target.value } })}
              >
                <option value="">{t('workflows.properties.db.calc_col_placeholder')}</option>
                {targetTable.fields.map(f => (
                  <option key={f.id} value={f.id}>{f.name} ({f.type})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {t('workflows.properties.db.calc_formula_label')}
              </label>
              <textarea 
                rows={2}
                placeholder="[Menge] * [Einzelpreis] * (1 - [Rabatt]/100)"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                value={config.formula || ''}
                onChange={(e) => onUpdate({ databaseActionConfig: { ...config, formula: e.target.value } })}
              />
            </div>
            
            <div className="flex flex-wrap gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => onUpdate({ databaseActionConfig: { ...config, formula: (config.formula || '') + 'ROUND([Betrag], 2)' } })}
                className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 rounded font-mono"
              >
                ROUND()
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ databaseActionConfig: { ...config, formula: (config.formula || '') + 'CONCAT([Vorname], " ", [Nachname])' } })}
                className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 rounded font-mono"
              >
                CONCAT()
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ databaseActionConfig: { ...config, formula: (config.formula || '') + 'IF([Status] == "Bezahlt", 100, 0)' } })}
                className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 rounded font-mono"
              >
                IF()
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ----------------------------------------------------
  // 3. EMAIL ACTION PROPERTIES
  // ----------------------------------------------------
  const renderEmailProperties = () => {
    const config = (nodeData.emailActionConfig || (nodeData.actionConfig as any) || {}) as WorkflowEmailActionConfig & { emailTo?: string; emailSubject?: string };

    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.email.to_label')}
          </label>
          <input 
            type="text"
            placeholder={t('workflows.properties.email.to_placeholder')}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 outline-none"
            value={config.to || config.emailTo || ''}
            onChange={(e) => onUpdate({ emailActionConfig: { ...config, to: e.target.value } })}
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.email.subject_label')}
          </label>
          <input 
            type="text"
            placeholder={t('workflows.properties.email.subject_placeholder')}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
            value={config.subject || config.emailSubject || ''}
            onChange={(e) => onUpdate({ emailActionConfig: { ...config, subject: e.target.value } })}
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.email.body_label')}
          </label>
          <textarea 
            rows={4}
            placeholder={t('workflows.properties.email.body_placeholder')}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none leading-relaxed"
            value={config.body || ''}
            onChange={(e) => onUpdate({ emailActionConfig: { ...config, body: e.target.value } })}
          />
        </div>

        <div className="pt-2 border-t border-slate-100">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input 
              type="checkbox"
              checked={Boolean(config.includeAttachment)}
              onChange={(e) => onUpdate({ emailActionConfig: { ...config, includeAttachment: e.target.checked } })}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <span className="font-medium">{t('workflows.properties.email.attachment_label')}</span>
          </label>
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 4. EXPORT ACTION PROPERTIES
  // ----------------------------------------------------
  const renderExportProperties = () => {
    const config: WorkflowExportActionConfig = nodeData.exportActionConfig || { exportType: 'excel', sourceType: 'table', sourceId: '' };

    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.export.format_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-purple-500 outline-none"
            value={config.exportType || 'excel'}
            onChange={(e) => onUpdate({ exportActionConfig: { ...config, exportType: e.target.value as any } })}
          >
            <option value="excel">{t('workflows.properties.export.format_excel')}</option>
            <option value="pdf">{t('workflows.properties.export.format_pdf')}</option>
            <option value="csv">{t('workflows.properties.export.format_csv')}</option>
            <option value="json">{t('workflows.properties.export.format_json')}</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.export.source_label')}
          </label>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <button
              type="button"
              onClick={() => onUpdate({ exportActionConfig: { ...config, sourceType: 'table' } })}
              className={`p-1.5 text-xs rounded border font-medium ${config.sourceType === 'table' ? 'bg-purple-50 border-purple-300 text-purple-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
            >
              {t('workflows.properties.export.source_table')}
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ exportActionConfig: { ...config, sourceType: 'report' } })}
              className={`p-1.5 text-xs rounded border font-medium ${config.sourceType === 'report' ? 'bg-purple-50 border-purple-300 text-purple-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
            >
              {t('workflows.properties.export.source_report')}
            </button>
          </div>

          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-purple-500 outline-none"
            value={config.sourceId || ''}
            onChange={(e) => onUpdate({ exportActionConfig: { ...config, sourceId: e.target.value } })}
          >
            <option value="">{t('workflows.properties.export.source_placeholder')}</option>
            {config.sourceType === 'table' ? (
              tables.map(tTable => <option key={tTable.id} value={tTable.id}>{tTable.name}</option>)
            ) : (
              reports.map(r => <option key={r.id} value={r.id}>{r.name}</option>)
            )}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.export.filename_label')}
          </label>
          <input 
            type="text"
            placeholder="Export_{{date}}_{{trigger.id}}"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-purple-500 outline-none"
            value={config.fileName || ''}
            onChange={(e) => onUpdate({ exportActionConfig: { ...config, fileName: e.target.value } })}
          />
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 5. NOTIFICATION ACTION PROPERTIES
  // ----------------------------------------------------
  const renderNotificationProperties = () => {
    const config: WorkflowNotificationActionConfig = nodeData.notificationActionConfig || { type: 'toast', toastType: 'success', message: '' };

    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.notification.type_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-teal-500 outline-none"
            value={config.type || 'toast'}
            onChange={(e) => onUpdate({ notificationActionConfig: { ...config, type: e.target.value as any } })}
          >
            <option value="toast">{t('workflows.properties.notification.type_toast')}</option>
            <option value="messageBox">{t('workflows.properties.notification.type_dialog')}</option>
          </select>
        </div>

        {config.type === 'toast' && (
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              {t('workflows.properties.notification.toast_type_label')}
            </label>
            <select 
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-teal-500 outline-none"
              value={config.toastType || 'success'}
              onChange={(e) => onUpdate({ notificationActionConfig: { ...config, toastType: e.target.value as any } })}
            >
              <option value="success">{t('workflows.properties.notification.toast_success')}</option>
              <option value="info">{t('workflows.properties.notification.toast_info')}</option>
              <option value="warning">{t('workflows.properties.notification.toast_warning')}</option>
              <option value="error">{t('workflows.properties.notification.toast_error')}</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.notification.message_label')}
          </label>
          <input 
            type="text"
            placeholder={t('workflows.properties.notification.message_placeholder')}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-teal-500 outline-none"
            value={config.message || ''}
            onChange={(e) => onUpdate({ notificationActionConfig: { ...config, message: e.target.value } })}
          />
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 6. CONDITION PROPERTIES (IF / ELSE)
  // ----------------------------------------------------
  const renderConditionProperties = () => {
    const config: WorkflowConditionConfig = nodeData.conditionConfig || { operator: 'eq' };
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.condition.field_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
            value={config.fieldId || ''}
            onChange={(e) => onUpdate({ conditionConfig: { ...config, fieldId: e.target.value } })}
          >
            <option value="">{t('workflows.properties.condition.field_placeholder')}</option>
            {tables.flatMap(tTable => tTable.fields.map(f => (
              <option key={`${tTable.id}-${f.id}`} value={f.id}>{tTable.name}.{f.name} ({f.type})</option>
            )))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              {t('workflows.properties.condition.operator_label')}
            </label>
            <select 
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none"
              value={config.operator || 'eq'}
              onChange={(e) => onUpdate({ conditionConfig: { ...config, operator: e.target.value as any } })}
            >
              <option value="eq">{t('workflows.properties.condition.op_eq')}</option>
              <option value="neq">{t('workflows.properties.condition.op_neq')}</option>
              <option value="gt">{t('workflows.properties.condition.op_gt')}</option>
              <option value="gte">{t('workflows.properties.condition.op_gte')}</option>
              <option value="lt">{t('workflows.properties.condition.op_lt')}</option>
              <option value="lte">{t('workflows.properties.condition.op_lte')}</option>
              <option value="contains">{t('workflows.properties.condition.op_contains')}</option>
              <option value="notContains">{t('workflows.properties.condition.op_notContains')}</option>
              <option value="startsWith">{t('workflows.properties.condition.op_startsWith')}</option>
              <option value="endsWith">{t('workflows.properties.condition.op_endsWith')}</option>
              <option value="isEmpty">{t('workflows.properties.condition.op_isEmpty')}</option>
              <option value="isNotEmpty">{t('workflows.properties.condition.op_isNotEmpty')}</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              {t('workflows.properties.condition.value_label')}
            </label>
            <input 
              type="text"
              placeholder={t('workflows.properties.condition.value_placeholder')}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-amber-500 outline-none font-mono"
              value={config.value || ''}
              onChange={(e) => onUpdate({ conditionConfig: { ...config, value: e.target.value } })}
            />
          </div>
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 7. LOOP PROPERTIES
  // ----------------------------------------------------
  const renderLoopProperties = () => {
    const config: WorkflowLoopConfig = nodeData.loopConfig || {};
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.loop.source_table_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-medium focus:ring-2 focus:ring-orange-500 outline-none"
            value={config.tableId || ''}
            onChange={(e) => onUpdate({ loopConfig: { ...config, tableId: e.target.value } })}
          >
            <option value="">{t('workflows.properties.loop.table_placeholder')}</option>
            {tables.map(tTable => <option key={tTable.id} value={tTable.id}>{t('workflows.properties.loop.table_rows', { name: tTable.name, count: tTable.data?.length || 0 })}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.loop.var_name_label')}
          </label>
          <input 
            type="text"
            placeholder="item"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-orange-500 outline-none"
            value={config.variableName || 'item'}
            onChange={(e) => onUpdate({ loopConfig: { ...config, variableName: e.target.value } })}
          />
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 8. API PROPERTIES
  // ----------------------------------------------------
  const renderApiProperties = () => {
    const config: WorkflowApiConfig = nodeData.apiConfig || { method: 'POST', url: '' };
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.api.method_label')}
          </label>
          <select 
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono font-bold focus:ring-2 focus:ring-sky-500 outline-none"
            value={config.method || 'POST'}
            onChange={(e) => onUpdate({ apiConfig: { ...config, method: e.target.value as any } })}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.api.url_label')}
          </label>
          <input 
            type="text"
            placeholder="https://api.domain.com/v1/webhook"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-sky-500 outline-none"
            value={config.url || ''}
            onChange={(e) => onUpdate({ apiConfig: { ...config, url: e.target.value } })}
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.api.body_label')}
          </label>
          <textarea 
            rows={3}
            placeholder='{ "id": "{{trigger.id}}", "event": "order_paid" }'
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-sky-500 outline-none"
            value={config.body || ''}
            onChange={(e) => onUpdate({ apiConfig: { ...config, body: e.target.value } })}
          />
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 9. DELAY PROPERTIES
  // ----------------------------------------------------
  const renderDelayProperties = () => {
    const config: WorkflowDelayConfig = nodeData.delayConfig || { seconds: 5 };
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.delay.seconds_label')}
          </label>
          <input 
            type="number"
            min={1}
            max={3600}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-bold focus:ring-2 focus:ring-slate-400 outline-none"
            value={config.seconds || 5}
            onChange={(e) => onUpdate({ delayConfig: { ...config, seconds: Number(e.target.value) } })}
          />
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // 10. SCRIPT PROPERTIES
  // ----------------------------------------------------
  const renderScriptProperties = () => {
    const config: WorkflowJsScriptConfig = nodeData.jsScriptConfig || { code: '// JavaScript Sandbox Code\nconsole.log("Record:", context.trigger);' };
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            {t('workflows.properties.script.code_label')}
          </label>
          <textarea 
            rows={6}
            className="w-full bg-slate-900 text-emerald-400 border border-slate-800 rounded-lg p-2 text-xs font-mono focus:ring-2 focus:ring-pink-500 outline-none"
            value={config.code || ''}
            onChange={(e) => onUpdate({ jsScriptConfig: { ...config, code: e.target.value } })}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="w-80 bg-white border-l border-slate-200 flex flex-col shrink-0 overflow-y-auto" id="workflow-properties-panel">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
        <div className="flex items-center gap-2">
          <Settings size={16} className="text-indigo-600" />
          <h3 className="font-bold text-slate-800 text-sm">{t('workflows.properties.header_title')}</h3>
        </div>
        <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-bold">
          {node.type}
        </span>
      </div>

      {/* Tabs: Config vs Variables Helper */}
      <div className="flex border-b border-slate-100 text-xs font-bold px-4 pt-2">
        <button
          onClick={() => setActiveTab('config')}
          className={`pb-2 px-2 border-b-2 transition-colors ${activeTab === 'config' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
        >
          {t('workflows.properties.tab_config')}
        </button>
        <button
          onClick={() => setActiveTab('variables')}
          className={`pb-2 px-2 border-b-2 transition-colors flex items-center gap-1 ${activeTab === 'variables' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
        >
          <Variable size={13} />
          <span>{t('workflows.properties.tab_variables')}</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-5 flex-1">
        {activeTab === 'config' ? (
          <>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {t('workflows.properties.node_label')}
              </label>
              <input 
                type="text"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                value={nodeData.label || ''}
                onChange={(e) => onUpdate({ label: e.target.value })}
              />
            </div>

            {/* Debugger Breakpoint Toggle */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm flex items-center justify-center ${nodeData.hasBreakpoint ? 'bg-rose-600' : 'bg-slate-300'}`}>
                  {nodeData.hasBreakpoint && <span className="w-1 h-1 rounded-full bg-white" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>{t('workflows.properties.bp_title')}</span>
                    {nodeData.hasBreakpoint && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 bg-rose-100 text-rose-700 rounded">{t('workflows.properties.bp_active')}</span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">{t('workflows.properties.bp_desc')}</div>
                </div>
              </div>
              <button title={t('sharedBtns.breakpoint')}
                type="button"
                onClick={() => onUpdate({ hasBreakpoint: !nodeData.hasBreakpoint })}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${nodeData.hasBreakpoint ? 'bg-rose-600' : 'bg-slate-300'}`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${nodeData.hasBreakpoint ? 'translate-x-4' : 'translate-x-0'}`}
                />
              </button>
            </div>

            <div className="pt-2">
              {node.type === 'triggerNode' && renderTriggerProperties()}
              {(node.type === 'databaseActionNode' || node.type === 'actionNode') && renderDatabaseProperties()}
              {node.type === 'emailActionNode' && renderEmailProperties()}
              {(node.type === 'exportActionNode' || node.type === 'uploadNode') && renderExportProperties()}
              {node.type === 'notificationActionNode' && renderNotificationProperties()}
              {node.type === 'conditionNode' && renderConditionProperties()}
              {node.type === 'loopNode' && renderLoopProperties()}
              {node.type === 'apiNode' && renderApiProperties()}
              {node.type === 'delayNode' && renderDelayProperties()}
              {node.type === 'scriptNode' && renderScriptProperties()}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="p-2.5 bg-indigo-50/60 border border-indigo-100 rounded-lg text-xs text-indigo-900 leading-relaxed">
              <span className="font-bold block mb-1">{t('workflows.properties.vars_help_title')}</span>
              {t('workflows.properties.vars_help_desc')}
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">{t('workflows.properties.vars_system')}</div>
              <div className="flex flex-wrap gap-1">
                {['date', 'time', 'now', 'uuid'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertVariable(v)}
                    className="px-2 py-1 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 font-mono text-[11px] rounded transition-colors"
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </div>

            {currentTable && (
              <div className="space-y-2">
                <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                  {t('workflows.properties.vars_table_fields', { name: currentTable.name })}
                </div>
                <div className="flex flex-wrap gap-1">
                  {currentTable.fields.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => insertVariable(`trigger.${f.id}`)}
                      className="px-2 py-1 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-mono text-[11px] rounded transition-colors"
                      title={f.name}
                    >
                      {`{{trigger.${f.id}}}`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 flex items-center justify-between">
        <span>{t('workflows.properties.footer_node_id', { id: node.id.slice(0, 8) })}</span>
        <span>{t('workflows.properties.footer_pos', { x: Math.round(node.position.x), y: Math.round(node.position.y) })}</span>
      </div>
    </div>
  );
};
