import React from 'react';
import { ArrowUpDown, HelpCircle } from 'lucide-react';
import { Table } from '../../../types/index';

interface RowReorderModalProps {
  table: Table;
  pendingReorder: { srcIdx: number; targetIdx: number };
  selectedSortField: string;
  setSelectedSortField: (field: string) => void;
  reorderMethod: 'cascade' | 'swap' | 'only_this';
  setReorderMethod: (method: 'cascade' | 'swap' | 'only_this') => void;
  rememberReorderRule: boolean;
  setRememberReorderRule: (v: boolean) => void;
  onCreateSortOrderField: () => void;
  onExecuteReorder: (srcIdx: number, targetIdx: number, fieldName: string, method: 'cascade' | 'swap' | 'only_this') => void;
  onCancel: () => void;
}

export const RowReorderModal: React.FC<RowReorderModalProps> = ({
  table,
  pendingReorder,
  selectedSortField,
  setSelectedSortField,
  reorderMethod,
  setReorderMethod,
  rememberReorderRule,
  setRememberReorderRule,
  onCreateSortOrderField,
  onExecuteReorder,
  onCancel,
}) => {
  const numericFields = table.fields.filter(
    (f) => f.type === 'INTEGER' || f.type === 'DECIMAL' || f.type === 'REAL'
  );

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center backdrop-blur-sm animate-in fade-in-30">
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-indigo-600 text-white p-5 flex items-center gap-3">
          <div className="p-2.5 bg-white/10 rounded-xl">
            <ArrowUpDown size={20} className="text-white" />
          </div>
          <div>
            <h3 className="text-base font-bold">Reihenfolge aktualisieren</h3>
            <p className="text-xs text-indigo-100 mt-0.5">Zeilen-Verschiebung im Datenblatt</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-600 leading-relaxed">
            Du hast Zeile <span className="font-bold text-slate-800">#{pendingReorder.srcIdx + 1}</span> an die Position{' '}
            <span className="font-bold text-slate-800">#{pendingReorder.targetIdx + 1}</span> verschoben. Wie soll die
            Datenbank diesen Positionswechsel abspeichern?
          </p>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              1. Sortier-Spalte auswählen
            </label>

            {numericFields.length === 0 ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <HelpCircle size={14} /> Keine numerische Spalte vorhanden
                </div>
                <p>Es gibt aktuell keine Zahlenspalte (z. B. SortOrder, Nr) für die Sortierung.</p>
                <button
                  type="button"
                  onClick={onCreateSortOrderField}
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-1.5 px-3 rounded-lg transition-colors shadow-xs"
                >
                  + Neue Spalte &apos;SortOrder&apos; automatisch anlegen
                </button>
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <select
                  value={selectedSortField}
                  onChange={(e) => setSelectedSortField(e.target.value)}
                  className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                >
                  <option value="">-- Keine Spalte aktualisieren (nur im Array schieben) --</option>
                  {numericFields.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name} ({f.type})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onCreateSortOrderField}
                  className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl transition-colors"
                  title="Eine neue Sortier-Spalte erstellen"
                >
                  + Neu
                </button>
              </div>
            )}
          </div>

          {selectedSortField && (
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                2. Aktualisierungs-Verfahren
              </label>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'cascade' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="cascade"
                    checked={reorderMethod === 'cascade'}
                    onChange={() => setReorderMethod('cascade')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      Kaskadierende Neunummerierung (Empfohlen)
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Alle Zeilen werden fortlaufend durchnummeriert (1, 2, 3...), um die neue Reihenfolge sauber zu speichern.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'swap' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="swap"
                    checked={reorderMethod === 'swap'}
                    onChange={() => setReorderMethod('swap')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Werte tauschen (Swap)</span>
                    <span className="text-[10px] text-slate-500">
                      Tauscht lediglich den Sortier-Wert der verschobenen Zeile mit dem der Zielzeile aus.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'only_this' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="only_this"
                    checked={reorderMethod === 'only_this'}
                    onChange={() => setReorderMethod('only_this')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Nur verschobene Zeile updaten</span>
                    <span className="text-[10px] text-slate-500">
                      Setzt nur den Sortier-Wert der verschobenen Zeile auf den Wert der Ziel-Zeile.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
            <input
              type="checkbox"
              id="remember_reorder"
              checked={rememberReorderRule}
              onChange={(e) => setRememberReorderRule(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <label htmlFor="remember_reorder" className="text-xs text-slate-600 font-medium select-none cursor-pointer">
              Diese Auswahl als Standard-Regel für diese Tabelle merken (Zukünftige Drags erfolgen automatisch)
            </label>
          </div>
        </div>

        <div className="bg-slate-50 px-6 py-4 flex justify-between items-center border-t border-slate-100 shrink-0">
          {localStorage.getItem(`table_reorder_rule_${table.id}`) && (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(`table_reorder_rule_${table.id}`);
                alert('Gespeicherte Regel gelöscht.');
              }}
              className="text-xs text-red-600 hover:text-red-800 underline font-medium"
            >
              Regel zurücksetzen
            </button>
          )}
          <div className="flex gap-2 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={() =>
                onExecuteReorder(
                  pendingReorder.srcIdx,
                  pendingReorder.targetIdx,
                  selectedSortField,
                  selectedSortField ? reorderMethod : 'cascade'
                )
              }
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors shadow-sm"
            >
              Speichern &amp; Anwenden
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
