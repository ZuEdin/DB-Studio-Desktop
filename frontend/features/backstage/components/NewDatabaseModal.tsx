import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DbType, FrontendFramework } from '../../../types/index';
import {
  X,
  Check,
  HardDrive,
  Cpu,
  Globe,
  Server,
  Layers,
  Plus,
  Lock,
  Cloud,
  Braces,
  Table2,
  PencilRuler,
  Sparkles,
  FolderOpen,
  Shield,
  FileCode2,
} from 'lucide-react';

export type InitialSchemaMode = 'default_table' | 'design_first' | 'starter_schema' | 'empty';

export interface NewDatabaseOptions {
  frontendFramework: FrontendFramework;
  initialMode: InitialSchemaMode;
  useSwagger: boolean;
  useAuth: boolean;
}

interface NewDatabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (
    name: string,
    dbType: DbType,
    language: 'csharp' | 'typescript' | 'php' | 'python',
    isCloud?: boolean,
    options?: NewDatabaseOptions
  ) => void;
}

export const NewDatabaseModal: React.FC<NewDatabaseModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const { t } = useTranslation();
  const [dbName, setDbName] = useState('Datenbank1');
  const [storageScope, setStorageScope] = useState<'private' | 'cloud'>('private');
  const [selectedEngine, setSelectedEngine] = useState<DbType>(DbType.SQLite);
  const [selectedLang, setSelectedLang] = useState<'csharp' | 'typescript' | 'php' | 'python'>('csharp');
  const [frontendFramework, setFrontendFramework] = useState<FrontendFramework>('react');
  const [initialMode, setInitialMode] = useState<InitialSchemaMode>('design_first');
  const [useSwagger, setUseSwagger] = useState(true);
  const [useAuth, setUseAuth] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = dbName.trim() || 'Datenbank1';
    onCreate(cleanName, selectedEngine, selectedLang, storageScope === 'cloud', {
      frontendFramework,
      initialMode,
      useSwagger,
      useAuth,
    });
  };

  const handleSelectFrontend = (fw: FrontendFramework) => {
    setFrontendFramework(fw);
    if (['blazor', 'mudblazor', 'maui', 'maui-native'].includes(fw)) {
      setSelectedLang('csharp');
    }
  };

  const handleSelectBackend = (lang: 'csharp' | 'typescript' | 'php' | 'python') => {
    setSelectedLang(lang);
    if (lang !== 'csharp' && ['blazor', 'mudblazor', 'maui', 'maui-native'].includes(frontendFramework)) {
      setFrontendFramework('react');
    }
  };

  const engines = [
    {
      id: DbType.SQLite,
      name: 'SQLite (.db / .sqlite) & IndexedDB',
      sub: 'Dateibasiert & lokal – ideal für Desktop (Tauri/MAUI), Offline & schnelles Prototyping',
      icon: HardDrive,
      badge: 'Standard',
    },
    {
      id: DbType.PostgreSQL,
      name: 'PostgreSQL',
      sub: 'Moderne Open-Source Enterprise-DB mit JSONB, Schemas & hoher Skalierbarkeit',
      icon: Cpu,
    },
    {
      id: DbType.MySQL,
      name: 'MySQL / MariaDB',
      sub: 'Klassische Web- und PHP-/Laravel-Datenbank für Cloud & On-Premise',
      icon: Globe,
    },
    {
      id: DbType.SQL,
      name: 'Microsoft SQL Server (MSSQL)',
      sub: 'T-SQL, Views, Stored Procedures & native .NET / Windows-Auth Integration',
      icon: Server,
    },
    {
      id: DbType.NoSQL,
      name: 'NoSQL / Dokumenten-DB (MongoDB / JSON)',
      sub: 'Schema-flexible Collections & verschachtelte JSON-Dokumente',
      icon: Braces,
    },
  ];

  const startModes: { id: InitialSchemaMode; label: string; desc: string; icon: React.ComponentType<any> }[] = [
    {
      id: 'design_first',
      label: 'Im Tabellen-Designer starten',
      desc: 'Erstellt Tabelle1 und öffnet direkt die Entwurfsansicht für eigene Felder',
      icon: PencilRuler,
    },
    {
      id: 'default_table',
      label: 'Standard-Tabelle (Datenansicht)',
      desc: 'Startet mit Tabelle1 (ID + Feld1) und 2 Beispieldatensätzen',
      icon: Table2,
    },
    {
      id: 'starter_schema',
      label: 'Starter-Schema (Kunden & Einstellungen)',
      desc: 'Legt direkt zwei verknüpfbare Basistabellen mit typischen Feldern an',
      icon: Sparkles,
    },
    {
      id: 'empty',
      label: 'Komplett leer',
      desc: 'Leeres Projekt ohne Tabellen – ideal für SQL/Schema-Import',
      icon: FolderOpen,
    },
  ];

  const frontendOptions: { id: FrontendFramework; label: string }[] = [
    { id: 'react', label: 'React + Vite' },
    { id: 'angular', label: 'Angular' },
    { id: 'vue', label: 'Vue 3 + Vite' },
    { id: 'blazor', label: 'Blazor (WASM)' },
    { id: 'mudblazor', label: 'MudBlazor' },
    { id: 'maui', label: '.NET MAUI' },
    { id: 'tauri', label: 'Tauri Desktop' },
    { id: 'none', label: 'Nur API / Ohne UI' },
  ];

  return (
    <div
      className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#252526] border border-[#454545] rounded-2xl shadow-2xl overflow-hidden text-neutral-100 animate-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e1e1e] border-b border-[#383838] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/25 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Layers size={18} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{t('backstage.new_modal.title')}</h2>
              <p className="text-xs text-neutral-400">
                Datenbank-Engine, Start-Struktur und Ziel-Stack für das neue Projekt festlegen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-700/70 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-y-auto">
            {/* Linke Spalte: Name, Scope & Datenbank-Engine */}
            <div className="lg:col-span-6 space-y-5">
              {/* Name & Speicherort */}
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                    {t('backstage.new_modal.name_label')}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={dbName}
                      onChange={(e) => setDbName(e.target.value)}
                      placeholder={t('backstage.new_modal.name_placeholder')}
                      className="w-full bg-[#333334] border border-[#4e4e50] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-lg px-3.5 py-2 text-sm text-white placeholder-neutral-500 outline-none pr-16 font-medium"
                      autoFocus
                    />
                    <span className="absolute right-3 text-xs text-neutral-400 font-mono pointer-events-none select-none">
                      .dbsp
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStorageScope('private')}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      storageScope === 'private'
                        ? 'bg-indigo-950/60 border-indigo-500 text-white'
                        : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="flex items-center gap-1.5 font-semibold text-xs">
                        <Lock size={13} className="text-indigo-400" />
                        {t('backstage.new_modal.private_title')}
                      </span>
                      <span className="text-[9px] font-bold bg-indigo-600/80 text-indigo-100 px-1.5 py-0.5 rounded">
                        Lokal
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 leading-snug">
                      {t('backstage.new_modal.private_desc')}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStorageScope('cloud')}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      storageScope === 'cloud'
                        ? 'bg-sky-950/60 border-sky-500 text-white'
                        : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="flex items-center gap-1.5 font-semibold text-xs">
                        <Cloud size={13} className="text-sky-400" />
                        {t('backstage.new_modal.cloud_title')}
                      </span>
                      <span className="text-[9px] font-bold bg-sky-600/80 text-sky-100 px-1.5 py-0.5 rounded">
                        Team
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 leading-snug">
                      {t('backstage.new_modal.cloud_desc')}
                    </p>
                  </button>
                </div>
              </div>

              {/* Datenbank-Engine */}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                  Datenbank-Engine (SQLite, SQL &amp; NoSQL)
                </label>
                <div className="space-y-1.5">
                  {engines.map((eng) => {
                    const Icon = eng.icon;
                    const isSelected = selectedEngine === eng.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => setSelectedEngine(eng.id)}
                        className={`w-full flex items-start gap-3 p-2.5 rounded-lg border text-left transition-all ${
                          isSelected
                            ? 'bg-indigo-950/45 border-indigo-500/80 text-white'
                            : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839] hover:border-neutral-500'
                        }`}
                      >
                        <Icon
                          size={16}
                          className={`shrink-0 mt-0.5 ${isSelected ? 'text-indigo-400' : 'text-neutral-400'}`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold">{eng.name}</span>
                            {eng.badge && (
                              <span className="text-[9px] bg-indigo-600 text-white font-bold px-1.5 py-0.5 rounded">
                                {eng.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-400 mt-0.5 leading-snug">{eng.sub}</p>
                        </div>
                        {isSelected && <Check size={15} className="text-indigo-400 shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Rechte Spalte: Start-Struktur & Tech-Stack */}
            <div className="lg:col-span-6 space-y-5">
              {/* Start-Modus */}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                  Start-Struktur für das Datenbank-Design
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {startModes.map((mode) => {
                    const Icon = mode.icon;
                    const active = initialMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setInitialMode(mode.id)}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          active
                            ? 'bg-emerald-950/40 border-emerald-500/80 text-white'
                            : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                          <Icon size={13} className={active ? 'text-emerald-400' : 'text-neutral-400'} />
                          <span className="truncate">{mode.label}</span>
                        </div>
                        <p className="text-[10px] text-neutral-400 leading-snug">{mode.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Backend-Technologie */}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                  {t('backstage.new_modal.backend_label')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'csharp', label: '.NET 10 / C#' },
                    { id: 'typescript', label: 'Node / Express' },
                    { id: 'php', label: 'PHP / Laravel' },
                    { id: 'python', label: 'Python / FastAPI' },
                  ].map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => handleSelectBackend(lang.id as any)}
                      className={`py-2 px-2 rounded-lg text-xs text-center border font-medium transition-colors ${
                        selectedLang === lang.id
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Frontend / App-Ziel */}
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                  Frontend / App-Framework
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {frontendOptions.map((fw) => (
                    <button
                      key={fw.id}
                      type="button"
                      onClick={() => handleSelectFrontend(fw.id)}
                      className={`py-2 px-2 rounded-lg text-[11px] text-center border font-medium transition-colors truncate ${
                        frontendFramework === fw.id
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : 'bg-[#2f2f30] border-[#444444] text-neutral-300 hover:bg-[#383839]'
                      }`}
                    >
                      {fw.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Zusatzoptionen */}
              <div className="pt-1 space-y-2">
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
                  API &amp; Sicherheits-Optionen
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setUseSwagger((v) => !v)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors ${
                      useSwagger
                        ? 'bg-[#2d3446] border-indigo-500/70 text-white'
                        : 'bg-[#2f2f30] border-[#444444] text-neutral-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <FileCode2 size={14} className={useSwagger ? 'text-indigo-400' : 'text-neutral-500'} />
                      Swagger / OpenAPI
                    </span>
                    <span className={`text-[10px] font-bold ${useSwagger ? 'text-emerald-400' : 'text-neutral-500'}`}>
                      {useSwagger ? 'AN' : 'AUS'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUseAuth((v) => !v)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors ${
                      useAuth
                        ? 'bg-[#2d3446] border-indigo-500/70 text-white'
                        : 'bg-[#2f2f30] border-[#444444] text-neutral-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Shield size={14} className={useAuth ? 'text-indigo-400' : 'text-neutral-500'} />
                      Login &amp; Rollen
                    </span>
                    <span className={`text-[10px] font-bold ${useAuth ? 'text-emerald-400' : 'text-neutral-500'}`}>
                      {useAuth ? 'AN' : 'AUS'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-6 py-3.5 bg-[#1e1e1e] border-t border-[#383838] shrink-0">
            <div className="text-[11px] text-neutral-400">
              Engine: <strong className="text-neutral-200">{selectedEngine}</strong> · Stack:{' '}
              <strong className="text-neutral-200">{selectedLang}</strong> +{' '}
              <strong className="text-neutral-200">{frontendFramework}</strong>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-700 rounded-lg transition-colors"
              >
                {t('backstage.new_modal.cancel')}
              </button>
              <button
                type="submit"
                className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-md transition-colors"
              >
                <Plus size={15} />
                <span>{t('backstage.new_modal.create_btn')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
