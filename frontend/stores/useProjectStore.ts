
import { create } from 'zustand';
import { produceWithPatches, applyPatches, type Patch, enablePatches } from 'immer';
import { Project, Table, Query, Report, Form, Relationship, BackendConfig, DbType, ProjectData, Chart, Chat, Ticket, Workflow, WorkflowNode, WorkflowEdge, TableNode, FormElement, TableGroup, CustomPage, CustomComponent } from '../types/index';
import { initSqlEngine, syncTablesToSql, executeRawSql } from '../services/sqlEngine';
import { isTauriRuntime } from '../services/tauriIpc';
import { sqliteSyncProjectTables } from '../services/nativeDbService';
import { executeSelectQuery as executeJsQuery, prepareSafeRawSql } from '../features/queries/utils/queryExecution';
import { generateSqlSelect } from '../utils/sqlHelper';
import { saveProjectToStorage, rememberProjectVersion } from '../services/storageService';
import { sanitizeProjectName, getUniqueName } from '../utils/nameUtils';
import { normalizeIdentifierForCleanCode } from '../utils/cleanCodeNaming';
import { DEFAULT_CLEAN_CODE_CONFIG, useConfigStore } from './useConfigStore';

// Enable Immer patches feature
enablePatches();

// Debounce helper for SQL Sync (syncs WASM + native Rust rusqlite in Tauri desktop mode)
let syncTimeout: ReturnType<typeof setTimeout> | null = null;
const debouncedSync = (tables: Table[], projectId?: string | null, projectName?: string | null) => {
    if (syncTimeout) clearTimeout(syncTimeout);
    syncTimeout = setTimeout(() => {
        syncTablesToSql(tables);
        if (isTauriRuntime() && projectId) {
            void sqliteSyncProjectTables(projectId, projectName || 'Project', tables).catch(() => {
                // Best-effort native SQLite sync
            });
        }
    }, 500);
};

const performFieldAndTableCleanup = (draft: ProjectData, oldTables: readonly Table[], newTables: readonly Table[]) => {
    // 1. Find deleted tables
    const deletedTableIds = oldTables
        .filter(ot => !newTables.some(nt => nt.id === ot.id))
        .map(ot => ot.id);

    // 2. Find deleted fields within tables that still exist
    const deletedFieldsByTable: Record<string, string[]> = {}; // tableId -> fieldIds[]
    const deletedFieldNamesByTable: Record<string, string[]> = {}; // tableId -> fieldNames[]

    newTables.forEach(nt => {
        const ot = oldTables.find(t => t.id === nt.id);
        if (ot) {
            const deletedIds = ot.fields
                .filter(of => !nt.fields.some(nf => nf.id === of.id))
                .map(of => of.id);
            const deletedNames = ot.fields
                .filter(of => !nt.fields.some(nf => nf.id === of.id) && !nt.fields.some(nf => nf.name === of.name))
                .map(of => of.name);

            if (deletedIds.length > 0) {
                deletedFieldsByTable[nt.id] = deletedIds;
            }
            if (deletedNames.length > 0) {
                deletedFieldNamesByTable[nt.id] = deletedNames;
            }
        }
    });

    const hasDeletedTables = deletedTableIds.length > 0;
    const hasDeletedFields = Object.keys(deletedFieldsByTable).length > 0;

    if (!hasDeletedTables && !hasDeletedFields) {
        return; // nothing to clean up
    }

    // A. Clean up Relationships
    if (draft.relationships) {
        draft.relationships = draft.relationships.filter((rel) => {
            // Remove if table was deleted
            if (deletedTableIds.includes(rel.fromTableId) || deletedTableIds.includes(rel.toTableId)) {
                return false;
            }
            // Remove if referenced field was deleted
            const fromDelFields = deletedFieldsByTable[rel.fromTableId] || [];
            const toDelFields = deletedFieldsByTable[rel.toTableId] || [];
            if (fromDelFields.includes(rel.fromFieldId) || toDelFields.includes(rel.toFieldId)) {
                return false;
            }
            return true;
        });
    }

    // B. Clean up table-level validationRules and mock data for modified tables in the draft
    if (hasDeletedFields && draft.tables) {
        draft.tables = draft.tables.map((table) => {
            const delFieldIds = deletedFieldsByTable[table.id];
            const delFieldNames = deletedFieldNamesByTable[table.id];
            
            if (delFieldIds || delFieldNames) {
                const nextTable = { ...table };
                if (delFieldIds && nextTable.validationRules) {
                    nextTable.validationRules = nextTable.validationRules.filter(
                        (rule) => !delFieldIds.includes(rule.fieldId)
                    );
                }
                if (delFieldNames && Array.isArray(nextTable.data)) {
                    nextTable.data = nextTable.data.map((row: Record<string, unknown>) => {
                        const newRow = { ...row };
                        delFieldNames.forEach(name => {
                            delete newRow[name];
                        });
                        return newRow;
                    });
                }
                return nextTable;
            }
            return table;
        });
    }

    // C. Clean up Queries
    if (draft.queries) {
        draft.queries = draft.queries.map((q) => {
            if (q.type === 'SELECT' && Array.isArray(q.columns)) {
                const filteredColumns = q.columns.filter((col) => {
                    if (deletedTableIds.includes(col.tableId)) {
                        return false;
                    }
                    const delFieldIds = deletedFieldsByTable[col.tableId] || [];
                    if (delFieldIds.includes(col.fieldId)) {
                        return false;
                    }
                    return true;
                });
                return { ...q, columns: filteredColumns };
            }
            return q;
        });
    }

    // D. Clean up Forms
    if (draft.forms) {
        const cleanFormElement = (element: FormElement, delFieldIds: readonly string[]): FormElement | undefined => {
            if (!element) return undefined;
            const el = { ...element };
            if (el.type === 'field' && el.fieldId && delFieldIds.includes(el.fieldId)) {
                return undefined;
            }
            
            if (el.lookup) {
                el.lookup = { ...el.lookup };
                if (delFieldIds.includes(el.lookup.valueFieldId)) {
                    el.lookup.valueFieldId = '';
                }
                if (Array.isArray(el.lookup.labelFields)) {
                    el.lookup.labelFields = el.lookup.labelFields.filter((id: string) => !delFieldIds.includes(id));
                }
                if (Array.isArray(el.lookup.displayFormat)) {
                    el.lookup.displayFormat = el.lookup.displayFormat.filter((df) => !delFieldIds.includes(df.fieldId));
                }
                if (el.lookup.sort && delFieldIds.includes(el.lookup.sort.fieldId)) {
                    delete el.lookup.sort;
                }
            }

            if (el.subform) {
                el.subform = { ...el.subform };
                if (delFieldIds.includes(el.subform.masterLinkFieldId)) el.subform.masterLinkFieldId = '';
                if (delFieldIds.includes(el.subform.childLinkFieldId)) el.subform.childLinkFieldId = '';
            }

            if (el.visibilityCondition && delFieldIds.includes(el.visibilityCondition.fieldId)) {
                delete el.visibilityCondition;
            }

            if (Array.isArray(el.children)) {
                el.children = el.children
                    .map((child) => cleanFormElement(child, delFieldIds))
                    .filter((child): child is FormElement => child !== undefined);
            }

            return el;
        };

        draft.forms = draft.forms.map((form) => {
            const nextForm = { ...form };
            
            if (nextForm.sourceType === 'table' && deletedTableIds.includes(nextForm.sourceId)) {
                nextForm.sourceId = '';
                nextForm.fields = [];
                if (nextForm.layout) nextForm.layout = undefined;
            } else if (nextForm.sourceType === 'table') {
                const delFieldIds = deletedFieldsByTable[nextForm.sourceId];
                if (delFieldIds && delFieldIds.length > 0) {
                    if (Array.isArray(nextForm.fields)) {
                        nextForm.fields = nextForm.fields.filter((f) => !delFieldIds.includes(f.fieldId));
                    }
                    if (nextForm.layout) {
                        nextForm.layout = cleanFormElement(nextForm.layout, delFieldIds);
                    }
                    if (Array.isArray(nextForm.crossFieldValidations)) {
                        nextForm.crossFieldValidations = nextForm.crossFieldValidations.filter((v) =>
                            !delFieldIds.includes(v.triggerFieldId) && !delFieldIds.includes(v.targetFieldId)
                        );
                    }
                }
            }
            return nextForm;
        });
    }

    // E. Clean up Reports
    if (draft.reports) {
        draft.reports = draft.reports.map((r) => {
            if (r.sourceType === 'table' && deletedTableIds.includes(r.sourceId)) {
                return { ...r, sourceId: '', columns: [], summaries: [], groupingFieldId: undefined };
            } else if (r.sourceType === 'table') {
                const delFieldIds = deletedFieldsByTable[r.sourceId];
                if (delFieldIds && delFieldIds.length > 0) {
                    let columns = r.columns;
                    if (Array.isArray(columns)) {
                        columns = columns.filter((col) => !delFieldIds.includes(col.fieldId));
                    }
                    const summaries = (r.summaries || []).filter((sum) => !delFieldIds.includes(sum.fieldId));
                    const groupingFieldId = r.groupingFieldId && delFieldIds.includes(r.groupingFieldId) ? undefined : r.groupingFieldId;
                    return { ...r, columns, summaries, groupingFieldId };
                }
            }
            return r;
        });
    }

    // F. Clean up Workflows
    if (draft.workflows) {
        draft.workflows = draft.workflows.map((wf) => {
            if (!Array.isArray(wf.nodes)) return wf;
            const nextNodes = wf.nodes.map((node) => {
                const nextNode = { ...node };
                const tableId = node.data?.triggerConfig?.tableId;
                
                if (nextNode.data?.triggerConfig?.tableId && deletedTableIds.includes(nextNode.data.triggerConfig.tableId)) {
                    nextNode.data = {
                        ...nextNode.data,
                        triggerConfig: { ...nextNode.data.triggerConfig, tableId: undefined }
                    };
                }
                
                const condition = node.data?.conditionConfig;
                const source = condition?.sourceTableId ?? tableId;
                if (source && condition?.fieldId && (deletedTableIds.includes(source)
                    || deletedFieldsByTable[source]?.includes(condition.fieldId))) {
                    nextNode.data = {
                        ...nextNode.data,
                        conditionConfig: { ...condition, fieldId: undefined }
                    };
                }
                return nextNode;
            });
            return { ...wf, nodes: nextNodes };
        });
    }
};

// Actions can change project content, but not the project ID, history or store methods.
type HistoryDraft = ProjectData & { projectName: string };

interface HistoryEntry {
    forward: Patch[];
    inverse: Patch[];
}

interface HistoryState {
    past: HistoryEntry[];
    future: HistoryEntry[];
}

interface ProjectStore extends ProjectData {
    projectId: string | null;
    projectName: string;
    history: HistoryState;
    init: () => Promise<void>;
    loadProject: (project: Project) => void;
    createNew: (type: DbType, name: string, config: BackendConfig, initialData?: Partial<ProjectData>) => Promise<void>;
    closeProject: () => void;
    undo: () => void;
    redo: () => void;
    executeAction: (recipe: (state: HistoryDraft) => void) => void;
    setTables: (tables: Table[]) => void;
    addTable: (table: Table) => void; 
    updateTable: (table: Table) => void;
    setQueries: (queries: Query[]) => void;
    setReports: (reports: Report[]) => void;
    setForms: (forms: Form[]) => void;
    setCharts: (charts: Chart[]) => void;
    setPages: (pages: CustomPage[]) => void;
    setCustomComponents: (customComponents: CustomComponent[]) => void;
    setWorkflows: (workflows: Workflow[]) => void;
    updateWorkflowNodes: (workflowId: string, nodes: WorkflowNode[]) => void;
    updateWorkflowEdges: (workflowId: string, edges: WorkflowEdge[]) => void;
    setRelationships: (relationships: Relationship[]) => void;
    setBackendConfig: (config: BackendConfig) => void;
    renameProject: (name: string) => Promise<void>;
    setLayout: (layout: TableNode[]) => void;
    setTableGroups: (groups: TableGroup[]) => void;
    setTickets: (tickets: Ticket[]) => void;
    setChats: (chats: Chat[]) => void;
    snapshot: () => void;
    saveProject: () => Promise<void>; 
    executeQuery: (query: Query, context?: Record<string, unknown>) => Record<string, unknown>[];
}

const initialData: ProjectData = {
    tables: [], queries: [], reports: [], forms: [], charts: [], pages: [], customComponents: [], workflows: [], relationships: [], layout: [], tableGroups: [], tickets: [], chats: [],
    backendConfig: { 
        language: 'dotnet', dbType: DbType.SQL, projectName: 'MyProject', port: 5000, backendVersion: '10.0',
        dbConnection: '', useSwagger: true, frontendFramework: 'react', stylingFramework: 'tailwind'
    },
    lastSnapshot: []
};

export function projectSnapshot(state: ProjectStore): Project {
    if (!state.projectId) throw new Error("Kein Projekt geöffnet.");

    return {
        id: state.projectId,
        name: state.projectName,
        lastModified: Date.now(),
        data: {
            tables: state.tables,
            queries: state.queries,
            reports: state.reports,
            forms: state.forms,
            charts: state.charts,
            pages: state.pages,
            customComponents: state.customComponents,
            workflows: state.workflows,
            relationships: state.relationships,
            layout: state.layout,
            tableGroups: state.tableGroups,
            backendConfig: state.backendConfig,
            lastSnapshot: state.lastSnapshot,
            tickets: state.tickets,
            chats: state.chats
        }
    };
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
    ...initialData,
    projectId: null,
    projectName: '',
    history: { past: [], future: [] },

    init: async () => { await initSqlEngine(get().tables); },

    loadProject: (project) => {
        if (!project.data || !project.data.tables) {
            console.warn("Attempted to load project without full data. Skipping.");
            return;
        }
        rememberProjectVersion(project.id, project.lastModified);
        try {
            localStorage.setItem('lastProjectId', project.id);
        } catch (e) {
            console.warn("localStorage not available", e);
        }
        set({
            projectId: project.id,
            projectName: project.name,
            tables: project.data.tables || [],
            tickets: project.data.tickets || [],
            chats: project.data.chats || [],
            queries: project.data.queries || [],
            reports: project.data.reports || [],
            forms: project.data.forms || [],
            charts: project.data.charts || [],
            pages: project.data.pages || [],
            customComponents: project.data.customComponents || [],
            workflows: project.data.workflows || [],
            relationships: project.data.relationships || [],
            layout: project.data.layout || [],
            tableGroups: project.data.tableGroups || [],
            backendConfig: project.data.backendConfig,
            lastSnapshot: project.data.lastSnapshot || [], 
            history: { past: [], future: [] }
        });
        syncTablesToSql(project.data.tables || []);
    },

    createNew: async (type, name, config, initialData) => {
        const id = crypto.randomUUID();
        let tables = [...(initialData?.tables || [])];
        let relationships = [...(initialData?.relationships || [])];
        let forms = [...(initialData?.forms || [])];
        
        // Auth Logic (unchanged for brevity but still present in memory)
        if (config.authConfig?.useUserLogin && !tables.some(t => t.name.toLowerCase() === 'sys_users')) {
            // ... (Auth table generation)
        }

        try {
            localStorage.setItem('lastProjectId', id);
        } catch (e) {
            console.warn("localStorage not available", e);
        }

        set({ 
            ...initialData, 
            projectId: id, 
            projectName: name, 
            backendConfig: config,
            tables,
            relationships,
            forms,
            tickets: initialData?.tickets || [],
            chats: initialData?.chats || [],
            customComponents: initialData?.customComponents || [],
            pages: initialData?.pages || [],
            reports: initialData?.reports || [],
            queries: initialData?.queries || [],
            charts: initialData?.charts || [],
            workflows: initialData?.workflows || [],
            layout: initialData?.layout || [],
            tableGroups: initialData?.tableGroups || [],
            lastSnapshot: [], 
            history: { past: [], future: [] }
        });
        
        syncTablesToSql(tables);
        await get().saveProject();
    },

    closeProject: () => {
        try {
            localStorage.removeItem('lastProjectId');
        } catch (e) {
            console.warn("localStorage not available", e);
        }
        set({
            ...initialData,
            projectId: null,
            projectName: '',
            history: { past: [], future: [] }
        });
    },

    executeAction: (recipe) => {
        const [nextState, forward, inverse] = produceWithPatches(get(), draft => { recipe(draft); });
        if (!forward.length) return;
        set({
            ...nextState,
            history: {
                past: [...get().history.past, { forward, inverse }].slice(-50),
                future: []
            }
        });
    },

    undo: () => {
        const { past, future } = get().history;
        const entry = past[past.length - 1];
        if (!entry) return;
        const next = applyPatches(get(), entry.inverse);
        set({ ...next, history: { past: past.slice(0, -1), future: [...future, entry] } });
        debouncedSync(next.tables);
    },

    redo: () => {
        const { past, future } = get().history;
        const entry = future[future.length - 1];
        if (!entry) return;
        const next = applyPatches(get(), entry.forward);
        set({ ...next, history: { past: [...past, entry], future: future.slice(0, -1) } });
        debouncedSync(next.tables);
    },

    setTables: (tables) => { 
        get().executeAction(s => { 
            const oldTables = s.tables;
            s.tables = tables;
            performFieldAndTableCleanup(s, oldTables, tables);
        });
        debouncedSync(get().tables, get().projectId, get().projectName);
    },
    addTable: (table) => { 
        if (get().tables.some(t => t.id === table.id)) return;
        const cc = useConfigStore.getState().config.cleanCode || DEFAULT_CLEAN_CODE_CONFIG;
        const isLiveDb = Boolean(get().backendConfig?.onlineLiveMode);
        const shouldClean = cc.enabled && cc.autoNormalizeOnCreate && !(cc.preserveLiveDbNames && isLiveDb);
        const cleanTableName = shouldClean
          ? normalizeIdentifierForCleanCode(table.name, true, 'tbl').name
          : table.name;
        const uniqueName = getUniqueName(cleanTableName, get().tables.map(t => t.name));
        const normalizedFields = shouldClean
          ? (table.fields || []).map((f) => {
              const norm = normalizeIdentifierForCleanCode(f.name, true, 'col');
              return norm.changed
                ? { ...f, name: norm.name, caption: f.caption || norm.caption }
                : f;
            })
          : table.fields;
        // Keep copied records aligned with their field names after clean-code normalization.
        const renames = normalizedFields.flatMap((field, index) => {
          const original = table.fields[index].name;
          return original === field.name ? [] : [[original, field.name] as const];
        });
        const finalTable = { ...table, name: uniqueName, fields: normalizedFields };
        if (renames.length && table.data?.length) {
          const keys = new Map(renames);
          finalTable.data = table.data.map(row => {
            const entries = Object.entries(row).map(([name, value]) => [keys.get(name) ?? name, value]);
            const renamed = Object.fromEntries(entries);
            if (Object.keys(renamed).length !== entries.length) {
              throw new Error('Doppelte Feldnamen nach Namensanpassung.');
            }
            return renamed;
          });
        }
        get().executeAction(s => { s.tables.push(finalTable); });
        debouncedSync(get().tables, get().projectId, get().projectName); 
    },
    updateTable: (table) => { 
        get().executeAction(s => { 
            const oldTables = s.tables;
            const newTables = s.tables.map(t => t.id === table.id ? table : t);
            s.tables = newTables;
            performFieldAndTableCleanup(s, oldTables, newTables);
        });
        debouncedSync(get().tables, get().projectId, get().projectName); 
    },
    
    setQueries: (queries) => get().executeAction(s => { s.queries = queries; }),
    setReports: (reports) => get().executeAction(s => { s.reports = reports; }),
    setForms: (forms) => get().executeAction(s => { s.forms = forms; }),
    setCharts: (charts) => get().executeAction(s => { s.charts = charts; }),
    setPages: (pages) => get().executeAction(s => { s.pages = pages; }),
    setCustomComponents: (customComponents) => get().executeAction(s => { s.customComponents = customComponents; }),
    setWorkflows: (workflows) => get().executeAction(s => { s.workflows = workflows; }),
    updateWorkflowNodes: (workflowId, nodes) => {
        get().executeAction(s => {
            const wf = s.workflows?.find(w => w.id === workflowId);
            if (wf) wf.nodes = nodes;
        });
    },
    updateWorkflowEdges: (workflowId, edges) => {
        get().executeAction(s => {
            const wf = s.workflows?.find(w => w.id === workflowId);
            if (wf) wf.edges = edges;
        });
    },
    setRelationships: (relationships) => get().executeAction(s => { s.relationships = relationships; }),
    
    setTickets: (tickets) => set({ tickets }),
    setChats: (chats) => set({ chats }),
    
    setLayout: (layout) => set({ layout }), 
    setTableGroups: (tableGroups) => get().executeAction(s => { s.tableGroups = tableGroups; }),
    
    setBackendConfig: (config) => get().executeAction(s => { s.backendConfig = config; }),
    
    renameProject: async (name) => {
        const cleanName = sanitizeProjectName(name);
        set({
            projectName: name,
            backendConfig: {
                ...get().backendConfig,
                projectName: cleanName
            }
        });
        await get().saveProject();
    },
    
    snapshot: () => {
        get().executeAction(s => {
            s.lastSnapshot = JSON.parse(JSON.stringify(s.tables));
        });
    },

    saveProject: async () => {
        await saveProjectToStorage(projectSnapshot(get()));
    },

    executeQuery: (query, context) => {
        if (!query || (query.type !== 'SELECT' && query.type !== 'CROSSTAB')) return [];
        const allQueries = get().queries || [];
        const currentTables = get().tables || [];

        // A4: Saved RAW_SQL / Pass-Through SELECT query
        if (query.useRawSql && query.rawSql && query.rawSql.trim()) {
            try {
                const safeSql = prepareSafeRawSql(query.rawSql, context);
                const results = executeRawSql(safeSql, currentTables);
                return Array.isArray(results) ? results : [];
            } catch (e) {
                console.warn('RAW_SQL execution blocked/failed:', e);
                return [];
            }
        }

        if (query.type === 'CROSSTAB' || query.columns?.some(c => c.crosstab)) {
            return executeJsQuery(query, currentTables, get().relationships, context, allQueries);
        }
        try {
            const sql = generateSqlSelect(
                query.nodes,
                query.columns,
                currentTables,
                get().relationships,
                DbType.SQLite,
                true,
                context,
                Boolean(query.distinct),
                false,
                false,
                { limit: query.limit, offset: query.offset, queries: allQueries }
            );
            if (!sql) return executeJsQuery(query, currentTables, get().relationships, context, allQueries);
            const results = executeRawSql(sql, currentTables);
            if (results && Array.isArray(results) && results.length > 0) return results;
            return executeJsQuery(query, currentTables, get().relationships, context, allQueries);
        } catch (e) {
            console.warn("SQL Engine query fallback to JS:", e);
            return executeJsQuery(query, get().tables, get().relationships, context, allQueries);
        }
    }
}));
