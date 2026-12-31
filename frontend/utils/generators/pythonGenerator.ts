import { exact, isBinary, isInteger } from '../../config/sqlTypes';
import { Table, Relationship, Query, BackendConfig, VirtualFile, DbType } from '../../types/index';
import { quoteIdentifier, toPascalCase, toCamelCase, toSnakeCase } from './common';
import { generateDatabaseScripts } from './databaseGenerator';
import { generatePythonMakeTableFiles } from './makeTableBackend/pythonMakeTableGenerator';
import { generatePythonActionQueryFiles } from './makeTableBackend/actionQueriesBackendGenerator';

export const generatePython = (tables: Table[], relationships: Relationship[], queries: Query[], config: BackendConfig): VirtualFile[] => {
  const files: VirtualFile[] = [];
  const root = `Backend/${config.projectName}`;

  // Helper for type resolution in python / pydantic
  const pythonTypes = (type: string): [string,string] => {
    const key = type.toUpperCase();
    if (key === 'BIGINT') return ['int','BigInteger'];
    if (isInteger(key) || key === 'YEAR') return ['int','Integer'];
    if (exact(key) || key === 'MONEY' || key === 'SMALLMONEY') return ['Decimal','Numeric'];
    if (isBinary(key)) return ['bytes','LargeBinary'];
    if (['FLOAT','DOUBLE','REAL'].includes(key)) return ['float','Float'];
    if (['BIT','BOOL','BOOLEAN'].includes(key)) return ['bool','Boolean'];
    if (key === 'DATE') return ['date','Date'];
    if (key === 'TIME') return ['time','Time'];
    if (['DATETIME','DATETIME2','DATETIMEOFFSET','SMALLDATETIME','TIMESTAMP'].includes(key)) return ['datetime','DateTime'];
    if (key === 'JSON' || key === 'JSON_NATIVE') return ['object','JSON'];
    if (key.endsWith('TEXT') || key === 'XML') return ['str','Text'];
    return ['str','String'];
  };
  const mapPythonType = (type: string) => pythonTypes(type)[0];

  const isNoSql = config.dbType === DbType.NoSQL;

  // 1. requirements.txt
  const reqPackages = [
    'fastapi>=0.100.0',
    'uvicorn>=0.22.0',
    'pydantic>=2.0.0',
    'pydantic-settings>=2.0.0'
  ];

  if (isNoSql) {
    reqPackages.push('motor>=3.2.0', 'pymongo>=4.4.0');
  } else {
    reqPackages.push('SQLAlchemy[asyncio]>=2.0.0');
    if (config.dbType === DbType.MySQL) {
      reqPackages.push('aiomysql>=0.2.0', 'cryptography>=41.0.0');
    } else if (config.dbType === DbType.SQL) {
      // PostgreSQL / SQL Server
      reqPackages.push('asyncpg>=0.28.0', 'psycopg2-binary>=2.9.0');
    } else {
      // SQLite
      reqPackages.push('aiosqlite>=0.19.0');
    }
  }

  files.push({
    name: 'requirements.txt',
    path: `${root}/requirements.txt`,
    content: reqPackages.join('\n'),
    language: 'text'
  });

  // --- ENV Generation for Python ---
  const getPythonDbUrl = (conn: string) => {
    if (config.dbType === DbType.SQLite) return `sqlite+aiosqlite:///./app.db`;
    if (!conn) {
      if (config.dbType === DbType.MySQL) return 'mysql+aiomysql://root:password@localhost/db_name';
      return 'postgresql+asyncpg://postgres:password@localhost/db_name';
    }
    let host = 'localhost', dbName = 'my_db', user = 'user', pass = 'pass';
    const parts = conn.split(';');
    parts.forEach(p => {
        const [k, v] = p.split('=');
        if(!k || !v) return;
        const key = k.trim().toLowerCase();
        const val = v.trim();
        if (key.includes('database')) dbName = val;
        if (key.includes('server') || key.includes('host')) host = val;
        if (key.includes('user')) user = val;
        if (key.includes('password') || key.includes('pwd')) pass = val;
    });
    if (config.dbType === DbType.MySQL) {
      return `mysql+aiomysql://${user}:${pass}@${host}/${dbName}`;
    }
    return `postgresql+asyncpg://${user}:${pass}@${host}/${dbName}`;
  };

  const baseDbUrl = getPythonDbUrl(config.dbConnection);
  let baseEnv = `DATABASE_URL=${baseDbUrl}\nDATABASE_NAME=${config.projectName.toLowerCase()}\nPORT=${config.port}`;
  files.push({
    name: '.env',
    path: `${root}/.env`,
    content: baseEnv + '\n',
    language: 'text'
  });

  if (config.environments) {
    config.environments.forEach(env => {
      const suffix = env.name === 'Production' ? 'production' : env.name === 'Staging' ? 'staging' : 'development';
      const envConn = env.dbConnection ? getPythonDbUrl(env.dbConnection) : baseDbUrl;
      let envContent = `DATABASE_URL=${envConn}\nDATABASE_NAME=${config.projectName.toLowerCase()}\nPORT=${config.port}`;
      if (env.vars) {
        Object.entries(env.vars).forEach(([k, v]) => {
          envContent += `\n${k}=${v}`;
        });
      }
      files.push({
        name: `.env.${suffix}`,
        path: `${root}/.env.${suffix}`,
        content: envContent + '\n',
        language: 'text'
      });
    });
  }

  // 2. config/database.py
  let dbContent = '';
  if (isNoSql) {
    const uri = config.dbConnection || 'mongodb://localhost:27017';
    dbContent = `import os
from motor.motor_asyncio import AsyncIOMotorClient

MONGODB_URL = os.getenv("DATABASE_URL", "${uri}")
DATABASE_NAME = os.getenv("DATABASE_NAME", "${config.projectName.toLowerCase()}")

client = AsyncIOMotorClient(MONGODB_URL)
db = client[DATABASE_NAME]

async def get_db():
    return db
`;
  } else {
    let defaultUrl = 'sqlite+aiosqlite:///./app.db';
    if (config.dbType === DbType.MySQL) {
      defaultUrl = 'mysql+aiomysql://root:password@localhost/db_name';
    } else if (config.dbType === DbType.SQL) {
      defaultUrl = 'postgresql+asyncpg://postgres:password@localhost/db_name';
    }

    dbContent = `import os
from sqlalchemy import event
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base

DATABASE_URL = os.getenv("DATABASE_URL", "${defaultUrl}")

engine = create_async_engine(DATABASE_URL, echo=True)
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
`;
  }

  files.push({
    name: 'database.py',
    path: `${root}/config/database.py`,
    content: dbContent,
    language: 'python'
  });

  // 3. Models (SQLAlchemy or raw dictionaries for Mongo)
  if (!isNoSql) {
    // Generate base model and specific models for SQL
    tables.forEach(table => {
      const className = toPascalCase(table.name);
      const tableName = toSnakeCase(table.name);

      const imports = new Set<string>();
      imports.add('Column');
      const outgoingRels = relationships.filter(r => r.toTableId === table.id);
      
      const fieldsStr = table.fields.map(f => {
        const sqlClass = pythonTypes(f.type)[1];
        imports.add(sqlClass);
        const typeStr = sqlClass === 'Numeric'
          ? `Numeric(${f.precision ?? (f.type === 'PERCENTAGE' ? 5 : 18)}, ${f.scale ?? (f.type.endsWith('MONEY') ? 4 : 2)})`
          : sqlClass === 'String' ? `String(${f.length ?? 255})`
          : f.type === 'DATETIMEOFFSET' ? 'DateTime(timezone=True)' : sqlClass;

        const fkRel = outgoingRels.find(r => r.toFieldId === f.id);
        let fkArg = '';
        if (fkRel) {
          const parentTable = tables.find(t => t.id === fkRel.fromTableId);
          const parentField = parentTable?.fields.find(pf => pf.id === fkRel.fromFieldId);
          if (parentTable && parentField) {
            imports.add('ForeignKey');
            const onDeleteClause = fkRel.onDelete === 'CASCADE' ? ', ondelete="CASCADE"' : ', ondelete="RESTRICT"';
            fkArg = `, ForeignKey("${toSnakeCase(parentTable.name)}.${toSnakeCase(parentField.name)}"${onDeleteClause})`;
          }
        }

        const params: string[] = [];
        if (f.isPrimaryKey) {
          params.push('primary_key=True');
        }
        if (f.isAutoIncrement) {
          params.push('autoincrement=True');
        }
        if (f.allowNull === false && !f.isPrimaryKey) {
          params.push('nullable=False');
        }
        if (f.defaultValue !== undefined && f.defaultValue !== '') {
          if (f.type.toLowerCase() === 'boolean') {
            params.push(`default=${f.defaultValue === 'true' || f.defaultValue === '1' ? 'True' : 'False'}`);
          } else if (['int', 'integer', 'decimal', 'float'].includes(f.type.toLowerCase())) {
            params.push(`default=${f.defaultValue}`);
          } else {
            params.push(`default="${f.defaultValue}"`);
          }
        }

        const paramStr = params.length > 0 ? `, ${params.join(', ')}` : '';
        return `    ${toSnakeCase(f.name)} = Column(${typeStr}${fkArg}${paramStr})`;
      }).join('\n');

      const modelContent = `from sqlalchemy import ${Array.from(imports).sort().join(', ')}
from config.database import Base

class ${className}(Base):
    __tablename__ = "${tableName}"

${fieldsStr}
`;

      files.push({
        name: `${toSnakeCase(table.name)}.py`,
        path: `${root}/models/${toSnakeCase(table.name)}.py`,
        content: modelContent,
        language: 'python'
      });
    });
  }

  // 4. Pydantic Schemas for Request/Response validation
  tables.forEach(table => {
    const className = toPascalCase(table.name);
    const snakeName = toSnakeCase(table.name);

    // Schema Base
    const baseFields = table.fields.map(f => {
      const typeStr = mapPythonType(f.type);
      const isNullable = f.allowNull !== false && !f.isPrimaryKey;
      return `    ${toSnakeCase(f.name)}: ${isNullable ? `Optional[${typeStr}]` : typeStr}${isNullable ? ' = None' : ''}`;
    }).join('\n');

    const schemaContent = `from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date, time
from decimal import Decimal

class ${className}Base(BaseModel):
${baseFields || '    pass'}

class ${className}Create(${className}Base):
    pass

class ${className}Update(${className}Base):
    pass

class ${className}(${className}Base):
    id: ${mapPythonType(table.fields.find(f => f.isPrimaryKey)?.type || 'int')}

    class Config:
        from_attributes = True
`;

    files.push({
      name: `${snakeName}.py`,
      path: `${root}/schemas/${snakeName}.py`,
      content: schemaContent,
      language: 'python'
    });
  });

  // 5. FastAPI Routers with full CRUD
  tables.forEach(table => {
    const className = toPascalCase(table.name);
    const snakeName = toSnakeCase(table.name);
    const pkField = table.fields.find(f => f.isPrimaryKey) || table.fields[0];
    const pkName = toSnakeCase(pkField.name);
    const pkType = mapPythonType(pkField.type);

    let routerContent = '';

    if (isNoSql) {
      routerContent = `from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from datetime import datetime, date, time
from decimal import Decimal
from config.database import get_db
from schemas.${snakeName} import ${className}, ${className}Create, ${className}Update
from bson import ObjectId

router = APIRouter(prefix="/api/${toSnakeCase(table.name)}", tags=["${className}"])

@router.post("/", response_model=${className}, status_code=status.HTTP_210_CREATED)
async def create_item(payload: ${className}Create, db = Depends(get_db)):
    item_dict = payload.model_dump()
    result = await db["${snakeName}"].insert_one(item_dict)
    item_dict["id"] = str(result.inserted_id)
    return item_dict

@router.get("/", response_model=List[${className}])
async def list_items(db = Depends(get_db)):
    cursor = db["${snakeName}"].find()
    items = []
    async for doc in cursor:
        doc["id"] = str(doc["_id"])
        items.append(doc)
    return items

@router.get("/{id}", response_model=${className})
async def get_item(id: str, db = Depends(get_db)):
    if not ObjectId.is_valid(id):
        raise HTTPException(status_code=400, detail="Invalid ID")
    doc = await db["${snakeName}"].find_one({"_id": ObjectId(id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Item not found")
    doc["id"] = str(doc["_id"])
    return doc

@router.put("/{id}", response_model=${className})
async def update_item(id: str, payload: ${className}Update, db = Depends(get_db)):
    if not ObjectId.is_valid(id):
        raise HTTPException(status_code=400, detail="Invalid ID")
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if len(update_data) >= 1:
        update_result = await db["${snakeName}"].update_one(
            {"_id": ObjectId(id)}, {"$set": update_data}
        )
    doc = await db["${snakeName}"].find_one({"_id": ObjectId(id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Item not found")
    doc["id"] = str(doc["_id"])
    return doc

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(id: str, db = Depends(get_db)):
    if not ObjectId.is_valid(id):
        raise HTTPException(status_code=400, detail="Invalid ID")
    delete_result = await db["${snakeName}"].delete_one({"_id": ObjectId(id)})
    if delete_result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Item not found")
    return None
`;
    } else {
      const outgoingRels = relationships
        .filter(r => r.toTableId === table.id)
        .map(r => {
          const parentTable = tables.find(t => t.id === r.fromTableId);
          const parentField = parentTable?.fields.find(pf => pf.id === r.fromFieldId);
          const childField = table.fields.find(cf => cf.id === r.toFieldId);
          if (!parentTable || !parentField || !childField) return null;
          return {
            parentClass: toPascalCase(parentTable.name),
            parentSnake: toSnakeCase(parentTable.name),
            parentCol: toSnakeCase(parentField.name),
            childCol: toSnakeCase(childField.name),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const incomingRels = relationships
        .filter(r => r.fromTableId === table.id)
        .map(r => {
          const childTable = tables.find(t => t.id === r.toTableId);
          const childField = childTable?.fields.find(cf => cf.id === r.toFieldId);
          const parentField = table.fields.find(pf => pf.id === r.fromFieldId);
          if (!childTable || !childField || !parentField) return null;
          return {
            childClass: toPascalCase(childTable.name),
            childSnake: toSnakeCase(childTable.name),
            childCol: toSnakeCase(childField.name),
            parentCol: toSnakeCase(parentField.name),
            cascadeDelete: r.onDelete === 'CASCADE',
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const relatedModelImports = new Set<string>();
      outgoingRels.forEach(r => {
        if (r.parentSnake !== snakeName) {
          relatedModelImports.add(`from models.${r.parentSnake} import ${r.parentClass} as Model${r.parentClass}`);
        }
      });
      incomingRels.forEach(r => {
        if (r.childSnake !== snakeName) {
          relatedModelImports.add(`from models.${r.childSnake} import ${r.childClass} as Model${r.childClass}`);
        }
      });
      const extraImportsStr = relatedModelImports.size > 0 ? `\n${Array.from(relatedModelImports).sort().join('\n')}` : '';

      const fkValidationFn = outgoingRels.length > 0
        ? `\nasync def _validate_foreign_keys(data: dict, db: AsyncSession):\n` +
          outgoingRels.map(r =>
            `    if "${r.childCol}" in data and data["${r.childCol}"] is not None:\n` +
            `        ref = await db.execute(select(Model${r.parentClass}).where(Model${r.parentClass}.${r.parentCol} == data["${r.childCol}"]))\n` +
            `        if ref.scalar_one_or_none() is None:\n` +
            `            raise HTTPException(status_code=400, detail="Referenced ${r.parentClass}.${r.parentCol} not found")`
          ).join('\n') + `\n`
        : '';

      const deleteChecksStr = incomingRels.length > 0
        ? incomingRels.map(r => r.cascadeDelete
            ? `    dep_${r.childSnake} = await db.execute(select(Model${r.childClass}).where(Model${r.childClass}.${r.childCol} == getattr(db_item, "${r.parentCol}")))\n` +
              `    for child_row in dep_${r.childSnake}.scalars().all():\n` +
              `        await db.delete(child_row)`
            : `    dep_${r.childSnake} = await db.execute(select(Model${r.childClass}).where(Model${r.childClass}.${r.childCol} == getattr(db_item, "${r.parentCol}")).limit(1))\n` +
              `    if dep_${r.childSnake}.scalar_one_or_none() is not None:\n` +
              `        raise HTTPException(status_code=409, detail="Cannot delete ${className} while referenced by ${r.childClass}")`
          ).join('\n') + '\n'
        : '';

      routerContent = `from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from config.database import get_db
from models.${snakeName} import ${className} as Model${className}${extraImportsStr}
from schemas.${snakeName} import ${className}, ${className}Create, ${className}Update

router = APIRouter(prefix="/api/${toSnakeCase(table.name)}", tags=["${className}"])
${fkValidationFn}
@router.post("/", response_model=${className}, status_code=status.HTTP_201_CREATED)
async def create_item(payload: ${className}Create, db: AsyncSession = Depends(get_db)):
    data = payload.model_dump()
${outgoingRels.length > 0 ? '    await _validate_foreign_keys(data, db)\n' : ''}    db_item = Model${className}(**data)
    db.add(db_item)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Integrity constraint violated") from exc
    return db_item

@router.get("/", response_model=List[${className}])
async def list_items(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Model${className}))
    return result.scalars().all()

@router.get("/{id}", response_model=${className})
async def get_item(id: ${pkType}, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Model${className}).where(Model${className}.${pkName} == id))
    db_item = result.scalar_one_or_none()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item not found")
    return db_item

@router.put("/{id}", response_model=${className})
async def update_item(id: ${pkType}, payload: ${className}Update, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Model${className}).where(Model${className}.${pkName} == id))
    db_item = result.scalar_one_or_none()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item not found")
    updates = payload.model_dump(exclude_unset=True)
${outgoingRels.length > 0 ? '    await _validate_foreign_keys(updates, db)\n' : ''}    for key, value in updates.items():
        setattr(db_item, key, value)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Integrity constraint violated") from exc
    return db_item

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(id: ${pkType}, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Model${className}).where(Model${className}.${pkName} == id))
    db_item = result.scalar_one_or_none()
    if not db_item:
        raise HTTPException(status_code=404, detail="Item not found")
${deleteChecksStr}    try:
        await db.delete(db_item)
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete record due to active references") from exc
    return None
`;
    }

    files.push({
      name: `${snakeName}.py`,
      path: `${root}/routers/${snakeName}.py`,
      content: routerContent,
      language: 'python'
    });
  });

  // 6. main.py
  let routerImports = tables.map(t => `from routers.${toSnakeCase(t.name)} import router as ${toCamelCase(t.name)}Router`).join('\n');
  let routerIncludes = tables.map(t => `app.include_router(${toCamelCase(t.name)}Router)`).join('\n');

  const selectQueries = queries.filter(q => q.type === 'SELECT');
  if (selectQueries.length > 0 && !isNoSql) {
      let queryRouterContent = `from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from config.database import get_db

router = APIRouter(prefix="/api/queries", tags=["Queries"])

`;
      selectQueries.forEach(q => {
          const camelName = toCamelCase(q.name);
          const view = quoteIdentifier(toPascalCase(q.name), config.dbType);
          queryRouterContent += `@router.get("/${camelName}")
async def get_${camelName}(request: Request, page: int = 1, page_size: int = 20, db: AsyncSession = Depends(get_db)):
    # Handle MS Access style form references passed as query parameters (e.g. ?form_FormName_FieldName=Value)
    form_filters = {k: v for k, v in request.query_params.items() if k.startswith("form_")}
    
    offset = (page - 1) * page_size
    query_sql = ${JSON.stringify('SELECT * FROM ' + view)}
    
    result = await db.execute(text(query_sql + " LIMIT :limit OFFSET :offset"), {"limit": page_size, "offset": offset})
    items = [dict(row._mapping) for row in result.fetchall()]
    
    count_result = await db.execute(text(${JSON.stringify('SELECT COUNT(*) FROM ' + view)}))
    total = count_result.scalar()
    
    return {
        "data": items,
        "total": total,
        "page": page,
        "pageSize": page_size
    }

`;
      });
      files.push({
          name: `queries.py`,
          path: `${root}/routers/queries.py`,
          content: queryRouterContent,
          language: 'python'
      });
      routerImports += `\nfrom routers.queries import router as queriesRouter`;
      routerIncludes += `\napp.include_router(queriesRouter)`;
  }

  // Phase D: Saved Make-Table Queries Router (REST contract, locks, backups, restore, audit)
  const makeTableGen = generatePythonMakeTableFiles(root, tables, relationships, queries, config);
  if (makeTableGen.files.length > 0) {
      files.push(...makeTableGen.files);
      routerImports += `\n${makeTableGen.routerImport}`;
      routerIncludes += `\n${makeTableGen.routerInclude}`;
  }
  const actionQueryGen = generatePythonActionQueryFiles(root, tables, queries);
  if (actionQueryGen.files.length > 0) {
      files.push(...actionQueryGen.files);
      routerImports += `\n${actionQueryGen.routerImport}`;
      routerIncludes += `\n${actionQueryGen.routerInclude}`;
  }

  let mainContent = `from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

${routerImports}

app = FastAPI(
    title="${config.projectName} API",
    description="Auto-generated FastAPI Backend",
    version="1.0.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health endpoint
@app.get("/api/health", tags=["System"])
async def health_check():
    return {"status": "ok", "service": "${config.projectName}"}
${config.authConfig?.useUserLogin ? `
import base64 as _mw_b64
import hashlib as _mw_hashlib
import hmac as _mw_hmac
import json as _mw_json
import os as _mw_os
import time as _mw_time
from fastapi.responses import JSONResponse as _MWJsonResponse

@app.middleware("http")
async def require_jwt_auth_middleware(request, call_next):
    path = request.url.path or ""
    if request.method == "OPTIONS" or not path.startswith("/api/") or path == "/api/health" or path.startswith("/api/auth/"):
        return await call_next(request)
    secret = (_mw_os.getenv("JWT_SECRET") or "").strip()
    auth = request.headers.get("authorization") or ""
    if len(secret) < 16 or not auth.startswith("Bearer "):
        return _MWJsonResponse({"detail": "Unauthorized"}, status_code=401)
    parts = auth[7:].strip().split(".")
    if len(parts) != 3:
        return _MWJsonResponse({"detail": "Unauthorized"}, status_code=401)
    try:
        hdr = _mw_json.loads(_mw_b64.urlsafe_b64decode(parts[0] + "=" * (-len(parts[0]) % 4)).decode("utf-8"))
        if hdr.get("alg") != "HS256":
            return _MWJsonResponse({"detail": "Unauthorized"}, status_code=401)
        expected = _mw_hmac.new(secret.encode("utf-8"), f"{parts[0]}.{parts[1]}".encode("ascii"), _mw_hashlib.sha256).digest()
        actual = _mw_b64.urlsafe_b64decode(parts[2] + "=" * (-len(parts[2]) % 4))
        if not _mw_hmac.compare_digest(expected, actual):
            return _MWJsonResponse({"detail": "Unauthorized"}, status_code=401)
        payload = _mw_json.loads(_mw_b64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)).decode("utf-8"))
        if payload.get("exp") is not None and float(payload["exp"]) < _mw_time.time():
            return _MWJsonResponse({"detail": "Token expired"}, status_code=401)
    except Exception:
        return _MWJsonResponse({"detail": "Unauthorized"}, status_code=401)
    return await call_next(request)

@app.post("/api/auth/login")
async def login():
    raise HTTPException(status_code=503, detail="No authentication provider configured")
` : ''}
${config.dbType === DbType.SQLite ? `
@app.on_event("shutdown")
async def shutdown_event():
    from config.database import engine
    await engine.dispose()

@app.on_event("startup")
async def startup_event():
    import os
    import sqlite3
    from sqlalchemy import inspect
    from config.database import engine, Base
    async with engine.begin() as conn:
        fresh = await conn.run_sync(lambda c: not inspect(c).get_table_names())
        await conn.run_sync(Base.metadata.create_all)
        seed_path = os.path.join(os.path.dirname(__file__), "seed.sql")
        if fresh and os.path.exists(seed_path):
            with open(seed_path, encoding="utf-8") as seed:
                statement = ""
                for line in seed:
                    statement += line
                    if sqlite3.complete_statement(statement):
                        await conn.exec_driver_sql(statement)
                        statement = ""
                if any(line.strip() and not line.lstrip().startswith("--") for line in statement.splitlines()):
                    raise ValueError("Incomplete SQL in seed.sql")
${makeTableGen.startupHook}
` : !isNoSql ? `
@app.on_event("startup")
async def startup_event():
    try:
        import os
        from sqlalchemy import text
        from config.database import engine, Base
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            
        seed_path = os.path.join(os.path.dirname(__file__), "seed.sql")
        if os.path.exists(seed_path):
            with open(seed_path, "r", encoding="utf-8") as f:
                raw_sql = f.read()
            if raw_sql.strip():
                statements = [s.strip() for s in raw_sql.split(";") if s.strip()]
                async with engine.begin() as conn:
                    for stmt in statements:
                        try:
                            await conn.execute(text(stmt))
                        except Exception:
                            pass
    except Exception as e:
        print(f"Database startup warning: {e}")
` : ''}
# Include routers
${routerIncludes}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=${config.port || 5000}, reload=True)
`;

  files.push({
    name: 'main.py',
    path: `${root}/main.py`,
    content: mainContent,
    language: 'python'
  });

  // Database schema & seed SQL
  const dbScripts = generateDatabaseScripts(tables, relationships, config, queries);
  const sqlFile = dbScripts.find(f => f.name === 'schema.sql');
  if (sqlFile) {
    files.push({
      name: 'seed.sql',
      path: `${root}/seed.sql`,
      content: sqlFile.content,
      language: 'sql'
    });
  }

  return files;
};
