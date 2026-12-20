import React from 'react';
import {
  Table2,
  SearchCode,
  LayoutTemplate,
  FileText,
  Cpu,
  HardDrive,
  FolderGit2,
  Shield,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface DesktopOverviewSectionProps {
  onNavigateAction: (
    type: 'table_create' | 'query_designer' | 'create_report' | 'create_form' | 'table_data',
    id?: string
  ) => void;
  projectLoaded: boolean;
  stats: {
    tables: number;
    queries: number;
    forms: number;
    reports: number;
  };
}

export const DesktopOverviewSection: React.FC<DesktopOverviewSectionProps> = ({
  onNavigateAction,
  projectLoaded,
  stats,
}) => {
  const quickActions = [
    {
      title: 'Tabellen-Designer',
      desc: 'Felder, Datentypen, Primärschlüssel, Indizes und Beziehungen visuell modellieren.',
      count: `${stats.tables} Tabellen`,
      icon: <Table2 size={18} className="text-indigo-400" />,
      action: () => onNavigateAction('table_create'),
    },
    {
      title: 'Abfragen & SQL',
      desc: 'Visueller Query-Designer und SQL-Editor mit direkter Ausführung auf Projektdaten.',
      count: `${stats.queries} Abfragen`,
      icon: <SearchCode size={18} className="text-emerald-400" />,
      action: () => onNavigateAction('query_designer'),
    },
    {
      title: 'Formular-Designer',
      desc: 'Interaktive Eingabemasken, Validierungen, Unterformulare und Navigationen bauen.',
      count: `${stats.forms} Formulare`,
      icon: <LayoutTemplate size={18} className="text-amber-400" />,
      action: () => onNavigateAction('create_form'),
    },
    {
      title: 'Berichte & Druck',
      desc: 'Druckfertige Reports, Gruppierungen, Summen und PDF-/Beleg-Layouts erstellen.',
      count: `${stats.reports} Berichte`,
      icon: <FileText size={18} className="text-sky-400" />,
      action: () => onNavigateAction('create_report'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Architektur-Karten */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-indigo-300 font-bold text-sm">
            <Cpu size={16} /> Native Rust-Engine
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Alle Datei-, Datenbank-, Import/Export-, Git- und Systemoperationen laufen direkt über
            Tauri-IPC im nativen Rust-Backend – ohne separaten Node.js-Server oder Local Bridge.
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
            <HardDrive size={16} /> Portables .dbsp-Format
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Projekte werden als eigenständige <code className="text-emerald-300">.dbsp</code>-Dateien
            (SQLite-Container) gespeichert und lassen sich per Doppelklick oder über „Öffnen mit“
            direkt starten.
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
            <FolderGit2 size={16} /> Integriertes DevOps
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Lokale Git-Synchronisation (Commit, Pull, Push, Clone), FTP-Deployment, Code-Export und
            lokale Build-/Installer-Steuerung sind direkt in die Desktop-App integriert.
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sky-300 font-bold text-sm">
            <Shield size={16} /> Windows-Integration
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Automatische Windows-Benutzer- &amp; Domänen-Erkennung (<code className="text-sky-300">ad_whoami</code>),
            Single-Instance-Verhalten, Datei-Assoziationen und Explorer-Integration.
          </p>
        </div>
      </div>

      {/* Schnellstart in die Designer */}
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles size={16} className="text-amber-400" />
              Kernmodule &amp; Designer
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              {projectLoaded
                ? 'Direkt in einen Designer des aktuell geöffneten Projekts springen:'
                : 'Öffne oder erstelle ein Projekt, um direkt in die Designer zu wechseln:'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quickActions.map((item) => (
            <button
              key={item.title}
              onClick={item.action}
              className="group text-left bg-[#252938] hover:bg-[#2d3245] border border-[#353b50] hover:border-indigo-500/50 rounded-xl p-4 transition-all cursor-pointer flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-white">
                  {item.icon}
                  <span>{item.title}</span>
                  {projectLoaded && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#181b26] text-neutral-300 border border-[#33394f]">
                      {item.count}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">{item.desc}</p>
              </div>
              <ArrowRight
                size={16}
                className="text-neutral-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
