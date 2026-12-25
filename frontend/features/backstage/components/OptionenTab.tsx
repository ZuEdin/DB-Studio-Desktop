import React from 'react';
import { useTranslation } from 'react-i18next';
import { useUIStore } from '../../../stores/useUIStore';
import { 
  Save, 
  Keyboard, 
  FileText, 
  ShieldCheck,
  Scale,
  ShieldAlert,
  Clock,
  RefreshCcw,
  Bug,
  ArrowRight
} from 'lucide-react';
import { useDisclaimerStore } from '../../../stores/useDisclaimerStore';
import { ExternalProvidersSettings } from '../../../components/settings/ExternalProvidersSettings';
import { SharedRuntimesPanel } from './SharedRuntimesPanel';
import { LocalGitBackupPanel } from './LocalGitBackupPanel';
import { SystemHealthPanel } from './SystemHealthPanel';
import { FtpDeployPanel } from './FtpDeployPanel';
import { OnlineDbManagerPanel } from '../../tools/live-db-sync/OnlineDbManagerPanel';
import { AddInsManagerPanel } from './AddInsManagerPanel';

export const OptionenTab: React.FC<{ onRestored: () => Promise<void> }> = ({ onRestored }) => {
  const { t, i18n } = useTranslation();
  const ui = useUIStore();
  const { 
    status: disclaimerStatus, 
    acceptedAt: disclaimerAcceptedAt, 
    revokeDisclaimer, 
    openModal: openDisclaimerModal 
  } = useDisclaimerStore();

  const handleSaveOptions = () => {
    ui.addToast(t('backstage.options.saved_toast'), 'success');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#2b2b2b] text-neutral-100 overflow-y-auto px-10 py-6 select-none">
      <div className="mb-6">
        <h1 className="text-2xl font-light tracking-tight text-white mb-1">
          {t('backstage.options.title')}
        </h1>
        <p className="text-xs text-neutral-400">
          {t('backstage.options.subtitle')}
        </p>
      </div>

      {/* Bug Report & Feedback Shortcut Banner in Options */}
      <div className="max-w-3xl mb-6 p-4 rounded-xl bg-[#332630] border border-rose-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold text-rose-300 uppercase tracking-wider bg-rose-950/90 px-2 py-0.5 rounded border border-rose-700/60 flex items-center gap-1">
              <Bug size={11} className="text-rose-400" /> {t('backstage.options.bug_badge')}
            </span>
            <span className="text-xs text-neutral-300 font-semibold">{t('backstage.options.bug_subbadge')}</span>
          </div>
          <h2 className="text-sm font-bold text-white">
            {t('backstage.options.bug_heading')}
          </h2>
          <p className="text-xs text-neutral-300 mt-0.5">
            {t('backstage.options.bug_desc')}
          </p>
        </div>
        <button
          onClick={() => {
            ui.setBackstageActiveTab('feedback_bug');
          }}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shrink-0 shadow-md flex items-center gap-1.5 cursor-pointer"
        >
          <Bug size={14} /> {t('backstage.options.bug_btn')} <ArrowRight size={14} />
        </button>
      </div>

      <div className="space-y-6 max-w-3xl">

        {/* Auto-Save */}
        <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
          <div className="flex items-center gap-2 mb-3">
            <Save size={16} className="text-emerald-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('backstage.options.autosave_title')}
            </h2>
          </div>
          <div className="flex items-center justify-between text-xs">
            <div>
              <span className="font-medium text-white">{t('backstage.options.autosave_heading')}</span>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {t('backstage.options.autosave_desc')}
              </p>
            </div>
            <span className="px-2 py-1 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 text-xs font-semibold">
              {t('backstage.options.autosave_active')}
            </span>
          </div>
        </div>

        {/* Code-Generierung & Haftungsausschluss-Zustimmung */}
        <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale size={16} className="text-amber-400" />
              <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                {t('backstage.options.disclaimer_title')}
              </h2>
            </div>
            {disclaimerStatus === 'persistent' && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-400" />
                {t('backstage.options.disclaimer_persistent')}
              </span>
            )}
            {disclaimerStatus === 'session' && (
              <span className="px-2.5 py-1 rounded-full bg-amber-950/70 text-amber-300 border border-amber-500/40 text-[11px] font-bold flex items-center gap-1.5">
                <Clock size={13} className="text-amber-400" />
                {t('backstage.options.disclaimer_session')}
              </span>
            )}
            {disclaimerStatus === 'unconfirmed' && (
              <span className="px-2.5 py-1 rounded-full bg-rose-950/70 text-rose-300 border border-rose-500/40 text-[11px] font-bold flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-rose-400" />
                {t('backstage.options.disclaimer_unconfirmed')}
              </span>
            )}
          </div>

          <div className="text-xs text-neutral-300 space-y-2 bg-[#2a2a2a] p-3.5 rounded-lg border border-[#404040]">
            <p className="leading-relaxed text-[11.5px] text-neutral-300">
              {t('backstage.options.disclaimer_text')}
            </p>
            {disclaimerAcceptedAt && (
              <p className="text-[11px] text-neutral-400">
                {t('backstage.options.disclaimer_last')} <strong className="text-neutral-200">{new Date(disclaimerAcceptedAt).toLocaleString(i18n.language)}</strong>
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => openDisclaimerModal(t('fileOptions.review'))}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/40 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileText size={13} />
              <span>{t('backstage.options.disclaimer_review')}</span>
            </button>

            {disclaimerStatus !== 'unconfirmed' && (
              <button
                type="button"
                onClick={() => {
                  revokeDisclaimer();
                  ui.addToast(t('backstage.options.disclaimer_revoked_toast'), 'info');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-950/40 hover:bg-red-900/50 text-red-300 border border-red-500/30 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCcw size={13} />
                <span>{t('backstage.options.disclaimer_revoke')}</span>
              </button>
            )}
          </div>
        </div>

        {/* External Schema & Template Providers */}
        <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
          <ExternalProvidersSettings />
        </div>

        {/* Zentrale Shared Runtimes & Junction Cache */}
        <SharedRuntimesPanel />

        {/* Lokale Backups, Git & Packaging */}
        <LocalGitBackupPanel onRestored={onRestored} />

        {/* System-Diagnose, Port-Killer & Windows-Autostart */}
        <SystemHealthPanel />

        {/* FTP / SFTP-Upload & Deployment-Profile */}
        <FtpDeployPanel />

        {/* Native Online-Datenbanken (PostgreSQL, MySQL, MS SQL) */}
        <OnlineDbManagerPanel />

        {/* Add-Ins & Plugins */}
        <AddInsManagerPanel />

        {/* Keyboard Shortcuts Overview */}
        <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
          <div className="flex items-center gap-2 mb-3">
            <Keyboard size={16} className="text-blue-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('backstage.options.shortcuts_title')}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_save')}</span>
              <span className="font-mono font-bold text-neutral-200">{t('fileOptions.ctrl')} + S</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_palette')}</span>
              <span className="font-mono font-bold text-neutral-200">{t('fileOptions.ctrl')} + K</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_new_table')}</span>
              <span className="font-mono font-bold text-neutral-200">Alt + N</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_search')}</span>
              <span className="font-mono font-bold text-neutral-200">{t('fileOptions.ctrl')} + F</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_backstage')}</span>
              <span className="font-mono font-bold text-neutral-200">Esc</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_run')}</span>
              <span className="font-mono font-bold text-neutral-200">F5</span>
            </div>
            <div className="flex justify-between p-2.5 rounded bg-[#2d2d2d]">
              <span className="text-neutral-400">{t('backstage.options.shortcut_rebuild')}</span>
              <span className="font-mono font-bold text-neutral-200">{t('fileOptions.ctrl')} + F5</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSaveOptions}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-bold rounded-md shadow-xs transition-colors"
          >
            {t('backstage.options.apply_btn')}
          </button>
        </div>
      </div>
    </div>
  );
};

