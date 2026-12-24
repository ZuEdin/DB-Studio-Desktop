import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Macro, MacroStep, ExportFormat } from '../../types/macro';
import { getSavedMacros, saveMacro, deleteMacro, executeMacro } from './MacroEngine';
import { useProjectStore } from '../../stores/useProjectStore';
import { X, Play, Plus, Trash2, Cpu, FileOutput, Upload, Database, Check, Layers, Sparkles } from 'lucide-react';

interface MacroModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRunMacro?: (macro: Macro) => void;
}

export const MacroModal: React.FC<MacroModalProps> = ({
  isOpen,
  onClose,
  onRunMacro
}) => {
  const { t } = useTranslation();
  const { tables, queries, reports } = useProjectStore();
  const [macros, setMacros] = useState<Macro[]>([]);
  const [selectedMacro, setSelectedMacro] = useState<Macro | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      const list = getSavedMacros();
      setMacros(list);
      if (list.length > 0 && !selectedMacro) {
        setSelectedMacro(list[0]);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreateNewMacro = () => {
    const newM: Macro = {
      id: `macro_${Date.now()}`,
      name: t('small_mod.logic.macro_new_name'),
      description: t('small_mod.logic.macro_new_desc'),
      category: 'CUSTOM',
      steps: [
        {
          id: `step_${Date.now()}`,
          name: `${t('small_mod.logic.macro_step_name', { num: 1 })}: ${t('small_mod.logic.macro_step_default_title')}`,
          type: 'EXPORT_REPORT',
          exportConfig: {
            sourceType: 'table',
            sourceId: tables[0]?.id || '',
            format: 'PDF',
            title: t('small_mod.logic.macro_step_default_title')
          }
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const updated = saveMacro(newM);
    setMacros(updated);
    setSelectedMacro(newM);
    setIsEditing(true);
  };

  const handleAddStep = () => {
    if (!selectedMacro) return;
    const newStep: MacroStep = {
      id: `step_${Date.now()}`,
      name: t('small_mod.logic.macro_step_name', { num: selectedMacro.steps.length + 1 }),
      type: 'EXPORT_REPORT',
      exportConfig: {
        sourceType: 'table',
        sourceId: tables[0]?.id || '',
        format: 'PDF',
        title: t('small_mod.logic.macro_new_export_title')
      }
    };
    const updatedMacro = {
      ...selectedMacro,
      steps: [...selectedMacro.steps, newStep]
    };
    setSelectedMacro(updatedMacro);
  };

  const handleSaveSelectedMacro = () => {
    if (!selectedMacro) return;
    const updatedList = saveMacro(selectedMacro);
    setMacros(updatedList);
    setIsEditing(false);
  };

  const handleDeleteSelectedMacro = (id: string) => {
    const updated = deleteMacro(id);
    setMacros(updated);
    setSelectedMacro(updated[0] || null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col h-[85vh] text-slate-100 font-sans">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600/20 rounded-xl text-indigo-400 border border-indigo-500/30">
              <Cpu size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>{t('small_mod.logic.macro_modal_title')}</span>
                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full font-mono border border-indigo-500/30">Automation & Background Tasks</span>
              </h3>
              <p className="text-xs text-slate-400">{t('small_mod.logic.macro_modal_subtitle')}</p>
            </div>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Body Split View */}
        <div className="flex flex-1 overflow-hidden">
          
          {/* Left Sidebar: Macro List */}
          <div className="w-1/3 border-r border-slate-800 bg-slate-950/50 p-4 space-y-3 overflow-y-auto">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('small_mod.logic.saved_macros_label')}</span>
              <button
                onClick={handleCreateNewMacro}
                className="flex items-center gap-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded-lg transition-colors"
              >
                <Plus size={14} /> {t('small_mod.logic.new_btn')}
              </button>
            </div>

            <div className="space-y-2">
              {macros.map(m => {
                const isSelected = selectedMacro?.id === m.id;
                return (
                  <div
                    key={m.id}
                    onClick={() => { setSelectedMacro(m); setIsEditing(false); }}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${isSelected ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md' : 'bg-slate-900 border-slate-800/80 text-slate-300 hover:border-slate-700'}`}
                  >
                    <div className="flex justify-between items-center font-bold">
                      <span className="truncate">{m.name}</span>
                      <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">{t('small_mod.logic.steps_badge', { count: m.steps.length })}</span>
                    </div>
                    {m.description && <p className="text-[11px] text-slate-400 mt-1 truncate">{m.description}</p>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Editor Pane */}
          <div className="flex-1 p-6 overflow-y-auto space-y-6 bg-slate-900">
            {selectedMacro ? (
              <div className="space-y-6">
                
                {/* Macro Metadata Header */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3 font-mono">
                  <div className="flex justify-between items-center">
                    <input
                      type="text"
                      value={selectedMacro.name}
                      onChange={(e) => setSelectedMacro({ ...selectedMacro, name: e.target.value })}
                      className="text-base font-bold text-white bg-transparent border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none w-2/3"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDeleteSelectedMacro(selectedMacro.id)}
                        className="p-1.5 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors"
                        title={t('small_mod.logic.delete_macro_title')}
                      >
                        <Trash2 size={16} />
                      </button>
                      <button
                        onClick={() => {
                          if (onRunMacro) onRunMacro(selectedMacro);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                      >
                        <Play size={14} /> {t('small_mod.logic.run_btn')}
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={selectedMacro.description || ''}
                    onChange={(e) => setSelectedMacro({ ...selectedMacro, description: e.target.value })}
                    placeholder={t('small_mod.logic.desc_placeholder')}
                    className="w-full text-xs text-slate-400 bg-transparent border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* Macro Steps List */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers size={14} className="text-indigo-400" /> {t('small_mod.logic.actions_steps_heading')}
                    </h4>
                    <button
                      onClick={handleAddStep}
                      className="text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1"
                    >
                      <Plus size={14} /> {t('small_mod.logic.add_action_btn')}
                    </button>
                  </div>

                  {selectedMacro.steps.map((step, idx) => (
                    <div key={step.id} className="bg-slate-950 rounded-xl border border-slate-800 p-4 space-y-3 font-mono text-xs">
                      <div className="flex justify-between items-center pb-2 border-b border-slate-800/60">
                        <span className="font-bold text-indigo-300">{t('small_mod.logic.action_prefix', { num: idx + 1, name: step.name })}</span>
                        <button title={t('backend.common.delete')}
                          onClick={() => {
                            const filtered = selectedMacro.steps.filter(s => s.id !== step.id);
                            setSelectedMacro({ ...selectedMacro, steps: filtered });
                          }}
                          className="text-slate-500 hover:text-red-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-slate-400 uppercase block mb-1">{t('small_mod.logic.action_type_label')}</label>
                          <select
                            value={step.type}
                            onChange={(e) => {
                              const newType = e.target.value as any;
                              const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { 
                                ...s, 
                                type: newType,
                                ...(newType === 'EXPORT_REPORT' && !s.exportConfig ? { exportConfig: { sourceType: 'report' as const, sourceId: '', format: 'PDF' as const, title: 'Bericht' } } : {})
                              } : s);
                              setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                            }}
                            className="w-full bg-slate-900 text-white p-2 rounded-lg border border-slate-700 focus:outline-none"
                          >
                            <optgroup label={t('small_mod.logic.grp_ui')}>
                              <option value="SHOW_TOAST">{t('small_mod.logic.act_toast')}</option>
                              <option value="MESSAGE_BOX">{t('small_mod.logic.act_msgbox')}</option>
                              <option value="CONFIRM_DIALOG">{t('small_mod.logic.act_confirm')}</option>
                              <option value="NAVIGATE">{t('small_mod.logic.act_navigate')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_db')}>
                              <option value="OPEN_REPORT">{t('small_mod.logic.act_open_report')}</option>
                              <option value="PRINT_REPORT">{t('small_mod.logic.act_print_report')}</option>
                              <option value="OPEN_FORM">{t('small_mod.logic.act_open_form')}</option>
                              <option value="CLOSE_FORM">{t('small_mod.logic.act_close_form')}</option>
                              <option value="OPEN_TABLE">{t('small_mod.logic.act_open_table')}</option>
                              <option value="REFRESH_OBJECT">{t('small_mod.logic.act_refresh_obj')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_data')}>
                              <option value="SAVE_RECORD">{t('small_mod.logic.act_save_rec')}</option>
                              <option value="DELETE_RECORD">{t('small_mod.logic.act_delete_rec')}</option>
                              <option value="CALCULATE_FORMULA">{t('small_mod.logic.act_calc_formula')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_io')}>
                              <option value="EXPORT_REPORT">{t('small_mod.logic.act_export_report')}</option>
                              <option value="SMART_IMPORT">{t('small_mod.logic.act_smart_import')}</option>
                              <option value="EMAIL_DATABASE_OBJECT">{t('small_mod.logic.act_email_obj')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_win')}>
                              <option value="CLOSE_WINDOW">{t('small_mod.logic.act_close_win')}</option>
                              <option value="MAXIMIZE_WINDOW">{t('small_mod.logic.act_max_win')}</option>
                              <option value="MINIMIZE_WINDOW">{t('small_mod.logic.act_min_win')}</option>
                              <option value="RESTORE_WINDOW">{t('small_mod.logic.act_rest_win')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_filter')}>
                              <option value="EXECUTE_QUERY">{t('small_mod.logic.act_exec_query')}</option>
                              <option value="EXECUTE_ACTION">{t('small_mod.logic.act_exec_action')}</option>
                              <option value="SET_FILTER">{t('small_mod.logic.act_set_filter')}</option>
                              <option value="REMOVE_FILTER">{t('small_mod.logic.act_rem_filter')}</option>
                              <option value="REQUERY">{t('small_mod.logic.act_requery')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_macro')}>
                              <option value="RUN_MACRO">{t('small_mod.logic.act_run_macro')}</option>
                              <option value="EXECUTE_JS_SCRIPT">{t('small_mod.logic.act_exec_js')}</option>
                              <option value="SET_TEMP_VAR">{t('small_mod.logic.act_set_temp')}</option>
                              <option value="REMOVE_TEMP_VAR">{t('small_mod.logic.act_rem_temp')}</option>
                              <option value="STOP_ALL_MACROS">{t('small_mod.logic.act_stop_macros')}</option>
                            </optgroup>
                            <optgroup label={t('small_mod.logic.grp_sys')}>
                              <option value="SYSTEM_CURSOR_BUSY">{t('small_mod.logic.act_cursor_busy')}</option>
                              <option value="SYSTEM_BEEP">{t('small_mod.logic.act_beep')}</option>
                              <option value="SYSTEM_QUIT">{t('small_mod.logic.act_quit')}</option>
                              <option value="CLOSE_DATABASE">{t('small_mod.logic.act_close_db')}</option>
                              <option value="SYSTEM_EXEC_COMMAND">{t('small_mod.logic.act_exec_cmd')}</option>
                            </optgroup>
                          </select>
                        </div>

                        {/* SYSTEM_EXEC_COMMAND Controls */}
                        {step.type === 'SYSTEM_EXEC_COMMAND' && (
                          <div className="col-span-2 space-y-2 bg-slate-900 p-2.5 rounded-lg border border-slate-700">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                              <span>{t('small_mod.logic.sys_cmd_heading')}</span>
                              <span className="text-[10px] text-indigo-400 font-mono">Process.Start / shell_exec</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input 
                                type="text" 
                                value={step.sysCommand || ''} 
                                onChange={e => {
                                  const cmd = e.target.value;
                                  const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { ...s, sysCommand: cmd } : s);
                                  setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                                }}
                                placeholder={t('small_mod.logic.sys_cmd_placeholder')}
                                className="col-span-2 bg-slate-950 text-white border border-slate-700 rounded p-1.5 text-xs font-mono"
                              />
                              <select
                                value={step.sysTargetPlatform || 'ALL'}
                                onChange={e => {
                                  const plat = e.target.value as any;
                                  const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { ...s, sysTargetPlatform: plat } : s);
                                  setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                                }}
                                className="bg-slate-950 text-white border border-slate-700 rounded p-1.5 text-xs"
                              >
                                <option value="ALL">{t('small_mod.logic.sys_all')}</option>
                                <option value="DOTNET">{t('small_mod.logic.sys_dotnet')}</option>
                                <option value="PHP">{t('small_mod.logic.sys_php')}</option>
                                <option value="ELECTRON">{t('small_mod.logic.sys_electron')}</option>
                                <option value="BROWSER">{t('small_mod.logic.sys_browser')}</option>
                              </select>
                            </div>
                          </div>
                        )}

                        {/* EXPORT_REPORT Options */}
                        {step.type === 'EXPORT_REPORT' && (
                          <>
                            <div>
                              <label className="text-[10px] text-slate-400 uppercase block mb-1">{t('small_mod.logic.export_format_label')}</label>
                              <select
                                value={step.exportConfig?.format || 'PDF'}
                                onChange={(e) => {
                                  const fmt = e.target.value as ExportFormat;
                                  const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                    ...s,
                                    exportConfig: { ...s.exportConfig!, format: fmt }
                                  } : s);
                                  setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                                }}
                                className="w-full bg-slate-900 text-emerald-400 font-bold p-2 rounded-lg border border-slate-700 focus:outline-none"
                              >
                                <option value="PDF">{t('small_mod.logic.fmt_pdf')}</option>
                                <option value="XLSX">{t('small_mod.logic.fmt_xlsx')}</option>
                                <option value="CSV">{t('small_mod.logic.fmt_csv')}</option>
                                <option value="JSON">{t('small_mod.logic.fmt_json')}</option>
                                <option value="XML">{t('small_mod.logic.fmt_xml')}</option>
                                <option value="HTML_PRINT">{t('small_mod.logic.fmt_print')}</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] text-slate-400 uppercase block mb-1">{t('small_mod.logic.data_source_label')}</label>
                              <select
                                value={step.exportConfig?.sourceType || 'table'}
                                onChange={(e) => {
                                  const st = e.target.value as any;
                                  const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                    ...s,
                                    exportConfig: { ...s.exportConfig!, sourceType: st, sourceId: '' }
                                  } : s);
                                  setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                                }}
                                className="w-full bg-slate-900 text-white p-2 rounded-lg border border-slate-700 focus:outline-none"
                              >
                                <option value="report">{t('small_mod.logic.source_report')}</option>
                                <option value="table">{t('small_mod.logic.source_table')}</option>
                                <option value="query">{t('small_mod.logic.source_query')}</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] text-slate-400 uppercase block mb-1">{t('small_mod.logic.source_object_label')}</label>
                              <select
                                value={step.exportConfig?.sourceId || ''}
                                onChange={(e) => {
                                  const sid = e.target.value;
                                  const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                    ...s,
                                    exportConfig: { ...s.exportConfig!, sourceId: sid }
                                  } : s);
                                  setSelectedMacro({ ...selectedMacro, steps: updatedSteps });
                                }}
                                className="w-full bg-slate-900 text-white p-2 rounded-lg border border-slate-700 focus:outline-none"
                              >
                                <option value="">{t('small_mod.logic.choose_object')}</option>
                                {step.exportConfig?.sourceType === 'report' ? (
                                  reports.map(r => <option key={r.id} value={r.id}>{t('small_mod.logic.report_prefix')} {r.name}</option>)
                                ) : step.exportConfig?.sourceType === 'table' ? (
                                  tables.map(tbl => <option key={tbl.id} value={tbl.id}>{t('small_mod.logic.table_prefix')} {tbl.name}</option>)
                                ) : (
                                  queries.map(q => <option key={q.id} value={q.id}>{t('small_mod.logic.query_prefix')} {q.name}</option>)
                                )}
                              </select>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-800 flex justify-end">
                  <button
                    onClick={handleSaveSelectedMacro}
                    className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 cursor-pointer"
                  >
                    <Check size={16} /> {t('small_mod.logic.save_macro_btn')}
                  </button>
                </div>

              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs">
                <Cpu size={40} className="mb-2 text-slate-700" />
                <span>{t('small_mod.logic.select_macro_hint')}</span>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
