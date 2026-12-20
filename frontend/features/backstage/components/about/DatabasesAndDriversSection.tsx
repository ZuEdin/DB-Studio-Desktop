import React from 'react';
import { Database, FileInput, FileOutput, Server, CheckCircle2 } from 'lucide-react';

export const DatabasesAndDriversSection: React.FC = () => {
  const drivers = [
    {
      name: 'SQLite / .dbsp',
      engine: 'rusqlite + sql.js',
      desc: 'Natives Standardformat für lokale Projekte mit vollständiger Offline-Unterstützung.',
      badge: 'Lokal / Portabel',
    },
    {
      name: 'MySQL / MariaDB',
      engine: 'sqlx-mysql (Rust)',
      desc: 'Direkte Live-Verbindung, Schema-Inspektion, Abfragen und Datensynchronisation.',
      badge: 'Live-Treiber',
    },
    {
      name: 'PostgreSQL',
      engine: 'sqlx-postgres (Rust)',
      desc: 'Direkter Zugriff auf Produktiv- oder Entwicklungsdatenbanken inkl. TLS-Support.',
      badge: 'Live-Treiber',
    },
    {
      name: 'Microsoft SQL Server',
      engine: 'tiberius (Rust)',
      desc: 'Native TDS-Verbindung zu MSSQL-Instanzen ohne zusätzliche ODBC-Treiber.',
      badge: 'Live-Treiber',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Server size={20} className="text-emerald-400" />
          <h2 className="text-lg font-bold text-white">Integrierte Datenbank-Treiber (Rust Native)</h2>
        </div>
        <p className="text-xs text-neutral-300 leading-relaxed">
          Alle Datenbanktreiber sind direkt in die Desktop-Anwendung kompiliert. Es wird kein separater
          Proxy-Server und keine externe Bridge benötigt.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {drivers.map((drv) => (
            <div
              key={drv.name}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-white flex items-center gap-2">
                  <Database size={15} className="text-emerald-400" />
                  {drv.name}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {drv.badge}
                </span>
              </div>
              <div className="text-[11px] font-mono text-indigo-300">{drv.engine}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{drv.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Import & Export */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileInput size={16} className="text-amber-400" /> Import &amp; Access-Migration
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>Microsoft Access (.accdb / .mdb):</strong> Direktes Öffnen als neues Projekt oder
                Importieren in eine bestehende <code className="text-emerald-300">.dbsp</code>-Datenbank.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>SQLite (.db / .sqlite) &amp; SQL-Dumps:</strong> Übernahme von Tabellenstrukturen
                und Datensätzen direkt über das Dateimenü.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>CSV / Excel / JSON:</strong> Schneller Tabellenimport mit automatischer
                Typ-Erkennung.
              </span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileOutput size={16} className="text-sky-400" /> Multi-Format-Export (Datei &gt; Export)
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong>.dbsp &amp; .db (SQLite):</strong> Komplette Projekt- oder reine SQLite-Datenbankdatei.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong>.accdb / .mdb (Access):</strong> Nativer Export über die Windows-Access-Engine
                inkl. sauberer Text-/Memo-Typzuordnung.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong>schema.sql:</strong> Sauberes DDL-Skript für die Weiterverwendung in externen
                Datenbanksystemen.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
