import { describe, expect, it } from 'vitest';
import {
  convertAccessMetadataToDBSP,
  extractTableNameFromSql,
} from '../features/access-migration/services/accessDbspConverter';
import {
  ACCESS_SAVE_AS_TEXT_VBA_SNIPPET,
  parseAccessSaveAsTextForm,
} from '../features/access-migration/services/accessSaveAsTextParser';
import { accessReview } from '../features/access-migration/services/accessReview';
import type { AccessDatabaseMetadata } from '../features/access-migration/services/accessMetadataTypes';

const SAMPLE_SAVE_AS_TEXT_ORDER_FORM = `Version =20
VersionRequired =20
Begin Form
    Name ="frm_Orders"
    Caption ="Auftragserfassung"
    RecordSource ="SELECT * FROM [Orders] WHERE [Active] = True"
    Width =9600
    OnCurrent ="[Event Procedure]"
    Begin
        Begin Section
            Name ="Detail"
            Height =5400
            Begin
                Begin TextBox
                    Name ="txtOrderNo"
                    ControlSource ="order_no"
                    Left =2400
                    Top =300
                    Width =3000
                    Height =360
                    AfterUpdate ="[Event Procedure]"
                    Begin
                        Begin Label
                            Name ="lblOrderNo"
                            Caption ="Auftragsnummer"
                            Left =300
                            Top =300
                            Width =1950
                            Height =360
                        End
                    End
                End
                Begin ComboBox
                    Name ="cboCustomer"
                    ControlSource ="customer_id"
                    RowSourceType ="Table/Query"
                    RowSource ="SELECT [id], [company_name] FROM [Customers]"
                    BoundColumn =1
                    ColumnCount =2
                    Left =2400
                    Top =900
                    Width =4800
                    Height =360
                    Begin
                        Begin Label
                            Name ="lblCustomer"
                            Caption ="Kunde"
                            Left =300
                            Top =900
                            Width =1950
                            Height =360
                        End
                    End
                End
                Begin Subform
                    Name ="subOrderItems"
                    SourceObject ="Form.frm_OrderItems"
                    LinkMasterFields ="id"
                    LinkChildFields ="order_id"
                    Left =300
                    Top =1800
                    Width =8400
                    Height =2400
                End
                Begin CommandButton
                    Name ="btnPrint"
                    Caption ="Drucken"
                    OnClick ="[Event Procedure]"
                    Left =7200
                    Top =300
                    Width =1800
                    Height =450
                End
            End
        End
    End
End
CodeBehindForm
Attribute VB_GlobalNameSpace = False
Private Sub btnPrint_Click()
    DoCmd.OpenReport "rpt_Order"
End Sub
`;

const SAMPLE_SAVE_AS_TEXT_SUBFORM = `Version =20
Begin Form
    Name ="frm_OrderItems"
    Caption ="Positionen"
    RecordSource ="qry_OrderItems"
    Width =7200
    Begin
        Begin Section
            Name ="Detail"
            Begin
                Begin TextBox
                    Name ="txtProduct"
                    ControlSource ="product_name"
                    Left =300
                    Top =150
                    Width =3600
                    Height =360
                    Begin
                        Begin Label
                            Name ="lblProduct"
                            Caption ="Artikel"
                        End
                    End
                End
            End
        End
    End
End
`;

describe('Access form import & translation (AF1-AF6)', () => {
  it('parses Access SaveAsText .txt forms including attached labels, RowSource, Subform, and events', () => {
    const parsed = parseAccessSaveAsTextForm(SAMPLE_SAVE_AS_TEXT_ORDER_FORM, 'frm_Orders.txt');
    expect(parsed).not.toBeNull();
    expect(parsed!.name).toBe('frm_Orders');
    expect(parsed!.caption).toBe('Auftragserfassung');
    expect(parsed!.importSource).toBe('save_as_text');
    expect(parsed!.sourceTable).toBe('SELECT * FROM [Orders] WHERE [Active] = True');
    expect(parsed!.events).toEqual({ OnCurrent: '[Event Procedure]' });

    const controls = parsed!.controls || [];
    expect(controls.map((c) => c.name)).toEqual([
      'txtOrderNo',
      'cboCustomer',
      'subOrderItems',
      'btnPrint',
    ]);

    const txt = controls.find((c) => c.name === 'txtOrderNo')!;
    expect(txt.attachedLabel).toBe('Auftragsnummer');
    expect(txt.events).toEqual({ AfterUpdate: '[Event Procedure]' });

    const cbo = controls.find((c) => c.name === 'cboCustomer')!;
    expect(cbo.controlType).toBe(111);
    expect(cbo.attachedLabel).toBe('Kunde');
    expect(cbo.rowSource).toBe('SELECT [id], [company_name] FROM [Customers]');
    expect(cbo.boundColumn).toBe(1);

    const sub = controls.find((c) => c.name === 'subOrderItems')!;
    expect(sub.controlType).toBe(112);
    expect(sub.sourceObject).toBe('Form.frm_OrderItems');
    expect(sub.linkMasterFields).toBe('id');
    expect(sub.linkChildFields).toBe('order_id');

    expect(ACCESS_SAVE_AS_TEXT_VBA_SNIPPET).toContain('Application.SaveAsText acForm');
  });

  it('extracts table names cleanly from direct names and Access SQL RecordSources', () => {
    expect(extractTableNameFromSql('[Orders]')).toBe('Orders');
    expect(extractTableNameFromSql('SELECT * FROM [Orders] WHERE Active = True')).toBe('Orders');
    expect(extractTableNameFromSql('SELECT o.id FROM (([OrderItems])) AS o')).toBe('OrderItems');
  });

  it('translates SQL/Query RecordSource, ComboBox Lookups, SubForms, and unbound menu forms into native DBSP forms', () => {
    const orderForm = parseAccessSaveAsTextForm(SAMPLE_SAVE_AS_TEXT_ORDER_FORM)!;
    const subForm = parseAccessSaveAsTextForm(SAMPLE_SAVE_AS_TEXT_SUBFORM)!;

    const meta: AccessDatabaseMetadata = {
      fileName: 'shop.accdb',
      fileSize: 1024,
      formatVersion: 'ACE_16',
      formatName: 'Native OLEDB (ACE)',
      pageSize: 4096,
      engineUsed: 'windows_oledb (ACE)',
      accessComAvailable: false,
      tableCount: 3,
      relationshipCount: 0,
      queryCount: 1,
      formCount: 3,
      reportCount: 0,
      tables: [
        {
          name: 'Customers',
          isSystem: false,
          rowCount: 1,
          primaryKey: 'id',
          columns: [
            { name: 'id', accessType: 'Int32', mappedType: 'INTEGER', isPrimaryKey: true },
            { name: 'company_name', accessType: 'String', mappedType: 'VARCHAR' },
          ],
          rows: [{ id: 1, company_name: 'Muster GmbH' }],
        },
        {
          name: 'Orders',
          isSystem: false,
          rowCount: 1,
          primaryKey: 'id',
          columns: [
            { name: 'id', accessType: 'Int32', mappedType: 'INTEGER', isPrimaryKey: true },
            { name: 'order_no', accessType: 'String', mappedType: 'VARCHAR' },
            { name: 'customer_id', accessType: 'Int32', mappedType: 'INTEGER' },
          ],
          rows: [{ id: 10, order_no: 'A-100', customer_id: 1 }],
        },
        {
          name: 'OrderItems',
          isSystem: false,
          rowCount: 1,
          primaryKey: 'id',
          columns: [
            { name: 'id', accessType: 'Int32', mappedType: 'INTEGER', isPrimaryKey: true },
            { name: 'order_id', accessType: 'Int32', mappedType: 'INTEGER' },
            { name: 'product_name', accessType: 'String', mappedType: 'VARCHAR' },
          ],
          rows: [{ id: 100, order_id: 10, product_name: 'Schraube M6' }],
        },
      ],
      relationships: [],
      queries: [
        {
          id: 'qry_OrderItems',
          name: 'qry_OrderItems',
          sql: 'SELECT * FROM [OrderItems]',
        },
      ],
      forms: [
        orderForm,
        subForm,
        {
          id: 'frm_StartMenu',
          name: 'frm_StartMenu',
          caption: 'Hauptmenü',
          importSource: 'save_as_text',
          controls: [
            { name: 'btnOrders', controlType: 104, x: 20, y: 20, width: 160, height: 32, caption: 'Aufträge öffnen' },
          ],
        },
      ],
      reports: [],
    };

    const dbsp = convertAccessMetadataToDBSP(meta);
    expect(dbsp.forms).toHaveLength(3);

    const customersTbl = dbsp.tables.find((t) => t.name === 'Customers')!;
    const ordersTbl = dbsp.tables.find((t) => t.name === 'Orders')!;
    const orderItemsTbl = dbsp.tables.find((t) => t.name === 'OrderItems')!;

    // 1. Order form resolved from SQL RecordSource
    const convertedOrderForm = dbsp.forms.find((f) => f.name === 'frm_Orders')!;
    expect(convertedOrderForm.sourceId).toBe(ordersTbl.id);

    const children = convertedOrderForm.layout?.children || [];
    // No duplicate static html element prepended (AF4)
    expect(children.some((c) => (c.type as string) === 'html')).toBe(false);

    // Attached label & field binding
    const orderNoEl = children.find((c) => c.label === 'Auftragsnummer')!;
    expect(orderNoEl.type).toBe('field');
    expect(orderNoEl.fieldId).toBe(ordersTbl.fields.find((f) => f.name === 'order_no')!.id);

    // ComboBox lookup resolved to Customers table
    const customerEl = children.find((c) => c.label === 'Kunde')!;
    expect(customerEl.widgetType).toBe('select');
    expect(customerEl.lookup).toEqual({
      tableId: customersTbl.id,
      valueFieldId: customersTbl.fields.find((f) => f.name === 'id')!.id,
      labelFields: [customersTbl.fields.find((f) => f.name === 'company_name')!.id],
    });

    // SubForm linked to frm_OrderItems with master/child fields
    const subEl = children.find((c) => c.type === 'subform')!;
    expect(subEl.subform).toEqual({
      formId: 'frm_OrderItems',
      masterLinkFieldId: ordersTbl.fields.find((f) => f.name === 'id')!.id,
      childLinkFieldId: orderItemsTbl.fields.find((f) => f.name === 'order_id')!.id,
      canAdd: true,
      canEdit: true,
      canDelete: true,
    });

    // 2. Subform resolved from Access query RecordSource
    const convertedSubForm = dbsp.forms.find((f) => f.name === 'frm_OrderItems')!;
    expect(convertedSubForm.sourceId).toBe(orderItemsTbl.id);

    // 3. Unbound navigation form preserved
    const menuForm = dbsp.forms.find((f) => f.name === 'frm_StartMenu')!;
    expect(menuForm.layout?.children?.[0].type).toBe('button');
    expect(menuForm.layout?.children?.[0].label).toBe('Aufträge öffnen');

    // Review reports control & VBA event counts
    const rev = accessReview(meta, ['Customers', 'Orders', 'OrderItems']);
    const orderReview = rev.forms.find((f) => f.name === 'frm_Orders')!;
    expect(orderReview.controlsCount).toBe(4);
    expect(orderReview.vbaEventsCount).toBe(3); // OnCurrent + AfterUpdate + OnClick
    expect(orderReview.status).toBe('manuell prüfen');
  });
});
