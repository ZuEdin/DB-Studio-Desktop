import { Table, Relationship, Field } from '../../types';

export interface PythonGeneratorOptions {
  useAlembic: boolean;
  usePytest: boolean;
  useTestcontainers: boolean;
}

const INTEGER_TYPES = new Set(['TINYINT', 'SMALLINT', 'MEDIUMINT', 'INT', 'INTEGER', 'BIGINT']);
const EXACT_DECIMAL_TYPES = new Set(['DECIMAL', 'NUMERIC', 'CURRENCY', 'MONEY', 'SMALLMONEY', 'PERCENTAGE']);
const FLOAT_TYPES = new Set(['FLOAT', 'DOUBLE', 'REAL']);
const BOOLEAN_TYPES = new Set(['BOOLEAN', 'BIT']);

function getDecimalSpec(field: Field): { precision: number; scale: number } {
  const defaultPrecision = field.type === 'SMALLMONEY' ? 10 : 18;
  const defaultScale = 4;
  const precision =
    typeof field.precision === 'number' && Number.isInteger(field.precision) && field.precision > 0
      ? field.precision
      : defaultPrecision;
  const scale =
    typeof field.scale === 'number' && Number.isInteger(field.scale) && field.scale >= 0 && field.scale <= precision
      ? field.scale
      : Math.min(defaultScale, precision);
  return { precision, scale };
}

export const generatePythonFastApiProject = (
  tables: Table[],
  _relationships: Relationship[],
  _options: PythonGeneratorOptions
): Record<string, string> => {
  const files: Record<string, string> = {};

  // requirements.txt
  files['requirements.txt'] = `fastapi==0.111.0
uvicorn[standard]==0.30.1
pydantic==2.7.4
sqlalchemy==2.0.31
asyncpg==0.29.0
aiosqlite==0.20.0
alembic==1.13.1
pytest==8.2.2
pytest-asyncio==0.23.7
httpx==0.27.0
`;

  // main.py
  files['app/main.py'] = `from fastapi import FastAPI

app = FastAPI(
    title="Python FastAPI Scaffold",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

@app.get("/health")
async def health_check():
    return {"status": "ok", "framework": "FastAPI"}
`;

  // database.py
  files['app/database.py'] = `from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/appdb")

engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
`;

  // Exact fixed-point decimal codec + SQLAlchemy TypeDecorator:
  // - PostgreSQL/MySQL/MSSQL: native Numeric(precision, scale, asdecimal=True)
  // - SQLite: scaled 64-bit signed INTEGER with strict precision/scale/overflow checks (no implicit rounding!)
  files['app/models/decimal_type.py'] = `from decimal import Decimal, InvalidOperation
from typing import Optional, Union

INT64_MIN = -(1 << 63)
INT64_MAX = (1 << 63) - 1


def parse_exact_decimal(value: Union[Decimal, str, int], precision: int = 18, scale: int = 4) -> Decimal:
    """Parse and validate a fixed-scale decimal without any implicit rounding."""
    if isinstance(value, bool):
        raise ValueError("Boolean is not a valid decimal value")
    if isinstance(value, float):
        raise ValueError("Binary float rejected for exact decimal; pass a decimal string or Decimal")
    try:
        dec = value if isinstance(value, Decimal) else Decimal(str(value).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid decimal value: {value!r}") from exc
    if not dec.is_finite():
        raise ValueError("Non-finite decimal values (NaN/Infinity) are not allowed")

    dec = dec.normalize()
    exponent = dec.as_tuple().exponent
    if isinstance(exponent, int) and -exponent > scale:
        raise ValueError(f"Too many fractional digits: max scale is {scale}, got {-exponent}")

    factor = Decimal(10) ** scale
    scaled = dec * factor
    if scaled != scaled.to_integral_value():
        raise ValueError(f"Value {value!r} exceeds allowed scale {scale}")

    scaled_int = int(scaled)
    max_abs = (10 ** precision) - 1
    if abs(scaled_int) > max_abs:
        raise ValueError(f"Decimal overflow: exceeds precision {precision}, scale {scale}")
    if scaled_int < INT64_MIN or scaled_int > INT64_MAX:
        raise ValueError("Decimal overflow: exceeds signed 64-bit integer range")

    quant = Decimal(10) ** (-scale)
    return (Decimal(scaled_int) / factor).quantize(quant)


def encode_sqlite_fixed(value: Optional[Union[Decimal, str, int]], precision: int = 18, scale: int = 4) -> Optional[int]:
    if value is None:
        return None
    dec = parse_exact_decimal(value, precision=precision, scale=scale)
    return int(dec * (Decimal(10) ** scale))


def decode_sqlite_fixed(raw: Optional[int], scale: int = 4) -> Optional[Decimal]:
    if raw is None:
        return None
    if not isinstance(raw, int) or isinstance(raw, bool):
        raise ValueError(f"Expected scaled integer from SQLite, got {type(raw).__name__}")
    quant = Decimal(10) ** (-scale)
    return (Decimal(raw) / (Decimal(10) ** scale)).quantize(quant)


def format_exact_decimal(value: Optional[Decimal], scale: int = 4) -> Optional[str]:
    if value is None:
        return None
    quant = Decimal(10) ** (-scale)
    return format(value.quantize(quant), "f")


try:
    from sqlalchemy import BigInteger, Numeric
    from sqlalchemy.types import TypeDecorator

    class ExactDecimal(TypeDecorator):
        """Dialect-aware exact decimal column: Numeric(p, s) on SQL servers, scaled 64-bit INTEGER on SQLite."""
        impl = Numeric
        cache_ok = True

        def __init__(self, precision: int = 18, scale: int = 4):
            super().__init__(precision=precision, scale=scale, asdecimal=True)
            self.precision = precision
            self.scale = scale

        def load_dialect_impl(self, dialect):
            if dialect.name == "sqlite":
                return dialect.type_descriptor(BigInteger())
            return dialect.type_descriptor(Numeric(self.precision, self.scale, asdecimal=True))

        def process_bind_param(self, value, dialect):
            if value is None:
                return None
            if dialect.name == "sqlite":
                return encode_sqlite_fixed(value, precision=self.precision, scale=self.scale)
            return parse_exact_decimal(value, precision=self.precision, scale=self.scale)

        def process_result_value(self, value, dialect):
            if value is None:
                return None
            if dialect.name == "sqlite":
                return decode_sqlite_fixed(int(value), scale=self.scale)
            return parse_exact_decimal(value, precision=self.precision, scale=self.scale)
except ImportError:
    ExactDecimal = None  # Allows standalone codec usage without SQLAlchemy installed
`;

  // Models & Schemas for each Table
  tables.forEach((t) => {
    const decimalFields: { name: string; precision: number; scale: number; nullable: boolean }[] = [];

    const fields = (t.fields || [])
      .map((c) => {
        const nullable = Boolean(c.isNullable || c.allowNull);
        let pyType = 'str';
        if (INTEGER_TYPES.has(c.type)) {
          pyType = 'int';
        } else if (EXACT_DECIMAL_TYPES.has(c.type)) {
          pyType = 'Decimal';
          const { precision, scale } = getDecimalSpec(c);
          decimalFields.push({ name: c.name, precision, scale, nullable });
        } else if (FLOAT_TYPES.has(c.type)) {
          pyType = 'float';
        } else if (BOOLEAN_TYPES.has(c.type)) {
          pyType = 'bool';
        }
        return `    ${c.name}: ${nullable ? `Optional[${pyType}] = None` : pyType}`;
      })
      .join('\n');

    const decimalValidators = decimalFields
      .map(
        (df) => `
    @field_validator("${df.name}", mode="before")
    @classmethod
    def _validate_${df.name}(cls, v):
        if v is None:
            return None
        return parse_exact_decimal(v, precision=${df.precision}, scale=${df.scale})

    @field_serializer("${df.name}", when_used="json")
    def _serialize_${df.name}(self, v: Optional[Decimal]):
        return format_exact_decimal(v, scale=${df.scale})`
      )
      .join('\n');

    const hasDecimals = decimalFields.length > 0;
    const schemaImports = hasDecimals
      ? `from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_serializer, field_validator
from app.models.decimal_type import format_exact_decimal, parse_exact_decimal`
      : `from typing import Optional
from pydantic import BaseModel, ConfigDict`;

    files[`app/schemas/${t.name.toLowerCase()}.py`] = `${schemaImports}

class ${t.name}Base(BaseModel):
${fields}${decimalValidators}

class ${t.name}Create(${t.name}Base):
    pass

class ${t.name}Response(${t.name}Base):
    model_config = ConfigDict(from_attributes=True)
    id: int
`;

    // SQLAlchemy Model
    const sqlCols = (t.fields || [])
      .map((c) => {
        const nullable = Boolean(c.isNullable || c.allowNull);
        let colType = 'String';
        if (c.type === 'BIGINT') {
          colType = 'BigInteger';
        } else if (INTEGER_TYPES.has(c.type)) {
          colType = 'Integer';
        } else if (EXACT_DECIMAL_TYPES.has(c.type)) {
          const { precision, scale } = getDecimalSpec(c);
          colType = `ExactDecimal(${precision}, ${scale})`;
        } else if (FLOAT_TYPES.has(c.type)) {
          colType = 'Float';
        } else if (BOOLEAN_TYPES.has(c.type)) {
          colType = 'Boolean';
        }
        return `    ${c.name} = Column(${colType}${c.isPrimaryKey ? ', primary_key=True' : ''}${nullable ? ', nullable=True' : ', nullable=False'})`;
      })
      .join('\n');

    files[`app/models/${t.name.toLowerCase()}.py`] = `from sqlalchemy import BigInteger, Boolean, Column, Float, Integer, String
from app.database import Base
from app.models.decimal_type import ExactDecimal

class ${t.name}Model(Base):
    __tablename__ = "${t.name.toLowerCase()}s"

${sqlCols}
`;
  });

  // Tests
  files['tests/test_api.py'] = `from decimal import Decimal
import pytest
from httpx import AsyncClient
from app.main import app
from app.models.decimal_type import decode_sqlite_fixed, encode_sqlite_fixed, parse_exact_decimal


@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        response = await ac.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_exact_decimal_boundaries_no_implicit_rounding():
    assert parse_exact_decimal("0.0001") == Decimal("0.0001")
    assert parse_exact_decimal("-12.34") == Decimal("-12.3400")
    assert parse_exact_decimal("99999999999999.9999") == Decimal("99999999999999.9999")
    raw = encode_sqlite_fixed("99999999999999.9999", precision=18, scale=4)
    assert raw == 999999999999999999
    assert decode_sqlite_fixed(raw, scale=4) == Decimal("99999999999999.9999")
    with pytest.raises(ValueError):
        parse_exact_decimal("0.00001")
    with pytest.raises(ValueError):
        parse_exact_decimal("100000000000000.0000")
    with pytest.raises(ValueError):
        parse_exact_decimal(12.34)
`;

  return files;
};
