import { Table, Query, SelectQuery, Report } from '../../../../types/index';
import { toCamelCase } from '../../common';

export function buildReactMacroServiceTemplate(
  tables: Table[],
  queries: Query[],
  reports: Report[],
  macros: any[]
): string {
  const tableEndpointsMap = tables ? tables.reduce((acc, t) => {
    const routeName = toCamelCase(t.name);
    acc[t.id] = routeName;
    acc[t.name] = routeName;
    acc[t.name.toLowerCase()] = routeName;
    acc[routeName] = routeName;
    return acc;
  }, {} as Record<string, string>) : {};

  const queryEndpointsMap = queries ? queries.reduce((acc, q) => {
    const routeName = toCamelCase(q.name);
    acc[q.id] = routeName;
    acc[q.name] = routeName;
    acc[q.name.toLowerCase()] = routeName;
    acc[routeName] = routeName;
    return acc;
  }, {} as Record<string, string>) : {};

  const reportSourcesMap = reports ? reports.reduce((acc, r) => {
    acc[r.id] = { sourceType: r.sourceType, sourceId: r.sourceId };
    acc[r.name.toLowerCase()] = { sourceType: r.sourceType, sourceId: r.sourceId };
    return acc;
  }, {} as Record<string, { sourceType: string; sourceId: string }>) : {};

  const queryParamRefs: Record<string, Array<{ formName: string; fieldName: string; paramName: string }>> = {};
  if (queries) {
    queries.forEach(q => {
      const refs: Array<{ formName: string; fieldName: string; paramName: string }> = [];
      const selectQ = q as SelectQuery;
      if (selectQ.columns) {
        selectQ.columns.forEach(c => {
          if (c.criteria) {
            c.criteria.forEach(cr => {
              if (cr && /(?:\[?Forms\]?!)/i.test(cr)) {
                const formMatch = cr.match(/(?:\[?Forms\]?!\s*\[?([^!\]]+)\]?!\s*\[?([^!\]\s]+)\]?)/i);
                if (formMatch && formMatch.length >= 3) {
                  const formName = formMatch[1].toLowerCase();
                  const fieldName = formMatch[2].toLowerCase();
                  refs.push({
                    formName,
                    fieldName,
                    paramName: `form_${formName}_${fieldName}`
                  });
                }
              }
            });
          }
        });
      }
      if (refs.length > 0) {
        queryParamRefs[q.id] = refs;
        queryParamRefs[q.name.toLowerCase()] = refs;
      }
    });
  }

  const macroServiceContent = `import { exportDataToFile, ExportFormat } from '../utils/exportHelper';
import { get } from './api';

const tableEndpointsMap: Record<string, string> = ${JSON.stringify(tableEndpointsMap, null, 2)};
const queryEndpointsMap: Record<string, string> = ${JSON.stringify(queryEndpointsMap, null, 2)};
const reportSourcesMap: Record<string, { sourceType: string; sourceId: string }> = ${JSON.stringify(reportSourcesMap, null, 2)};
const queryParamRefs: Record<string, Array<{ formName: string; fieldName: string; paramName: string }>> = ${JSON.stringify(queryParamRefs, null, 2)};
const PROJECT_MACROS: Macro[] = ${JSON.stringify(macros, null, 2)};

export interface MacroStep {
  id: string;
  name: string;
  type: string;
  exportConfig?: {
    sourceType: 'table' | 'query' | 'report';
    sourceId: string;
    format: ExportFormat;
    title?: string;
  };
  toastMessage?: string;
  toastType?: 'success' | 'info' | 'warning' | 'error';
  messageText?: string;
  confirmPrompt?: string;
  pageId?: string;
  jsCode?: string;
  [key: string]: any;
}

export interface Macro {
  id: string;
  name: string;
  steps: MacroStep[];
  [key: string]: any;
}

export async function executeGeneratedMacro(
  macroOrId: string | Macro, 
  contextData?: any, 
  addToast?: (msg: string, type?: any) => void
) {
  let macro: Macro | null = null;
  let savedMacros: Macro[] = [];
  try {
    savedMacros = JSON.parse(localStorage.getItem('db_studio_macros') || '[]');
  } catch (e) {}

  if (typeof macroOrId === 'string') {
    macro = savedMacros.find(m => m.id === macroOrId || m.name === macroOrId || m.id?.toLowerCase() === macroOrId.toLowerCase() || m.name?.toLowerCase() === macroOrId.toLowerCase()) || null;
    if (!macro) {
      macro = PROJECT_MACROS.find(m => m.id === macroOrId || m.name === macroOrId || m.id?.toLowerCase() === macroOrId.toLowerCase() || m.name?.toLowerCase() === macroOrId.toLowerCase()) || null;
    }
  } else {
    macro = macroOrId;
  }

  if (macro && macro.steps && macro.steps.length > 0) {
    for (const step of macro.steps) {
      if ((step.type === 'EXPORT_REPORT' || step.type === 'PRINT_REPORT' || step.type === 'EXPORT_QUERY' || step.type === 'EXPORT_TABLE' || step.type === 'EXPORT' || step.type?.startsWith('EXPORT_') || step.exportConfig) && step.exportConfig) {
        const { sourceType, sourceId, format, title } = step.exportConfig;
        
        let currentSourceType = sourceType;
        let currentSourceId = sourceId;

        if (sourceType === 'report' && sourceId) {
          const reportConfig = reportSourcesMap[sourceId] || reportSourcesMap[sourceId.toLowerCase()];
          if (reportConfig) {
            currentSourceType = reportConfig.sourceType as any;
            currentSourceId = reportConfig.sourceId;
          }
        }

        let data: any[] = [];
        if (currentSourceType === 'table' && currentSourceId) {
          try {
            const mappedEndpoint = tableEndpointsMap[currentSourceId] || tableEndpointsMap[currentSourceId.toLowerCase()] || currentSourceId;
            const res = await get<any>(mappedEndpoint, { pageSize: 100000 });
            data = Array.isArray(res) ? res : (res?.data || []);
          } catch (e) {
            console.error('Error fetching table data for macro export:', e);
          }
        } else if (currentSourceType === 'query' && currentSourceId) {
          try {
            const mappedEndpoint = queryEndpointsMap[currentSourceId] || queryEndpointsMap[currentSourceId.toLowerCase()] || currentSourceId;
            const queryParams: Record<string, any> = { pageSize: 100000 };
            
            // Extract and append referenced Form parameters from contextData
            const refs = queryParamRefs[currentSourceId] || queryParamRefs[currentSourceId.toLowerCase()] || [];
            if (refs.length > 0 && contextData) {
              refs.forEach(ref => {
                const foundKey = Object.keys(contextData).find(k => k.toLowerCase() === ref.fieldName.toLowerCase());
                if (foundKey) {
                  queryParams[ref.paramName] = contextData[foundKey];
                }
              });
            }

            // Fallback: Also try to infer form name from current URL path
            try {
              const pathParts = window.location.pathname.split('/').filter(Boolean);
              const formPart = pathParts.find(p => p.toLowerCase().includes('form'));
              if (formPart && contextData) {
                const inferredFormName = formPart.toLowerCase().replace('form', '');
                Object.keys(contextData).forEach(key => {
                  const paramName = 'form_' + inferredFormName + '_' + key.toLowerCase();
                  if (queryParams[paramName] === undefined) {
                    queryParams[paramName] = contextData[key];
                  }
                });
              }
            } catch (e) {}

            const res = await get<any>('queries/' + mappedEndpoint, queryParams);
            data = Array.isArray(res) ? res : (res?.data || []);
          } catch (e) {
            console.error('Error fetching query data for macro export:', e);
          }
        }
        if (!data || data.length === 0) {
          if (Array.isArray(contextData) && contextData.length > 0) {
            data = contextData;
          } else if (contextData && typeof contextData === 'object' && Object.keys(contextData).length > 0) {
            data = [contextData];
          }
        }
        exportDataToFile({
          title: title || macro.name || 'Export',
          data,
          format: format || 'PDF'
        });
      } else if (step.type === 'SHOW_TOAST') {
        if (addToast) addToast(step.toastMessage || 'Aktion ausgeführt', step.toastType || 'info');
      } else if (step.type === 'MESSAGE_BOX') {
        alert(step.messageText || step.name || 'Hinweis');
      } else if (step.type === 'CONFIRM_DIALOG') {
        confirm(step.confirmPrompt || 'Bestätigen?');
      }
    }
    if (addToast) addToast(\`Makro '\${macro.name || macro.id}' wurde ausgeführt\`, 'success');
    return;
  }

  // Fallback if macro object not found, or macroId is a direct command/format name
  const macroStr = typeof macroOrId === 'string' ? macroOrId.toLowerCase() : '';
  let exportFormat: ExportFormat | null = null;
  if (macroStr.includes('pdf')) exportFormat = 'PDF';
  else if (macroStr.includes('xlsx') || macroStr.includes('excel')) exportFormat = 'XLSX';
  else if (macroStr.includes('csv')) exportFormat = 'CSV';
  else if (macroStr.includes('json')) exportFormat = 'JSON';

  if (exportFormat) {
    let dataToExport = Array.isArray(contextData) ? contextData : (contextData && Object.keys(contextData).length > 0 ? [contextData] : []);
    exportDataToFile({
      title: 'Export_' + exportFormat,
      data: dataToExport,
      format: exportFormat
    });
    if (addToast) addToast(\`Export als \${exportFormat} gestartet\`, 'success');
  } else {
    if (addToast) addToast(\`Makro '\${typeof macroOrId === 'string' ? macroOrId : macroOrId.name}' ausgeführt\`, 'info');
  }
}
`;

  return macroServiceContent;
}
