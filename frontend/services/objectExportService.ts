import i18n from 'i18next';
import { exportDataToFile } from '../utils/exportHelper';
import { executeSelectQuery } from '../features/queries/utils/queryExecution';
import { sanitizeProjectName } from '../utils/nameUtils';
import { isTauriRuntime } from './tauriIpc';
import {
  exportProjectTableToXlsxNative,
  exportTableRowsToXlsxNative,
  streamExportProjectTableCsvNative,
  streamExportProjectTableJsonNative,
} from './nativeDbService';
import type { ExportFormat } from '../types/macro';
import type { Query, Report, SelectQuery, Table } from '../types/index';

export interface ObjectExportRequest {
  objectType: 'table' | 'query' | 'report';
  objectId: string;
  format: ExportFormat;
}

/**
 * Resolves rows and columns for a Table, Query, or Report, displays a clear progress notice
 * ("X Datensätze werden für den Export als <Format> vorbereitet…") before heavy serialization,
 * and exports cleanly to XLSX, PDF, JSON, or CSV.
 */
export async function exportProjectObjectWithProgress(
  store: any,
  ui: any,
  req: ObjectExportRequest
): Promise<boolean> {
  let title = 'Export';
  let data: Record<string, any>[] = [];
  let columns: string[] = [];

  if (req.objectType === 'table') {
    const table: Table | undefined = (store.tables || []).find((t: Table) => t.id === req.objectId);
    if (!table) return false;
    title = table.name;
    data = Array.isArray(table.data) ? table.data : [];
    columns = (table.fields || []).map((f) => f.name);
  } else if (req.objectType === 'query') {
    const query: Query | undefined = (store.queries || []).find((q: Query) => q.id === req.objectId);
    if (!query) return false;
    title = query.name;
    if (query.type === 'SELECT') {
      const sq = query as SelectQuery;
      data = executeSelectQuery(sq, store.tables || [], store.relationships || []) || [];
      const visibleCols = (sq.columns || []).filter((c) => c.show !== false);
      columns = visibleCols.map((c) => (c.alias && c.alias.trim() ? c.alias.trim() : c.fieldName));
    }
  } else if (req.objectType === 'report') {
    const report: Report | undefined = (store.reports || []).find((r: Report) => r.id === req.objectId);
    if (!report) return false;
    title = report.name;
    if (report.sourceType === 'query') {
      const sq = (store.queries || []).find((q: Query) => q.id === report.sourceId) as SelectQuery | undefined;
      if (sq && sq.type === 'SELECT') {
        data = executeSelectQuery(sq, store.tables || [], store.relationships || []) || [];
      }
    } else if (report.sourceType === 'table') {
      const tbl = (store.tables || []).find((t: Table) => t.id === report.sourceId);
      data = Array.isArray(tbl?.data) ? tbl.data : [];
    }
    if (report.columns && report.columns.length > 0) {
      columns = report.columns.map((c: any) => c.fieldName || c.label).filter(Boolean);
    }
  }

  if (data.length === 0) {
    ui.addToast(i18n.t('dialogText.runnerJsConsole.exportNoData', { name: title }), 'warning');
    return false;
  }

  if (columns.length === 0) {
    columns = Object.keys(data[0] || {});
  }

  const stepText = i18n.t('dialogText.runnerJsConsole.exportPreparing', {
    count: data.length,
    format: req.format,
  });

  ui.addToast(stepText, 'info');
  ui.setLocalLaunchState({
    active: true,
    projectName: `${title} (${req.format})`,
    targetDir: '',
    step: stepText,
  });

  // Let React paint the progress modal before synchronous XLSX / jsPDF generation
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 35)));

  try {
    const safeFile = sanitizeProjectName(title);
    const defaultFilename = `${safeFile}_${new Date().toISOString().slice(0, 10)}`;

    // Phase H3: Fast native Rust export for XLSX, CSV and JSON in Tauri Desktop mode
    if (isTauriRuntime() && (req.format === 'XLSX' || req.format === 'CSV' || req.format === 'JSON')) {
      try {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const ext = req.format.toLowerCase();
        const targetPath = await save({
          defaultPath: `${defaultFilename}.${ext}`,
          filters: [{ name: req.format, extensions: [ext] }],
        });
        if (!targetPath) {
          return false; // User cancelled save dialog
        }

        const projectId: string | undefined = store.currentProjectId || store.projectId;
        let nativeDone = false;

        if (req.objectType === 'table' && projectId) {
          try {
            if (req.format === 'XLSX') {
              await exportProjectTableToXlsxNative(projectId, title, targetPath);
              nativeDone = true;
            } else if (req.format === 'CSV') {
              await streamExportProjectTableCsvNative(projectId, title, targetPath, ';');
              nativeDone = true;
            } else if (req.format === 'JSON') {
              await streamExportProjectTableJsonNative(projectId, title, targetPath);
              nativeDone = true;
            }
          } catch {
            // Project SQLite might not be synced yet; fall through to row-based native XLSX or JS export
          }
        }

        if (!nativeDone && req.format === 'XLSX') {
          const sheetName = (title || 'Daten').replace(/[\\/*?:[\]]/g, '').substring(0, 31) || 'Daten';
          const matrix = data.map((row) =>
            columns.map((col) => (row[col] !== undefined && row[col] !== null ? row[col] : null))
          );
          await exportTableRowsToXlsxNative(targetPath, sheetName, columns, matrix);
          nativeDone = true;
        }

        if (nativeDone) {
          ui.addToast(
            i18n.t('dialogText.runnerJsConsole.exportSuccess', {
              count: data.length,
              format: req.format,
            }),
            'success'
          );
          return true;
        }
      } catch {
        // Fall back to browser download helper below
      }
    }

    exportDataToFile({
      title,
      data,
      columns,
      filename: defaultFilename,
      format: req.format,
    });
    ui.addToast(
      i18n.t('dialogText.runnerJsConsole.exportSuccess', {
        count: data.length,
        format: req.format,
      }),
      'success'
    );
    return true;
  } catch (err: any) {
    ui.addToast(`Export fehlgeschlagen: ${err?.message || err}`, 'error');
    return false;
  } finally {
    ui.setLocalLaunchState(null);
  }
}
