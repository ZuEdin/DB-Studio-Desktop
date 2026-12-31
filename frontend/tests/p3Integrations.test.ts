import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The old server bridge is optional in the native desktop repository.
const routes = fileURLToPath(new URL('../../server/webhookRoutes.ts', import.meta.url));
const security = fileURLToPath(new URL('../../server/security.ts', import.meta.url));
const hasBridge = existsSync(routes) || existsSync(security);
const { validateJsonSchema } = hasBridge ? await import(/* @vite-ignore */ routes) : {};
const { decryptSecret, encryptSecret, timingSafeStringEqual } = hasBridge ? await import(/* @vite-ignore */ security) : {};
import { AccessMdbParser } from '../features/access-migration/services/accessMdbParser';
import type { AccessDatabaseMetadata } from '../features/access-migration/services/accessMetadataTypes';

describe('P3 Live Integrations', () => {
  describe.skipIf(!hasBridge)('Legacy server bridge: Webhook JSON-Schema & Security', () => {
    const schema = {
      type: 'object',
      required: ['baustelle_id', 'temperatur_celsius'],
      properties: {
        baustelle_id: { type: 'string' },
        temperatur_celsius: { type: 'number' },
      },
    };

    it('accepts valid payload matching schema', () => {
      const issues = validateJsonSchema(
        { baustelle_id: 'BS-BER-01', temperatur_celsius: 19.5 },
        schema
      );
      expect(issues).toEqual([]);
    });

    it('reports missing required fields and mismatched property types', () => {
      const issues = validateJsonSchema({ temperatur_celsius: 'warm' }, schema);
      expect(issues.length).toBe(2);
      expect(issues.map((i: any) => i.field)).toContain('baustelle_id');
      expect(issues.map((i: any) => i.field)).toContain('temperatur_celsius');
    });

    it('rejects array or primitive root payloads', () => {
      const issues = validateJsonSchema(['invalid'], schema);
      expect(issues[0].field).toBe('$root');
    });

    it('roundtrips encrypted secrets and timing-safe comparisons', () => {
      const cipher = encryptSecret('whsec_super_secret_123');
      expect(cipher.startsWith('enc:v1:')).toBe(true);
      expect(decryptSecret(cipher)).toBe('whsec_super_secret_123');
      expect(timingSafeStringEqual('abc123', 'abc123')).toBe(true);
      expect(timingSafeStringEqual('abc123', 'abc124')).toBe(false);
    });
  });

  describe('Cross-Platform Access Migration', () => {
    it('converts Access tables and 1:N relationships into DBSP entities', () => {
      const mockMeta: AccessDatabaseMetadata = {
        fileName: 'Baustellen.accdb',
        fileSize: 40960,
        formatVersion: 'ACE_16',
        formatName: 'Access 2016 ACE',
        pageSize: 4096,
        tableCount: 2,
        relationshipCount: 1,
        queryCount: 0,
        formCount: 0,
        reportCount: 0,
        tables: [
          {
            name: 'Kunden',
            isSystem: false,
            rowCount: 1,
            primaryKey: 'ID',
            columns: [
              { name: 'ID', accessType: 'AutoWert', mappedType: 'INTEGER', isPrimaryKey: true, isAutoNumber: true },
              { name: 'Firma', accessType: 'Text', mappedType: 'VARCHAR', size: 120 },
            ],
            rows: [{ ID: 1, Firma: 'Hochbau GmbH' }],
          },
          {
            name: 'Projekte',
            isSystem: false,
            rowCount: 1,
            columns: [
              { name: 'ProjektID', accessType: 'AutoWert', mappedType: 'INTEGER', isPrimaryKey: true },
              { name: 'KundeID', accessType: 'Long', mappedType: 'INTEGER' },
            ],
            rows: [{ ProjektID: 10, KundeID: 1 }],
          },
        ],
        relationships: [
          {
            name: 'FK_Projekte_Kunden',
            fromTable: 'Kunden',
            fromColumn: 'ID',
            toTable: 'Projekte',
            toColumn: 'KundeID',
          },
        ],
        queries: [],
        forms: [],
        reports: [],
      };

      const dbsp = AccessMdbParser.convertToDBSP(mockMeta);
      expect(dbsp.tables.length).toBe(2);
      expect(dbsp.relationships.length).toBe(1);
      expect(dbsp.queries.length).toBe(2);
      expect(dbsp.forms.length).toBe(2);
      expect(dbsp.reports.length).toBe(2);
      expect(dbsp.tables[0].data?.[0].Firma).toBe('Hochbau GmbH');
    });
  });
});
