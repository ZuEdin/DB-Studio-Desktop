import React from 'react';
import { CheckCircle2, Code2, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { DEFAULT_CLEAN_CODE_CONFIG, useConfigStore } from '../../../stores/useConfigStore';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import {
  normalizeProjectToCleanCode,
  toCleanCamelCase,
  toCleanPascalCase,
  toCleanSnakeCase,
} from '../../../utils/cleanCodeNaming';

const EXAMPLES = ['userId', 'Vorname Kunde', 'Betrag (€)', 'Mitgliedsbeiträge', 'HTTPStatus'];

export const CleanCodeSettingsPanel: React.FC = () => {
  const { config, updateConfig } = useConfigStore();
  const project = useProjectStore();
  const ui = useUIStore();

  const cleanCode = config.cleanCode || DEFAULT_CLEAN_CODE_CONFIG;

  const updateCleanCode = (patch: Partial<typeof cleanCode>) => {
    updateConfig({
      cleanCode: {
        ...cleanCode,
        ...patch,
      },
    });
  };

  const handleNormalizeCurrentProject = () => {
    if (!project.tables || project.tables.length === 0) {
      ui.addToast('Kein geöffnetes Projekt mit Tabellen zum Bereinigen vorhanden.', 'info');
      return;
    }
    if (cleanCode.preserveLiveDbNames && project.backendConfig?.onlineLiveMode) {
      ui.addToast(
        'Schutz für verbundene Live-Datenbanken ist aktiv – bestehende Live-Spaltennamen werden nicht verändert.',
        'warning'
      );
      return;
    }

    const result = normalizeProjectToCleanCode(
      project.tables,
      project.relationships,
      project.queries,
      project.forms,
      project.reports
    );

    if (result.renamedTables === 0 && result.renamedFields === 0) {
      ui.addToast('Alle Tabellen und Felder entsprechen bereits den Clean-Code-Richtlinien!', 'success');
      return;
    }

    project.executeAction((s) => {
      s.tables = result.tables;
      s.relationships = result.relationships;
      s.queries = result.queries;
      s.forms = result.forms;
      s.reports = result.reports;
    });

    ui.addToast(
      `Projekt auf Clean Code bereinigt: ${result.renamedTables} Tabellen & ${result.renamedFields} Felder auf snake_case normiert (Anzeigenamen im Label gesichert).`,
      'success'
    );
  };

  return (
    <div className="space-y-6">
      {/* Hauptkarte: Clean Code aktivieren / deaktivieren */}
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Sparkles size={18} className="text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                Clean Code &amp; einheitliche Namenskonventionen
              </h3>
              <p className="text-xs text-neutral-400">
                Standardmäßig aktiviert: Sorgt automatisch für konsistente, fehlerfreie Bezeichner in SQL, Backend und Frontend – auch wenn Benutzer z. B. <code className="text-neutral-200">userId</code> oder <code className="text-neutral-200">Betrag (€)</code> eingeben.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#262626] border border-[#454545] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={cleanCode.enabled}
              onChange={(e) => {
                updateCleanCode({ enabled: e.target.checked });
                ui.addToast(
                  e.target.checked
                    ? 'Clean Code aktiviert (Standard).'
                    : 'Clean Code deaktiviert – Originalnamen werden 1:1 verwendet.',
                  'info'
                );
              }}
              className="rounded"
            />
            <span className={`text-xs font-semibold ${cleanCode.enabled ? 'text-emerald-300' : 'text-neutral-400'}`}>
              {cleanCode.enabled ? 'Aktiviert (Standard)' : 'Deaktiviert'}
            </span>
          </label>
        </div>

        {/* Einzeloptionen */}
        <div className="space-y-2.5 pt-2 border-t border-[#444444]">
          <label
            className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
              cleanCode.enabled && cleanCode.autoNormalizeOnCreate
                ? 'bg-emerald-950/20 border-emerald-600/40 text-white'
                : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
            }`}
          >
            <input
              type="checkbox"
              disabled={!cleanCode.enabled}
              checked={cleanCode.autoNormalizeOnCreate}
              onChange={(e) => updateCleanCode({ autoNormalizeOnCreate: e.target.checked })}
              className="mt-0.5 rounded"
            />
            <div>
              <div className="text-xs font-semibold">
                Neue Tabellen &amp; Felder automatisch in <code className="text-emerald-300">snake_case</code> anlegen
              </div>
              <div className="text-[11px] text-neutral-400 mt-0.5">
                Aus <code className="text-neutral-300">userId</code> wird automatisch <code className="text-emerald-300">user_id</code>; Umlaute (<code className="text-neutral-300">ä/ö/ü/ß</code>) und Sonderzeichen werden bereinigt. Der ursprüngliche Text bleibt als UI-Label (Caption) in Formularen erhalten.
              </div>
            </div>
          </label>

          <label
            className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
              cleanCode.enabled && cleanCode.preserveLiveDbNames
                ? 'bg-indigo-950/20 border-indigo-500/40 text-white'
                : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
            }`}
          >
            <input
              type="checkbox"
              disabled={!cleanCode.enabled}
              checked={cleanCode.preserveLiveDbNames}
              onChange={(e) => updateCleanCode({ preserveLiveDbNames: e.target.checked })}
              className="mt-0.5 rounded"
            />
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-indigo-400" />
                <span>Bestehende Live-Datenbanken schützen</span>
              </div>
              <div className="text-[11px] text-neutral-400 mt-0.5">
                Bei verbundenen Online-Datenbanken (PostgreSQL, MySQL, SQL Server) werden vorhandene Spaltennamen niemals ungefragt verändert.
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Live-Beispieltabelle */}
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-3">
        <div className="flex items-center gap-2">
          <Code2 size={15} className="text-sky-400" />
          <h4 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider">
            Namensrichtlinie im Überblick
          </h4>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#444444]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#262626] text-neutral-400 text-[11px]">
              <tr>
                <th className="px-3 py-2 border-b border-[#3d3d3d]">Benutzereingabe</th>
                <th className="px-3 py-2 border-b border-[#3d3d3d]">SQL / Python (snake_case)</th>
                <th className="px-3 py-2 border-b border-[#3d3d3d]">C# / Klassen (PascalCase)</th>
                <th className="px-3 py-2 border-b border-[#3d3d3d]">TS / JS / JSON (camelCase)</th>
                <th className="px-3 py-2 border-b border-[#3d3d3d]">UI-Label (Formular)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3c3c3c] font-mono text-[11px]">
              {EXAMPLES.map((ex) => (
                <tr key={ex} className="bg-[#2c2c2c]">
                  <td className="px-3 py-2 text-neutral-200">{ex}</td>
                  <td className="px-3 py-2 text-emerald-300">{toCleanSnakeCase(ex)}</td>
                  <td className="px-3 py-2 text-sky-300">{toCleanPascalCase(ex)}</td>
                  <td className="px-3 py-2 text-amber-300">{toCleanCamelCase(ex)}</td>
                  <td className="px-3 py-2 font-sans text-neutral-300">{ex}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bestehendes Projekt auf Klick bereinigen */}
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-400" />
            <span>Bestehendes Projekt auf Clean Code umstellen</span>
          </div>
          <p className="text-[11px] text-neutral-400 max-w-xl">
            Normiert alle vorhandenen Tabellen, Felder, Datenzeilen, Beziehungen, Abfragen, Formulare und Berichte des aktuell geöffneten Projekts in einem Schritt auf <code className="text-neutral-300">snake_case</code> (inkl. Undo-Unterstützung).
          </p>
        </div>
        <button
          type="button"
          onClick={handleNormalizeCurrentProject}
          disabled={!cleanCode.enabled || !project.tables?.length}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer shrink-0 transition-colors"
        >
          <Wand2 size={14} />
          <span>Projekt jetzt bereinigen</span>
        </button>
      </div>
    </div>
  );
};
