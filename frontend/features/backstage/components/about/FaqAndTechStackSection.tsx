import React from 'react';
import { HelpCircle, Layers } from 'lucide-react';

export const FaqAndTechStackSection: React.FC = () => {
  const faqs = [
    {
      q: 'Wird noch eine separate Local Bridge oder ein Node.js-Server benötigt?',
      a: 'Nein. Seit der vollständigen Portierung auf Tauri 2 + Rust laufen alle lokalen Datei-, Datenbank-, Git-, Access- und Build-Befehle direkt nativ in der Desktop-App.',
    },
    {
      q: 'Was ist der Unterschied zwischen Öffnen und Importieren bei .accdb / .mdb?',
      a: '„Öffnen“ legt aus einer Access-Datenbank eine neue DB-Studio-Projektumgebung an. „Importieren in bestehende .dbsp“ übernimmt Tabellen und Daten direkt in dein aktuell geöffnetes Projekt.',
    },
    {
      q: 'Kann ich mich direkt mit MySQL, PostgreSQL oder MSSQL verbinden?',
      a: 'Ja. Die Rust-Treiber (sqlx und tiberius) sind fest integriert und erlauben direkte Live-Verbindungen ohne zusätzliche lokale Proxy-Dienste.',
    },
    {
      q: 'Wo liegen meine Projektdaten?',
      a: 'Standardmäßig lokal als portable .dbsp-Datei an deinem gewählten Speicherort. Beim Schließen oder vor großen Änderungen können automatisch Backups angelegt werden.',
    },
  ];

  const stack = [
    { label: 'Desktop Shell', value: 'Tauri 2.x (Windows NSIS / MSI)' },
    { label: 'Native Engine', value: 'Rust (rusqlite, sqlx, tiberius, reqwest, lettre)' },
    { label: 'Frontend UI', value: 'React 18, TypeScript, Vite 6, Tailwind CSS' },
    { label: 'State & In-Memory SQL', value: 'Zustand, Immer, sql.js (WASM)' },
    { label: 'Office / Access', value: 'mdb-reader, Windows ACE / OLEDB Bridge' },
    { label: 'Dokumente & Charts', value: 'jsPDF, SheetJS (xlsx), Recharts, React Flow' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <HelpCircle size={20} className="text-purple-400" />
          <h2 className="text-lg font-bold text-white">Häufige Fragen (Desktop-Edition)</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-1.5"
            >
              <div className="font-bold text-xs text-white">{item.q}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers size={20} className="text-indigo-400" />
          <h2 className="text-lg font-bold text-white">Technischer Stack (v2.5.0)</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {stack.map((item) => (
            <div
              key={item.label}
              className="bg-[#242838] border border-[#343a50] rounded-lg p-3 space-y-1"
            >
              <div className="text-[10px] uppercase font-bold text-neutral-400">{item.label}</div>
              <div className="text-xs font-semibold text-neutral-100">{item.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
