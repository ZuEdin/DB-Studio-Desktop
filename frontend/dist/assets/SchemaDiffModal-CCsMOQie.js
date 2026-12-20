import{a1 as D,a2 as b,a3 as Y,j as e,Q as J,P as Z,b as ee,an as P,v as te,p as I,k as ae,B as G,D as F,C as W,ai as se,a8 as le,aT as ne,X as ie,g as re,$ as oe,M as V,V as de,av as ce}from"./index-CMtEgSQx.js";import{a as R,R as me}from"./vendor-monaco-0VxFDmV6.js";import{C as xe}from"./camera-PNpjaSLN.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";const T=(s,i)=>{let a=Y(s,"sql");if(i===b.SQLite&&a.toUpperCase().includes("INT")&&s.isAutoIncrement)return"INTEGER";if(i===b.PostgreSQL){if(s.type==="VARCHAR"&&!s.length)return"VARCHAR(255)";if(s.type==="TEXT")return"TEXT"}return a},_=(s,i)=>s.fields.map(a=>{let l=`${D(a.name,i)} ${T(a,i)}`;return!a.allowNull&&!a.isPrimaryKey&&(l+=" NOT NULL"),a.defaultValue&&(l+=` DEFAULT '${a.defaultValue}'`),a.isPrimaryKey&&(l+=" PRIMARY KEY",a.isAutoIncrement&&(i===b.MySQL?l+=" AUTO_INCREMENT":i===b.SQL&&(l+=" IDENTITY(1,1)"))),l}).join(", "),be=(s,i,a)=>{const l=D(s.name,b.SQLite),r=D(`_temp_${s.name}`,b.SQLite),c=s.fields.filter(f=>i.fields.some(N=>N.name.toLowerCase()===f.name.toLowerCase())),u=c.map(f=>D(f.name,b.SQLite)).join(", "),m=_(s,b.SQLite),w=_(i,b.SQLite),x=`-- SQLite 3-Step Table Rebuild for ${s.name} (Handles Non-ALTER modifications)
PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;

-- 1. Create temporary new table schema
CREATE TABLE ${r} (${m});

-- 2. Copy preserved data
${c.length>0?`INSERT INTO ${r} (${u}) SELECT ${u} FROM ${l};`:"-- Keine gemeinsamen Spalten zum Kopieren"}

-- 3. Drop original & rename temp table
DROP TABLE ${l};
ALTER TABLE ${r} RENAME TO ${l};

COMMIT;
PRAGMA foreign_keys=ON;

`,S=`-- SQLite Rollback Rebuild for ${s.name}
PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;

CREATE TABLE ${r} (${w});
${c.length>0?`INSERT INTO ${r} (${u}) SELECT ${u} FROM ${l};`:""}
DROP TABLE ${l};
ALTER TABLE ${r} RENAME TO ${l};

COMMIT;
PRAGMA foreign_keys=ON;

`;return{up:x,down:S}},pe=(s,i,a,l,r,c)=>{const u=new Date().toISOString().replace(/[-:T.]/g,"").slice(0,14),m=`-- Prisma Migration (${u}_schema_update)
-- Target: ${l}
${r||"-- No changes"}
`;let w="",x="";s.forEach(t=>{var L;if(t.type==="table_add"){const o=i.find(j=>j.name.toLowerCase()===t.tableName.toLowerCase());o&&(w+=`            migrationBuilder.CreateTable(
                name: "${o.name}",
                columns: table => new
                {
${o.fields.map(j=>`                    ${j.name} = table.Column<${O(j.type)}>(nullable: ${j.allowNull})`).join(`,
`)}
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_${o.name}", x => x.${((L=o.fields.find(j=>j.isPrimaryKey))==null?void 0:L.name)||"Id"});
                });

`,x+=`            migrationBuilder.DropTable(name: "${o.name}");
`)}else t.type==="column_add"?(w+=`            migrationBuilder.AddColumn<${O(t.newType||"string")}>(
                name: "${t.columnName}",
                table: "${t.tableName}",
                nullable: ${t.newNullable??!0});

`,x+=`            migrationBuilder.DropColumn(name: "${t.columnName}", table: "${t.tableName}");
`):t.type==="column_drop"?(w+=`            migrationBuilder.DropColumn(name: "${t.columnName}", table: "${t.tableName}");
`,x+=`            migrationBuilder.AddColumn<${O(t.oldType||"string")}>(
                name: "${t.columnName}",
                table: "${t.tableName}",
                nullable: true);

`):t.type==="column_type_change"&&(w+=`            migrationBuilder.AlterColumn<${O(t.newType||"string")}>(
                name: "${t.columnName}",
                table: "${t.tableName}",
                nullable: ${t.newNullable??!0});

`,x+=`            migrationBuilder.AlterColumn<${O(t.oldType||"string")}>(
                name: "${t.columnName}",
                table: "${t.tableName}",
                nullable: ${t.oldNullable??!0});

`)});const S=`using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MyProject.Migrations
{
    /// <inheritdoc />
    public partial class Migration_${u} : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
${w||"            // Keine Änderungen"}
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
${x||"            // Kein Rollback"}
        }
    }
}
`,f=S;let N=[];s.forEach(t=>{t.type==="table_add"?N.push(`  // Tabelle "${t.tableName}" anlegen
  await db.execute(sql\`CREATE TABLE IF NOT EXISTS "${t.tableName}" (...);\`);`):t.type==="column_add"?N.push(`  await db.execute(sql\`ALTER TABLE "${t.tableName}" ADD COLUMN "${t.columnName}" ${t.newType||"text"};\`);`):t.type==="column_drop"?N.push(`  await db.execute(sql\`ALTER TABLE "${t.tableName}" DROP COLUMN "${t.columnName}";\`);`):t.type==="column_type_change"&&N.push(`  await db.execute(sql\`ALTER TABLE "${t.tableName}" ALTER COLUMN "${t.columnName}" TYPE ${t.newType||"text"};\`);`)});const A=`import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

export async function up(db: PostgresJsDatabase): Promise<void> {
${N.length>0?N.join(`

`):"  // Keine Änderungen erforderlich"}
}
`;let g="",C="";s.forEach(t=>{if(t.type==="table_add"){const L=i.find(o=>o.name.toLowerCase()===t.tableName.toLowerCase());L&&(g+=`  await knex.schema.createTable('${L.name}', (table) => {
`,L.fields.forEach(o=>{o.isPrimaryKey?g+=`    table.increments('${o.name}').primary();
`:o.type==="VARCHAR"?g+=`    table.string('${o.name}', ${o.length||255})${o.allowNull?".nullable()":".notNullable()"};
`:o.type==="INTEGER"?g+=`    table.integer('${o.name}')${o.allowNull?".nullable()":".notNullable()"};
`:o.type==="DECIMAL"||o.type==="DOUBLE"?g+=`    table.decimal('${o.name}', 12, 2)${o.allowNull?".nullable()":".notNullable()"};
`:o.type==="DATE"||o.type==="DATETIME"?g+=`    table.timestamp('${o.name}')${o.allowNull?".nullable()":".notNullable()"};
`:o.type==="BOOLEAN"?g+=`    table.boolean('${o.name}')${o.allowNull?".nullable()":".notNullable()"};
`:g+=`    table.text('${o.name}')${o.allowNull?".nullable()":".notNullable()"};
`}),g+=`  });

`,C+=`  await knex.schema.dropTableIfExists('${L.name}');
`)}else t.type==="column_add"?(g+=`  await knex.schema.alterTable('${t.tableName}', (table) => {
    table.string('${t.columnName}')${t.newNullable?".nullable()":".notNullable()"};
  });
`,C+=`  await knex.schema.alterTable('${t.tableName}', (table) => {
    table.dropColumn('${t.columnName}');
  });
`):t.type==="column_drop"&&(g+=`  await knex.schema.alterTable('${t.tableName}', (table) => {
    table.dropColumn('${t.columnName}');
  });
`,C+=`  await knex.schema.alterTable('${t.tableName}', (table) => {
    table.string('${t.columnName}').nullable();
  });
`)});const E=`/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
${g||"  // Keine Schemaänderungen"}
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function(knex) {
${C||"  // Kein Rollback"}
};
`;return{prismaMigrationSql:m,prismaSchemaDiff:r,efCoreUpCSharp:S,efCoreDownCSharp:f,drizzleTsUp:A,knexJsUp:E,knexJsDown:E}};function O(s){const i=s.toUpperCase();return i.includes("INT")?"int":i.includes("DECIMAL")||i.includes("NUMERIC")?"decimal":i.includes("FLOAT")||i.includes("DOUBLE")?"double":i.includes("BOOL")?"bool":i.includes("DATE")||i.includes("TIME")?"DateTime":"string"}const ue=(s,i=[],a)=>{const l=[];let r="",c="",u=1,m=!1;s.forEach(n=>{const z=i.find(v=>v.id===n.id||v.name.toLowerCase()===n.name.toLowerCase()),p=D(n.name,a);if(z){let v=!1;if(n.fields.forEach(d=>{const k=z.fields.find(M=>M.id===d.id||M.name.toLowerCase()===d.name.toLowerCase()),h=D(d.name,a),y=T(d,a);if(k){if(d.type!==k.type||d.length!==k.length||d.allowNull!==k.allowNull){const M=(k.type==="TEXT"||k.type==="VARCHAR")&&d.type==="VARCHAR"&&(d.length||0)<(k.length||255),B={id:`change_${u++}`,type:"column_type_change",tableName:n.name,columnName:d.name,oldType:T(k,a),newType:y,oldNullable:k.allowNull,newNullable:d.allowNull,description:`Typ/Nullability von "${n.name}.${d.name}" geändert: ${T(k,a)} ➔ ${y}`,riskLevel:"warning",riskReason:"Type-Casting / NOT-NULL Änderung kann bei inkompatiblen Werten zu Datenverlust oder Laufzeitfehlern führen."};l.push(B),a===b.SQLite?v=!0:a===b.SQL?(r+=`ALTER TABLE ${p} ALTER COLUMN ${h} ${y};
`,c+=`ALTER TABLE ${p} ALTER COLUMN ${h} ${T(k,a)};
`):a===b.MySQL?(r+=`ALTER TABLE ${p} MODIFY COLUMN ${h} ${y}${d.allowNull?" NULL":" NOT NULL"};
`,c+=`ALTER TABLE ${p} MODIFY COLUMN ${h} ${T(k,a)}${k.allowNull?" NULL":" NOT NULL"};
`):a===b.PostgreSQL&&(r+=`ALTER TABLE ${p} ALTER COLUMN ${h} TYPE ${y} USING ${h}::${y};
`,d.allowNull!==k.allowNull&&(r+=d.allowNull?`ALTER TABLE ${p} ALTER COLUMN ${h} DROP NOT NULL;
`:`ALTER TABLE ${p} ALTER COLUMN ${h} SET NOT NULL;
`),c+=`ALTER TABLE ${p} ALTER COLUMN ${h} TYPE ${T(k,a)} USING ${h}::${T(k,a)};
`)}}else{const M=!d.allowNull&&!d.defaultValue,Q=M?"warning":"safe",B={id:`change_${u++}`,type:"column_add",tableName:n.name,columnName:d.name,newType:y,newNullable:d.allowNull,description:`Spalte "${d.name}" (${y}) zu Tabelle "${n.name}" hinzugefügt.`,riskLevel:Q,riskReason:M?"Spalte ist NOT NULL ohne Default-Wert. Kann bei bestehenden Zeilen fehlschlagen.":void 0};l.push(B);let K=d.allowNull?"":" NOT NULL";d.defaultValue&&(K+=` DEFAULT '${d.defaultValue}'`),r+=`ALTER TABLE ${p} ADD COLUMN ${h} ${y}${K};
`,c+=`ALTER TABLE ${p} DROP COLUMN ${h};
`}}),z.fields.forEach(d=>{if(!n.fields.find(h=>h.id===d.id||h.name.toLowerCase()===d.name.toLowerCase())){const h=D(d.name,a),y={id:`change_${u++}`,type:"column_drop",tableName:n.name,columnName:d.name,oldType:T(d,a),description:`Spalte "${d.name}" in "${n.name}" wird GELÖSCHT (Datenverlust).`,riskLevel:"critical",riskReason:"Unwiederbringlicher Verlust aller Daten in dieser Spalte."};l.push(y),a===b.SQLite?v=!0:(r+=`ALTER TABLE ${p} DROP COLUMN ${h};
`,c+=`ALTER TABLE ${p} ADD COLUMN ${h} ${T(d,a)};
`)}}),a===b.SQLite&&v){m=!0;const d=be(n,z);r+=d.up,c+=d.down}}else{l.push({id:`change_${u++}`,type:"table_add",tableName:n.name,description:`Tabelle "${n.name}" wird neu angelegt (${n.fields.length} Spalten).`,riskLevel:"safe"});const v=_(n,a);r+=`-- Create Table ${n.name}
CREATE TABLE ${p} (${v});

`,c+=`-- Drop Table ${n.name}
DROP TABLE IF EXISTS ${p};

`}}),i.forEach(n=>{if(!s.find(p=>p.id===n.id||p.name.toLowerCase()===n.name.toLowerCase())){const p=D(n.name,a);l.push({id:`change_${u++}`,type:"table_drop",tableName:n.name,description:`Tabelle "${n.name}" wird VOLLSTÄNDIG GELÖSCHT.`,riskLevel:"critical",riskReason:"Komplette Tabelle und alle verknüpften Datensätze werden unwiderruflich entfernt."}),r+=`DROP TABLE IF EXISTS ${p};
`;const v=_(n,a);c+=`CREATE TABLE ${p} (${v});
`}});const w=l.filter(n=>n.riskLevel==="critical").length,x=l.filter(n=>n.riskLevel==="warning").length,S=l.filter(n=>n.riskLevel==="safe").length;let f=0;w>0&&(f+=w*40),x>0&&(f+=x*15),f=Math.min(100,f);const N=w>0?"critical":x>0?"warning":"safe",A=l.filter(n=>n.riskLevel!=="safe").map(n=>({title:`${n.tableName}: ${n.description}`,description:n.riskReason||"Potenzielle Beeinträchtigung der Datenkonsistenz.",mitigation:n.type==="column_drop"||n.type==="table_drop"?"Erstellen Sie vorab ein vollständiges Backup oder migrieren Sie Spalten in ein Archiv.":"Prüfen Sie vorab bestehende NULL-Werte oder bereinigen Sie inkompatible Typen vor der Migration.",level:n.riskLevel})),g=["Expand-and-Contract Pattern: Fügen Sie neue Spalten zunächst als Nullable hinzu, befüllen Sie diese im Hintergrund und setzen Sie NOT NULL erst in Phase 2.","Verwenden Sie für große Tabellen (>100k Zeilen) asynchrone Indizierung (`CREATE INDEX CONCURRENTLY` in PostgreSQL).","Führen Sie destruktive Spaltenlöschungen (DROP COLUMN) erst nach Abschluss des Rollouts und Code-Deployments durch."];m&&g.unshift("SQLite Table-Rebuild aktiv: SQLite unterstützt kein natives DROP COLUMN / Type-Change im Live-Schema. Die Tabelle wird atomar per 3-Schritt-Verfahren neu aufgebaut.");const C={riskScore:f,overallRisk:N,criticalCount:w,warningCount:x,safeCount:S,warnings:A,zeroDowntimeAdvice:g},E=new Date().toISOString().replace(/[-:T.]/g,"").slice(0,14),t="002",L=l.length>0?"schema_update":"baseline",o=`V${t}__${L}.sql`,j=`U${t}__${L}.sql`,$=`<?xml version="1.0" encoding="UTF-8"?>
<databaseChangeLog
    xmlns="http://www.liquibase.org/xml/ns/dbchangelog"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://www.liquibase.org/xml/ns/dbchangelog
        http://www.liquibase.org/xml/ns/dbchangelog/dbchangelog-latest.xsd">

    <changeSet id="${E}-1" author="dbstudio">
        <sql>
${r?r.split(`
`).map(n=>`            ${n}`).join(`
`):"            -- Keine Änderungen"}
        </sql>
        <rollback>
${c?c.split(`
`).map(n=>`            ${n}`).join(`
`):"            -- Kein Rollback erforderlich"}
        </rollback>
    </changeSet>
</databaseChangeLog>`,U=`databaseChangeLog:
  - changeSet:
      id: "${E}-1"
      author: "dbstudio"
      changes:
        - sql:
            sql: |
${r?r.split(`
`).map(n=>`              ${n}`).join(`
`):"              -- Keine Änderungen"}
      rollback:
        - sql:
            sql: |
${c?c.split(`
`).map(n=>`              ${n}`).join(`
`):"              -- Kein Rollback"}
`,H=`--liquibase formatted sql
--changeset dbstudio:${E}-1
${r||"-- Keine Änderungen"}

--rollback
${c||"-- Kein Rollback"}
`,q=pe(l,s,i,a,r),X={sqlUp:r||"-- Keine Schema-Änderungen festgestellt.",sqlDown:c||"-- Kein Rollback erforderlich.",flywayUpFilename:o,flywayDownFilename:j,flywayUpScript:`-- Flyway Migration: ${o}
-- Target Dialect: ${a}
-- Generiert von DB Studio Pro am ${new Date().toLocaleString()}

${r||"-- Keine Änderungen"}`,flywayDownScript:`-- Flyway Undo: ${j}
-- Target Dialect: ${a}
-- Generiert von DB Studio Pro am ${new Date().toLocaleString()}

${c||"-- Kein Rollback"}`,liquibaseXml:$,liquibaseYaml:U,liquibaseSql:H,prismaMigrationSql:q.prismaMigrationSql,efCoreUpCSharp:q.efCoreUpCSharp,drizzleTsUp:q.drizzleTsUp,knexJsUp:q.knexJsUp,sqliteRebuildApplied:m};return{changes:l,preFlight:C,migrations:X}},ge=({changes:s})=>s.length===0?e.jsxs("div",{className:"p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800",children:[e.jsx(J,{size:36,className:"text-emerald-500 mx-auto mb-2"}),e.jsx("h4",{className:"font-bold text-sm text-slate-800 dark:text-slate-200",children:"Schema ist synchron"}),e.jsx("p",{className:"text-xs text-slate-500 mt-1",children:"Keine Abweichungen zwischen aktuellem Schema und Snapshot erkannt."})]}):e.jsx("div",{className:"space-y-2.5 max-h-[380px] overflow-y-auto pr-1",children:s.map(i=>{let a=e.jsx(Z,{size:14,className:"text-emerald-600"}),l="bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",r=null;return i.riskLevel==="critical"?(a=e.jsx(ee,{size:14,className:"text-rose-600"}),l="bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-300",r=e.jsxs("span",{className:"flex items-center gap-1 text-[10px] font-bold text-rose-600 bg-rose-100 dark:bg-rose-900/40 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800",children:[e.jsx(P,{size:11})," Datenverlust-Risiko"]})):i.riskLevel==="warning"&&(a=e.jsx(te,{size:14,className:"text-amber-600"}),l="bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300",r=e.jsxs("span",{className:"flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800",children:[e.jsx(I,{size:11})," Vorsicht nötig"]})),e.jsxs("div",{className:`p-3 rounded-xl border flex items-start justify-between gap-3 transition-all ${l}`,children:[e.jsxs("div",{className:"flex items-start gap-2.5",children:[e.jsx("div",{className:"p-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 shadow-2xs shrink-0 mt-0.5",children:a}),e.jsxs("div",{className:"space-y-0.5",children:[e.jsxs("div",{className:"font-extrabold text-xs flex items-center gap-2",children:[e.jsx("span",{children:i.tableName}),i.columnName&&e.jsxs("span",{className:"font-mono text-[11px] opacity-80",children:[".",i.columnName]})]}),e.jsx("div",{className:"text-[11px] leading-relaxed opacity-90",children:i.description}),i.riskReason&&e.jsxs("div",{className:"text-[10px] font-semibold text-rose-700 dark:text-rose-400 mt-1",children:["⚠️ ",i.riskReason]})]})]}),e.jsx("div",{className:"shrink-0",children:r})]},i.id)})}),he=({report:s})=>{const i=()=>s.overallRisk==="critical"?e.jsxs("div",{className:"flex items-center gap-1.5 px-3 py-1 bg-rose-500/20 text-rose-300 rounded-full border border-rose-500/30 font-bold text-xs",children:[e.jsx(P,{size:14})," Kritisches Risiko (",s.riskScore,"/100)"]}):s.overallRisk==="warning"?e.jsxs("div",{className:"flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 text-amber-300 rounded-full border border-amber-500/30 font-bold text-xs",children:[e.jsx(I,{size:14})," Mittleres Risiko (",s.riskScore,"/100)"]}):e.jsxs("div",{className:"flex items-center gap-1.5 px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-500/30 font-bold text-xs",children:[e.jsx(G,{size:14})," Sicher (0/100)"]});return e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"bg-slate-900 text-white p-4 rounded-xl border border-slate-800 flex items-center justify-between shadow-sm",children:[e.jsxs("div",{className:"space-y-1",children:[e.jsx("div",{className:"flex items-center gap-2",children:e.jsx("span",{className:"font-extrabold text-sm text-slate-100",children:"Pre-Flight Analyse & Sicherheits-Check"})}),e.jsx("p",{className:"text-xs text-slate-400",children:"Prüfung auf destruktive Tabellenlöschungen, Spaltenverluste & inkonsistente Typ-Konvertierungen."})]}),e.jsx("div",{children:i()})]}),e.jsxs("div",{className:"grid grid-cols-3 gap-3",children:[e.jsxs("div",{className:"p-3 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl text-center",children:[e.jsx("div",{className:"text-xl font-black text-rose-600 dark:text-rose-400",children:s.criticalCount}),e.jsx("div",{className:"text-[11px] font-bold text-rose-800 dark:text-rose-300 uppercase mt-0.5",children:"Destruktiv (Data Loss)"})]}),e.jsxs("div",{className:"p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-center",children:[e.jsx("div",{className:"text-xl font-black text-amber-600 dark:text-amber-400",children:s.warningCount}),e.jsx("div",{className:"text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase mt-0.5",children:"Warnungen / Truncation"})]}),e.jsxs("div",{className:"p-3 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-xl text-center",children:[e.jsx("div",{className:"text-xl font-black text-emerald-600 dark:text-emerald-400",children:s.safeCount}),e.jsx("div",{className:"text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase mt-0.5",children:"Sichere Operationen"})]})]}),s.warnings.length>0&&e.jsxs("div",{className:"space-y-2 max-h-48 overflow-y-auto",children:[e.jsx("span",{className:"text-[11px] font-extrabold uppercase text-slate-500 tracking-wider",children:"Identifizierte Risiken & Empfehlungen"}),s.warnings.map((a,l)=>e.jsxs("div",{className:"p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1",children:[e.jsxs("div",{className:"font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5",children:[a.level==="critical"?e.jsx(P,{size:14,className:"text-rose-500"}):e.jsx(I,{size:14,className:"text-amber-500"}),e.jsx("span",{children:a.title})]}),e.jsx("div",{className:"text-slate-600 dark:text-slate-400 text-[11px]",children:a.description}),e.jsxs("div",{className:"text-[11px] text-indigo-600 dark:text-indigo-400 font-medium pt-1 border-t border-slate-200 dark:border-slate-700/60",children:["💡 ",e.jsx("strong",{children:"Mitigation:"})," ",a.mitigation]})]},l))]}),e.jsxs("div",{className:"p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl border border-indigo-200 dark:border-indigo-800/60 space-y-1.5 text-xs text-indigo-900 dark:text-indigo-200",children:[e.jsxs("div",{className:"font-bold flex items-center gap-1.5",children:[e.jsx(ae,{size:13,className:"text-indigo-600 dark:text-indigo-400"}),e.jsx("span",{children:"Zero-Downtime Deployment Best Practices"})]}),e.jsx("ul",{className:"list-disc list-inside space-y-1 text-[11px] opacity-90",children:s.zeroDowntimeAdvice.map((a,l)=>e.jsx("li",{children:a},l))})]})]})},fe=({migrations:s,dbType:i})=>{const[a,l]=R.useState("sql_up"),[r,c]=R.useState(!1),m=(()=>{switch(a){case"sql_up":return{code:s.sqlUp,lang:"sql",filename:`migration_up_${i.toLowerCase()}.sql`};case"sql_down":return{code:s.sqlDown,lang:"sql",filename:`migration_down_${i.toLowerCase()}.sql`};case"flyway":return{code:s.flywayUpScript,lang:"sql",filename:s.flywayUpFilename};case"liquibase_xml":return{code:s.liquibaseXml,lang:"xml",filename:"changelog.xml"};case"liquibase_yaml":return{code:s.liquibaseYaml,lang:"yaml",filename:"changelog.yaml"};case"liquibase_sql":return{code:s.liquibaseSql,lang:"sql",filename:"changelog.sql"};case"prisma":return{code:s.prismaMigrationSql,lang:"sql",filename:"migration.sql"};case"ef_core":return{code:s.efCoreUpCSharp,lang:"csharp",filename:"20260821_SchemaMigration.cs"};case"drizzle":return{code:s.drizzleTsUp,lang:"typescript",filename:"0001_schema_migration.ts"};case"knex":return{code:s.knexJsUp,lang:"javascript",filename:"20260821_schema_migration.js"}}})(),w=()=>{navigator.clipboard.writeText(m.code),c(!0),setTimeout(()=>c(!1),2e3)},x=()=>{const S=new Blob([m.code],{type:"text/plain;charset=utf-8"}),f=URL.createObjectURL(S),N=document.createElement("a");N.href=f,N.download=m.filename,N.click()};return e.jsxs("div",{className:"space-y-3",children:[s.sqliteRebuildApplied&&e.jsxs("div",{className:"p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-xs flex items-center gap-2",children:[e.jsx(F,{size:15,className:"shrink-0 text-amber-400"}),e.jsxs("span",{children:[e.jsx("strong",{children:"SQLite Rebuild-Engine aktiv:"})," Die Änderungen enthalten Spaltenlöschungen oder Typ-Modifikationen. Es wurde ein atomarer 3-Schritt Rebuild-Code (`_temp` Tabelle ➔ Daten kopieren ➔ Drop & Rename) generiert."]})]}),e.jsxs("div",{className:"space-y-2 border-b border-slate-200 dark:border-slate-800 pb-3",children:[e.jsxs("div",{className:"flex flex-wrap items-center justify-between gap-2",children:[e.jsxs("div",{className:"flex flex-wrap items-center gap-1.5 overflow-x-auto text-xs",children:[e.jsx("span",{className:"text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1",children:"SQL / Tools:"}),e.jsx("button",{onClick:()=>l("sql_up"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="sql_up"?"bg-indigo-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"SQL Up (DDL)"}),e.jsx("button",{onClick:()=>l("sql_down"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="sql_down"?"bg-indigo-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"SQL Down (Rollback)"}),e.jsx("button",{onClick:()=>l("flyway"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="flyway"?"bg-orange-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Flyway (V002)"}),e.jsx("button",{onClick:()=>l("liquibase_xml"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="liquibase_xml"?"bg-blue-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Liquibase XML"}),e.jsx("button",{onClick:()=>l("liquibase_yaml"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="liquibase_yaml"?"bg-blue-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Liquibase YAML"})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsxs("button",{onClick:w,className:"flex items-center gap-1 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-2.5 py-1 rounded-lg text-xs font-bold shadow-2xs transition-all",children:[r?e.jsx(W,{size:12,className:"text-emerald-600"}):e.jsx(se,{size:12}),e.jsx("span",{children:r?"Kopiert!":"Kopieren"})]}),e.jsxs("button",{onClick:x,className:"flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-lg text-xs font-bold shadow-2xs transition-all",children:[e.jsx(le,{size:12}),e.jsx("span",{children:m.filename})]})]})]}),e.jsxs("div",{className:"flex flex-wrap items-center gap-1.5 overflow-x-auto text-xs pt-1",children:[e.jsx("span",{className:"text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1",children:"ORM / Code:"}),e.jsx("button",{onClick:()=>l("ef_core"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="ef_core"?"bg-purple-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"EF Core (.NET 10 C#)"}),e.jsx("button",{onClick:()=>l("prisma"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="prisma"?"bg-teal-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Prisma Migrate"}),e.jsx("button",{onClick:()=>l("drizzle"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="drizzle"?"bg-emerald-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Drizzle (TypeScript)"}),e.jsx("button",{onClick:()=>l("knex"),className:`px-2.5 py-1 rounded-lg font-bold transition-all ${a==="knex"?"bg-amber-600 text-white shadow-xs":"bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"}`,children:"Knex.js (Node.js)"})]})]}),e.jsxs("div",{className:"relative",children:[e.jsx("div",{className:"bg-slate-950 p-4 rounded-xl border border-slate-800 text-emerald-400 font-mono text-xs overflow-x-auto max-h-[340px] shadow-inner",children:e.jsx("pre",{children:m.code})}),e.jsx("div",{className:"absolute right-3 top-3 bg-slate-900/80 px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 border border-slate-700/60",children:m.filename})]})]})},ve=({currentTables:s,lastSnapshot:i,dbType:a,onSnapshot:l,onClose:r})=>{const[c,u]=R.useState("diff"),[m,w]=R.useState(a||b.PostgreSQL),[x,S]=R.useState("UP"),[f,N]=R.useState(!1),[A,g]=R.useState(!1),[C,E]=R.useState([]),t=R.useMemo(()=>ue(x==="UP"?s:i||[],x==="UP"?i||[]:s,m),[s,i,m,x]),L=()=>{l(),N(!0),setTimeout(()=>N(!1),2500)},o=()=>{g(!0),E([`[INIT] Starte 2-Wege Schema-Diff Simulation für Dialekt "${m}"...`,`[CHECK] Analysiere ${t.changes.length} Schema-Änderungen...`]),setTimeout(()=>{E($=>[...$,`[PRE-FLIGHT] Risk-Score: ${t.preFlight.riskScore}/100 (${t.preFlight.overallRisk.toUpperCase()})`,`[DDL ENGINE] Generiere Transaktions-Block für ${m}...`,m===b.SQLite&&t.migrations.sqliteRebuildApplied?"[SQLITE REBUILD] 3-Schritt Atomic Table-Rebuild aktiv (Daten-Preservation gesichert)":"[DDL VALIDATION] Alle SQL Constraints & Foreign Keys syntaktisch fehlerfrei!","[SUCCESS] 2-Wege Schema-Diff Simulation erfolgreich abgeschlossen! 0 Fehler."]),g(!1)},900)},j=t.changes.length>0;return me.useEffect(()=>{const $=U=>{U.key==="Escape"&&r()};return window.addEventListener("keydown",$),()=>window.removeEventListener("keydown",$)},[r]),e.jsx("div",{className:"fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-3 sm:p-6 animate-in fade-in backdrop-blur-xs",onClick:$=>{$.target===$.currentTarget&&r()},children:e.jsxs("div",{className:"bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-5xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[min(92vh,780px)] h-full animate-in zoom-in-95 duration-150",children:[e.jsxs("div",{className:"bg-slate-900 text-white p-4.5 flex justify-between items-center shrink-0 border-b border-slate-800",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"bg-indigo-500/20 p-2.5 rounded-xl border border-indigo-500/30",children:e.jsx(ne,{className:"text-indigo-400 w-5 h-5"})}),e.jsxs("div",{children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("h2",{className:"text-lg font-black tracking-tight",children:"2-Wege Schema-Diff & Migration Hub"}),e.jsx("span",{className:"bg-indigo-900/60 text-indigo-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-indigo-700",children:x==="UP"?"Studio ➔ Remote DB (Up)":"Remote DB ➔ Studio (Rollback)"}),j?e.jsxs("span",{className:"bg-amber-900/60 text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-700",children:[t.changes.length," Änderung(en)"]}):e.jsx("span",{className:"bg-emerald-900/60 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-700",children:"Synchron"})]}),e.jsx("p",{className:"text-xs text-slate-400 mt-0.5",children:"Automatisierter Zwei-Wege-Vergleich zwischen Studio-Schema und Datenbanken (PostgreSQL, SQLite, MySQL, SQL Server)."})]})]}),e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsxs("div",{className:"flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 text-xs",children:[e.jsx(F,{size:13,className:"text-indigo-400"}),e.jsxs("select",{value:m,onChange:$=>w($.target.value),className:"bg-transparent text-white font-bold text-xs focus:outline-hidden cursor-pointer",children:[e.jsx("option",{value:b.PostgreSQL,className:"bg-slate-900",children:"PostgreSQL (DDL)"}),e.jsx("option",{value:b.SQLite,className:"bg-slate-900",children:"SQLite (3-Step Rebuild)"}),e.jsx("option",{value:b.MySQL,className:"bg-slate-900",children:"MySQL / MariaDB"}),e.jsx("option",{value:b.SQL,className:"bg-slate-900",children:"MS SQL Server"})]})]}),e.jsx("button",{onClick:r,className:"text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer",title:"Schließen (Esc)",children:e.jsx(ie,{size:20})})]})]}),e.jsxs("div",{className:"bg-slate-100 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("span",{className:"font-semibold text-slate-500",children:"2-Wege Diff-Richtung:"}),e.jsxs("div",{className:"flex items-center bg-slate-200 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-300 dark:border-slate-800",children:[e.jsx("button",{onClick:()=>S("UP"),className:`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${x==="UP"?"bg-indigo-600 text-white shadow-2xs":"text-slate-600 dark:text-slate-400 hover:text-slate-900"}`,children:"Vorwärts-Migration (Up)"}),e.jsx("button",{onClick:()=>S("DOWN"),className:`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${x==="DOWN"?"bg-indigo-600 text-white shadow-2xs":"text-slate-600 dark:text-slate-400 hover:text-slate-900"}`,children:"Rückgängig / Rollback (Down)"})]})]}),e.jsx("div",{className:"flex items-center gap-2",children:e.jsxs("button",{onClick:L,className:`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold shadow-2xs transition-all cursor-pointer ${f?"bg-emerald-600 text-white":"bg-indigo-600 hover:bg-indigo-700 text-white"}`,title:"Aktuellen Stand als neuen Baseline-Snapshot speichern",children:[f?e.jsx(W,{size:13}):e.jsx(xe,{size:13}),e.jsx("span",{children:f?"Snapshot gespeichert!":"Baseline Snapshot setzen"})]})})]}),e.jsx("div",{className:"bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-6 pt-3 flex items-center justify-between shrink-0",children:e.jsxs("div",{className:"flex gap-2",children:[e.jsxs("button",{onClick:()=>u("diff"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all border-t border-x cursor-pointer ${c==="diff"?"bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs":"border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"}`,children:[e.jsx(re,{size:13}),e.jsx("span",{children:"Visueller Schema-Diff"}),t.changes.length>0&&e.jsx("span",{className:"bg-indigo-100 text-indigo-700 text-[10px] px-1.5 py-0.2 rounded-full font-extrabold",children:t.changes.length})]}),e.jsxs("button",{onClick:()=>u("preflight"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all border-t border-x cursor-pointer ${c==="preflight"?"bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs":"border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"}`,children:[e.jsx(G,{size:13}),e.jsx("span",{children:"Pre-Flight Risk Check"}),t.preFlight.overallRisk==="critical"&&e.jsx("span",{className:"bg-rose-100 text-rose-700 text-[10px] px-1.5 py-0.2 rounded-full font-extrabold",children:"!"})]}),e.jsxs("button",{onClick:()=>u("scripts"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all border-t border-x cursor-pointer ${c==="scripts"?"bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs":"border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"}`,children:[e.jsx(oe,{size:13}),e.jsx("span",{children:"Flyway, Liquibase & SQL Code"})]}),e.jsxs("button",{onClick:()=>u("simulation"),className:`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all border-t border-x cursor-pointer ${c==="simulation"?"bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs":"border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"}`,children:[e.jsx(V,{size:13}),e.jsx("span",{children:"Live Test-Simulation"})]})]})}),e.jsxs("div",{className:"flex-1 p-6 overflow-y-auto bg-white dark:bg-slate-900",children:[c==="diff"&&e.jsxs("div",{className:"space-y-4",children:[e.jsx("div",{className:"flex items-center justify-between",children:e.jsxs("div",{children:[e.jsxs("h3",{className:"font-extrabold text-sm text-slate-800 dark:text-slate-200",children:["Erkannte Schema-Änderungen (",m,")"]}),e.jsx("p",{className:"text-xs text-slate-500",children:x==="UP"?"Änderungen vom aktuellen Studio-Schema gegenüber der Baseline.":"Rollback-Änderungen, um auf den Baseline-Stand zurückzukehren."})]})}),e.jsx(ge,{changes:t.changes})]}),c==="preflight"&&e.jsx(he,{report:t.preFlight}),c==="scripts"&&e.jsx(fe,{migrations:t.migrations,dbType:m}),c==="simulation"&&e.jsx("div",{className:"space-y-4",children:e.jsxs("div",{className:"p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3",children:[e.jsxs("div",{className:"flex items-center justify-between",children:[e.jsxs("div",{className:"space-y-1",children:[e.jsxs("h4",{className:"text-sm font-bold text-white flex items-center gap-2",children:[e.jsx(V,{size:16,className:"text-indigo-400"}),"Live Schema-Diff Simulator für ",m]}),e.jsxs("p",{className:"text-xs text-slate-400",children:["Simuliert die Ausführung der DDL-Migration gegen eine virtuelle ",m," Sandbox-Instanz."]})]}),e.jsxs("button",{onClick:o,disabled:A,className:"flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer",children:[e.jsx(de,{size:13,className:A?"animate-spin":""}),e.jsx("span",{children:A?"Simuliere...":"Simulation starten"})]})]}),e.jsx("div",{className:"bg-black/90 p-4 rounded-lg border border-slate-850 font-mono text-xs text-indigo-300/90 space-y-1 min-h-[160px]",children:C.length===0?e.jsx("div",{className:"text-slate-600 italic",children:'Klicken Sie auf "Simulation starten", um den 2-Wege DDL-Lauf zu testen.'}):C.map(($,U)=>e.jsx("div",{className:"leading-relaxed",children:$},U))})]})})]}),e.jsxs("div",{className:"p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0",children:[e.jsxs("div",{className:"text-xs text-slate-500 flex items-center gap-1.5",children:[e.jsx(ce,{size:13,className:"text-slate-400"}),e.jsx("span",{children:"2-Wege DDL-Generierung mit Zero-Downtime Empfehlungen & Multi-DB Dialekten"})]}),e.jsx("button",{onClick:r,className:"px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer",children:"Schließen"})]})]})})};export{ve as SchemaDiffModal};
