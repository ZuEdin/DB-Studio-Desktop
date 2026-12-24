
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryColumn, Table, AggregateFunction, Form, Query } from '../../../types/index';
import { Trash2, GripVertical, Plus, Wand2, Sparkles, BookOpen } from 'lucide-react';
import { FORMULA_TEMPLATES, transpileExpression } from '../utils/expressionTranspiler';

const CalculatedFieldEditor: React.FC<{
  column: QueryColumn;
  tables: Table[];
  onUpdate: (expr: string) => void;
}> = ({ column, tables, onUpdate }) => {
  const { t } = useTranslation();
  const [isFocused, setIsFocused] = useState(false);
  const [activeTab, setActiveTab] = useState<'FIELDS' | 'TEMPLATES'>('TEMPLATES');

  return (
    <div className="relative w-full h-full">
      <input 
        type="text" 
        className="w-full h-full p-1 border-none bg-indigo-50/50 font-mono text-indigo-950 text-xs outline-none focus:ring-1 focus:ring-indigo-400" 
        value={column.expression || ''} 
        placeholder={t('queries.grid.calc_placeholder')}
        onChange={e => onUpdate(e.target.value)} 
        onFocus={() => setIsFocused(true)}
        onBlur={() => setTimeout(() => setIsFocused(false), 250)}
      />
      {isFocused && (
        <div className="absolute top-full left-0 mt-1 w-80 max-h-72 overflow-y-auto bg-white border border-slate-200 shadow-2xl rounded-lg z-50 text-xs p-3 whitespace-normal flex flex-col gap-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
              <span className="font-bold text-slate-800 flex items-center gap-1">
                <Sparkles size={13} className="text-indigo-600" /> {t('queries.grid.calc_formulas_title')}
              </span>
              <div className="flex gap-1 bg-slate-100 p-0.5 rounded text-[10px]">
                <button
                  onClick={() => setActiveTab('TEMPLATES')}
                  className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${activeTab === 'TEMPLATES' ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-600'}`}
                >
                  {t('queries.grid.tab_templates')}
                </button>
                <button
                  onClick={() => setActiveTab('FIELDS')}
                  className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${activeTab === 'FIELDS' ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-600'}`}
                >
                  {t('queries.grid.tab_fields')}
                </button>
              </div>
            </div>

            {activeTab === 'TEMPLATES' ? (
              <div className="space-y-2">
                {FORMULA_TEMPLATES.map((tpl, idx) => (
                  <div 
                    key={idx}
                    className="p-1.5 rounded bg-slate-50 hover:bg-indigo-50 border border-slate-100 hover:border-indigo-200 cursor-pointer transition-colors"
                    onClick={() => {
                      onUpdate(tpl.template);
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700">{tpl.name}</span>
                      <span className="text-[9px] px-1 py-0.5 bg-slate-200 text-slate-600 rounded font-mono">{tpl.category}</span>
                    </div>
                    <div className="font-mono text-[10px] text-indigo-700 mt-0.5 truncate">{tpl.template}</div>
                    <p className="text-[10px] text-slate-500 mt-0.5">{tpl.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {tables.map(t => (
                  <div key={t.id} className="mb-1">
                    <div className="font-bold text-slate-600 text-[11px] border-b border-slate-100 pb-0.5">{t.name}</div>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      {t.fields.map(f => {
                        const fieldStr = `"${t.name}"."${f.name}"`;
                        return (
                          <button 
                            key={f.id} 
                            className="text-left font-mono text-[10px] bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 p-1 rounded border border-slate-100 truncate" 
                            onClick={(e) => { 
                              e.preventDefault(); 
                              const prefix = column.expression?.trim() ? column.expression + ' ' : '';
                              onUpdate(prefix + fieldStr); 
                            }}
                            title={fieldStr}
                          >
                            + {f.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}
    </div>
  );
};

interface QueryGridProps {
  columns: QueryColumn[];
  tables: Table[];
  forms?: Form[];
  queries?: Query[];
  onUpdateColumns: (cols: QueryColumn[]) => void;
  showTotals: boolean;
  showCrosstab?: boolean;
}

const CriteriaInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  forms: Form[];
  tables: Table[];
}> = ({ value, onChange, placeholder, forms, tables }) => {
  const { t } = useTranslation();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isFocused) {
      setShowSuggestions(false);
      return;
    }
    
    const lowerVal = value.toLowerCase();
    let newSuggestions: string[] = [];
    let shouldShow = false;

    if (lowerVal.match(/\[forms\]!\[[^\]]+\]!\[$/i)) {
       const match = lowerVal.match(/\[forms\]!\[([^\]]+)\]!\[$/i);
       if (match && match[1]) {
           const formName = match[1];
           const form = forms.find(f => f.name.toLowerCase() === formName);
           if (form) {
               const table = tables.find(t => t.id === form.sourceId);
               if (table) {
                   newSuggestions = table.fields.map(f => f.name);
                   shouldShow = true;
               }
           }
       }
    } else if (lowerVal.endsWith('[forms]![')) {
       newSuggestions = forms.map(f => f.name);
       shouldShow = true;
    } else if (lowerVal.endsWith('[')) {
       newSuggestions = ['Forms'];
       shouldShow = true;
    } else if (lowerVal.startsWith('<') || lowerVal.startsWith('>') || lowerVal.startsWith('=') || lowerVal.startsWith('d') || lowerVal.startsWith('t') || lowerVal.startsWith('h') || lowerVal.startsWith('n')) {
       const opMatch = lowerVal.match(/^(<=|>=|<>|!=|<|>|=)/);
       const op = opMatch ? opMatch[0] + ' ' : '';
       const rest = lowerVal.replace(/^(<=|>=|<>|!=|<|>|=)\s*/, '');
       if (['', 'd', 'da', 'dat', 'date', 't', 'to', 'tod', 'today', 'h', 'he', 'heu', 'heute', 'n', 'no', 'now'].includes(rest)) {
          newSuggestions = [
             `${op}Date()`,
             `${op}Now()`,
             `${op}Date() - 7`,
             `${op}Date() + 7`,
             `${op}Date() - 30`
          ];
          shouldShow = true;
       }
    }

    setSuggestions(newSuggestions);
    setShowSuggestions(shouldShow);
  }, [value, isFocused, forms, tables]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  const handleSelect = (suggestion: string) => {
    let newVal = value;
    const lowerVal = value.toLowerCase();
    if (suggestion.includes('Date(') || suggestion.includes('Now(')) {
       newVal = suggestion;
    } else if (lowerVal.match(/\[forms\]!\[[^\]]+\]!\[$/i)) {
       newVal = value + suggestion + ']';
    } else if (lowerVal.endsWith('[forms]![')) {
       newVal = value + suggestion + ']![';
    } else if (lowerVal.endsWith('[')) {
       newVal = value + suggestion + ']![';
    }
    onChange(newVal);
    inputRef.current?.focus();
  };

  return (
    <div className={`relative w-full h-full flex items-center group ${showSuggestions || isFocused ? 'z-50' : ''}`}>
       <input
         ref={inputRef}
         type="text"
         className="w-full h-full p-1 border-none bg-transparent outline-none focus:ring-1 focus:ring-blue-400"
         value={value}
         onChange={handleChange}
         placeholder={placeholder}
         onFocus={() => setIsFocused(true)}
         onBlur={() => setTimeout(() => setIsFocused(false), 200)}
       />
       {/* Expression Builder Button Stub */}
       <button 
         title={t('queries.grid.expr_builder_tooltip')}
         className="absolute right-1 opacity-0 group-hover:opacity-100 hover:text-blue-600 text-slate-400 p-1 bg-white"
         onClick={() => {
             // In a full implementation, this would open a dialog.
             // For now, we simulate a click to just focus or alert.
             if (!value) onChange('[Forms]![');
             inputRef.current?.focus();
         }}
       >
         <Wand2 size={12} />
       </button>
       
       {showSuggestions && suggestions.length > 0 && (
         <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-slate-200 shadow-2xl rounded z-[9999] text-xs py-1">
           <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50 border-b border-slate-100 mb-1">
               {t('queries.grid.suggestions_heading')}
           </div>
           {suggestions.map(s => (
             <div 
               key={s} 
               className="px-3 py-1.5 hover:bg-blue-50 cursor-pointer text-slate-700 font-medium"
               onMouseDown={(e) => {
                   e.preventDefault(); // Keep focus
                   handleSelect(s);
               }}
             >
               {s}
             </div>
           ))}
         </div>
       )}
    </div>
  );
};

export const QueryGrid: React.FC<QueryGridProps> = ({ columns, tables, forms = [], queries = [], onUpdateColumns, showTotals, showCrosstab }) => {
  const { t } = useTranslation();
  const [draggedColIndex, setDraggedColIndex] = useState<number | null>(null);

  const updateColumn = (id: string, updates: Partial<QueryColumn>) => {
    onUpdateColumns(columns.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const removeColumn = (id: string) => {
    onUpdateColumns(columns.filter(c => c.id !== id));
  };

  const handleCriteriaChange = (columnId: string, criteriaIndex: number, value: string) => {
    const newColumns = columns.map(col => {
      if (col.id === columnId) {
        const newCriteria = [...col.criteria];
        newCriteria[criteriaIndex] = value;
        if (criteriaIndex === col.criteria.length - 1 && value.trim() !== '') {
          newCriteria.push('');
        }
        return { ...col, criteria: newCriteria };
      }
      return col;
    });
    onUpdateColumns(newColumns);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedColIndex(index);
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedColIndex === null || draggedColIndex === index) return;
    
    const newCols = [...columns];
    const draggedItem = newCols[draggedColIndex];
    newCols.splice(draggedColIndex, 1);
    newCols.splice(index, 0, draggedItem);
    
    onUpdateColumns(newCols);
    setDraggedColIndex(index);
  };

  const maxCriteriaRows = Math.max(1, ...columns.map(c => c.criteria.length));

  return (
    <div className="flex-1 p-2 pb-48 overflow-auto bg-white">
      <table className="w-full text-xs border-collapse table-fixed min-w-max">
        <tbody>
          <tr className="bg-slate-50">
            <th className="border border-slate-300 p-1 w-24 bg-slate-100"></th>
            {columns.map((col, idx) => (
              <td 
                key={col.id} 
                className="border border-slate-300 p-1 text-center bg-slate-100 relative group w-40"
                draggable
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
              >
                <div className="flex justify-between items-center px-1">
                   <GripVertical size={12} className="text-slate-400 cursor-move" />
                   <button title={t('backend.common.delete')} onClick={() => removeColumn(col.id)} className="text-slate-400 hover:text-red-600"><Trash2 size={12} /></button>
                </div>
              </td>
            ))}
          </tr>

          <tr>
            <th className="border border-slate-300 p-1 font-semibold text-left">{t('queries.grid.row_field')}</th>
            {columns.map(col => (
              <td key={col.id} className="border border-slate-300 p-0 !overflow-visible">
                {col.isCalculated ? (
                   <CalculatedFieldEditor 
                      column={col} 
                      tables={tables} 
                      onUpdate={(expr) => updateColumn(col.id, { expression: expr })} 
                   />
                ) : (
                  <div className="p-1 truncate" title={col.fieldName}>{col.fieldName}</div>
                )}
              </td>
            ))}
          </tr>

          <tr>
            <th className="border border-slate-300 p-1 font-semibold text-left">{t('queries.grid.row_table')}</th>
            {columns.map(col => (
              <td key={col.id} className="border border-slate-300 p-1 text-slate-500 truncate">
                {col.isCalculated ? t('queries.grid.calculated_label') : col.tableName}
              </td>
            ))}
          </tr>

          <tr>
            <th className="border border-slate-300 p-1 font-semibold text-left">{t('queries.grid.row_alias')}</th>
            {columns.map(col => (
               <td key={col.id} className="border border-slate-300 p-0">
                 <input 
                    type="text" 
                    className="w-full h-full p-1 border-none bg-transparent placeholder-slate-300" 
                    value={col.alias || ''} 
                    placeholder={col.fieldName}
                    onChange={e => updateColumn(col.id, { alias: e.target.value })} 
                  />
               </td>
            ))}
          </tr>

          {showTotals && (
             <tr>
                <th className="border border-slate-300 p-1 font-semibold text-left bg-yellow-50/50">{t('queries.grid.row_function')}</th>
                {columns.map(col => (
                  <td key={col.id} className="border border-slate-300 p-0 bg-yellow-50/30">
                    <select 
                      className="w-full h-full p-1 border-none bg-transparent font-semibold text-slate-700"
                      value={col.aggregate || 'GROUP_BY'}
                      onChange={e => updateColumn(col.id, { aggregate: e.target.value as AggregateFunction })}
                    >
                      <option value="GROUP_BY">{t('queries.grid.agg_group_by')}</option>
                      <option value="SUM">{t('queries.grid.agg_sum')}</option>
                      <option value="COUNT">{t('queries.grid.agg_count')}</option>
                      <option value="AVG">{t('queries.grid.agg_avg')}</option>
                      <option value="MIN">{t('queries.grid.agg_min')}</option>
                      <option value="MAX">{t('queries.grid.agg_max')}</option>
                      <option value="FIRST">{t('queries.grid.agg_first')}</option>
                      <option value="LAST">{t('queries.grid.agg_last')}</option>
                      <option value="EXPRESSION">{t('queries.grid.agg_expr')}</option>
                    </select>
                  </td>
                ))}
             </tr>
          )}

          {(showCrosstab || columns.some(c => c.crosstab)) && (
             <tr>
                <th className="border border-slate-300 p-1 font-semibold text-left bg-purple-50/70 text-purple-900">{t('queries.grid.row_crosstab')}</th>
                {columns.map(col => (
                  <td key={col.id} className="border border-slate-300 p-0 bg-purple-50/40">
                    <select 
                      className="w-full h-full p-1 border-none bg-transparent font-semibold text-purple-950 text-xs"
                      value={col.crosstab || 'NONE'}
                      onChange={e => {
                        const val = e.target.value as any;
                        const role = val === 'NONE' ? null : val;
                        let extraUpdates: Partial<QueryColumn> = { crosstab: role };
                        if (role === 'ROW_HEADING' || role === 'COLUMN_HEADING') {
                          if (!col.aggregate) extraUpdates.aggregate = 'GROUP_BY';
                        } else if (role === 'VALUE') {
                          if (!col.aggregate || col.aggregate === 'GROUP_BY') {
                            extraUpdates.aggregate = 'COUNT';
                          }
                        }
                        updateColumn(col.id, extraUpdates);
                      }}
                    >
                      <option value="NONE">{t('queries.common.none')}</option>
                      <option value="ROW_HEADING">{t('queries.grid.ct_row')}</option>
                      <option value="COLUMN_HEADING">{t('queries.grid.ct_col')}</option>
                      <option value="VALUE">{t('queries.grid.ct_val')}</option>
                    </select>
                  </td>
                ))}
             </tr>
          )}

          <tr>
            <th className="border border-slate-300 p-1 font-semibold text-left">{t('queries.grid.row_sort')}</th>
            {columns.map(col => (
               <td key={col.id} className="border border-slate-300 p-0">
                 <select 
                    className="w-full h-full p-1 border-none bg-transparent"
                    value={col.sort}
                    onChange={e => updateColumn(col.id, { sort: e.target.value as any })}
                  >
                    <option value="">{t('queries.common.none')}</option>
                    <option value="ASC">{t('queries.grid.sort_asc')}</option>
                    <option value="DESC">{t('queries.grid.sort_desc')}</option>
                  </select>
               </td>
            ))}
          </tr>

          <tr>
            <th className="border border-slate-300 p-1 font-semibold text-left">{t('queries.grid.row_show')}</th>
            {columns.map(col => (
              <td key={col.id} className="border border-slate-300 p-1 text-center">
                <input type="checkbox" checked={col.show} onChange={e => updateColumn(col.id, { show: e.target.checked })}/>
              </td>
            ))}
          </tr>

          {Array.from({ length: maxCriteriaRows }).map((_, rowIndex) => (
            <tr key={rowIndex}>
              <th className="border border-slate-300 p-1 font-semibold text-left text-slate-500">
                {rowIndex === 0 ? t('queries.grid.row_criteria') : t('queries.grid.row_or')}
              </th>
              {columns.map((col) => (
                <td key={col.id} className="border border-slate-300 p-0 relative focus-within:z-50">
                  <CriteriaInput
                    value={col.criteria[rowIndex] ?? ''}
                    onChange={(val) => handleCriteriaChange(col.id, rowIndex, val)}
                    placeholder={rowIndex === 0 ? t('queries.grid.criteria_placeholder') : ''}
                    forms={forms}
                    tables={tables}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {columns.length === 0 && (
        <div className="text-center text-slate-400 py-8 border border-dashed border-slate-300 mt-2 rounded">
          {t('queries.grid.empty_grid_hint')}
        </div>
      )}
    </div>
  );
};
