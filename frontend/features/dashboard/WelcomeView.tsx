import React, { useState } from 'react';
import { APP_VERSION_PRO } from '../../constants/appVersion';
import { useTranslation } from 'react-i18next';
import { Table, Query, Report, Form } from '../../types/index';
import { 
  Database, Table as TableIcon, Search, FileText, Layout, 
  Activity, HardDrive, Plus, ArrowRight, Clock,
  BarChart2, GitFork, CalendarClock, LayoutTemplate, Briefcase, Server, CheckSquare
} from 'lucide-react';
import { PromoView } from './PromoView';
import { useProjectStore } from '../../stores/useProjectStore';

interface DashboardProps {
  tables: Table[];
  queries: Query[];
  reports: Report[];
  forms: Form[];
  onNavigate: (type: 'table_create' | 'query_designer' | 'create_report' | 'create_form' | 'table_data', id?: string) => void;
  onSetView?: (view: any) => void;
}

export const WelcomeView: React.FC<DashboardProps> = ({ tables, queries, reports, forms, onNavigate, onSetView }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'promo'>('dashboard');
  
  const store = useProjectStore();
  const { charts = [], workflows = [], pages = [] } = store;

  const handleViewNavigate = (view: any) => {
    if (onSetView) {
      onSetView(view);
    }
  };
  
  // Calculate some dummy stats
  const totalRows = tables.reduce((acc, t) => acc + (t.data?.length || 0), 0);
  const totalFields = tables.reduce((acc, t) => acc + t.fields.length, 0);
  
  const StatCard = ({ title, value, icon: Icon, color }: any) => (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between transition-colors duration-300">
      <div>
        <p className="text-slate-500 dark:text-slate-400 text-xs uppercase font-bold tracking-wider">{title}</p>
        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
      </div>
      <div className={`p-3 rounded-full ${color} bg-opacity-10`}>
        <Icon size={24} className={color.replace('bg-', 'text-')} />
      </div>
    </div>
  );

  const QuickAction = ({ icon: Icon, label, desc, onClick, colorClass }: any) => (
    <button 
      onClick={onClick}
      className="group flex flex-col items-start p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 transition-all text-left w-full"
    >
      <div className={`p-2 rounded-md mb-3 ${colorClass} text-white`}>
        <Icon size={20} />
      </div>
      <span className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{label}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">{desc}</span>
    </button>
  );

  if (activeTab === 'promo') {
    return (
      <div className="h-full overflow-y-auto bg-slate-900 scroll-smooth">
        {/* Live Admin Workspace selector */}
        <div className="bg-slate-950 px-8 py-3 border-b border-slate-800/80 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-indigo-500 block animate-ping" />
            <span className="text-xs text-indigo-300 font-extrabold tracking-wider uppercase">{t('dashboard.welcome.marketing_portal')}</span>
          </div>
          <div className="flex bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs">
            <button 
              onClick={() => setActiveTab('promo')} 
              className="px-3.5 py-1.5 rounded-md font-bold text-white bg-indigo-600 shadow"
            >
              {t('dashboard.welcome.promo_active_btn')}
            </button>
            <button 
              onClick={() => setActiveTab('dashboard')} 
              className="px-3.5 py-1.5 rounded-md font-bold text-slate-400 hover:text-slate-200 transition-colors"
            >
              {t('dashboard.welcome.studio_dashboard_btn')}
            </button>
          </div>
        </div>
        <PromoView tables={tables} queries={queries} reports={reports} forms={forms} onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div className="p-8 h-full bg-slate-100 dark:bg-slate-950 overflow-y-auto transition-colors duration-300">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header containing the Switcher */}
        <div className="flex justify-between items-center flex-wrap gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight">{t('dashboard.welcome.title')}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('dashboard.welcome.subtitle')}</p>
          </div>
          <div className="flex bg-slate-200 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold">
            <button 
              onClick={() => setActiveTab('promo')} 
              className="px-3 py-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              {t('dashboard.welcome.to_promo_btn')}
            </button>
            <button 
              onClick={() => setActiveTab('dashboard')} 
              className="px-3 py-1.5 rounded-md bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm"
            >
              {t('dashboard.welcome.dashboard_btn')}
            </button>
          </div>
        </div>


        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title={t('dashboard.welcome.stat_tables')} value={tables.length} icon={TableIcon} color="bg-orange-600" />
          <StatCard title={t('dashboard.welcome.stat_records')} value={totalRows} icon={Database} color="bg-emerald-600" />
          <StatCard title={t('dashboard.welcome.stat_queries')} value={queries.length} icon={Search} color="bg-blue-600" />
          <StatCard title={t('dashboard.welcome.stat_reports_forms')} value={reports.length + forms.length} icon={Layout} color="bg-purple-600" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Main Content Area - Quick Actions */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-lg font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Activity size={18} /> {t('dashboard.welcome.quickstart_title')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <QuickAction 
                icon={TableIcon} 
                label={t('dashboard.welcome.qa_new_table')} 
                desc={t('dashboard.welcome.qa_new_table_desc')} 
                onClick={() => onNavigate('table_create')}
                colorClass="bg-orange-500"
              />
              <QuickAction 
                icon={Search} 
                label={t('dashboard.welcome.qa_design_query')} 
                desc={t('dashboard.welcome.qa_design_query_desc')} 
                onClick={() => onNavigate('query_designer')}
                colorClass="bg-blue-500"
              />
              <QuickAction 
                icon={Layout} 
                label={t('dashboard.welcome.qa_design_form')} 
                desc={t('dashboard.welcome.qa_design_form_desc')} 
                onClick={() => onNavigate('create_form')}
                colorClass="bg-indigo-500"
              />
              <QuickAction 
                icon={FileText} 
                label={t('dashboard.welcome.qa_gen_report')} 
                desc={t('dashboard.welcome.qa_gen_report_desc')} 
                onClick={() => onNavigate('create_report')}
                colorClass="bg-green-500"
              />
            </div>

            {/* Recent Tables */}
            <h2 className="text-lg font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 mt-8">
              <HardDrive size={18} /> {t('dashboard.welcome.recent_tables_title')}
            </h2>
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors duration-300">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3 font-semibold text-slate-600 dark:text-slate-400">{t('dashboard.welcome.col_name')}</th>
                    <th className="p-3 font-semibold text-slate-600 dark:text-slate-400">{t('dashboard.welcome.col_fields')}</th>
                    <th className="p-3 font-semibold text-slate-600 dark:text-slate-400">{t('dashboard.welcome.col_entries')}</th>
                    <th className="p-3 font-semibold text-slate-600 dark:text-slate-400 text-right">{t('dashboard.welcome.col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tables.slice(0, 5).map(tbl => (
                    <tr key={tbl.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 group transition-colors duration-150">
                      <td className="p-3 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <TableIcon size={14} className="text-slate-400 dark:text-slate-500" />
                        {tbl.name}
                      </td>
                      <td className="p-3 text-slate-500 dark:text-slate-400">{tbl.fields.length}</td>
                      <td className="p-3 text-slate-500 dark:text-slate-400">{tbl.data?.length || 0}</td>
                      <td className="p-3 text-right">
                        <button 
                          onClick={() => onNavigate('table_data', tbl.id)}
                          className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium text-xs flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          {t('dashboard.welcome.open_btn')} <ArrowRight size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {tables.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400 dark:text-slate-500 italic">{t('dashboard.welcome.no_tables')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sidebar Area - System Health / Info */}
          <div className="space-y-6">
             <div className="bg-white dark:bg-slate-900 p-5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm transition-colors duration-300">
                <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
                  <Clock size={16} /> {t('dashboard.welcome.system_status')}
                </h3>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('dashboard.welcome.version_label')}</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{APP_VERSION_PRO}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('dashboard.welcome.engine_label')}</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">React/TS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('dashboard.welcome.memory_label')}</span>
                    <span className="text-green-600 dark:text-green-400 font-medium">{t('dashboard.welcome.memory_optimal')}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      {t('dashboard.welcome.local_storage_hint')}
                    </p>
                  </div>
                </div>
             </div>

             <div className="bg-slate-800 border border-slate-700 p-5 rounded-lg shadow-md text-white">
                <h3 className="font-bold mb-2">{t('dashboard.welcome.pro_tip_title')}</h3>
                <p className="text-sm text-slate-300 mb-4">
                  {t('dashboard.welcome.pro_tip_desc')}
                </p>
             </div>
          </div>

        </div>

        {/* Full-width Objects Explorer Section */}
        <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Database size={20} className="text-indigo-600 dark:text-indigo-400" />
              {t('dashboard.welcome.explorer_title')}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('dashboard.welcome.explorer_subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* 1. Tabellen */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <TableIcon className="text-orange-600 dark:text-orange-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_tables')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300">
                    {tables.length}
                  </span>
                </div>
                
                {tables.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {tables.map(tbl => (
                      <div 
                        key={tbl.id} 
                        onClick={() => handleViewNavigate({ type: 'table_data', tableId: tbl.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-orange-50 dark:hover:bg-orange-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={tbl.name}>{tbl.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0 ml-2">
                          {tbl.fields.length} {t('dashboard.welcome.fields_short')} / {tbl.data?.length || 0} {t('dashboard.welcome.rows_short')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_tables')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <button 
                  onClick={() => handleViewNavigate({ type: 'table_create' })}
                  className="w-full py-1.5 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus size={12} /> {t('dashboard.welcome.new_table_btn')}
                </button>
              </div>
            </div>

            {/* 2. Abfragen */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Search className="text-blue-600 dark:text-blue-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_queries')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300">
                    {queries.length}
                  </span>
                </div>
                
                {queries.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {queries.map(q => (
                      <div 
                        key={q.id} 
                        onClick={() => handleViewNavigate({ type: 'query_results', queryId: q.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-blue-50 dark:hover:bg-blue-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={q.name}>{q.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0 bg-slate-100 dark:bg-slate-800 px-1 rounded uppercase">
                          {q.type}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_queries')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <button 
                  onClick={() => handleViewNavigate({ type: 'query_designer' })}
                  className="w-full py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus size={12} /> {t('dashboard.welcome.design_query_btn')}
                </button>
              </div>
            </div>

            {/* 3. Berichte */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FileText className="text-green-600 dark:text-green-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_reports')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-950/40 text-green-800 dark:text-green-300">
                    {reports.length}
                  </span>
                </div>
                
                {reports.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {reports.map(r => (
                      <div 
                        key={r.id} 
                        onClick={() => handleViewNavigate({ type: 'report_view', reportId: r.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-green-50 dark:hover:bg-green-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={r.name}>{r.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0 bg-slate-100 dark:bg-slate-800 px-1 rounded uppercase">
                          {r.sourceType}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_reports')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <button 
                  onClick={() => onNavigate('create_report')}
                  className="w-full py-1.5 px-3 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus size={12} /> {t('dashboard.welcome.new_report_btn')}
                </button>
              </div>
            </div>

            {/* 4. Formulare */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Layout className="text-indigo-600 dark:text-indigo-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_forms')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300">
                    {forms.length}
                  </span>
                </div>
                
                {forms.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {forms.map(f => (
                      <div 
                        key={f.id} 
                        onClick={() => handleViewNavigate({ type: 'form_view', formId: f.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={f.name}>{f.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0 text-slate-400 italic">
                          {f.sourceType === 'table' ? t('dashboard.welcome.source_table') : t('dashboard.welcome.source_sql')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_forms')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <button 
                  onClick={() => onNavigate('create_form')}
                  className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus size={12} /> {t('dashboard.welcome.new_form_btn')}
                </button>
              </div>
            </div>

            {/* 5. Diagramme */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <BarChart2 className="text-pink-600 dark:text-pink-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_charts')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-pink-100 dark:bg-pink-950/40 text-pink-800 dark:text-pink-300">
                    {charts.length}
                  </span>
                </div>
                
                {charts.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {charts.map(c => (
                      <div 
                        key={c.id} 
                        onClick={() => handleViewNavigate({ type: 'chart_view', chartId: c.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-pink-50 dark:hover:bg-pink-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={c.name}>{c.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0 bg-slate-100 dark:bg-slate-800 px-1 rounded uppercase">
                          {c.type || t('dashboard.welcome.chart_fallback')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_charts')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">{t('dashboard.welcome.charts_hint')}</p>
              </div>
            </div>

            {/* 6. Logik & Jobs */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <GitFork className="text-purple-600 dark:text-purple-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_logic_jobs')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300">
                    {workflows.length + 1}
                  </span>
                </div>
                
                <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                  {/* Zeitplaner (Jobs) */}
                  <div 
                    onClick={() => handleViewNavigate({ type: 'scheduler' })}
                    className="flex items-center gap-2 p-2 rounded hover:bg-teal-50 dark:hover:bg-teal-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    <CalendarClock size={12} className="text-teal-600 dark:text-teal-400 flex-shrink-0" />
                    <span className="font-semibold">{t('dashboard.welcome.scheduler_jobs')}</span>
                  </div>

                  {workflows.map(w => (
                    <div 
                      key={w.id} 
                      onClick={() => handleViewNavigate({ type: 'workflow_designer', workflowId: w.id })}
                      className="flex items-center justify-between p-2 rounded hover:bg-purple-50 dark:hover:bg-purple-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                    >
                      <span className="font-semibold truncate" title={w.name}>{w.name}</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0">
                        {t('dashboard.welcome.nodes_count', { count: w.nodes?.length || 0 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">{t('dashboard.welcome.logic_hint')}</p>
              </div>
            </div>

            {/* 7. Pages */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <LayoutTemplate className="text-amber-600 dark:text-amber-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_pages')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                    {pages.length}
                  </span>
                </div>
                
                {pages.length > 0 ? (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {pages.map(p => (
                      <div 
                        key={p.id} 
                        onClick={() => handleViewNavigate({ type: 'page_designer', pageId: p.id })}
                        className="flex items-center justify-between p-2 rounded hover:bg-amber-50 dark:hover:bg-amber-950/20 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                      >
                        <span className="font-semibold truncate" title={p.name}>{p.name}</span>
                        {p.isSubpage && (
                          <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[9px] rounded font-semibold flex-shrink-0">{t('dashboard.welcome.sub_badge')}</span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">{t('dashboard.welcome.no_pages')}</p>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">{t('dashboard.welcome.pages_hint')}</p>
              </div>
            </div>

            {/* 8. Infrastruktur & Cloud */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition-colors duration-300">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Server className="text-slate-600 dark:text-slate-400" size={18} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{t('dashboard.welcome.card_infra')}</h3>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-300">
                    4
                  </span>
                </div>
                
                <div className="space-y-2">
                  <div 
                    onClick={() => handleViewNavigate({ type: 'project_management' })}
                    className="flex items-center gap-2 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    <Briefcase size={14} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                    <span className="font-semibold truncate">{t('dashboard.welcome.infra_projects')}</span>
                  </div>

                  <div 
                    onClick={() => handleViewNavigate({ type: 'dbstudio_backend' })}
                    className="flex items-center gap-2 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    <Server size={14} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                    <span className="font-semibold truncate">{t('dashboard.welcome.infra_backend')}</span>
                  </div>

                  <div 
                    onClick={() => handleViewNavigate({ type: 'roadmap_view' })}
                    className="flex items-center gap-2 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    <CheckSquare size={14} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                    <span className="font-semibold truncate">{t('dashboard.welcome.infra_roadmap')}</span>
                  </div>

                  <div 
                    onClick={() => handleViewNavigate({ type: 'tickets_board' })}
                    className="flex items-center gap-2 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    <Database size={14} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    <span className="font-semibold truncate">{t('dashboard.welcome.infra_tickets')}</span>
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60 mt-4">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">{t('dashboard.welcome.infra_hint')}</p>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};