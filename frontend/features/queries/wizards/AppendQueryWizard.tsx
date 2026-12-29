
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, Field, InsertQuery, Criterion } from '../../../types/index';
import { X, ArrowRight, CopyPlus, CheckCircle2, AlertCircle, Plus, Trash2, Filter } from 'lucide-react';

interface AppendQueryWizardProps {
  tables: Table[];
  onExecute: (sourceTable: Table, targetTable: Table, mapping: Record<string, string>) => void;
  onSave?: (query: InsertQuery) => void;
  onClose: () => void;
}

export const AppendQueryWizard: React.FC<AppendQueryWizardProps> = ({ tables, onExecute, onSave, onClose }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [queryName, setQueryName] = useState(t('queries_ex.append_wizard.default_name'));
  const [sourceTableId, setSourceTableId] = useState('');
  const [targetTableId, setTargetTableId] = useState('');
  
  // Mapping: TargetFieldId -> SourceFieldId
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});
  const [criteria, setCriteria] = useState<Criterion[]>([]);

  const sourceTable = tables.find(t => t.id === sourceTableId);
  const targetTable = tables.find(t => t.id === targetTableId);

  // Auto-Match fields by name on selection
  useEffect(() => {
      if (sourceTable && targetTable) {
          const initialMap: Record<string, string> = {};
          targetTable.fields.forEach(targetField => {
              if (targetField.isAutoIncrement) return; // Skip ID
              
              // Try exact match
              const match = sourceTable.fields.find(f => f.name.toLowerCase() === targetField.name.toLowerCase());
              if (match) {
                  // Check simple type compatibility
                  if (isCompatible(match.type, targetField.type)) {
                      initialMap[targetField.id] = match.id;
                  }
              }
          });
          setFieldMapping(initialMap);
      }
  }, [sourceTableId, targetTableId]);

  const isCompatible = (sourceType: string, targetType: string) => {
      if (sourceType === targetType) return true;
      if (targetType === 'VARCHAR' || targetType === 'TEXT') return true; // Can map anything to string
      return false;
  };

  const handleExecute = () => {
      if (!sourceTable || !targetTable) return;
      if (onSave) {
          onSave({
              id: crypto.randomUUID(),
              type: 'INSERT',
              name: queryName,
              sourceTableId: sourceTable.id,
              targetTableId: targetTable.id,
              fieldMapping,
              criteria: criteria.length > 0 ? criteria : undefined,
              allowAllRows: criteria.length === 0 ? true : false,
          });
      } else {
          onExecute(sourceTable, targetTable, fieldMapping);
      }
      onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl border border-slate-300 flex flex-col h-[600px] overflow-hidden">
        
        {/* Header */}
        <div className="flex justify-between items-center p-5 bg-blue-700 border-b border-blue-800 text-white shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
               <CopyPlus className="text-blue-200"/> {t('queries_ex.append_wizard.title')}
            </h2>
            <p className="text-blue-100 text-sm mt-1">{t('queries_ex.append_wizard.subtitle')}</p>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="text-blue-200 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 bg-slate-50 p-8 overflow-y-auto">
            
            {step === 1 && (
                <div className="space-y-8 animate-in slide-in-from-right-4">
                    <div className="grid grid-cols-[1fr_auto_1fr] gap-4 items-center">
                        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
                            <label className="block text-sm font-bold text-slate-700 mb-2 uppercase">{t('queries_ex.append_wizard.from_source')}</label>
                            <select 
                                className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                value={sourceTableId}
                                onChange={e => setSourceTableId(e.target.value)}
                            >
                                <option value="">{t('queries_ex.append_wizard.please_select')}</option>
                                {tables.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                            {sourceTable && (
                                <div className="mt-2 text-xs text-slate-500">
                                    {t('queries_ex.append_wizard.table_meta', { fields: sourceTable.fields.length, rows: sourceTable.data?.length || 0 })}
                                </div>
                            )}
                        </div>

                        <div className="text-slate-400">
                            <ArrowRight size={32} />
                        </div>

                        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
                            <label className="block text-sm font-bold text-slate-700 mb-2 uppercase">{t('queries_ex.append_wizard.to_target')}</label>
                            <select 
                                className="w-full border border-slate-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                value={targetTableId}
                                onChange={e => setTargetTableId(e.target.value)}
                            >
                                <option value="">{t('queries_ex.append_wizard.please_select')}</option>
                                {tables.filter(t => t.id !== sourceTableId).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                            {targetTable && (
                                <div className="mt-2 text-xs text-slate-500">
                                    {t('queries_ex.append_wizard.table_meta', { fields: targetTable.fields.length, rows: targetTable.data?.length || 0 })}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg flex items-start gap-3">
                        <AlertCircle className="text-blue-600 shrink-0 mt-0.5" size={20}/>
                        <p className="text-sm text-blue-800 leading-relaxed">
                            <strong>{t('queries_ex.append_wizard.hint_title')}</strong> {t('queries_ex.append_wizard.hint_desc')}
                        </p>
                    </div>
                </div>
            )}

            {step === 2 && sourceTable && targetTable && (
                <div className="animate-in slide-in-from-right-4 h-full flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-slate-700">{t('queries_ex.append_wizard.mapping_heading')}</h3>
                        <span className="text-xs bg-slate-200 px-2 py-1 rounded text-slate-600">
                            {t('queries_ex.append_wizard.mapping_badge', { source: sourceTable.name, target: targetTable.name })}
                        </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden flex-1">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-100 text-slate-500 font-semibold border-b">
                                <tr>
                                    <th className="p-3 text-left w-1/2 border-r">{t('queries_ex.append_wizard.col_target', { name: targetTable.name })}</th>
                                    <th className="p-3 text-left w-1/2">{t('queries_ex.append_wizard.col_source', { name: sourceTable.name })}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {targetTable.fields.map(targetField => {
                                    const selectedSourceId = fieldMapping[targetField.id] || '';
                                    const isMapped = !!selectedSourceId;
                                    const isPK = targetField.isPrimaryKey || targetField.isAutoIncrement;

                                    return (
                                        <tr key={targetField.id} className={isMapped ? 'bg-green-50/30' : 'bg-white'}>
                                            <td className="p-3 border-r border-slate-100 font-medium text-slate-700 flex items-center gap-2">
                                                {isPK && <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-200">🔑 PK</span>}
                                                {targetField.name}
                                                <span className="text-[10px] text-slate-400 font-normal border px-1 rounded bg-slate-50">{targetField.type}</span>
                                                {targetField.allowNull === false && <span className="text-red-500 text-[10px] ml-auto">{t('queries_ex.append_wizard.required_badge')}</span>}
                                            </td>
                                            <td className="p-3">
                                                <div className="flex gap-2">
                                                    <select 
                                                        className={`flex-1 border rounded p-1.5 outline-none transition-colors ${isMapped ? 'border-green-300 bg-white text-green-900 font-medium' : 'border-slate-300 text-slate-500'}`}
                                                        value={selectedSourceId.startsWith('CONST:') ? 'CUSTOM' : selectedSourceId}
                                                        onChange={e => {
                                                            const val = e.target.value;
                                                            if (val === 'CUSTOM') {
                                                                setFieldMapping({...fieldMapping, [targetField.id]: 'CONST:'});
                                                            } else {
                                                                setFieldMapping({...fieldMapping, [targetField.id]: val});
                                                            }
                                                        }}
                                                    >
                                                        <option value="">{t('queries_ex.append_wizard.ignore_auto')}</option>
                                                        <option value="CUSTOM">{t('queries_ex.append_wizard.custom_const')}</option>
                                                        {sourceTable.fields.map(sf => (
                                                            <option key={sf.id} value={sf.id}>
                                                                {sf.name} ({sf.type})
                                                            </option>
                                                        ))}
                                                    </select>
                                                    {selectedSourceId.startsWith('CONST:') && (
                                                        <input 
                                                            type="text"
                                                            placeholder={t('queries_ex.append_wizard.const_placeholder')}
                                                            value={selectedSourceId.substring(6)}
                                                            onChange={e => setFieldMapping({...fieldMapping, [targetField.id]: `CONST:${e.target.value}`})}
                                                            className="w-40 border border-blue-300 bg-blue-50/50 rounded px-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                        />
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    
                    {/* A5: Optionaler Quell-Filter für Anfügeabfragen */}
                    <div className="mt-4 bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <Filter size={13} className="text-blue-600" />
                                {t('queries_ex.delete_wizard.criteria_label')}
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!sourceTable.fields.length) return;
                                    setCriteria([...criteria, { id: crypto.randomUUID(), fieldId: sourceTable.fields[0].id, operator: '=', value: '' }]);
                                }}
                                className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold cursor-pointer"
                            >
                                <Plus size={12} /> {t('queries_ex.delete_wizard.add_criterion')}
                            </button>
                        </div>
                        {criteria.map(crit => (
                            <div key={crit.id} className="flex items-center gap-2 text-xs">
                                <select
                                    className="border border-slate-300 rounded p-1.5 flex-1"
                                    value={crit.fieldId}
                                    onChange={e => setCriteria(criteria.map(c => c.id === crit.id ? { ...c, fieldId: e.target.value } : c))}
                                >
                                    {sourceTable.fields.map(sf => <option key={sf.id} value={sf.id}>{sf.name}</option>)}
                                </select>
                                <select
                                    className="border border-slate-300 rounded p-1.5 w-28"
                                    value={crit.operator}
                                    onChange={e => setCriteria(criteria.map(c => c.id === crit.id ? { ...c, operator: e.target.value } : c))}
                                >
                                    <option value="=">=</option>
                                    <option value="!=">!=</option>
                                    <option value=">">&gt;</option>
                                    <option value=">=">&gt;=</option>
                                    <option value="<">&lt;</option>
                                    <option value="<=">&lt;=</option>
                                    <option value="contains">{t('queries_ex.delete_wizard.op_contains')}</option>
                                </select>
                                <input
                                    type="text"
                                    className="border border-slate-300 rounded p-1.5 flex-1"
                                    placeholder={t('queries_ex.update_wizard.value_placeholder')}
                                    value={crit.value}
                                    onChange={e => setCriteria(criteria.map(c => c.id === crit.id ? { ...c, value: e.target.value } : c))}
                                />
                                <button
                                    type="button"
                                    title={t('tables.common.delete')}
                                    onClick={() => setCriteria(criteria.filter(c => c.id !== crit.id))}
                                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 text-right text-xs text-slate-500">
                        {t('queries_ex.append_wizard.rows_to_append', { count: sourceTable.data?.length || 0 })}
                    </div>
                </div>
            )}

        </div>

        {/* Footer */}
        <div className="p-5 bg-white border-t border-slate-200 flex justify-between shrink-0">
            {step === 2 ? (
                <button onClick={() => setStep(1)} className="px-6 py-2 text-slate-600 hover:bg-slate-100 rounded font-medium border border-slate-300">
                    {t('queries_ex.append_wizard.back')}
                </button>
            ) : (
                <div></div>
            )}

            {step === 1 && (
                <button 
                    onClick={() => setStep(2)} 
                    disabled={!sourceTableId || !targetTableId || sourceTableId === targetTableId}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded font-bold shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {t('queries_ex.append_wizard.next')} <ArrowRight size={18}/>
                </button>
            )}
            
            {step === 2 && (
                <button 
                    onClick={handleExecute} 
                    className="bg-green-600 hover:bg-green-700 text-white px-8 py-2 rounded font-bold shadow-md flex items-center gap-2"
                >
                    <CheckCircle2 size={18}/> {onSave ? t('queries_ex.update_wizard.save_query') : t('queries_ex.append_wizard.execute')}
                </button>
            )}
        </div>
      </div>
    </div>
  );
};
