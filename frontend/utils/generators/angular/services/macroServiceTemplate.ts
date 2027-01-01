import { Table, Query } from '../../../../types/index';
import { toCamelCase } from '../../common';

export function buildAngularMacroServiceTemplate(tables: Table[], queries: Query[], macros: any[]): string {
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

  const macroServiceContent = `import { Injectable } from '@angular/core';
import { ExportService, ExportFormat } from './export.service';
import { ApiService } from './api.service';

const tableEndpointsMap: Record<string, string> = ${JSON.stringify(tableEndpointsMap, null, 2)};
const queryEndpointsMap: Record<string, string> = ${JSON.stringify(queryEndpointsMap, null, 2)};
const PROJECT_MACROS: Macro[] = ${JSON.stringify(macros, null, 2)};

export interface MacroStep {
  id: string;
  name?: string;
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
  [key: string]: any;
}

export interface Macro {
  id: string;
  name: string;
  steps: MacroStep[];
  [key: string]: any;
}

@Injectable({ providedIn: 'root' })
export class MacroService {
  constructor(private exportService: ExportService, private api: ApiService) {}

  async executeMacro(macroOrId: string | Macro, contextData?: any) {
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
          let data: any[] = [];
          if (sourceType === 'table' && sourceId) {
            try {
              const mappedEndpoint = tableEndpointsMap[sourceId] || tableEndpointsMap[sourceId.toLowerCase()] || sourceId;
              const res = await this.api.get<any>(mappedEndpoint, { pageSize: 100000 }).toPromise();
              data = Array.isArray(res) ? res : (res?.data || []);
            } catch (e) {
              console.error('Error fetching table data for macro export:', e);
            }
          } else if (sourceType === 'query' && sourceId) {
            try {
              const mappedEndpoint = queryEndpointsMap[sourceId] || queryEndpointsMap[sourceId.toLowerCase()] || sourceId;
              const res = await this.api.get<any>('queries/' + mappedEndpoint, { pageSize: 100000 }).toPromise();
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
          this.exportService.exportDataToFile({
            title: title || macro.name || 'Export',
            data,
            format: format || 'PDF'
          });
        } else if (step.type === 'EMAIL_DATABASE_OBJECT') {
          const rec = contextData || {};
          let emailAddress = '';
          const emailFieldKey = Object.keys(rec).find(k => k.toLowerCase() === 'email' || k.toLowerCase() === 'e-mail' || k.toLowerCase() === 'mail');
          if (emailFieldKey && rec[emailFieldKey]) {
            emailAddress = String(rec[emailFieldKey]);
          } else {
            emailAddress = window.prompt("Bitte geben Sie die Empfänger-E-Mail-Adresse ein:", "zuboedin@gmail.com") || '';
          }
          if (emailAddress) {
            const subject = \`Datenbank-Export: \` + (rec.name || rec.Title || rec.Bezeichnung || 'Datensatz');
            const body = \`Sehr geehrte Damen und Herren,\\n\\nanbei erhalten Sie den gewünschten automatischen Datenbank-Export im JSON-Format.\\n\\nZugehörige Objektdetails:\\n\` + JSON.stringify(rec, null, 2) + \`\\n\\nMit freundlichen Grüßen,\\nIhr DB Studio Pro Mailer Service\`;
            this.api.create('mailer/send', {
              to: emailAddress,
              subject,
              body,
              attachments: [
                {
                  filename: \`Export_\` + (rec.name || 'Datensatz') + \`.json\`,
                  content: btoa(unescape(encodeURIComponent(JSON.stringify(rec, null, 2))))
                }
              ],
              objectContext: rec
            }).subscribe({
              next: (data: any) => {
                alert(\`📧 E-Mail gesendet!\\n\\nMessage-ID: \${data.messageId}\\nEmpfänger: \${data.recipient}\\n\\nSMTP-Protokoll:\\n\` + data.smtpLog.join('\\n'));
              },
              error: (err: any) => alert('Fehler beim E-Mail-Versand: ' + err.message)
            });
          }
        } else if (step.type === 'MESSAGE_BOX') {
          alert(step.messageText || step.name || 'Hinweis');
        } else if (step.type === 'CONFIRM_DIALOG') {
          confirm(step.confirmPrompt || 'Bestätigen?');
        }
      }
      return;
    }

    // Fallback if macro object not found, or macroId is a direct format string
    const macroStr = typeof macroOrId === 'string' ? macroOrId.toLowerCase() : '';
    let exportFormat: ExportFormat | null = null;
    if (macroStr.includes('pdf')) exportFormat = 'PDF';
    else if (macroStr.includes('xlsx') || macroStr.includes('excel')) exportFormat = 'XLSX';
    else if (macroStr.includes('csv')) exportFormat = 'CSV';
    else if (macroStr.includes('json')) exportFormat = 'JSON';

    if (exportFormat) {
      let dataToExport = Array.isArray(contextData) ? contextData : (contextData && Object.keys(contextData).length > 0 ? [contextData] : []);
      this.exportService.exportDataToFile({
        title: 'Export_' + exportFormat,
        data: dataToExport,
        format: exportFormat
      });
    }
  }
}`;
  return macroServiceContent;
}
