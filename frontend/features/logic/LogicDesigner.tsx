import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackendConfig, GlobalStateVariable, ProductTour } from '../../types/index';
import { Settings, Zap, Compass, Plus, Trash2, Cpu, Play, Check, Layers, FileOutput } from 'lucide-react';
import { Macro, MacroStep, ExportFormat } from '../../types/macro';
import { getSavedMacros, saveMacro, deleteMacro, executeMacro } from './MacroEngine';
import { useProjectStore } from '../../stores/useProjectStore';

interface LogicDesignerProps {
    config: BackendConfig;
    onUpdateConfig: (config: BackendConfig) => void;
    showMessage: (title: string, message: string, type: 'info' | 'success' | 'warning' | 'error') => void;
}

export const LogicDesigner: React.FC<LogicDesignerProps> = ({ config, onUpdateConfig, showMessage }) => {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<'macros' | 'states' | 'tours'>('macros');
    const { tables, queries, reports } = useProjectStore();

    // Macros State
    const [macros, setMacros] = useState<Macro[]>(() => getSavedMacros());
    const [selectedMacroId, setSelectedMacroId] = useState<string | null>(() => getSavedMacros()[0]?.id || null);

    const selectedMacro = macros.find(m => m.id === selectedMacroId) || null;
    
    const states = config.globalStates || [];
    const tours = config.productTours || [];

    const updateStates = (newStates: GlobalStateVariable[]) => {
        onUpdateConfig({ ...config, globalStates: newStates });
    };

    const updateTours = (newTours: ProductTour[]) => {
        onUpdateConfig({ ...config, productTours: newTours });
    };

    // Macro Actions
    const handleCreateMacro = () => {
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
        setSelectedMacroId(newM.id);
        showMessage(t('small_mod.logic.macro_created_title'), t('small_mod.logic.macro_created_msg', { name: newM.name }), 'success');
    };

    const handleSaveSelectedMacro = (updatedMacro: Macro) => {
        const updatedList = saveMacro(updatedMacro);
        setMacros(updatedList);
        showMessage(t('small_mod.logic.macro_saved_title'), t('small_mod.logic.macro_saved_msg', { name: updatedMacro.name }), 'success');
    };

    const handleDeleteSelectedMacro = (id: string) => {
        const updated = deleteMacro(id);
        setMacros(updated);
        setSelectedMacroId(updated[0]?.id || null);
        showMessage(t('small_mod.logic.macro_deleted_title'), t('small_mod.logic.macro_deleted_msg'), 'info');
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
        const updated = { ...selectedMacro, steps: [...selectedMacro.steps, newStep] };
        handleSaveSelectedMacro(updated);
    };

    const handleRunMacro = (m: Macro) => {
        executeMacro(m, { 
            tables, 
            queries, 
            reports: useProjectStore.getState().reports,
            onShowToast: (msg, type) => showMessage(t('small_mod.logic.macro_info_title'), msg, type)
        });
        showMessage(t('small_mod.logic.macro_run_title'), t('small_mod.logic.macro_run_msg', { name: m.name }), 'success');
    };

    return (
        <div className="h-full flex flex-col bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800">
            <div className="p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Zap size={20} className="text-indigo-500" /> {t('small_mod.logic.designer_title')}
                </h2>
                <p className="text-xs text-slate-500">{t('small_mod.logic.designer_subtitle')}</p>
            </div>

            <div className="flex flex-1 overflow-hidden">
                <div className="w-64 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 p-2 space-y-1">
                    <button onClick={() => setActiveTab('macros')} className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded transition-colors ${activeTab === 'macros' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                        <Cpu size={16} /> {t('small_mod.logic.tab_macros')}
                    </button>
                    <button onClick={() => setActiveTab('states')} className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded transition-colors ${activeTab === 'states' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                        <Settings size={16} /> {t('small_mod.logic.tab_states')}
                    </button>
                    <button onClick={() => setActiveTab('tours')} className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded transition-colors ${activeTab === 'tours' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                        <Compass size={16} /> {t('small_mod.logic.tab_tours')}
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-8">
                    <div className="max-w-4xl mx-auto space-y-8">
                        {activeTab === 'macros' && (
                            <div className="space-y-6 animate-in fade-in">
                                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                                    <div>
                                        <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                            <Cpu size={20} className="text-indigo-600 dark:text-indigo-400" />
                                            <span>{t('small_mod.logic.macros_heading')}</span>
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('small_mod.logic.macros_subtitle')}</p>
                                    </div>
                                    <button 
                                        onClick={handleCreateMacro}
                                        className="text-xs flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded font-semibold transition-colors shadow-sm"
                                    >
                                        <Plus size={14}/> {t('small_mod.logic.new_macro_btn')}
                                    </button>
                                </div>

                                <div className="grid grid-cols-12 gap-6 min-h-[400px]">
                                    {/* Macro Sidebar List */}
                                    <div className="col-span-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2 h-fit">
                                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block px-1">{t('small_mod.logic.saved_macros_heading', { count: macros.length })}</span>
                                        {macros.length === 0 ? (
                                            <p className="text-xs text-slate-400 italic p-3 text-center">{t('small_mod.logic.no_macros')}</p>
                                        ) : (
                                            macros.map(m => {
                                                const isSel = selectedMacroId === m.id;
                                                return (
                                                    <div 
                                                        key={m.id}
                                                        onClick={() => setSelectedMacroId(m.id)}
                                                        className={`p-3 rounded-lg border text-xs cursor-pointer transition-all ${isSel ? 'bg-indigo-50 dark:bg-indigo-900/40 border-indigo-500 text-indigo-950 dark:text-white font-semibold' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'}`}
                                                    >
                                                        <div className="flex justify-between items-center font-bold">
                                                            <span className="truncate">{m.name}</span>
                                                            <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-mono">{t('small_mod.logic.steps_badge', { count: m.steps.length })}</span>
                                                        </div>
                                                        {m.description && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{m.description}</p>}
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>

                                    {/* Selected Macro Editor */}
                                    <div className="col-span-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-5">
                                        {selectedMacro ? (
                                            <>
                                                {/* Macro Header */}
                                                <div className="bg-slate-50 dark:bg-slate-900/80 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                                                    <div className="flex justify-between items-center gap-3">
                                                        <input 
                                                            type="text" 
                                                            value={selectedMacro.name}
                                                            onChange={e => {
                                                                const updated = { ...selectedMacro, name: e.target.value };
                                                                setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                            }}
                                                            className="text-base font-bold text-slate-900 dark:text-white bg-transparent border-b border-slate-300 dark:border-slate-600 focus:border-indigo-500 focus:outline-none flex-1 py-1"
                                                        />
                                                        <div className="flex items-center gap-2">
                                                            <button 
                                                                onClick={() => handleDeleteSelectedMacro(selectedMacro.id)}
                                                                className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors"
                                                                title={t('small_mod.logic.delete_macro_title')}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleRunMacro(selectedMacro)}
                                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold shadow-xs transition-colors"
                                                            >
                                                                <Play size={14} /> {t('small_mod.logic.run_btn')}
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <input 
                                                        type="text" 
                                                        value={selectedMacro.description || ''}
                                                        onChange={e => {
                                                            const updated = { ...selectedMacro, description: e.target.value };
                                                            setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                        }}
                                                        placeholder={t('small_mod.logic.macro_desc_placeholder')}
                                                        className="w-full text-xs text-slate-600 dark:text-slate-400 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none"
                                                    />
                                                </div>

                                                {/* Steps Section */}
                                                <div className="space-y-3">
                                                    <div className="flex justify-between items-center">
                                                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                                            <Layers size={14} className="text-indigo-500" /> {t('small_mod.logic.actions_steps_heading')}
                                                        </h4>
                                                        <button 
                                                            onClick={handleAddStep}
                                                            className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-bold flex items-center gap-1"
                                                        >
                                                            <Plus size={14} /> {t('small_mod.logic.add_step_btn')}
                                                        </button>
                                                    </div>

                                                    {selectedMacro.steps.map((step, idx) => (
                                                        <div key={step.id} className="bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-3 text-xs">
                                                            <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-slate-700">
                                                                <span className="font-bold text-slate-800 dark:text-slate-200">{t('small_mod.logic.action_prefix', { num: idx + 1, name: step.name })}</span>
                                                                <button title={t('backend.common.delete')}
                                                                    onClick={() => {
                                                                        const filtered = selectedMacro.steps.filter(s => s.id !== step.id);
                                                                        const updated = { ...selectedMacro, steps: filtered };
                                                                        setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                                    }}
                                                                    className="text-slate-400 hover:text-rose-600"
                                                                >
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            </div>

                                                            <div className="grid grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">{t('small_mod.logic.action_type_label')}</label>
                                                                    <select 
                                                                        value={step.type}
                                                                        onChange={e => {
                                                                            const newType = e.target.value as any;
                                                                            const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { 
                                                                              ...s, 
                                                                              type: newType,
                                                                              ...(newType === 'EXPORT_REPORT' && !s.exportConfig ? { exportConfig: { sourceType: 'report' as const, sourceId: '', format: 'PDF' as const, title: 'Bericht' } } : {})
                                                                            } : s);
                                                                            const updated = { ...selectedMacro, steps: updatedSteps };
                                                                            setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                                        }}
                                                                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200 font-medium"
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
                                                                    <div className="col-span-2 space-y-2 bg-slate-100 dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                                                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                                                                            <span>{t('small_mod.logic.sys_cmd_heading')}</span>
                                                                            <span className="text-[10px] text-indigo-600 bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded font-mono">Process.Start / shell_exec</span>
                                                                        </div>
                                                                        <div className="grid grid-cols-3 gap-2">
                                                                            <input 
                                                                                type="text" 
                                                                                value={step.sysCommand || ''} 
                                                                                onChange={e => {
                                                                                    const cmd = e.target.value;
                                                                                    const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { ...s, sysCommand: cmd } : s);
                                                                                    setMacros(prev => prev.map(m => m.id === selectedMacro.id ? { ...selectedMacro, steps: updatedSteps } : m));
                                                                                }}
                                                                                placeholder={t('small_mod.logic.sys_cmd_placeholder')}
                                                                                className="col-span-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs font-mono"
                                                                            />
                                                                            <select
                                                                                value={step.sysTargetPlatform || 'ALL'}
                                                                                onChange={e => {
                                                                                    const plat = e.target.value as any;
                                                                                    const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? { ...s, sysTargetPlatform: plat } : s);
                                                                                    setMacros(prev => prev.map(m => m.id === selectedMacro.id ? { ...selectedMacro, steps: updatedSteps } : m));
                                                                                }}
                                                                                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs"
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

                                                                {step.type === 'EXPORT_REPORT' && (
                                                                    <>
                                                                        <div>
                                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">{t('small_mod.logic.export_format_label')}</label>
                                                                            <select 
                                                                                value={step.exportConfig?.format || 'PDF'}
                                                                                onChange={e => {
                                                                                    const fmt = e.target.value as ExportFormat;
                                                                                    const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                                                                        ...s,
                                                                                        exportConfig: { ...s.exportConfig!, format: fmt }
                                                                                    } : s);
                                                                                    const updated = { ...selectedMacro, steps: updatedSteps };
                                                                                    setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                                                }}
                                                                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200 font-bold"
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
                                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">{t('small_mod.logic.data_source_label')}</label>
                                                                            <select 
                                                                                value={step.exportConfig?.sourceType || 'table'}
                                                                                onChange={e => {
                                                                                    const st = e.target.value as any;
                                                                                    const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                                                                        ...s,
                                                                                        exportConfig: { ...s.exportConfig!, sourceType: st, sourceId: '' }
                                                                                    } : s);
                                                                                    const updated = { ...selectedMacro, steps: updatedSteps };
                                                                                    setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                                                }}
                                                                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200"
                                                                            >
                                                                                <option value="report">{t('small_mod.logic.source_report')}</option>
                                                                                <option value="table">{t('small_mod.logic.source_table')}</option>
                                                                                <option value="query">{t('small_mod.logic.source_query')}</option>
                                                                            </select>
                                                                        </div>

                                                                        <div>
                                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">{t('small_mod.logic.source_object_label')}</label>
                                                                            <select 
                                                                                value={step.exportConfig?.sourceId || ''}
                                                                                onChange={e => {
                                                                                    const sid = e.target.value;
                                                                                    const updatedSteps = selectedMacro.steps.map(s => s.id === step.id ? {
                                                                                        ...s,
                                                                                        exportConfig: { ...s.exportConfig!, sourceId: sid }
                                                                                    } : s);
                                                                                    const updated = { ...selectedMacro, steps: updatedSteps };
                                                                                    setMacros(prev => prev.map(m => m.id === selectedMacro.id ? updated : m));
                                                                                }}
                                                                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200"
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

                                                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex justify-end">
                                                    <button 
                                                        onClick={() => handleSaveSelectedMacro(selectedMacro)}
                                                        className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-bold transition-colors shadow-sm"
                                                    >
                                                        <Check size={15} /> {t('small_mod.logic.save_macro_btn')}
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs py-12">
                                                <Cpu size={36} className="mb-2 text-slate-300 dark:text-slate-600" />
                                                <span>{t('small_mod.logic.select_macro_hint')}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'states' && (
                            <div className="space-y-6 animate-in fade-in">
                                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                                    <h3 className="text-lg font-bold text-slate-800 dark:text-white">{t('small_mod.logic.global_states_heading')}</h3>
                                    <button 
                                        onClick={() => updateStates([...states, { id: crypto.randomUUID(), name: 'newState', type: 'string', defaultValue: '' }])}
                                        className="text-xs flex items-center gap-1 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 px-3 py-1.5 rounded font-semibold dark:bg-indigo-900/50 dark:text-indigo-300"
                                    >
                                        <Plus size={14}/> {t('small_mod.logic.add_variable_btn')}
                                    </button>
                                </div>
                                <div className="space-y-4">
                                    {states.length === 0 && <p className="text-sm text-slate-500">{t('small_mod.logic.no_states')}</p>}
                                    {states.map((state, i) => (
                                        <div key={state.id} className="flex gap-4 items-end bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm">
                                            <div className="flex-1">
                                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('small_mod.logic.var_name_label')}</label>
                                                <input 
                                                    type="text" 
                                                    value={state.name} 
                                                    onChange={e => { const s=[...states]; s[i] = { ...s[i], name: e.target.value.replace(/[^a-zA-Z0-9_]/g,'') }; updateStates(s); }}
                                                    className="w-full text-sm border p-2 rounded bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white font-mono"
                                                    placeholder={t('small_mod.logic.var_name_placeholder')}
                                                />
                                            </div>
                                            <div className="w-1/4">
                                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('small_mod.logic.data_type_label')}</label>
                                                <select 
                                                    value={state.type}
                                                    onChange={e => { const s=[...states]; s[i] = { ...s[i], type: e.target.value as any }; updateStates(s); }}
                                                    className="w-full text-sm border p-2 rounded bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white"
                                                >
                                                    <option value="string">String</option>
                                                    <option value="number">Number</option>
                                                    <option value="boolean">Boolean</option>
                                                </select>
                                            </div>
                                            <div className="w-1/4">
                                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('small_mod.logic.default_label')}</label>
                                                <input 
                                                    type="text" 
                                                    value={state.defaultValue} 
                                                    onChange={e => { const s=[...states]; s[i] = { ...s[i], defaultValue: e.target.value }; updateStates(s); }}
                                                    className="w-full text-sm border p-2 rounded bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white"
                                                    placeholder={t('small_mod.logic.default_placeholder')}
                                                />
                                            </div>
                                            <button title={t('backend.common.delete')} onClick={() => updateStates(states.filter(s => s.id !== state.id))} className="text-red-500 hover:bg-red-50 p-2 rounded mb-0.5">
                                                <Trash2 size={18}/>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeTab === 'tours' && (
                            <div className="space-y-6 animate-in fade-in">
                                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2">
                                    <h3 className="text-lg font-bold text-slate-800 dark:text-white">{t('small_mod.logic.tours_heading')}</h3>
                                    <button 
                                        onClick={() => updateTours([...tours, { id: crypto.randomUUID(), name: t('small_mod.logic.tour_new_name'), steps: [] }])}
                                        className="text-xs flex items-center gap-1 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 px-3 py-1.5 rounded font-semibold dark:bg-indigo-900/50 dark:text-indigo-300"
                                    >
                                        <Plus size={14}/> {t('small_mod.logic.create_tour_btn')}
                                    </button>
                                </div>
                                <div className="space-y-6">
                                    {tours.length === 0 && <p className="text-sm text-slate-500">{t('small_mod.logic.no_tours')}</p>}
                                    {tours.map((tour, tourIdx) => (
                                        <div key={tour.id} className="border border-slate-200 dark:border-slate-700 rounded-lg p-5 bg-white dark:bg-slate-800 shadow-sm">
                                            <div className="flex justify-between items-start mb-4">
                                                <div className="flex-1">
                                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">{t('small_mod.logic.tour_name_label')}</label>
                                                    <input 
                                                        type="text" 
                                                        value={tour.name} 
                                                        onChange={e => { const t = [...tours]; t[tourIdx] = { ...t[tourIdx], name: e.target.value }; updateTours(t); }}
                                                        className="w-1/2 text-sm border p-2 rounded bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white font-bold"
                                                    />
                                                </div>
                                                <button onClick={() => updateTours(tours.filter(t => t.id !== tour.id))} className="text-red-500 hover:text-red-700 text-sm font-semibold">{t('small_mod.logic.delete_tour_btn')}</button>
                                            </div>

                                            <div className="space-y-3 mt-4 border-t border-slate-100 dark:border-slate-700 pt-4">
                                                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">{t('small_mod.logic.steps_heading')}</h4>
                                                {(tour.steps || []).map((step, stepIdx) => (
                                                    <div key={stepIdx} className="flex gap-4 items-start bg-slate-50 dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-700">
                                                        <div className="pt-2 font-bold text-slate-400">{stepIdx + 1}.</div>
                                                        <div className="flex-1 space-y-2">
                                                            <div className="flex gap-2">
                                                                <input type="text" placeholder={t('small_mod.logic.step_title_placeholder')} value={step.title} onChange={e => { const t=[...tours]; const steps=[...(t[tourIdx].steps || [])]; steps[stepIdx] = { ...steps[stepIdx], title: e.target.value }; t[tourIdx] = { ...t[tourIdx], steps }; updateTours(t); }} className="w-1/2 text-sm border p-1.5 rounded dark:bg-slate-800 dark:border-slate-600 dark:text-white" />
                                                                <input type="text" placeholder={t('small_mod.logic.step_target_placeholder')} value={step.targetSelector} onChange={e => { const t=[...tours]; const steps=[...(t[tourIdx].steps || [])]; steps[stepIdx] = { ...steps[stepIdx], targetSelector: e.target.value }; t[tourIdx] = { ...t[tourIdx], steps }; updateTours(t); }} className="w-1/2 text-sm border p-1.5 rounded font-mono text-indigo-600 dark:text-indigo-400 dark:bg-slate-800 dark:border-slate-600" />
                                                            </div>
                                                            <textarea placeholder={t('small_mod.logic.step_content_placeholder')} value={step.content} onChange={e => { const t=[...tours]; const steps=[...(t[tourIdx].steps || [])]; steps[stepIdx] = { ...steps[stepIdx], content: e.target.value }; t[tourIdx] = { ...t[tourIdx], steps }; updateTours(t); }} rows={2} className="w-full text-sm border p-2 rounded dark:bg-slate-800 dark:border-slate-600 dark:text-white"></textarea>
                                                        </div>
                                                        <button title={t('backend.common.delete')} onClick={() => { const t=[...tours]; const steps=(t[tourIdx].steps || []).filter((_, idx) => idx !== stepIdx); t[tourIdx] = { ...t[tourIdx], steps }; updateTours(t); }} className="text-red-500 hover:bg-red-50 p-1.5 rounded mt-1">
                                                            <Trash2 size={16}/>
                                                        </button>
                                                    </div>
                                                ))}
                                                <button 
                                                    onClick={() => { const t=[...tours]; const steps=[...(t[tourIdx].steps || []), { title: '', content: '', targetSelector: '' }]; t[tourIdx] = { ...t[tourIdx], steps }; updateTours(t); }}
                                                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 mt-2"
                                                >
                                                    <Plus size={14} /> {t('small_mod.logic.add_tour_step_btn')}
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

