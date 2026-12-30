import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitBranch, Plus, Trash2, Table2, CheckSquare, Square } from 'lucide-react';
import type { ProposedExcelRelation, SheetTableCandidate } from './multiSheetRelations';
import type { Table } from '../../../types/index';

interface ExcelMultiSheetRelationStepProps {
  sheets: SheetTableCandidate[];
  existingTables?: Table[];
  relations: ProposedExcelRelation[];
  onChangeRelations: (next: ProposedExcelRelation[]) => void;
}

export const ExcelMultiSheetRelationStep: React.FC<ExcelMultiSheetRelationStepProps> = ({
  sheets,
  existingTables = [],
  relations,
  onChangeRelations,
}) => {
  const { t } = useTranslation();
  const allTableOptions = [
    ...sheets.map((s) => ({
      id: s.id,
      name: s.tableName,
      fields: s.fields.map((f) => ({ id: f.id, name: f.name })),
    })),
    ...existingTables.map((t) => ({
      id: t.id,
      name: `${t.name} (bestehend)`,
      fields: t.fields.map((f) => ({ id: f.id, name: f.name })),
    })),
  ];

  const [newFromTableId, setNewFromTableId] = useState(allTableOptions[0]?.id || '');
  const [newFromFieldId, setNewFromFieldId] = useState(allTableOptions[0]?.fields[0]?.id || '');
  const [newToTableId, setNewToTableId] = useState(allTableOptions[1]?.id || allTableOptions[0]?.id || '');
  const [newToFieldId, setNewToFieldId] = useState(allTableOptions[1]?.fields[0]?.id || '');
  const [newRelType, setNewRelType] = useState<'1:N' | '1:1'>('1:N');

  const fromTbl = allTableOptions.find((t) => t.id === newFromTableId);
  const toTbl = allTableOptions.find((t) => t.id === newToTableId);

  const handleAddRelation = () => {
    if (!fromTbl || !toTbl || fromTbl.id === toTbl.id) return;
    const fField = fromTbl.fields.find((f) => f.id === newFromFieldId) || fromTbl.fields[0];
    const tField = toTbl.fields.find((f) => f.id === newToFieldId) || toTbl.fields[0];
    if (!fField || !tField) return;

    onChangeRelations([
      ...relations,
      {
        id: `rel_manual_${crypto.randomUUID()}`,
        enabled: true,
        fromTableId: fromTbl.id,
        fromTableName: fromTbl.name.replace(' (bestehend)', ''),
        fromFieldId: fField.id,
        fromFieldName: fField.name,
        toTableId: toTbl.id,
        toTableName: toTbl.name.replace(' (bestehend)', ''),
        toFieldId: tField.id,
        toFieldName: tField.name,
        type: newRelType,
        reason: 'Manuell im Import-Assistenten hinzugefügt',
      },
    ]);
  };

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto pr-1">
      {/* Übersicht der gewählten Arbeitsblätter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
          <Table2 size={14} className="text-emerald-600" />
          Ausgewählte Arbeitsblätter ({sheets.length})
        </div>
        <div className="flex flex-wrap gap-2">
          {sheets.map((s) => (
            <div
              key={s.id}
              className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center gap-2"
            >
              <span className="font-bold text-slate-800">{s.tableName}</span>
              <span className="text-slate-400">
                ({s.fields.length} Spalten · {s.rows.length} Zeilen)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Beziehungsliste */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex-1 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <GitBranch size={15} className="text-indigo-600" />
              Beziehungen zwischen Arbeitsblättern konfigurieren
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Generische <code>id ↔ id</code>-Kollisionen werden automatisch ignoriert. Prüfen Sie die erkannten 1:N-Fremdschlüssel oder ergänzen Sie eigene Verknüpfungen.
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
            {relations.filter((r) => r.enabled).length} aktiv
          </span>
        </div>

        {relations.length === 0 ? (
          <div className="p-4 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 text-center">
            Keine automatischen Fremdschlüssel-Beziehungen erkannt. Sie können unten manuell Beziehungen hinzufügen oder die Tabellen ohne Beziehungen importieren.
          </div>
        ) : (
          <div className="space-y-2">
            {relations.map((rel) => (
              <div
                key={rel.id}
                className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border text-xs ${
                  rel.enabled
                    ? 'bg-indigo-50/40 border-indigo-200 text-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeRelations(
                        relations.map((r) => (r.id === rel.id ? { ...r, enabled: !r.enabled } : r))
                      )
                    }
                    title={t('toolButtons.worksheet')}
                    className="text-indigo-600 cursor-pointer shrink-0"
                  >
                    {rel.enabled ? <CheckSquare size={16} /> : <Square size={16} className="text-slate-400" />}
                  </button>
                  <span className="font-mono font-semibold text-slate-800">
                    {rel.fromTableName}.{rel.fromFieldName}
                  </span>
                  <span className="text-slate-400">→</span>
                  <span className="font-mono font-semibold text-indigo-700">
                    {rel.toTableName}.{rel.toFieldName}
                  </span>
                  <span className="text-[11px] text-slate-500 hidden md:inline">({rel.reason})</span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={rel.type}
                    onChange={(e) =>
                      onChangeRelations(
                        relations.map((r) =>
                          r.id === rel.id ? { ...r, type: e.target.value as '1:N' | '1:1' } : r
                        )
                      )
                    }
                    className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="1:N">1:N (Standard)</option>
                    <option value="1:1">1:1</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onChangeRelations(relations.filter((r) => r.id !== rel.id))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title={t('tables.common.delete')}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Manuelle Beziehung hinzufügen */}
        {allTableOptions.length >= 2 && (
          <div className="mt-auto pt-3 border-t border-slate-200">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Neue Beziehung manuell hinzufügen (1-Seite → N-Seite)
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={newFromTableId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNewFromTableId(id);
                  const found = allTableOptions.find((t) => t.id === id);
                  setNewFromFieldId(found?.fields[0]?.id || '');
                }}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white"
              >
                {allTableOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={newFromFieldId}
                onChange={(e) => setNewFromFieldId(e.target.value)}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white font-mono"
              >
                {(fromTbl?.fields || []).map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <span className="font-bold text-slate-500">→</span>
              <select
                value={newToTableId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNewToTableId(id);
                  const found = allTableOptions.find((t) => t.id === id);
                  setNewToFieldId(found?.fields[0]?.id || '');
                }}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white"
              >
                {allTableOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={newToFieldId}
                onChange={(e) => setNewToFieldId(e.target.value)}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white font-mono"
              >
                {(toTbl?.fields || []).map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <select
                value={newRelType}
                onChange={(e) => setNewRelType(e.target.value as '1:N' | '1:1')}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white font-semibold"
              >
                <option value="1:N">1:N</option>
                <option value="1:1">1:1</option>
              </select>
              <button
                type="button"
                disabled={!fromTbl || !toTbl || fromTbl.id === toTbl.id}
                onClick={handleAddRelation}
                className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={14} /> Hinzufügen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
