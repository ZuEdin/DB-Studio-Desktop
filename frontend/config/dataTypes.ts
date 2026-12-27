import { catalogKeys, isBinary, isInteger, sqlType, typeLabel } from './sqlTypes';

export interface DataTypeDefinition {
  label: string;
  hasLength?: boolean;
  defaultLength?: number;
  hasPrecision?: boolean;
  defaultPrecision?: number;
  defaultScale?: number;
  mappings: {
    csharp: {
      type: string;
      // Attributes are added above the property, e.g., [MaxLength(50)]
      attributes?: (val: { length?: number, precision?: number, scale?: number, enumValues?: string[], field?: any, dbType?: any }) => string[];
    };
    sequelize: {
      // Function to generate the type string, e.g., "DataTypes.STRING(50)"
      type: (val: { length?: number, precision?: number, scale?: number, enumValues?: string[], field?: any, dbType?: any }) => string;
    };
    typescript: string;
    sql: {
        type: (val: { length?: number, precision?: number, scale?: number, enumValues?: string[], field?: any, dbType?: any }) => string;
    }
  };
}

type BaseType = Omit<DataTypeDefinition, 'mappings'> & { mappings: Omit<DataTypeDefinition['mappings'], 'sql'> };
const base: Record<string, BaseType> = {
  UUID: {
    label: "ID / UUID / GUID",
    mappings: {
      csharp: { type: "Guid" },
      sequelize: { type: () => "DataTypes.UUID" },
      typescript: "string",
    }
  },
  EMAIL: {
    label: "E-Mail (Domain)",
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[EmailAddress]`, `[MaxLength(255)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(255)" },
      typescript: "string",
    }
  },
  PHONE: {
    label: "Telefon (Domain)",
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[Phone]`, `[MaxLength(50)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(50)" },
      typescript: "string",
    }
  },
  URL: {
    label: "URL / Webadresse",
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[Url]`, `[MaxLength(2048)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(2048)" },
      typescript: "string",
    }
  },
  ENUM: {
    label: "Auswahl (Enum)",
    mappings: {
      csharp: { type: "string" },
      sequelize: { type: ({ enumValues }) => `DataTypes.ENUM(${enumValues?.map(v => `'${v.replace(/'/g, "''")}'`).join(', ') || "'unspecified'"})` },
      typescript: "string",
    }
  },
  INTEGER: {
    label: "Zahl (Integer)",
    mappings: {
      csharp: { type: "int" },
      sequelize: { type: () => "DataTypes.INTEGER" },
      typescript: "number",
    }
  },
  VARCHAR: {
    label: "Kurzer Text (Varchar)",
    hasLength: true,
    defaultLength: 255,
    mappings: {
      csharp: { 
        type: "string",
        attributes: ({ length }) => length ? [`[MaxLength(${length})]`] : []
      },
      sequelize: { 
        type: ({ length }) => `DataTypes.STRING(${length || 255})` 
      },
      typescript: "string",
    }
  },
  CHAR: {
    label: "Feste Länge (Char)",
    hasLength: true,
    defaultLength: 2,
    mappings: {
      csharp: { 
        type: "string",
        attributes: ({ length }) => length ? [`[MaxLength(${length})]`, `[Column(TypeName = "char(${length})")]`] : [`[Column(TypeName = "char(2)")]`]
      },
      sequelize: { 
        type: ({ length }) => `DataTypes.CHAR(${length || 2})` 
      },
      typescript: "string",
    }
  },
  TEXT: {
    label: "Langer Text (Text)",
    mappings: {
      csharp: { type: "string" },
      sequelize: { type: () => "DataTypes.TEXT" },
      typescript: "string",
    }
  },
  DECIMAL: {
    label: "Währung/Decimal",
    hasPrecision: true,
    defaultPrecision: 18,
    defaultScale: 2,
    mappings: {
      csharp: { 
        type: "decimal",
        attributes: ({ precision, scale }) => [`[Column(TypeName = "decimal(${precision || 18}, ${scale ?? 2})")]`]
      },
      sequelize: { 
        type: ({ precision, scale }) => `DataTypes.DECIMAL(${precision || 10}, ${scale ?? 2})`
      },
      typescript: "number",
    }
  },
  DOUBLE: {
    label: "Gleitkomma (Double)",
    mappings: {
      csharp: { type: "double" },
      sequelize: { type: () => "DataTypes.DOUBLE" },
      typescript: "number",
    }
  },
  BOOLEAN: {
    label: "Ja/Nein (Boolean)",
    mappings: {
      csharp: { type: "bool" },
      sequelize: { type: () => "DataTypes.BOOLEAN" },
      typescript: "boolean",
    }
  },
  DATE: {
    label: "Datum (DateOnly)",
    mappings: {
      csharp: { type: "DateTime" }, // .NET 6+ has DateOnly, but sticking to DateTime for wider compatibility in this demo
      sequelize: { type: () => "DataTypes.DATEONLY" },
      typescript: "Date",
    }
  },
  DATETIME: {
    label: "Datum & Zeit",
    mappings: {
      csharp: { type: "DateTime" },
      sequelize: { type: () => "DataTypes.DATE" },
      typescript: "Date",
    }
  },
  TINYINT: {
    label: "TinyInt",
    mappings: {
      csharp: { type: "byte" },
      sequelize: { type: () => "DataTypes.TINYINT" },
      typescript: "number",
    }
  },
  TIMESTAMP: {
    label: "Timestamp",
    mappings: {
      csharp: { type: "DateTime" },
      sequelize: { type: () => "DataTypes.DATE" },
      typescript: "Date",
    }
  },
  TIME: {
    label: "Uhrzeit (Time)",
    mappings: {
      csharp: { type: "TimeSpan" },
      sequelize: { type: () => "DataTypes.TIME" },
      typescript: "string",
    }
  },
  CURRENCY: {
    label: "Währung / Geld (€)",
    hasPrecision: true,
    defaultPrecision: 18,
    defaultScale: 2,
    mappings: {
      csharp: { 
        type: "decimal",
        attributes: ({ precision, scale }) => [`[Column(TypeName = "decimal(${precision || 18}, ${scale ?? 2})")]`, `[DataType(DataType.Currency)]`]
      },
      sequelize: { 
        type: ({ precision, scale }) => `DataTypes.DECIMAL(${precision || 18}, ${scale ?? 2})`
      },
      typescript: "number",
    }
  },
  PERCENTAGE: {
    label: "Prozentsatz (%)",
    hasPrecision: true,
    defaultPrecision: 5,
    defaultScale: 2,
    mappings: {
      csharp: { 
        type: "decimal",
        attributes: ({ precision, scale }) => [`[Column(TypeName = "decimal(${precision || 5}, ${scale ?? 2})")]`]
      },
      sequelize: { 
        type: ({ precision, scale }) => `DataTypes.DECIMAL(${precision || 5}, ${scale ?? 2})`
      },
      typescript: "number",
    }
  },
  UNIT_MEASURE: {
    label: "Mengeneinheit (m, m², Stk...)",
    hasLength: true,
    defaultLength: 15,
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[MaxLength(15)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(15)" },
      typescript: "string",
    }
  },
  ORDNUNGSZAHL: {
    label: "Ordnungszahl / GAEB-OZ",
    hasLength: true,
    defaultLength: 30,
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[MaxLength(30)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(30)" },
      typescript: "string",
    }
  },
  IBAN: {
    label: "IBAN (Bankkonto)",
    hasLength: true,
    defaultLength: 34,
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[MaxLength(34)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(34)" },
      typescript: "string",
    }
  },
  BIC: {
    label: "BIC / SWIFT",
    hasLength: true,
    defaultLength: 11,
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[MaxLength(11)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(11)" },
      typescript: "string",
    }
  },
  COLOR_HEX: {
    label: "Farbe (Hex-Code)",
    hasLength: true,
    defaultLength: 9,
    mappings: {
      csharp: { 
        type: "string",
        attributes: () => [`[MaxLength(9)]`]
      },
      sequelize: { type: () => "DataTypes.STRING(9)" },
      typescript: "string",
    }
  },
  JSON: {
    label: "JSON / Flexibles Objekt",
    mappings: {
      csharp: { type: "string" },
      sequelize: { type: () => "DataTypes.JSON" },
      typescript: "any",
    }
  }
};

// All consumers share the same SQL resolver, including fields loaded from older projects.
export const DATA_TYPES: Record<string, DataTypeDefinition> = Object.create(null);
for (const key of catalogKeys) {
  const size = ({ BINARY:1, VARBINARY:255, NCHAR:2, NVARCHAR:255, VECTOR:1536 } as Record<string,number>)[key];
  const numeric = isInteger(key) || ['FLOAT','REAL','MONEY','SMALLMONEY','NUMERIC'].includes(key);
  const decimal = ['NUMERIC','MONEY','SMALLMONEY'].includes(key);
  const binary = isBinary(key);
  const csharp: Record<string,string> = {
    BIGINT:'long', SMALLINT:'short', REAL:'float', FLOAT:'double', UNIQUEIDENTIFIER:'Guid',
    DATETIME2:'DateTime', SMALLDATETIME:'DateTime', DATETIMEOFFSET:'DateTimeOffset', BIT:'bool', YEAR:'int',
  };
  const existing = base[key];
  const sequelize: Record<string,string> = { INT:'INTEGER', REAL:'REAL', NVARCHAR:'STRING', NCHAR:'CHAR',
    UNIQUEIDENTIFIER:'UUID', DATETIME2:'DATE', SMALLDATETIME:'DATE', DATETIMEOFFSET:'DATE', JSON_NATIVE:'JSON', BIT:'BOOLEAN' };
  const mapping = existing?.mappings ?? {
    csharp: {type: csharp[key] ?? (binary ? 'byte[]' : decimal ? 'decimal' : numeric ? 'int' : 'string')},
    typescript: key === 'BIGINT' || decimal ? 'string' : numeric ? 'number' : key === 'BIT' ? 'boolean' : 'string',
    sequelize: {type: () => 'DataTypes.' + (sequelize[key] ?? (binary ? 'BLOB' : decimal ? 'DECIMAL' : numeric ? key : 'TEXT'))},
  };
  DATA_TYPES[key] = {
    ...(existing ?? { label: typeLabel(key) }),
    ...(size ? {hasLength:true, defaultLength:size} : {}),
    ...(key === 'NUMERIC' ? {hasPrecision:true, defaultPrecision:18, defaultScale:2} : {}),
    mappings: {
      ...mapping,
      sql: { type: ({dbType,field,...params}) => sqlType({ ...params, ...field, type:key }, dbType ?? 'SQL', !!field?.sqliteStrict) },
    },
  };
}
DATA_TYPES.ID = DATA_TYPES.INTEGER;
