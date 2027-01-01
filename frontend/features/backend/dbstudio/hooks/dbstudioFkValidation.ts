import { Table, Relationship } from '../../../../types/index';
import { FkError } from '../types';

export function validateForeignKeysForSelection(
  tables: Table[],
  relationships: Relationship[],
  tablesToValidate: Record<string, boolean>
): FkError[] {
  const errors: FkError[] = [];

  relationships.forEach((rel) => {
    const fromTab = tables.find((t) => t.id === rel.fromTableId);
    const toTab = tables.find((t) => t.id === rel.toTableId);

    if (fromTab && tablesToValidate[fromTab.id]) {
      const fromFld = fromTab.fields.find((f) => f.id === rel.fromFieldId);

      if (!toTab) {
        errors.push({
          id: rel.id,
          type: 'missing_table',
          message: `Tabelle '${fromTab.name}' verweist auf eine gelöschte oder nicht existierende Tabelle.`,
          fromTable: fromTab.name,
          fromField: fromFld?.name || '?',
          toTable: '?',
          toField: '?',
          fixable: false,
        });
        return;
      }

      if (!tablesToValidate[toTab.id]) {
        errors.push({
          id: rel.id,
          type: 'missing_table',
          message: `Referenz-Tabelle '${toTab.name}' ist nicht für den Upload ausgewählt, was die referenzielle Integrität verletzt.`,
          fromTable: fromTab.name,
          fromField: fromFld?.name || '?',
          toTable: toTab.name,
          toField: '?',
          fixable: true,
          toTableId: toTab.id,
        });
      } else {
        const toFld = toTab.fields.find((f) => f.id === rel.toFieldId);
        if (!toFld) {
          errors.push({
            id: rel.id,
            type: 'missing_field',
            message: `Referenziertes Feld existiert nicht in Tabelle '${toTab.name}'.`,
            fromTable: fromTab.name,
            fromField: fromFld?.name || '?',
            toTable: toTab.name,
            toField: '?',
            fixable: false,
          });
        } else if (fromFld && fromFld.type !== toFld.type) {
          errors.push({
            id: rel.id,
            type: 'type_mismatch',
            message: `Datentyp-Konflikt: '${fromTab.name}.${fromFld.name}' (${fromFld.type}) referenziert '${toTab.name}.${toFld.name}' (${toFld.type}). Spaltentypen müssen übereinstimmen.`,
            fromTable: fromTab.name,
            fromField: fromFld.name,
            toTable: toTab.name,
            toField: toFld.name,
            fixable: false,
          });
        }
      }
    }
  });

  return errors;
}
