import React, { useState } from 'react';
import { APP_VERSION } from '../../../constants/appVersion';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useUIStore } from '../../../stores/useUIStore';
import {
  User,
  Palette,
  LogOut,
  CheckCircle2,
  Layers,
  Database,
  GitBranch,
  KeyRound,
  UploadCloud,
  Globe,
  type LucideIcon,
} from 'lucide-react';
import { ExternalProvidersSettings } from '../../../components/settings/ExternalProvidersSettings';
import { ApiTokensVaultPanel } from './ApiTokensVaultPanel';
import { GitAccountConnectPanel } from './GitAccountConnectPanel';
import { LocalGitBackupPanel } from './LocalGitBackupPanel';
import { ProductionTargetPanel } from './ProductionTargetPanel';
import { FtpDeployPanel } from './FtpDeployPanel';
import { OnlineDbManagerPanel } from '../../tools/live-db-sync/OnlineDbManagerPanel';

type AccountSectionId = 'profile' | 'databases' | 'git_backup' | 'api_tokens' | 'ftp' | 'providers';

interface AccountNavItem {
  id: AccountSectionId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  group: 'studio' | 'connections';
}

const ACCOUNT_SECTIONS: AccountNavItem[] = [
  {
    id: 'profile',
    label: 'Profil & Design',
    subtitle: 'Benutzer, AD, Theme & Lizenz',
    icon: User,
    group: 'studio',
  },
  {
    id: 'databases',
    label: 'Datenbank-Konten',
    subtitle: 'PostgreSQL, MySQL & SQL Server',
    icon: Database,
    group: 'connections',
  },
  {
    id: 'git_backup',
    label: 'Git & Sicherungen',
    subtitle: 'Lokale Backups & Git-Sync',
    icon: GitBranch,
    group: 'connections',
  },
  {
    id: 'api_tokens',
    label: 'API-Tokens & Tresor',
    subtitle: 'OS-Schlüsselbund für API-Keys',
    icon: KeyRound,
    group: 'connections',
  },
  {
    id: 'ftp',
    label: 'FTP / SFTP',
    subtitle: 'Server-Zugänge & Upload-Profile',
    icon: UploadCloud,
    group: 'connections',
  },
  {
    id: 'providers',
    label: 'Externe Provider',
    subtitle: 'Schema- & Vorlagen-Zugänge',
    icon: Globe,
    group: 'connections',
  },
];

export const KontoTab: React.FC<{ onRestored: () => Promise<void> }> = ({ onRestored }) => {
  const { t } = useTranslation();
  const { user, whoamiData, logout } = useAuthStore();
  const { darkMode, toggleDarkMode } = useUIStore();
  const [activeSection, setActiveSection] = useState<AccountSectionId>('profile');

  const currentMeta = ACCOUNT_SECTIONS.find((s) => s.id === activeSection) || ACCOUNT_SECTIONS[0];
  const studioItems = ACCOUNT_SECTIONS.filter((s) => s.group === 'studio');
  const connectionItems = ACCOUNT_SECTIONS.filter((s) => s.group === 'connections');

  const renderNavButton = (item: AccountNavItem) => {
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
      {/* Zweite Menü-Ebene innerhalb Datei > Konten */}
      <aside className="w-64 shrink-0 bg-[#242424] border-r border-[#383838] flex flex-col p-4 overflow-y-auto space-y-4">
        <div className="px-1">
          <h1 className="text-base font-semibold tracking-tight text-white">
            {t('backstage.account.title')}
          </h1>
          <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
            {t('backstage.account.subtitle')}
          </p>
        </div>

        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            DB Studio
          </div>
          {studioItems.map(renderNavButton)}
        </div>

        <div className="h-px bg-[#383838] mx-1" />

        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-400/80">
            Verbundene Konten & Dienste
          </div>
          {connectionItems.map(renderNavButton)}
        </div>
      </aside>

      {/* Rechte Inhaltsfläche */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="max-w-4xl space-y-6">
          <div className="pb-3 border-b border-[#3a3a3a]">
            <h2 className="text-xl font-light tracking-tight text-white">{currentMeta.label}</h2>
            <p className="text-xs text-neutral-400 mt-0.5">{currentMeta.subtitle}</p>
          </div>

          {activeSection === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* User Information */}
              <div className="space-y-6">
                <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                  <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-4">
                    {t('backstage.account.user_info')}
                  </h3>

                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-white text-lg font-bold shadow-xs">
                      {(user?.displayName || user?.name || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        {user?.displayName || user?.name || t('backstage.account.local_admin')}
                      </h4>
                      <p className="text-xs text-neutral-400">
                        {user?.email || 'admin@firma.local'}
                      </p>
                      {user?.isAdUser && (
                        <span className="inline-block mt-1 text-[10px] bg-indigo-900/60 text-indigo-300 font-bold px-1.5 py-0.5 rounded border border-indigo-500/30">
                          {t('backstage.account.ad_verified')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs border-t border-[#444444] pt-3">
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{t('backstage.account.role')}</span>
                      <span className="font-semibold text-white">{user?.role || 'Administrator'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{t('backstage.account.domain')}</span>
                      <span className="font-semibold text-white">
                        {(whoamiData as any)?.domain || t('backstage.account.local_domain')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{t('backstage.account.permission_level')}</span>
                      <span className="font-semibold text-emerald-400">{t('backstage.account.full_access')}</span>
                    </div>
                  </div>

                  {user?.isAuthenticated && (
                    <button
                      type="button"
                      onClick={logout}
                      className="mt-4 w-full flex items-center justify-center gap-2 py-2 bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 rounded-md text-xs font-semibold text-red-300 transition-colors cursor-pointer"
                    >
                      <LogOut size={14} />
                      <span>{t('backstage.account.logout')}</span>
                    </button>
                  )}
                </div>

                {/* Theme */}
                <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                  <div className="flex items-center gap-2 mb-3">
                    <Palette size={16} className="text-indigo-400" />
                    <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                      {t('backstage.account.theme_title')}
                    </h3>
                  </div>
                  <p className="text-xs text-neutral-400 mb-3">
                    {t('backstage.account.theme_desc')}
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => { if (!darkMode) toggleDarkMode(); }}
                      className={`p-3 rounded-lg border text-left text-xs font-medium transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-indigo-950/40 border-indigo-500 text-white'
                          : 'bg-[#383838] border-[#444444] text-neutral-300 hover:bg-[#3d3d3d]'
                      }`}
                    >
                      <div className="font-semibold">{t('sharedBtns.darkGrayDefault')}</div>
                      <div className="text-[10px] text-neutral-400 mt-0.5">DB Studio Charcoal</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => { if (darkMode) toggleDarkMode(); }}
                      className={`p-3 rounded-lg border text-left text-xs font-medium transition-colors cursor-pointer ${
                        !darkMode
                          ? 'bg-indigo-950/40 border-indigo-500 text-white'
                          : 'bg-[#383838] border-[#444444] text-neutral-300 hover:bg-[#3d3d3d]'
                      }`}
                    >
                      <div className="font-semibold">{t('sharedBtns.colorfulLight')}</div>
                      <div className="text-[10px] text-neutral-400 mt-0.5">{t('sharedBtns.classicContrast')}</div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Product Info & Version */}
              <div className="space-y-6">
                <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-base shadow-xs border border-indigo-400/40">
                      <Layers size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">DB Studio Pro</h3>
                      <p className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 size={13} />
                        <span>Aktiviert &amp; lizenziert</span>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs border-t border-[#444444] pt-3 text-neutral-300">
                    <p><strong>Version:</strong> {APP_VERSION} (Tauri 2 Desktop)</p>
                    <p><strong>Architektur:</strong> 64-Bit Rust Backend + React UI</p>
                    <p><strong>Engines:</strong> .dbsp (SQLite), Access (.accdb/.mdb), MySQL, PostgreSQL, MSSQL</p>
                    <p className="text-neutral-400 text-[11px] pt-2">
                      Enthält: Tabellen-Designer, Abfrage-Entwurf (SQL &amp; QBE), Formular-Generator, Berichts-Assistent, Workflow-Engine, Backend-Generator.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'databases' && <OnlineDbManagerPanel />}
          {activeSection === 'git_backup' && (
            <div className="space-y-6">
              <GitAccountConnectPanel />
              <LocalGitBackupPanel onRestored={onRestored} />
            </div>
          )}
          {activeSection === 'api_tokens' && <ApiTokensVaultPanel />}
          {activeSection === 'ftp' && (
            <div className="space-y-6">
              <ProductionTargetPanel />
              <FtpDeployPanel />
            </div>
          )}
          {activeSection === 'providers' && (
            <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
              <ExternalProvidersSettings />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
