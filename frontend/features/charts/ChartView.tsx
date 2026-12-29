
import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Chart, Table, Query, ChartType } from '../../types/index';
import { BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { Settings, BarChart as BarIcon, LineChart as LineIcon, PieChart as PieIcon, Activity } from 'lucide-react';
import { getChartSource } from './chartSource';
import { useProjectStore } from '../../stores/useProjectStore';

interface ChartViewProps {
  chart: Chart;
  tables: Table[];
  queries: Query[];
  onChartChange: (chart: Chart) => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

const ChartBar = Bar as any;
const ChartLine = Line as any;
const ChartArea = Area as any;
const ChartPie = Pie as any;

export const ChartView: React.FC<ChartViewProps> = ({ chart, tables, queries, onChartChange }) => {
  const { t } = useTranslation();
  const execute = useProjectStore(s => s.executeQuery);
  const relationships = useProjectStore(s => s.relationships);
  const { data, fields: sourceFields } = useMemo(
    () => getChartSource(chart, tables, queries, execute),
    [chart.sourceId, chart.sourceType, tables, queries, execute, relationships]
  );
  const [isConfigOpen, setIsConfigOpen] = useState(true);

  const updateConfig = (updates: Partial<typeof chart.config>) => {
      onChartChange({ ...chart, config: { ...chart.config, ...updates } });
  };

  const renderChart = () => {
      if (data.length === 0) return <div className="flex h-full items-center justify-center text-slate-400">{t('small_mod.charts.no_data')}</div>;

      const renderCommonAxis = () => (
          <>
            <XAxis dataKey={chart.config.xAxisFieldId} />
            <YAxis />
            <Tooltip />
            <Legend />
            {chart.config.showGrid !== false && <CartesianGrid strokeDasharray="3 3" />}
          </>
      );

      return (
          <ResponsiveContainer width="100%" height="100%">
              {chart.type === 'bar' ? (
                  <BarChart data={data}>
                      {renderCommonAxis()}
                      {chart.config.yAxisFieldIds.map((id, idx) => (
                          <ChartBar key={id} dataKey={id} fill={COLORS[idx % COLORS.length]} />
                      ))}
                  </BarChart>
              ) : chart.type === 'line' ? (
                  <LineChart data={data}>
                      {renderCommonAxis()}
                      {chart.config.yAxisFieldIds.map((id, idx) => (
                          <ChartLine key={id} type="monotone" dataKey={id} stroke={COLORS[idx % COLORS.length]} />
                      ))}
                  </LineChart>
              ) : chart.type === 'area' ? (
                  <AreaChart data={data}>
                      {renderCommonAxis()}
                      {chart.config.yAxisFieldIds.map((id, idx) => (
                          <ChartArea key={id} type="monotone" dataKey={id} stackId="1" stroke={COLORS[idx % COLORS.length]} fill={COLORS[idx % COLORS.length]} />
                      ))}
                  </AreaChart>
              ) : (
                  <PieChart>
                      <Pie 
                        data={data} 
                        dataKey={chart.config.yAxisFieldIds[0]} 
                        nameKey={chart.config.xAxisFieldId} 
                        cx="50%" cy="50%" outerRadius={120} 
                        label 
                      >
                          {data.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                  </PieChart>
              )}
          </ResponsiveContainer>
      );
  };

  return (
    <div className="flex h-full bg-slate-100">
        {/* Config Sidebar */}
        <div className={`${isConfigOpen ? 'w-80' : 'w-0'} bg-white border-r border-slate-300 transition-all duration-300 overflow-hidden flex flex-col`}>
            <div className="p-4 bg-slate-800 text-white flex justify-between items-center">
                <h2 className="font-bold flex items-center gap-2"><Settings size={18}/> {t('small_mod.charts.settings_title')}</h2>
                <button title={t('tables.common.close')} onClick={() => setIsConfigOpen(false)}><Settings size={14}/></button>
            </div>
            
            <div className="p-4 space-y-6 overflow-y-auto flex-1">
                <label className="block text-xs font-bold text-slate-500">
                    {t('dashboard.welcome.col_name', 'Name')}
                    <input className="mt-2 w-full border rounded p-2 text-sm" value={chart.name}
                        onChange={event => onChartChange({ ...chart, name: event.target.value })} />
                </label>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('small_mod.charts.chart_type')}</label>
                    <div className="grid grid-cols-4 gap-2">
                        {['bar', 'line', 'area', 'pie'].map(t => (
                            <button 
                                key={t} 
                                onClick={() => onChartChange({ ...chart, type: t as ChartType })}
                                className={`p-2 rounded border flex justify-center ${chart.type === t ? 'bg-blue-100 border-blue-400 text-blue-700' : 'hover:bg-slate-50'}`}
                                title={t}
                            >
                                {t === 'bar' && <BarIcon size={20}/>}
                                {t === 'line' && <LineIcon size={20}/>}
                                {t === 'area' && <Activity size={20}/>}
                                {t === 'pie' && <PieIcon size={20}/>}
                            </button>
                        ))}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('small_mod.charts.data_source')}</label>
                    <select 
                        className="w-full border rounded p-2 text-sm"
                        value={chart.sourceType + ':' + chart.sourceId}
                        onChange={e => {
                            const value = e.target.value;
                            const source: Pick<Chart, 'sourceId' | 'sourceType'> = {
                              sourceType: value.startsWith('query:') ? 'query' : 'table',
                              sourceId: value.slice(value.indexOf(':') + 1)
                            };
                            const { config } = getChartSource(source, tables, queries, execute);
                            onChartChange({ ...chart, ...source, config: { ...chart.config, ...config } });
                        }}
                    >
                        <optgroup label={t('small_mod.charts.tables_group')}>
                            {tables.map(t => <option key={t.id} value={`table:${t.id}`}>{t.name}</option>)}
                        </optgroup>
                        <optgroup label={t('small_mod.charts.queries_group')}>
                            {queries.filter(q => q.type === 'SELECT' || q.type === 'CROSSTAB').map(q => <option key={q.id} value={`query:${q.id}`}>{q.name}</option>)}
                        </optgroup>
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('small_mod.charts.x_axis')}</label>
                    <select 
                        className="w-full border rounded p-2 text-sm"
                        value={chart.config.xAxisFieldId}
                        onChange={e => updateConfig({ xAxisFieldId: e.target.value })}
                    >
                        {sourceFields.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('small_mod.charts.y_axis')}</label>
                    <div className="space-y-1 border rounded p-2 max-h-40 overflow-y-auto">
                        {sourceFields.map(f => (
                            <label key={f} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 p-1 rounded">
                                <input 
                                    type="checkbox" 
                                    checked={chart.config.yAxisFieldIds.includes(f)}
                                    onChange={e => {
                                        const newIds = e.target.checked 
                                            ? [...chart.config.yAxisFieldIds, f]
                                            : chart.config.yAxisFieldIds.filter(id => id !== f);
                                        updateConfig({ yAxisFieldIds: newIds });
                                    }}
                                />
                                {f}
                            </label>
                        ))}
                    </div>
                </div>
            </div>
        </div>

        {/* Main Chart Area */}
        <div className="flex-1 flex flex-col p-4">
            {!isConfigOpen && (
                <button title={t('sharedBtns.settings')} onClick={() => setIsConfigOpen(true)} className="absolute top-4 left-4 bg-white p-2 rounded shadow border z-10">
                    <Settings size={16}/>
                </button>
            )}
            <div className="bg-white rounded-xl shadow-lg border border-slate-200 flex-1 p-6 relative">
                <h2 className="text-xl font-bold text-center mb-4 text-slate-700">{chart.name}</h2>
                <div className="w-full h-[90%]">
                    {renderChart()}
                </div>
            </div>
        </div>
    </div>
  );
};
