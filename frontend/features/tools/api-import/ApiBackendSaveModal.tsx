import React from 'react';
import { useTranslation } from 'react-i18next';
import { Server, Save, RefreshCw } from 'lucide-react';
import { inferFieldType } from '../../../utils/apiImportHelper';

interface ApiBackendSaveModalProps {
  showBackendApiModal: boolean;
  setShowBackendApiModal: (show: boolean) => void;
  backendApiName: string;
  setBackendApiName: (name: string) => void;
  primaryKeyCol: string | null;
  setPrimaryKeyCol: (col: string | null) => void;
  columns: string[];
  schemaOverrides: Record<string, any>;
  data: any[];
  backendApiOption: 'A' | 'B';
  setBackendApiOption: (option: 'A' | 'B') => void;
  backendRefreshInterval: number;
  setBackendRefreshInterval: (interval: number) => void;
  performBackendSave: () => void;
  isRegistering: boolean;
}

export const ApiBackendSaveModal: React.FC<ApiBackendSaveModalProps> = ({
  showBackendApiModal,
  setShowBackendApiModal,
  backendApiName,
  setBackendApiName,
  primaryKeyCol,
  setPrimaryKeyCol,
  columns,
  schemaOverrides,
  data,
  backendApiOption,
  setBackendApiOption,
  backendRefreshInterval,
  setBackendRefreshInterval,
  performBackendSave,
  isRegistering,
}) => {
  const { t } = useTranslation();
  if (!showBackendApiModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-slate-50 border-b border-slate-100 px-6 py-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Server size={18} className="text-indigo-600" /> {t('dialogText.apiBackendSave.registerBackendApi')}
          </h3>
          <button title={t('tables.common.close')}
            type="button"
            onClick={() => setShowBackendApiModal(false)}
            className="text-slate-400 hover:text-slate-600 font-bold text-sm"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{t('dialogText.apiBackendSave.tableApiName')}</label>
            <input 
              type="text" 
              value={backendApiName}
              onChange={e => setBackendApiName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder={t('dialogText.apiBackendSave.customersapi')}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none placeholder:text-slate-300 bg-white"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">{t('dialogText.apiBackendSave.availableAtTheBackendEndpoint')} <code>/api/backend-apis/{backendApiName || 'name'}/data</code> {t('dialogText.apiBackendSave.available')}</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{t('dialogText.apiBackendSave.primaryKeyPk')}</label>
            <select 
              value={primaryKeyCol || '__auto_id__'}
              onChange={e => {
                const val = e.target.value;
                setPrimaryKeyCol(val === '__auto_id__' ? null : val);
              }}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="__auto_id__">{t('dialogText.apiBackendSave.automaticallyGeneratedIdId')}</option>
              {columns.map(col => (
                <option key={col} value={col}>{t('dialogText.apiBackendSave.customKey')} {col} ({schemaOverrides[col] || (Array.isArray(data[0]?.[col]) ? 'TEXT' : inferFieldType(data[0]?.[col]))})</option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-1 block">
              {primaryKeyCol 
                ? t('dialogText.apiBackendSave.useTheExistingFieldAs', { name: primaryKeyCol })
                : t('dialogText.apiBackendSave.addAnAutoIncrementingId')
              }
            </span>
          </div>

          {/* Options A & B Cards */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">{t('dialogText.apiBackendSave.backendExecutionMode')}</label>
            <div className="grid grid-cols-1 gap-3">
              {/* Option A */}
              <div 
                onClick={() => setBackendApiOption('A')}
                className={`border rounded-lg p-3.5 cursor-pointer transition-all ${backendApiOption === 'A' ? 'border-indigo-600 bg-indigo-50/40 shadow-sm' : 'border-slate-200 hover:border-slate-300 bg-white'}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${backendApiOption === 'A' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                      {backendApiOption === 'A' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    {t('dialogText.apiBackendSave.optionALiveBackendProxy')}
                  </span>
                  <span className="text-[9px] bg-sky-100 text-sky-800 font-extrabold px-1.5 py-0.5 rounded uppercase">Live</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-normal pl-5">
                  {t('dialogText.apiBackendSave.theServerFetchesDataFrom')}
                </p>
              </div>

              {/* Option B */}
              <div 
                onClick={() => setBackendApiOption('B')}
                className={`border rounded-lg p-3.5 cursor-pointer transition-all ${backendApiOption === 'B' ? 'border-indigo-600 bg-indigo-50/40 shadow-sm' : 'border-slate-200 hover:border-slate-300 bg-white'}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${backendApiOption === 'B' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                      {backendApiOption === 'B' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    {t('dialogText.apiBackendSave.optionBServerDatabaseAnd')}
                  </span>
                  <span className="text-[9px] bg-emerald-100 text-emerald-800 font-extrabold px-1.5 py-0.5 rounded uppercase">Fast & Offline</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-normal pl-5">
                  {t('dialogText.apiBackendSave.theServerDownloadsTheData')}
                </p>
              </div>
            </div>
          </div>

          {/* Sync Interval */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{t('dialogText.apiBackendSave.automaticSyncInterval')}</label>
            <select 
              value={backendRefreshInterval}
              onChange={e => setBackendRefreshInterval(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value={0}>{t('dialogText.apiBackendSave.manualOnlyRefreshButton')}</option>
              <option value={10}>{t('dialogText.apiBackendSave.syncEvery10MinutesIn')}</option>
              <option value={30}>{t('dialogText.apiBackendSave.syncEvery30MinutesIn')}</option>
              <option value={60}>{t('dialogText.apiBackendSave.syncHourlyInTheBackground')}</option>
              <option value={1440}>{t('dialogText.apiBackendSave.syncDailyInTheBackground')}</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-100 px-6 py-4 flex justify-end gap-2 shrink-0">
          <button 
            type="button"
            onClick={() => setShowBackendApiModal(false)}
            disabled={isRegistering}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            {t('backstage.new_modal.cancel')}
          </button>
          <button 
            type="button"
            onClick={performBackendSave}
            disabled={isRegistering || !backendApiName}
            className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            {isRegistering ? (
              <>
                <RefreshCw className="animate-spin text-white" size={14} /> {t('toolButtons.registering')}
              </>
            ) : (
              <>
                <Save size={14} /> {t('toolButtons.saveApiInBackend')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
