import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  EDUCATION_PROJECT_TEMPLATES,
  findEducationTemplateById,
} from '../data/educationTemplates';

describe('Education Exercise Project Templates (U5)', () => {
  it('exposes all 3 .dbsp v2.0 classroom templates and matches docs/education-projects/*.dbsp', () => {
    expect(EDUCATION_PROJECT_TEMPLATES).toHaveLength(3);

    for (const tpl of EDUCATION_PROJECT_TEMPLATES) {
      expect(findEducationTemplateById(tpl.id)?.name).toBe(tpl.name);
      const dbspPath = path.resolve(__dirname, '../../docs/education-projects', tpl.dbspFileName);
      expect(fs.existsSync(dbspPath)).toBe(true);
      const parsed = JSON.parse(fs.readFileSync(dbspPath, 'utf-8'));
      expect(parsed.formatVersion).toBe('2.0');
      expect(parsed.id).toBe(tpl.id);
      expect(parsed.data.tables.map((t: any) => t.name)).toEqual(tpl.tables.map((t) => t.name));
      expect(parsed.data.relationships.length).toBe(tpl.relationships.length);
    }
  });
});
