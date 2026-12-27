import type { Project, Table, Relationship, Form, Report } from '../../types/index';

export interface ProjectSchemaValidationIssue {
  path: string;
  message: string;
}

export interface ProjectSchemaValidationResult {
  valid: boolean;
  issues: ProjectSchemaValidationIssue[];
}

export interface ProjectLayoutSnapshot {
  version: 1;
  projectId: string;
  layout: NonNullable<Project['data']['layout']>;
  tableGroups: NonNullable<Project['data']['tableGroups']>;
  forms: Form[];
  reports: Report[];
}

/**
 * Validates a DB Studio Pro (.dbsp) project structure before code generation or export.
 * Checks required top-level fields, unique table/field names, referential integrity of
 * relationship IDs, and backendConfig port bounds.
 */
export function validateProjectSchema(project: unknown): ProjectSchemaValidationResult {
  const issues: ProjectSchemaValidationIssue[] = [];
  if (!project || typeof project !== 'object') {
    return { valid: false, issues: [{ path: '$', message: 'Projekt muss ein JSON-Objekt sein.' }] };
  }

  const p = project as Partial<Project>;
  if (typeof p.id !== 'string' || !p.id.trim()) {
    issues.push({ path: '$.id', message: 'Projekt-ID fehlt oder ist leer.' });
  }
  if (typeof p.name !== 'string' || !p.name.trim()) {
    issues.push({ path: '$.name', message: 'Projektname fehlt oder ist leer.' });
  }
  if (!p.data || typeof p.data !== 'object') {
    issues.push({ path: '$.data', message: 'Projektdaten (data) fehlen.' });
    return { valid: false, issues };
  }
  if (!Array.isArray(p.data.tables)) {
    issues.push({ path: '$.data.tables', message: 'Tabellenliste (data.tables) muss ein Array sein.' });
    return { valid: false, issues };
  }

  const tableIds = new Set<string>();
  const tableNames = new Set<string>();
  const fieldLookup = new Map<string, Set<string>>();

  p.data.tables.forEach((tbl: Table, tIdx: number) => {
    const base = `$.data.tables[${tIdx}]`;
    if (!tbl || typeof tbl !== 'object') {
      issues.push({ path: base, message: 'Tabelleneintrag ist ungültig.' });
      return;
    }
    if (typeof tbl.id !== 'string' || !tbl.id.trim()) {
      issues.push({ path: `${base}.id`, message: 'Tabellen-ID fehlt.' });
    } else if (tableIds.has(tbl.id)) {
      issues.push({ path: `${base}.id`, message: `Doppelte Tabellen-ID: ${tbl.id}` });
    } else {
      tableIds.add(tbl.id);
    }

    if (typeof tbl.name !== 'string' || !tbl.name.trim()) {
      issues.push({ path: `${base}.name`, message: 'Tabellenname fehlt.' });
    } else {
      const lower = tbl.name.toLowerCase();
      if (tableNames.has(lower)) {
        issues.push({ path: `${base}.name`, message: `Doppelter Tabellenname: ${tbl.name}` });
      }
      tableNames.add(lower);
    }

    if (!Array.isArray(tbl.fields) || tbl.fields.length === 0) {
      issues.push({ path: `${base}.fields`, message: `Tabelle „${tbl.name || tIdx}“ benötigt mindestens ein Feld.` });
      return;
    }

    const fIds = new Set<string>();
    const fNames = new Set<string>();
    tbl.fields.forEach((f, fIdx) => {
      const fBase = `${base}.fields[${fIdx}]`;
      if (!f.id?.trim()) issues.push({ path: `${fBase}.id`, message: 'Feld-ID fehlt.' });
      else if (fIds.has(f.id)) issues.push({ path: `${fBase}.id`, message: `Doppelte Feld-ID: ${f.id}` });
      else fIds.add(f.id);

      if (!f.name?.trim()) issues.push({ path: `${fBase}.name`, message: 'Feldname fehlt.' });
      else {
        const fl = f.name.toLowerCase();
        if (fNames.has(fl)) issues.push({ path: `${fBase}.name`, message: `Doppelter Feldname „${f.name}“ in Tabelle „${tbl.name}“.` });
        fNames.add(fl);
      }
      if (!f.type?.trim()) issues.push({ path: `${fBase}.type`, message: `Feldtyp fehlt für „${f.name || fIdx}“.` });
    });
    if (tbl.id) fieldLookup.set(tbl.id, fIds);
  });

  if (Array.isArray(p.data.relationships)) {
    p.data.relationships.forEach((rel: Relationship, rIdx: number) => {
      const rBase = `$.data.relationships[${rIdx}]`;
      if (!rel.id?.trim()) issues.push({ path: `${rBase}.id`, message: 'Beziehungs-ID fehlt.' });
      const fromFields = fieldLookup.get(rel.fromTableId);
      const toFields = fieldLookup.get(rel.toTableId);
      if (!fromFields) {
        issues.push({ path: `${rBase}.fromTableId`, message: `Quelltabelle „${rel.fromTableId}“ existiert nicht.` });
      } else if (!fromFields.has(rel.fromFieldId)) {
        issues.push({ path: `${rBase}.fromFieldId`, message: `Quellfeld „${rel.fromFieldId}“ existiert nicht.` });
      }
      if (!toFields) {
        issues.push({ path: `${rBase}.toTableId`, message: `Zieltabelle „${rel.toTableId}“ existiert nicht.` });
      } else if (!toFields.has(rel.toFieldId)) {
        issues.push({ path: `${rBase}.toFieldId`, message: `Zielfeld „${rel.toFieldId}“ existiert nicht.` });
      }
    });
  }

  if (p.data.backendConfig) {
    const port = p.data.backendConfig.port;
    if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      issues.push({ path: '$.data.backendConfig.port', message: `Ungültiger Port: ${port}` });
    }
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Extracts pure visual/UI layout artifacts separately from the relational data model,
 * enabling layout updates without mutating table schemas or records.
 */
export function extractLayoutSnapshot(project: Project): ProjectLayoutSnapshot {
  return {
    version: 1,
    projectId: project.id,
    layout: structuredClone(project.data.layout ?? []),
    tableGroups: structuredClone(project.data.tableGroups ?? []),
    forms: structuredClone(project.data.forms ?? []),
    reports: structuredClone(project.data.reports ?? []),
  };
}

/**
 * Applies a previously exported layout snapshot onto an updated data model while
 * keeping tables, rows, relationships and queries completely untouched.
 */
export function applyLayoutSnapshot(project: Project, snapshot: ProjectLayoutSnapshot): Project {
  const tableIds = new Set(project.data.tables.map((t) => t.id));
  return {
    ...project,
    data: {
      ...project.data,
      layout: structuredClone(snapshot.layout),
      tableGroups: structuredClone(snapshot.tableGroups),
      forms: structuredClone(snapshot.forms).filter((f) => !f.sourceId || tableIds.has(f.sourceId)),
      reports: structuredClone(snapshot.reports).filter((r) => !r.sourceId || tableIds.has(r.sourceId)),
    },
  };
}
