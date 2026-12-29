import { executeActionQuery } from '../utils/queryExecution';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, UpdateQuery, Criterion } from '../../../types/index';
import { X, RefreshCw, AlertTriangle, Plus, Filter, Database, Trash2 } from 'lucide-react';

interface UpdateQueryWizardProps {
  tables: Table[];
  onSave: (query: UpdateQuery) => void;
  onClose: () => void;
}

export const UpdateQueryWizard: React.FC<UpdateQueryWizardProps> = ({ tables, onSave, onClose }) => {
  const { t } = useTranslation();
  const [queryName, setQueryName] = useState(t('queries_ex.update_wizard.default_name'));
  const [tableId, setTableId] = useState('');
  
  // Mapping: fieldId -> newValueExpression
  const [updateMap, setUpdateMap] = useState<Record<string, string>>({});
  const [criteria, setCriteria] = useState<Criterion[]>([]);

  const [allowAllRows, setAllowAllRows] = useState(false);
  const selectedTable = tables.find(t => t.id === tableId);

  const addCriterion = () => {
      if (!selectedTable?.fields.length) return;
      setAllowAllRows(false);
      setCriteria([...criteria, {
          id: crypto.randomUUID(),
          fieldId: selectedTable.fields[0].id,
          operator: '=',
          value: ''
      }]);
  };

  const removeCriterion = (id: string) => {
      setCriteria(criteria.filter(c => c.id !== id));
  };

  const updateCriterion = (id: string, key: keyof Criterion, val: string) => {
      setCriteria(criteria.map(c => c.id === id ? { ...c, [key]: val } : c));
  };

  const handleUpdateMapChange = (fieldId: string, val: string) => {
      setUpdateMap(prev => {
          const next = { ...prev };
          if (!val) {
              delete next[fieldId];
          } else {
              next[fieldId] = val;
          }
          return next;
      });
  };

  const draft: UpdateQuery = {
    id: 'preview', name: queryName, type: 'UPDATE', targetTableId: tableId,
    updateMap, criteria, allowAllRows: !criteria.length && allowAllRows
  };
  const preview = selectedTable ? executeActionQuery(draft, [selectedTable], []) : null;
  const previewCount = preview?.affectedRows ?? 0;
  const handleExecute = () => {
    if (!selectedTable || !preview || preview.error || !queryName.trim()) return;
    onSave({ ...draft, id: crypto.randomUUID() });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl border border-slate-300 flex flex-col h-[700px] overflow-hidden">
        
        {/* Header */}
        <div className="flex justify-between items-center p-5 bg-blue-700 border-b border-blue-800 text-white shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2"> 
              <RefreshCw className="text-blue-200"/> {t('queries_ex.update_wizard.title')}
            </h2>
            <p className="text-blue-100 text-sm mt-1">{t('queries_ex.update_wizard.subtitle')}</p>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="text-blue-200 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 bg-slate-50 p-6 overflow-y-auto">
            <div className="space-y-6">
                
                {/* Abfrage Name */}
                <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2 uppercase">{t('queries_ex.update_wizard.query_name_label')}</label>
                    <input 
                        type="text" 
                        className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={queryName}
                        onChange={e => setQueryName(e.target.value)}
                        placeholder={t('queries_ex.update_wizard.query_name_placeholder')}
                    />
                </div>

                {/* Table Selection */}
                <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2 uppercase">{t('queries_ex.update_wizard.target_table')}</label>
                    <select 
                        className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={tableId}
                        onChange={e => { 
                            setTableId(e.target.value); setAllowAllRows(false);
                            setCriteria([]); 
                            setUpdateMap({}); 
                        }}
                    >
                        <option value="">{t('queries_ex.append_wizard.please_select')}</option>
                        {tables.map(tbl => <option key={tbl.id} value={tbl.id}>{t('queries_ex.delete_wizard.table_option', { name: tbl.name, rows: tbl.data?.length || 0 })}</option>)}
                    </select>
                </div>

                {selectedTable && (
                    <div className="animate-in slide-in-from-right-2 space-y-8">
                        {/* Update Fields (SET) */}
                        <div>
                            <label className="block text-sm font-bold text-slate-700 uppercase flex items-center gap-2 mb-2">
                                <Database size={14}/> {t('queries_ex.update_wizard.set_label')}
                            </label>
                            <div className="bg-white p-4 rounded border border-slate-200 shadow-sm max-h-64 overflow-y-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-left text-slate-500 border-b">
                                            <th className="pb-2 font-semibold">{t('queries_ex.update_wizard.col_field')}</th>
                                            <th className="pb-2 font-semibold">{t('queries_ex.update_wizard.col_new_value')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {selectedTable.fields.map(f => {
                                            const isPK = f.isPrimaryKey || f.isAutoIncrement;
                                            return (
                                                <tr key={f.id}>
                                                    <td className="py-2 pr-4 font-medium text-slate-700 flex items-center gap-1.5">
                                                        {isPK && <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-200">🔑 PK</span>}
                                                        {f.name}
                                                    </td>
                                                    <td className="py-2">
                                                        <input 
                                                            type="text" 
                                                            className="w-full border border-slate-300 rounded p-1.5 focus:border-blue-500 outline-none"
                                                            placeholder={t('queries_ex.update_wizard.value_placeholder')}
                                                            value={updateMap[f.id] || ''}
                                                            onChange={e => handleUpdateMapChange(f.id, e.target.value)}
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Criteria (WHERE) */}
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="block text-sm font-bold text-slate-700 uppercase flex items-center gap-2">
                                    <Filter size={14}/> {t('queries_ex.delete_wizard.criteria_label')}
                                </label>
                                <button onClick={addCriterion} className="text-xs bg-white border border-slate-300 px-2 py-1 rounded hover:bg-slate-50 flex items-center gap-1">
                                    <Plus size={12}/> {t('queries_ex.delete_wizard.add_criterion')}
                                </button>
                            </div>
                            <div className="space-y-2 bg-white p-4 rounded border border-slate-200 shadow-sm min-h-[100px]">
                                {criteria.length === 0 && (
                                    <label className="flex items-center gap-2 text-sm text-red-700">
                                    <input type="checkbox" checked={allowAllRows} onChange={e => setAllowAllRows(e.target.checked)} />
                                    {t('queries_ex.update_wizard.no_restrictions')}
                                </label>
                                )}
                                
                                {criteria.map((crit, idx) => (
                                    <div key={crit.id} className="flex gap-2 items-center">
                                        <span className="text-xs font-bold text-slate-400 w-6 text-right">{idx === 0 ? t('queries_ex.delete_wizard.where_kw') : t('queries_ex.delete_wizard.and_kw')}</span>
                                        <select 
                                            className="border rounded p-1.5 text-sm w-1/3"
                                            value={crit.fieldId}
                                            onChange={e => updateCriterion(crit.id, 'fieldId', e.target.value)}
                                        >
                                            {selectedTable.fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                        </select>
                                        <select 
                                            className="border rounded p-1.5 text-sm w-28"
                                            value={crit.operator}
                                            onChange={e => updateCriterion(crit.id, 'operator', e.target.value)}
                                        >
                                            <option value="=">=</option>
                                            <option value="!=">!=</option>
                                            <option value=">">&gt;</option>
                                            <option value="<">&lt;</option>
                                            <option value=">=">&ge;</option>
                                            <option value="<=">&le;</option>
                                            <option value="contains">{t('queries_ex.delete_wizard.op_contains')}</option>
                                            <option value="between">{t('queries_ex.delete_wizard.op_between')}</option>
                                        </select>
                                        <input 
                                            type="text" 
                                            className="border rounded p-1.5 text-sm flex-1"
                                            placeholder={crit.operator === 'between' ? t('queries_ex.delete_wizard.between_placeholder') : t('queries_ex.delete_wizard.value_placeholder')}
                                            value={crit.value}
                                            onChange={e => updateCriterion(crit.id, 'value', e.target.value)}
                                        />
                                        <button title={t('backend.common.delete')} onClick={() => removeCriterion(crit.id)} className="text-slate-400 hover:text-red-500"><Trash2 size={16}/></button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>

        {/* Footer */}
        <div className="p-5 bg-white border-t border-slate-200 flex justify-between shrink-0">
            <button onClick={onClose} className="px-6 py-2 text-slate-600 hover:bg-slate-100 rounded font-medium border border-slate-300">
                {t('queries.common.cancel')}
            </button>
            
            {preview?.error && <span role="alert" className="text-sm text-red-700">{preview.error}</span>}
            {preview && !preview.error && <span className="text-sm">{t('queries.action_runner.dry_run_msg', { count: previewCount })}</span>}
            <button 
                onClick={handleExecute} 
                disabled={!preview || !!preview.error || !queryName.trim()}
                className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-2 rounded font-bold shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <RefreshCw size={18}/> {t('queries_ex.update_wizard.save_query')}
            </button>
        </div>
      </div>
    </div>
  );
};
