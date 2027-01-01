import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatePythonFastApiProject } from '../utils/generators/pythonFastApiGenerator';
import type { Table } from '../types';

const sampleTables: Table[] = [
  {
    id: 't_item',
    name: 'Item',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, allowNull: false },
      { id: 'f_big', name: 'ext_id', type: 'BIGINT', allowNull: true },
      { id: 'f_amount', name: 'amount', type: 'DECIMAL', precision: 18, scale: 4, allowNull: false },
      { id: 'f_price', name: 'price', type: 'CURRENCY', allowNull: false },
      { id: 'f_small', name: 'fee', type: 'SMALLMONEY', allowNull: true },
      { id: 'f_ratio', name: 'ratio', type: 'FLOAT', allowNull: true },
      { id: 'f_weight', name: 'weight', type: 'DOUBLE', allowNull: true },
      { id: 'f_active', name: 'active', type: 'BOOLEAN', allowNull: false },
      { id: 'f_label', name: 'label', type: 'VARCHAR', allowNull: false },
    ],
    data: [],
  },
];

describe('AUD-002 (T2) – Python FastAPI Generator exact Decimal & SQLite fixed-point storage', () => {
  const files = generatePythonFastApiProject(sampleTables, [], {
    useAlembic: true,
    usePytest: true,
    useTestcontainers: false,
  });

  it('maps DECIMAL/CURRENCY/SMALLMONEY to Pydantic Decimal + SQLAlchemy ExactDecimal and separates FLOAT/DOUBLE', () => {
    const schema = files['app/schemas/item.py'];
    const model = files['app/models/item.py'];
    const codec = files['app/models/decimal_type.py'];

    expect(schema).toContain('from decimal import Decimal');
    expect(schema).toContain('amount: Decimal');
    expect(schema).toContain('price: Decimal');
    expect(schema).toContain('fee: Optional[Decimal] = None');
    expect(schema).toContain('ratio: Optional[float] = None');
    expect(schema).toContain('weight: Optional[float] = None');
    expect(schema).toContain('id: int');
    expect(schema).not.toContain('amount: int');
    expect(schema).not.toContain('price: int');
    expect(schema).toContain('@field_serializer("amount", when_used="json")');
    expect(schema).toContain('format_exact_decimal');

    expect(model).toContain('amount = Column(ExactDecimal(18, 4), nullable=False)');
    expect(model).toContain('price = Column(ExactDecimal(18, 4), nullable=False)');
    expect(model).toContain('fee = Column(ExactDecimal(10, 4), nullable=True)');
    expect(model).toContain('ratio = Column(Float, nullable=True)');
    expect(model).toContain('weight = Column(Float, nullable=True)');
    expect(model).toContain('ext_id = Column(BigInteger, nullable=True)');
    expect(model).not.toContain('amount = Column(Integer');

    expect(codec).toContain('if dialect.name == "sqlite":');
    expect(codec).toContain('return dialect.type_descriptor(BigInteger())');
    expect(codec).toContain('return dialect.type_descriptor(Numeric(self.precision, self.scale, asdecimal=True))');
  });

  it('executes live Python + SQLite roundtrip (insert, sum, JSON export, restore, overflow & scale rejection)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dbstudio-t2-'));
    try {
      mkdirSync(join(dir, 'app', 'models'), { recursive: true });
      writeFileSync(join(dir, 'app', '__init__.py'), '');
      writeFileSync(join(dir, 'app', 'models', '__init__.py'), '');
      writeFileSync(join(dir, 'app', 'models', 'decimal_type.py'), files['app/models/decimal_type.py']);

      const pyScript = `
import json, sqlite3, sys
from decimal import Decimal
from app.models.decimal_type import (
    parse_exact_decimal,
    encode_sqlite_fixed,
    decode_sqlite_fixed,
    format_exact_decimal,
)

# 1. Valid boundaries: 0.0001, negative values, max 18,4 value
values = ["0.0001", "-0.0001", "-12.34", "12.3400", "99999999999999.9999"]

db1 = sqlite3.connect(":memory:")
db1.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL)")
for idx, raw_str in enumerate(values, start=1):
    encoded = encode_sqlite_fixed(raw_str, precision=18, scale=4)
    db1.execute("INSERT INTO items (id, amount) VALUES (?, ?)", (idx, encoded))
db1.commit()

# Verify exact readback & SQLite integer SUM without IEEE-754 drift
rows = db1.execute("SELECT id, amount FROM items ORDER BY id").fetchall()
decoded = [decode_sqlite_fixed(r[1], scale=4) for r in rows]
assert decoded == [
    Decimal("0.0001"),
    Decimal("-0.0001"),
    Decimal("-12.3400"),
    Decimal("12.3400"),
    Decimal("99999999999999.9999"),
], f"Unexpected decoded values: {decoded}"

raw_sum = db1.execute("SELECT SUM(amount) FROM items").fetchone()[0]
sum_dec = decode_sqlite_fixed(raw_sum, scale=4)
assert sum_dec == Decimal("99999999999999.9999"), f"Unexpected SUM: {sum_dec}"

# Verify lossless JSON string export & restore into a fresh SQLite DB
exported_json = json.dumps([
    {"id": r[0], "amount": format_exact_decimal(decode_sqlite_fixed(r[1], scale=4), scale=4)}
    for r in rows
])
restored_payload = json.loads(exported_json)
assert [r["amount"] for r in restored_payload] == [
    "0.0001", "-0.0001", "-12.3400", "12.3400", "99999999999999.9999"
]

db2 = sqlite3.connect(":memory:")
db2.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL)")
for item in restored_payload:
    db2.execute(
        "INSERT INTO items (id, amount) VALUES (?, ?)",
        (item["id"], encode_sqlite_fixed(item["amount"], precision=18, scale=4)),
    )
db2.commit()
assert db2.execute("SELECT id, amount FROM items ORDER BY id").fetchall() == rows

# 2. Strict rejection without implicit rounding: overflow, >scale digits, binary float, NaN/Inf, bool
bad_inputs = [
    "0.00001",                 # too many fractional digits (scale 4)
    "-0.00001",                # negative too many fractional digits
    "100000000000000.0000",    # overflow for precision 18, scale 4
    "-100000000000000.0000",   # negative overflow
    12.34,                     # binary float rejected
    "NaN",
    "Infinity",
    True,
]
for bad in bad_inputs:
    try:
        parse_exact_decimal(bad, precision=18, scale=4)
        raise AssertionError(f"Expected ValueError for {bad!r}")
    except ValueError:
        pass

print("PYTHON_SQLITE_EXACT_DECIMAL_OK")
`;

      const output = execFileSync('python', ['-c', pyScript], {
        cwd: dir,
        encoding: 'utf8',
      });
      expect(output.trim()).toBe('PYTHON_SQLITE_EXACT_DECIMAL_OK');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
