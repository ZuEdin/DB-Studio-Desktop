import React from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, Layers } from 'lucide-react';
import { FormElement, Table } from '../../../../types/index';

interface SubformMeta {
  name: string;
  formId: string;
  table?: Table;
  elementId: string;
}

interface CalculatedFormulaSectionProps {
  selectedElement: FormElement;
  sourceTable?: Table;
  availableSubforms: SubformMeta[];
  onPropertyChange: (key: keyof FormElement, value: any) => void;
}

export const CalculatedFormulaSection: React.FC<CalculatedFormulaSectionProps> = ({
  selectedElement,
  sourceTable,
  availableSubforms,
  onPropertyChange,
}) => {
  const { t } = useTranslation();
  return (
    <div className="p-2.5 bg-amber-50 text-amber-900 text-xs rounded border border-amber-300/80 space-y-2.5">
      <div className="font-bold text-amber-950 flex items-center justify-between">
        <span className="flex items-center gap-1">
          <Calculator size={13} className="text-amber-700" /> Formel-Editor (Ausdrücke)
        </span>
        <span className="text-[10px] font-mono text-amber-800 bg-amber-200/60 px-1.5 py-0.5 rounded">
          Access / Excel Math
        </span>
      </div>

      <div>
        <label className="block text-[10px] font-bold text-amber-800 mb-1">Berechnungsformel:</label>
        <textarea
          value={selectedElement.calculationFormula || ''}
          onChange={(e) => onPropertyChange('calculationFormula', e.target.value)}
          rows={3}
          placeholder="z.B. [Preis] * [Menge] oder SUM([Positionen.Gesamtpreis])"
          className="w-full border border-amber-300 rounded p-1.5 font-mono text-xs bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
        />
      </div>

      {sourceTable?.fields && sourceTable.fields.length > 0 && (
        <div>
          <label className="block text-[10px] font-bold text-amber-800 mb-1">Haupttabellen-Feld einfügen:</label>
          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1 bg-white/60 rounded border border-amber-200">
            {sourceTable.fields.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  const current = selectedElement.calculationFormula || '';
                  onPropertyChange('calculationFormula', current ? `${current} [${f.name}]` : `[${f.name}]`);
                }}
                className="px-1.5 py-0.5 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 rounded text-[10px] font-mono transition-colors"
                title={`Feld [${f.name}] an Formel anhängen`}
              >
                + [{f.name}]
              </button>
            ))}
          </div>
        </div>
      )}

      {availableSubforms.length > 0 && (
        <div className="p-2 bg-indigo-50/80 border border-indigo-200 rounded space-y-1.5">
          <div className="flex items-center gap-1 font-bold text-indigo-900 text-[11px]">
            <Layers size={12} className="text-indigo-600" />
            <span>Subform Aggregat-Formeln (SUM, AVG, COUNT...):</span>
          </div>
          <div className="space-y-1">
            {availableSubforms.map((sub, sIdx) => {
              const subName = sub.name.replace(/\s+/g, '');
              const numericFields =
                sub.table?.fields.filter(
                  (f) =>
                    ['INTEGER', 'INT', 'BIGINT', 'DECIMAL', 'DOUBLE', 'FLOAT', 'REAL', 'TINYINT', 'CURRENCY', 'PERCENTAGE'].includes(f.type) ||
                    f.name.toLowerCase().includes('preis') ||
                    f.name.toLowerCase().includes('betrag') ||
                    f.name.toLowerCase().includes('summe') ||
                    f.name.toLowerCase().includes('menge')
                ) || [];

              return (
                <div key={sIdx} className="bg-white/80 p-1.5 rounded border border-indigo-100 space-y-1">
                  <div className="text-[10px] font-semibold text-indigo-800 flex justify-between items-center">
                    <span>📂 {sub.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const current = selectedElement.calculationFormula || '';
                        const formulaSnippet = `COUNT([${subName}])`;
                        onPropertyChange(
                          'calculationFormula',
                          current ? `${current} + ${formulaSnippet}` : formulaSnippet
                        );
                      }}
                      className="text-[9px] bg-indigo-100 hover:bg-indigo-200 text-indigo-800 px-1.5 py-0.5 rounded font-mono"
                      title={`Zeilenanzahl von ${sub.name} zählen`}
                    >
                      + COUNT({subName})
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {numericFields.map((nf) => (
                      <button
                        key={nf.id}
                        type="button"
                        onClick={() => {
                          const current = selectedElement.calculationFormula || '';
                          const formulaSnippet = `SUM([${subName}.${nf.name}])`;
                          onPropertyChange(
                            'calculationFormula',
                            current ? `${current} + ${formulaSnippet}` : formulaSnippet
                          );
                        }}
                        className="text-[9px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-1 py-0.5 rounded font-mono"
                        title={`Summe von ${subName}.${nf.name}`}
                      >
                        + SUM({subName}.{nf.name})
                      </button>
                    ))}
                    {numericFields.map((nf) => (
                      <button
                        key={`avg-${nf.id}`}
                        type="button"
                        onClick={() => {
                          const current = selectedElement.calculationFormula || '';
                          const formulaSnippet = `AVG([${subName}.${nf.name}])`;
                          onPropertyChange(
                            'calculationFormula',
                            current ? `${current} + ${formulaSnippet}` : formulaSnippet
                          );
                        }}
                        className="text-[9px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-1 py-0.5 rounded font-mono"
                        title={`Durchschnitt von ${subName}.${nf.name}`}
                      >
                        + AVG({subName}.{nf.name})
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <label className="block text-[10px] font-bold text-amber-800 mb-1">
          Schnell-Vorlagen &amp; Standardfunktionen:
        </label>
        <div className="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto pr-0.5">
          {[
            { label: '🎂 Alter: AGE([Geburtsdatum])', formula: 'AGE([Geburtsdatum])' },
            { label: '🧮 Multiplikation: [Preis] * [Menge]', formula: '[Preis] * [Menge]' },
            { label: "👤 Text: CONCAT([Vorname], ' ', [Nachname])", formula: "CONCAT([Vorname], ' ', [Nachname])" },
            { label: '🏷️ MwSt / Brutto: ROUND([Netto] * 1.19, 2)', formula: 'ROUND([Netto] * 1.19, 2)' },
            { label: '🔀 Bedingung: IIF([Menge] > 10, Rabatt, Normal)', formula: 'IIF([Menge] > 10, [Preis] * 0.9, [Preis])' },
            { label: '📊 Subform Summe: SUM([Positionen.Gesamtpreis])', formula: 'SUM([Positionen.Gesamtpreis])' },
            { label: "📅 Tage: DATEDIFF('day', [Startdatum], [Enddatum])", formula: "DATEDIFF('day', [Startdatum], [Enddatum])" },
          ].map((preset) => (
            <button
              key={preset.formula}
              type="button"
              onClick={() => onPropertyChange('calculationFormula', preset.formula)}
              className="text-left px-2 py-1 bg-white hover:bg-amber-100 border border-amber-200 rounded text-[11px] font-mono text-amber-900 transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
