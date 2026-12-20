import React from 'react';
import { useTranslation } from 'react-i18next';
import { Users, ClipboardList, Monitor, Search, Check } from 'lucide-react';

export const LiveCollaborationSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="bg-slate-50 py-16 px-6 border-b border-slate-200" id="live-collaboration-section">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded">
            {t('dashboard.info.collab.badge')}
          </span>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 mt-3">
            {t('dashboard.info.collab.title')}
          </h2>
          <p className="text-slate-600 text-sm max-w-2xl mx-auto mt-3">
            {t('dashboard.info.collab.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Collaboration Box */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex gap-4" id="collab-box-info">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl shrink-0 h-12 w-12 flex items-center justify-center">
              <Users size={24} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base mb-2">{t('dashboard.info.collab.c1_title')}</h3>
              <p className="text-slate-600 text-xs leading-relaxed mb-4">
                {t('dashboard.info.collab.c1_desc')}
              </p>
              <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c1_t1')}</span>
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c1_t2')}</span>
              </div>
            </div>
          </div>

          {/* Kanban Ticket-Board Box */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex gap-4" id="kanban-box-info">
            <div className="p-3 bg-red-50 text-red-500 rounded-xl shrink-0 h-12 w-12 flex items-center justify-center">
              <ClipboardList size={24} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base mb-2">{t('dashboard.info.collab.c2_title')}</h3>
              <p className="text-slate-600 text-xs leading-relaxed mb-4">
                {t('dashboard.info.collab.c2_desc')}
              </p>
              <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c2_t1')}</span>
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c2_t2')}</span>
              </div>
            </div>
          </div>

          {/* Virtual High-Performance Table Grid */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex gap-4" id="virtual-grid-info">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl shrink-0 h-12 w-12 flex items-center justify-center">
              <Monitor size={24} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base mb-2">{t('dashboard.info.collab.c3_title')}</h3>
              <p className="text-slate-600 text-xs leading-relaxed mb-4">
                {t('dashboard.info.collab.c3_desc')}
              </p>
              <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c3_t1')}</span>
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c3_t2')}</span>
              </div>
            </div>
          </div>

          {/* Command Palette (Ctrl+K) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex gap-4" id="command-palette-info">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl shrink-0 h-12 w-12 flex items-center justify-center">
              <Search size={24} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base mb-2">{t('dashboard.info.collab.c4_title')}</h3>
              <p className="text-slate-600 text-xs leading-relaxed mb-4">
                {t('dashboard.info.collab.c4_desc_1')}<kbd className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-300 font-mono text-xs">{t('dashboard.info.collab.c4_kbd')}</kbd>{t('dashboard.info.collab.c4_desc_2')}
              </p>
              <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c4_t1')}</span>
                <span className="bg-slate-100 text-slate-700 px-2 py-1 rounded">{t('dashboard.info.collab.c4_t2')}</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
