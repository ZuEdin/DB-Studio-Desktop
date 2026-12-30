import React, { useState } from 'react';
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
  ArrowRight,
  SlidersHorizontal,
  Sparkles,
  Puzzle,
  Cpu,
  Globe,
  type LucideIcon,
} from 'lucide-react';
import { useDisclaimerStore } from '../../../stores/useDisclaimerStore';
import { useConfigStore, clearLocalPrivacySession, DEFAULT_PRIVACY_CONFIG } from '../../../stores/useConfigStore';
import { useProjectStore } from '../../../stores/useProjectStore';
import { LanguageSelector } from '../../../components/LanguageSelector';
import { CleanCodeSettingsPanel } from './CleanCodeSettingsPanel';
import { OrphanedBackupsPanel } from './OrphanedBackupsPanel';
import { SharedRuntimesPanel } from './SharedRuntimesPanel';
import { SystemHealthPanel } from './SystemHealthPanel';
import { AddInsManagerPanel } from './AddInsManagerPanel';
import { McpSettingsPanel } from './McpSettingsPanel';

type OptionSectionId = 'general' | 'clean_code' | 'plugins' | 'system_updates';

interface OptionNavItem {
  id: OptionSectionId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  group: 'app' | 'system';
}

const getOptionSections = (isGerman: boolean): OptionNavItem[] => [
  {
    id: 'general',
    label: isGerman ? 'Allgemein & Sicherheit' : 'General & Security',
    subtitle: isGerman ? 'Auto-Save, Zustimmung & Kürzel' : 'Auto-Save, Disclaimer & Shortcuts',
    icon: SlidersHorizontal,
    group: 'app',
  },
  {
    id: 'clean_code',
    label: 'Clean Code',
    subtitle: isGerman ? 'snake_case & Namensrichtlinien' : 'snake_case & Naming Conventions',
    icon: Sparkles,
    group: 'app',
  },
  {
    id: 'plugins',
    label: 'Add-Ins & Plugins',
    subtitle: isGerman ? 'Lokale Erweiterungen verwalten' : 'Manage local extensions',
    icon: Puzzle,
    group: 'app',
  },
  {
    id: 'system_updates',
    label: isGerman ? 'SDKs, Updates & Diagnose' : 'SDKs, Updates & Diagnostics',
    subtitle: isGerman ? 'Runtimes, Port-Killer & Autostart' : 'Runtimes, Port Killer & Autostart',
    icon: Cpu,
    group: 'system',
  },
];

export const OptionenTab: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');
  const optionSections = getOptionSections(isGerman);
  const ui = useUIStore();
  const privacy = useConfigStore((s) => s.config.privacy || DEFAULT_PRIVACY_CONFIG);
  const updateConfig = useConfigStore((s) => s.updateConfig);
  const closeProject = useProjectStore((s) => s.closeProject);
  const [activeSection, setActiveSection] = useState<OptionSectionId>('general');
  const {
    status: disclaimerStatus,
    acceptedAt: disclaimerAcceptedAt,
    revokeDisclaimer,
    openModal: openDisclaimerModal,
  } = useDisclaimerStore();

  const handleSaveOptions = () => {
    ui.addToast(t('backstage.options.saved_toast'), 'success');
  };

  const currentMeta = optionSections.find((s) => s.id === activeSection) || optionSections[0];
  const appItems = optionSections.filter((s) => s.group === 'app');
  const systemItems = optionSections.filter((s) => s.group === 'system');

  const renderNavButton = (item: OptionNavItem) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveSection(item.id)}
        className={`w-full text-left flex items-start gap-2.5 px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
          isActive
            ? 'bg-indigo-600/20 text-white border border-indigo-500/40'
            : 'text-neutral-300 hover:bg-[#303030] hover:text-white border border-transparent'
        }`}
      >
        <Icon
          size={16}
          className={`shrink-0 mt-0.5 ${isActive ? 'text-indigo-400' : 'text-neutral-400'}`}
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold leading-tight truncate">{item.label}</div>
          <div className="text-[10.5px] text-neutral-400 leading-tight mt-0.5 truncate">
            {item.subtitle}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex-1 flex h-full bg-[#2b2b2b] text-neutral-100 overflow-hidden select-none">
      {/* Zweite Menü-Ebene innerhalb Datei > Optionen */}
      <aside className="w-64 shrink-0 bg-[#242424] border-r border-[#383838] flex flex-col justify-between p-4 overflow-y-auto">
        <div className="space-y-4">
          <div className="px-1">
            <h1 className="text-base font-semibold tracking-tight text-white">
              {t('backstage.options.title')}
            </h1>
            <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
              {t('backstage.options.subtitle')}
            </p>
          </div>

          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              {isGerman ? 'Anwendung' : 'Application'}
            </div>
            {appItems.map(renderNavButton)}
          </div>

          <div className="h-px bg-[#383838] mx-1" />

          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-amber-400/80">
              {isGerman ? 'System & Wartung' : 'System & Maintenance'}
            </div>
            {systemItems.map(renderNavButton)}
          </div>
        </div>

        {/* Kompakter Bug-Report-Link am unteren Rand */}
        <div className="pt-4 mt-4 border-t border-[#383838]">
          <button
            type="button"
            onClick={() => ui.setBackstageActiveTab('feedback_bug')}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#332630] hover:bg-[#3f2c3a] border border-rose-500/30 text-rose-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Bug size={14} className="text-rose-400" />
              <span>{t('backstage.options.bug_btn')}</span>
            </span>
            <ArrowRight size={13} className="text-rose-300" />
          </button>
        </div>
      </aside>

      {/* Rechte Inhaltsfläche der gewählten Kategorie */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="max-w-3xl space-y-6">
          <div className="pb-3 border-b border-[#3a3a3a]">
            <h2 className="text-xl font-light tracking-tight text-white">{currentMeta.label}</h2>
            <p className="text-xs text-neutral-400 mt-0.5">{currentMeta.subtitle}</p>
          </div>

          {activeSection === 'general' && (
            <>
              {/* Sprache / Language (jederzeit wählbar, auch vor der ersten Datenbank) */}
              <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                <div className="flex items-center gap-2 mb-3">
                  <Globe size={16} className="text-sky-400" />
                  <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    {t('dialogText.runnerJsConsole.languageCardTitle')}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-medium text-white">
                      {t('dialogText.runnerJsConsole.languageCardHeading')}
                    </span>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      {t('dialogText.runnerJsConsole.languageCardDesc')}
                    </p>
                  </div>
                  <LanguageSelector />
                </div>
              </div>

              {/* Auto-Save */}
              <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                <div className="flex items-center gap-2 mb-3">
                  <Save size={16} className="text-emerald-400" />
                  <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    {t('backstage.options.autosave_title')}
                  </h3>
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

              {/* Verwaiste lokale Tabellensicherungen (DSGVO-Aufräumen) */}
              <OrphanedBackupsPanel />

              {/* Mehrbenutzer-Datenschutz & Privat-Reset (A0) */}
              <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-sky-400" />
                    <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                      {isGerman ? 'Mehrbenutzer-Datenschutz & Sitzung' : 'Multi-User Privacy & Session'}
                    </h3>
                  </div>
                </div>
                <label className="flex items-start justify-between gap-3 text-xs cursor-pointer">
                  <div>
                    <span className="font-medium text-white">
                      {isGerman
                        ? 'Zuletzt geöffnete Projekte auf der Startseite ausblenden'
                        : 'Hide recently opened projects on the start screen'}
                    </span>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      {isGerman
                        ? 'Verhindert auf geteilten PCs / Schulrechnern, dass der nächste Benutzer sieht, welche .dbsp-Datei zuvor geöffnet war (im Education Mode automatisch aktiv).'
                        : 'Prevents the next user on shared PCs from seeing which .dbsp file was opened previously (enabled automatically in Education Mode).'}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacy.hideRecentProjectsOnStart}
                    onChange={(e) =>
                      updateConfig({
                        privacy: { ...privacy, hideRecentProjectsOnStart: e.target.checked },
                      })
                    }
                    className="mt-1 h-4 w-4 accent-indigo-500 cursor-pointer shrink-0"
                  />
                </label>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalPrivacySession();
                      closeProject();
                      ui.addToast(
                        isGerman
                          ? 'Sitzung & Verlaufsliste geleert (lokale .dbsp-Dateien bleiben erhalten).'
                          : 'Session and recent history cleared (local .dbsp files remain intact).',
                        'info'
                      );
                    }}
                    className="px-3 py-1.5 rounded bg-sky-950/60 hover:bg-sky-900/60 text-sky-200 border border-sky-500/40 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {isGerman
                      ? 'Sitzung & Verlaufsliste leeren (Privat-Reset)'
                      : 'Clear Session & Recent History (Privacy Reset)'}
                  </button>
                </div>
              </div>

              {/* Code-Generierung & Haftungsausschluss-Zustimmung */}
              <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Scale size={16} className="text-amber-400" />
                    <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                      {t('backstage.options.disclaimer_title')}
                    </h3>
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
                      {t('backstage.options.disclaimer_last')}{' '}
                      <strong className="text-neutral-200">
                        {new Date(disclaimerAcceptedAt).toLocaleString(i18n.language)}
                      </strong>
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

              {/* Keyboard Shortcuts Overview */}
              <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                <div className="flex items-center gap-2 mb-3">
                  <Keyboard size={16} className="text-blue-400" />
                  <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    {t('backstage.options.shortcuts_title')}
                  </h3>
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
                  type="button"
                  onClick={handleSaveOptions}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-bold rounded-md shadow-xs transition-colors cursor-pointer"
                >
                  {t('backstage.options.apply_btn')}
                </button>
              </div>
            </>
          )}

          {activeSection === 'clean_code' && <CleanCodeSettingsPanel />}

          {activeSection === 'plugins' && (
            <>
              <AddInsManagerPanel />
              <McpSettingsPanel />
            </>
          )}

          {activeSection === 'system_updates' && (
            <>
              <SystemHealthPanel />
              <SharedRuntimesPanel />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
