import React from 'react';
import { Code2, GitBranch, Package, Globe, CheckCircle2 } from 'lucide-react';

export const CodegenAndDevopsSection: React.FC = () => {
  const targets = [
    {
      title: '.NET 10 / C# EF Core',
      desc: 'Generiert Entity-Klassen, DbContext, Controller-Endpunkte und Projektdateien für SQLite, MySQL, PostgreSQL und MSSQL.',
    },
    {
      title: 'Full-Stack Web-Export',
      desc: 'Exportiert React/TypeScript-Komponenten, Formulare, Berichte und OpenAPI-Spezifikationen aus dem Projektmodell.',
    },
    {
      title: 'PHP / WordPress / Nextcloud',
      desc: 'Erzeugt einsatzbereite PHP-Plugins, Nextcloud-App-Strukturen oder REST-Adapter für bestehende Webhostings.',
    },
    {
      title: 'SQL DDL & Migrationen',
      desc: 'Dialektspezifische CREATE-TABLE-, Index- und Foreign-Key-Skripte für SQLite, MySQL, PostgreSQL und T-SQL.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Code2 size={20} className="text-sky-400" />
          <h2 className="text-lg font-bold text-white">Code-Generierung &amp; Zielplattformen</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {targets.map((target) => (
            <div
              key={target.title}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-1.5"
            >
              <div className="font-bold text-sm text-white">{target.title}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{target.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <GitBranch size={16} className="text-emerald-400" /> Git-Synchronisation &amp; Versionierung
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>Direktes Commit, Pull, Push und Clone aus der Anwendung über das Rust-Backend.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>Automatische Pre-Action-Backups vor kritischen Schema- oder Datenänderungen.</span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Package size={16} className="text-indigo-400" /> Build, Runner &amp; Deployment
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <Globe size={14} className="text-indigo-400 shrink-0 mt-0.5" />
              <span>Integrierter App-Runner (F5 / Strg+F5) zum Testen exportierter Web- und .NET-Anwendungen.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-indigo-400 shrink-0 mt-0.5" />
              <span>Konfigurierbares Build-Verzeichnis, FTP-Upload und Desktop-Installer-Generierung (NSIS / MSI).</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
