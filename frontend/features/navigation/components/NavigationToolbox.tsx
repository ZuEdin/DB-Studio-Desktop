import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Frame,
  Database,
  Search,
  FileText,
  LayoutTemplate
} from 'lucide-react';
import {
  Table,
  Query,
  Report,
  Form,
  NavigationItem,
  CustomPage
} from '../../../types/index';

interface NavigationToolboxProps {
  forms: Form[];
  tables: Table[];
  queries: Query[];
  reports: Report[];
  pages: CustomPage[];
  selectedItem: NavigationItem | null;
  onAddToolboxItem: (type: 'table' | 'query' | 'form' | 'report' | 'page', item: any) => void;
}

export const NavigationToolbox: React.FC<NavigationToolboxProps> = ({
  forms,
  tables,
  queries,
  reports,
  pages,
  selectedItem,
  onAddToolboxItem
}) => {
  const { t } = useTranslation();
  return (
    <div className="w-80 border-r border-slate-300 bg-slate-50 flex flex-col shrink-0 overflow-y-auto">
      <div className="p-3 border-b border-slate-200 bg-white sticky top-0 z-10">
        <span className="font-bold text-xs text-slate-700 uppercase tracking-wider flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Plus size={14} className="text-slate-500" />
            {t('navigation.toolbox.title')}
          </span>
          {selectedItem && selectedItem.type === 'folder' ? (
            <span
              className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 truncate max-w-[120px]"
              title={t('navigation.toolbox.in_folder_title', { title: selectedItem.title })}
            >
              {t('navigation.toolbox.in_folder', { title: selectedItem.title })}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400">{t('navigation.toolbox.root_level')}</span>
          )}
        </span>
      </div>

      {/* Formulare sub-list */}
      <div className="p-3 border-b border-slate-200 bg-white">
        <span className="font-bold text-[11px] text-slate-500 flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Frame size={12} className="text-emerald-500" />
            {t('navigation.toolbox.forms', { count: forms.length })}
          </span>
          <span className="text-[10px] text-slate-400">{t('navigation.toolbox.click_to_add')}</span>
        </span>
        <div className="flex flex-col gap-1 mt-1.5">
          {forms.length === 0 ? (
            <span className="text-[10px] text-slate-400 italic">{t('navigation.toolbox.no_forms')}</span>
          ) : (
            forms.map(f => (
              <button
                key={f.id}
                onClick={() => onAddToolboxItem('form', f)}
                className="w-full text-left p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs flex items-center justify-between transition-colors group cursor-pointer"
              >
                <span className="text-slate-700 group-hover:text-emerald-900 font-medium truncate flex items-center gap-1.5">
                  <Frame size={12} className="text-slate-400 group-hover:text-emerald-600" />
                  {f.name}
                </span>
                <Plus size={12} className="text-slate-400 group-hover:text-emerald-600" />
              </button>
            ))
          )}
        </div>
      </div>

      {/* Tables sub-list */}
      <div className="p-3 border-b border-slate-200 bg-white">
        <span className="font-bold text-[11px] text-slate-500 flex items-center gap-1">
          <Database size={12} className="text-sky-500" />
          {t('navigation.toolbox.tables', { count: tables.length })}
        </span>
        <div className="flex flex-col gap-1 mt-1.5">
          {tables.map(t => (
            <button
              key={t.id}
              onClick={() => onAddToolboxItem('table', t)}
              className="w-full text-left p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs flex items-center justify-between transition-colors group cursor-pointer"
            >
              <span className="font-mono text-slate-700 group-hover:text-sky-900 font-medium truncate flex items-center gap-1.5">
                <Database size={12} className="text-slate-400 group-hover:text-sky-600" />
                {t.name}
              </span>
              <Plus size={12} className="text-slate-400 group-hover:text-sky-600" />
            </button>
          ))}
        </div>
      </div>

      {/* Queries sub-list */}
      <div className="p-3 border-b border-slate-200 bg-white">
        <span className="font-bold text-[11px] text-slate-500 flex items-center gap-1">
          <Search size={12} className="text-purple-500" />
          {t('navigation.toolbox.queries', { count: queries.length })}
        </span>
        <div className="flex flex-col gap-1 mt-1.5">
          {queries.length === 0 ? (
            <span className="text-[10px] text-slate-400 italic">{t('navigation.toolbox.no_queries')}</span>
          ) : (
            queries.map(q => (
              <button
                key={q.id}
                onClick={() => onAddToolboxItem('query', q)}
                className="w-full text-left p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-purple-50 hover:border-purple-300 text-xs flex items-center justify-between transition-colors group cursor-pointer"
              >
                <span className="font-mono text-slate-700 group-hover:text-purple-900 font-medium truncate flex items-center gap-1.5">
                  <Search size={12} className="text-slate-400 group-hover:text-purple-600" />
                  {q.name}
                </span>
                <Plus size={12} className="text-slate-400 group-hover:text-purple-600" />
              </button>
            ))
          )}
        </div>
      </div>

      {/* Reports sub-list */}
      <div className="p-3 bg-white border-b border-slate-200">
        <span className="font-bold text-[11px] text-slate-500 flex items-center gap-1">
          <FileText size={12} className="text-amber-500" />
          {t('navigation.toolbox.reports', { count: reports.length })}
        </span>
        <div className="flex flex-col gap-1 mt-1.5">
          {reports.length === 0 ? (
            <span className="text-[10px] text-slate-400 italic">{t('navigation.toolbox.no_reports')}</span>
          ) : (
            reports.map(r => (
              <button
                key={r.id}
                onClick={() => onAddToolboxItem('report', r)}
                className="w-full text-left p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs flex items-center justify-between transition-colors group cursor-pointer"
              >
                <span className="text-slate-700 group-hover:text-amber-900 font-medium truncate flex items-center gap-1.5">
                  <FileText size={12} className="text-slate-400 group-hover:text-amber-600" />
                  {r.name}
                </span>
                <Plus size={12} className="text-slate-400 group-hover:text-amber-600" />
              </button>
            ))
          )}
        </div>
      </div>

      {/* Custom Pages sub-list */}
      <div className="p-3 bg-white">
        <span className="font-bold text-[11px] text-slate-500 flex items-center gap-1">
          <LayoutTemplate size={12} className="text-emerald-500" />
          {t('navigation.toolbox.pages', { count: pages.length })}
        </span>
        <div className="flex flex-col gap-1 mt-1.5">
          {pages.length === 0 ? (
            <span className="text-[10px] text-slate-400 italic">{t('navigation.toolbox.no_pages')}</span>
          ) : (
            pages.map(p => (
              <button
                key={p.id}
                onClick={() => onAddToolboxItem('page', p)}
                className="w-full text-left p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs flex items-center justify-between transition-colors group cursor-pointer"
              >
                <span className="text-slate-700 group-hover:text-emerald-900 font-medium truncate flex items-center gap-1.5">
                  <LayoutTemplate size={12} className="text-slate-400 group-hover:text-emerald-600" />
                  {p.name}
                </span>
                <Plus size={12} className="text-slate-400 group-hover:text-emerald-600" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
