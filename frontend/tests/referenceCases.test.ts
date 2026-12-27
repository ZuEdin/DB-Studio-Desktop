import { describe, it, expect } from 'vitest';
import initSqlJs from 'sql.js';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DbType, type BackendConfig, type Project, type Relationship, type Table } from '../types/index';
import { validateProjectSchema } from '../utils/generators/projectSchemaValidator';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateDatabaseScripts } from '../utils/generators/databaseGenerator';

function buildWarehouseOrderProject(): Project {
  const tables: Table[] = [
    {
      id: 't_articles',
      name: 'Articles',
      fields: [
        { id: 'f_art_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_art_sku', name: 'sku', type: 'VARCHAR' as any, length: 40, allowNull: false },
        { id: 'f_art_name', name: 'name', type: 'VARCHAR' as any, length: 120, allowNull: false },
        { id: 'f_art_price', name: 'unit_cents', type: 'INTEGER' as any, allowNull: false },
      ],
      data: [
        { id: 1, sku: 'SCH-001', name: 'Schraubenset M8', unit_cents: 1250 },
        { id: 2, sku: 'BOH-002', name: 'Steinbohrer 10mm', unit_cents: 890 },
      ],
    },
    {
      id: 't_stock',
      name: 'StockMovements',
      fields: [
        { id: 'f_st_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_st_art', name: 'article_id', type: 'INTEGER' as any, allowNull: false },
        { id: 'f_st_delta', name: 'qty_delta', type: 'INTEGER' as any, allowNull: false },
        { id: 'f_st_reason', name: 'reason', type: 'VARCHAR' as any, length: 80 },
      ],
      data: [
        { id: 1, article_id: 1, qty_delta: 100, reason: 'Wareneingang' },
        { id: 2, article_id: 1, qty_delta: -15, reason: 'Auftrag #1001' },
        { id: 3, article_id: 2, qty_delta: 50, reason: 'Wareneingang' },
        { id: 4, article_id: 2, qty_delta: -10, reason: 'Auftrag #1001' },
      ],
    },
    {
      id: 't_orders',
      name: 'Orders',
      fields: [
        { id: 'f_ord_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_ord_nr', name: 'order_no', type: 'VARCHAR' as any, length: 40, allowNull: false },
        { id: 'f_ord_cust', name: 'customer', type: 'VARCHAR' as any, length: 120, allowNull: false },
      ],
      data: [
        { id: 1001, order_no: 'AUF-2026-001', customer: 'Bau GmbH Österreich' },
      ],
    },
    {
      id: 't_items',
      name: 'OrderItems',
      fields: [
        { id: 'f_it_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_it_ord', name: 'order_id', type: 'INTEGER' as any, allowNull: false },
        { id: 'f_it_art', name: 'article_id', type: 'INTEGER' as any, allowNull: false },
        { id: 'f_it_qty', name: 'qty', type: 'INTEGER' as any, allowNull: false },
        { id: 'f_it_price', name: 'unit_cents', type: 'INTEGER' as any, allowNull: false },
      ],
      data: [
        { id: 1, order_id: 1001, article_id: 1, qty: 15, unit_cents: 1250 },
        { id: 2, order_id: 1001, article_id: 2, qty: 10, unit_cents: 890 },
      ],
    },
  ];

  const relationships: Relationship[] = [
    { id: 'rel_stock_art', fromTableId: 't_articles', fromFieldId: 'f_art_id', toTableId: 't_stock', toFieldId: 'f_st_art', type: '1:N' as any, referentialIntegrity: true },
    { id: 'rel_item_ord', fromTableId: 't_orders', fromFieldId: 'f_ord_id', toTableId: 't_items', toFieldId: 'f_it_ord', type: '1:N' as any, referentialIntegrity: true, onDelete: 'CASCADE' },
    { id: 'rel_item_art', fromTableId: 't_articles', fromFieldId: 'f_art_id', toTableId: 't_items', toFieldId: 'f_it_art', type: '1:N' as any, referentialIntegrity: true },
  ];

  const backendConfig: BackendConfig = {
    projectName: 'WarehouseOrders',
    dbType: DbType.SQLite,
    language: 'python',
    port: 5060,
    dbConnection: '',
    useSwagger: true,
    frontendFramework: 'react',
  };

  return {
    id: 'ref-warehouse-orders',
    name: 'WarehouseOrders',
    lastModified: 1700000000000,
    data: {
      tables,
      relationships,
      queries: [],
      forms: [],
      reports: [],
      layout: [],
      tableGroups: [],
      backendConfig,
    },
  };
}

describe('P2: Reference cases (Warehouse & Orders, 10k rows, multi-page PDF)', () => {
  it('validates Warehouse & Orders master-detail model and generates FK-safe Python & Laravel code', () => {
    const project = buildWarehouseOrderProject();
    expect(validateProjectSchema(project)).toEqual({ valid: true, issues: [] });

    const { tables, relationships, queries, backendConfig } = project.data;
    const pyFiles = generatePython(tables, relationships, queries, backendConfig!);
    const ordersRouter = pyFiles.find((f) => f.path.endsWith('/routers/orders.py'))!.content;
    const articlesRouter = pyFiles.find((f) => f.path.endsWith('/routers/articles.py'))!.content;
    const itemsRouter = pyFiles.find((f) => f.path.endsWith('/routers/order_items.py'))!.content;

    // Order -> OrderItems uses CASCADE; Article -> StockMovements/OrderItems blocks with 409
    expect(ordersRouter).toContain('await db.delete(child_row)');
    expect(articlesRouter).toContain('status_code=409');
    expect(itemsRouter).toContain('_validate_foreign_keys');

    const lvFiles = generateLaravel(tables, relationships, queries, { ...backendConfig!, language: 'php' });
    const migNames = lvFiles.filter((f) => f.path.includes('database/migrations/')).map((f) => f.name);
    // Parent tables must precede child tables in migrations
    expect(migNames.findIndex((n) => n.includes('articles'))).toBeLessThan(migNames.findIndex((n) => n.includes('stock_movements')));
    expect(migNames.findIndex((n) => n.includes('orders'))).toBeLessThan(migNames.findIndex((n) => n.includes('order_items')));
  });

  it('computes exact stock balances and order totals in SQLite including 10,000 order items', async () => {
    const project = buildWarehouseOrderProject();
    const { tables, relationships, backendConfig } = project.data;
    const ddl = generateDatabaseScripts(tables, relationships, backendConfig!).find((f) => f.name === 'schema.sql')!.content;

    const SQL = await initSqlJs();
    const db = new SQL.Database();
    try {
      db.run('PRAGMA foreign_keys = ON;');
      db.run(ddl);

      // Verify initial stock balances (85 and 40) and order total (15*1250 + 10*890 = 27650)
      const stock = db.exec('SELECT article_id, SUM(qty_delta) FROM StockMovements GROUP BY article_id ORDER BY article_id')[0].values;
      expect(stock).toEqual([[1, 85], [2, 40]]);
      const initialTotal = db.exec('SELECT SUM(qty * unit_cents) FROM OrderItems WHERE order_id = 1001')[0].values[0][0];
      expect(initialTotal).toBe(27650);

      // Bulk-insert 10,000 additional order items in a single transaction
      db.run('BEGIN');
      const stmt = db.prepare('INSERT INTO OrderItems (id, order_id, article_id, qty, unit_cents) VALUES (?, 1001, ?, ?, ?)');
      let addedTotal = 0;
      try {
        for (let i = 1; i <= 10000; i++) {
          const art = (i % 2) + 1;
          const qty = (i % 5) + 1;
          const price = art === 1 ? 1250 : 890;
          addedTotal += qty * price;
          stmt.run([100 + i, art, qty, price]);
        }
      } finally {
        stmt.free();
      }
      db.run('COMMIT');

      const [count, grandTotal] = db.exec('SELECT COUNT(*), SUM(qty * unit_cents) FROM OrderItems')[0].values[0];
      expect(count).toBe(10002);
      expect(grandTotal).toBe(27650 + addedTotal);
      expect(db.exec('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('generates a valid multi-page PDF report with 250 order lines and summary row', () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('Auftragsbericht AUF-2026-001 (Mehrseitig)', 14, 15);

    const body: string[][] = [];
    let totalCents = 0;
    for (let i = 1; i <= 250; i++) {
      const qty = (i % 4) + 1;
      const cents = 1250;
      const lineTotal = qty * cents;
      totalCents += lineTotal;
      body.push([String(i), `Position ÄÖÜß #${i}`, String(qty), '12,50 €', `${(lineTotal / 100).toFixed(2)} €`]);
    }
    body.push(['', 'GESAMTSUMME', '', '', `${(totalCents / 100).toFixed(2)} €`]);

    const fnAutoTable = (autoTable as any).default || autoTable;
    fnAutoTable(doc, {
      head: [['Pos', 'Artikel', 'Menge', 'Einzelpreis', 'Gesamt']],
      body,
      startY: 22,
      theme: 'grid',
      styles: { fontSize: 8 },
    });

    const pages = doc.getNumberOfPages();
    expect(pages).toBeGreaterThanOrEqual(4);
    const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
    expect(pdfBytes.byteLength).toBeGreaterThan(10_000);
    expect(String.fromCharCode(...pdfBytes.slice(0, 5))).toBe('%PDF-');
  });
});
