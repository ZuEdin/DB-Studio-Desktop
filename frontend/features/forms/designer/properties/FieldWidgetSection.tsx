import React from 'react';
import { useTranslation } from 'react-i18next';
import { Shield, Sparkles, Users } from 'lucide-react';
import { Form, FormElement, Table } from '../../../../types/index';
import { CalculatedFormulaSection } from './CalculatedFormulaSection';
import { LookupConfigSection } from './LookupConfigSection';

interface SubformMeta {
  name: string;
  formId: string;
  table?: Table;
  elementId: string;
}

interface FieldWidgetSectionProps {
  form: Form;
  selectedElement: FormElement;
  allTables: Table[];
  allForms: Form[];
  sourceTable?: Table;
  availableSubforms: SubformMeta[];
  targetLookupTable: Table | null;
  onPropertyChange: (key: keyof FormElement, value: any) => void;
  onLookupPropertyChange: (key: string, value: any) => void;
  onShowLookupModal: () => void;
}

export const FieldWidgetSection: React.FC<FieldWidgetSectionProps> = ({
  form,
  selectedElement,
  allTables,
  allForms,
  sourceTable,
  availableSubforms,
  targetLookupTable,
  onPropertyChange,
  onLookupPropertyChange,
  onShowLookupModal,
}) => {
  const { t } = useTranslation();
  return (
    <div className="border p-3 rounded bg-slate-50 space-y-3">
      <div>
        <label className="block font-bold text-slate-700 mb-1">Widget Typ</label>
        <select
          value={selectedElement.widgetType || ''}
          onChange={(e) => onPropertyChange('widgetType', e.target.value)}
          className="w-full border border-slate-300 rounded p-1.5 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
        >
          <option value="">Automatisch (Text)</option>
          <optgroup label="Standard">
            <option value="text">Textfeld (Einzeilig)</option>
            <option value="textarea">Mehrzeilig (Textarea)</option>
            <option value="markdown">📝 Markdown / Rich-Text Editor</option>
            <option value="number">Zahl</option>
            <option value="date">Datum</option>
            <option value="checkbox">Checkbox</option>
            <option value="switch">Switch (Schalter)</option>
            <option value="select">Dropdown (Lookup)</option>
          </optgroup>
          <optgroup label="Baufach & Baustelle">
            <option value="gaeb-picker">📖 GAEB-Leistungskatalog &amp; DIN 276</option>
            <option value="measurement-grid">🧮 Aufmaß-Schnelleingabe (Grid)</option>
            <option value="four-eyes-approval">🛡️ 4-Augen-Freigabe (VOB)</option>
            <option value="signature">✍️ Digitale Signatur (Abnahme)</option>
            <option value="photo-marker">🗺️ Bauplan &amp; Mängel-Marker</option>
            <option value="din5008-address">🏢 DIN 5008 Anschriftenblock</option>
            <option value="geolocation">📍 GPS-Standort (Baustelle)</option>
            <option value="barcode-scanner">🏷️ Barcode / QR Scanner</option>
            <option value="currency">💶 Währung &amp; VOB/B Steuerblock</option>
          </optgroup>
          <optgroup label="Berechnungen & Ausdrücke">
            <option value="calculated">⚡ Berechnetes Feld (Formel)</option>
          </optgroup>
          <optgroup label="Active Directory / Auth">
            <option value="ad-search">🔍 AD User Suche</option>
            <option value="current-user">👤 Aktueller User (WhoAmI)</option>
          </optgroup>
        </select>
      </div>

      {selectedElement.widgetType === 'markdown' && (
        <div className="p-2.5 bg-indigo-50 text-indigo-900 text-xs rounded-lg border border-indigo-200 space-y-1.5">
          <div className="flex items-center gap-1.5 font-bold text-indigo-950">
            <Sparkles size={13} className="text-indigo-600" /> Markdown / Rich-Text Editor
          </div>
          <p className="text-[11px] text-indigo-800 leading-relaxed">
            Bietet einen visuellen Editor mit Formatierungsleiste (Fett, Kursiv, Überschriften, Listen, Tabellen, Code)
            und Live-Vorschau. In der Detailansicht wird der formatierte Text direkt visualisiert.
          </p>
        </div>
      )}

      {selectedElement.widgetType === 'ad-search' && (
        <div className="p-2 bg-blue-50 text-blue-800 text-xs rounded border border-blue-200">
          <div className="flex items-center gap-1 font-bold mb-1">
            <Users size={12} /> AD Suche
          </div>
          Ermöglicht das Suchen nach Benutzern im Active Directory via <code>/api/ad/search</code>.
        </div>
      )}

      {selectedElement.widgetType === 'current-user' && (
        <div className="p-2 bg-emerald-50 text-emerald-800 text-xs rounded border border-emerald-200">
          <div className="flex items-center gap-1 font-bold mb-1">
            <Shield size={12} /> Auto-Fill
          </div>
          Füllt das Feld automatisch mit dem Login-Namen des aktuellen Benutzers.
        </div>
      )}

      {selectedElement.widgetType === 'calculated' && (
        <CalculatedFormulaSection
          selectedElement={selectedElement}
          sourceTable={sourceTable}
          availableSubforms={availableSubforms}
          onPropertyChange={onPropertyChange}
        />
      )}

      {selectedElement.widgetType === 'select' && (
        <LookupConfigSection
          form={form}
          selectedElement={selectedElement}
          allTables={allTables}
          allForms={allForms}
          sourceTable={sourceTable}
          targetLookupTable={targetLookupTable}
          onPropertyChange={onPropertyChange}
          onLookupPropertyChange={onLookupPropertyChange}
          onShowLookupModal={onShowLookupModal}
        />
      )}
    </div>
  );
};
