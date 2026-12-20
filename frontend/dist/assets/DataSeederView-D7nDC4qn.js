import{j as t,D as T,J as $,P as C,b as A,C as I,aj as L}from"./index-CAfJYjae.js";import{a as x}from"./vendor-monaco-0VxFDmV6.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";const V=({tables:p,backendConfig:D,showMessage:h})=>{var y;const[b,k]=x.useState(((y=p[0])==null?void 0:y.id)||""),[d,c]=x.useState([]),[u,g]=x.useState(!1),[N,v]=x.useState("sql"),l=p.find(e=>e.id===b)||p[0];x.useEffect(()=>{if(l)if(l.data&&Array.isArray(l.data)&&l.data.length>0)c(l.data.slice(0,5));else{const e={};(l.fields||[]).forEach(o=>{e[o.name]=o.isPrimaryKey?1:""}),c([e])}},[b,l]);const E=()=>{const e={};l.fields.forEach(o=>{if(o.isPrimaryKey){const s=d.reduce((n,i)=>{const a=parseInt(i[o.name]);return isNaN(a)?n:Math.max(n,a)},0);e[o.name]=s+1}else e[o.name]=""}),c([...d,e])},j=(e,o,s)=>{const n=[...d];n[e]={...n[e],[o]:s},c(n)},S=e=>{if(d.length<=1){h("Fehler","Es muss mindestens eine Zeile zum Seeden konfiguriert sein.","error");return}c(d.filter((o,s)=>s!==e))},f=e=>{navigator.clipboard.writeText(e),g(!0),setTimeout(()=>g(!1),2e3),h("Erfolg","Seed-Script wurde kopiert!","success")},w=()=>{if(!l)return"// Keine Tabelle ausgewählt";const e=l.name,o=l.fields.map(s=>s.name);switch(N){case"sql":{const s=d.map(n=>{const i=l.fields.map(a=>{const r=n[a.name];return r===void 0||r===""?"NULL":a.type==="INTEGER"||a.type==="DECIMAL"||a.type==="BOOLEAN"?r:`'${r.toString().replace(/'/g,"''")}'`}).join(", ");return`INSERT INTO "${e}" (${o.map(a=>`"${a}"`).join(", ")}) VALUES (${i});`}).join(`
`);return`-- SQL Master-Daten Seed für Tabelle [${e}]
-- Generiert im AI Studio Workspace

TRUNCATE TABLE "${e}" RESTART IDENTITY CASCADE;

${s}`}case"prisma":{const s=d.map(n=>`    {
${l.fields.map(a=>{const r=n[a.name],m=a.type==="INTEGER"||a.type==="DECIMAL"?parseInt(r)||0:a.type==="BOOLEAN"?r==="true"||r===!0:`'${r}'`;return`      ${a.name}: ${m}`}).join(`,
`)}
    }`).join(`,
`);return`import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding table [${e}]...');
  
  await prisma.${e.toLowerCase()}.deleteMany();
  
  await prisma.${e.toLowerCase()}.createMany({
    data: [
${s}
    ]
  });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });`}case"drizzle":{const s=d.map(n=>`  {
${l.fields.map(a=>{const r=n[a.name],m=a.type==="INTEGER"||a.type==="DECIMAL"?parseInt(r)||0:a.type==="BOOLEAN"?r==="true"||r===!0:`'${r}'`;return`    ${a.name}: ${m}`}).join(`,
`)}
  }`).join(`,
`);return`import { db } from './db';
import { ${e.toLowerCase()} } from './schema';

async function seed() {
  console.log('Seeding table ${e} with master data...');
  
  await db.insert(${e.toLowerCase()}).values([
${s}
  ]).onConflictDoNothing();
}

seed();`}case"knex":{const s=d.map(n=>`    {
${l.fields.map(a=>{const r=n[a.name],m=a.type==="INTEGER"||a.type==="DECIMAL"?parseInt(r)||0:a.type==="BOOLEAN"?r==="true"||r===!0:`'${r}'`;return`      ${a.name}: ${m}`}).join(`,
`)}
    }`).join(`,
`);return`exports.seed = async function(knex) {
  // Deletes ALL existing entries
  await knex('${e}').del();
  
  // Inserts seed entries
  await knex('${e}').insert([
${s}
  ]);
};`}default:return""}};return t.jsxs("div",{className:"h-full flex flex-col bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800",children:[t.jsxs("div",{className:"p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700",children:[t.jsxs("h2",{className:"text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2",children:[t.jsx(T,{size:20,className:"text-emerald-500"})," Advanced Data Seeding & Master Data Manager"]}),t.jsx("p",{className:"text-xs text-slate-500",children:"Erfassen Sie Master- und Stammdaten (z.B. Ländercodes, Systemrollen, Status) und generieren Sie performante Seed-Dateien."})]}),t.jsxs("div",{className:"flex-1 overflow-hidden flex flex-col md:flex-row",children:[t.jsxs("div",{className:"flex-1 overflow-y-auto p-4 md:p-6 space-y-6",children:[t.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4",children:[t.jsxs("div",{className:"flex justify-between items-center",children:[t.jsxs("h3",{className:"text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5",children:[t.jsx($,{size:16,className:"text-emerald-500"})," Seeding Zieltabelle"]}),t.jsxs("button",{onClick:E,className:"text-xs flex items-center gap-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3 py-1.5 rounded font-semibold dark:bg-emerald-900/30 dark:text-emerald-300",children:[t.jsx(C,{size:12})," Zeile hinzufügen"]})]}),t.jsx("div",{className:"grid grid-cols-2 gap-4",children:t.jsxs("div",{children:[t.jsx("label",{className:"block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1",children:"Stammdaten Tabelle"}),t.jsx("select",{value:b,onChange:e=>k(e.target.value),className:"w-full text-xs border p-2 rounded bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white",children:p.map(e=>t.jsx("option",{value:e.id,children:e.name},e.id))})]})})]}),l&&t.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4 overflow-x-auto",children:[t.jsx("h3",{className:"text-sm font-bold text-slate-800 dark:text-white",children:"Master-Datensätze bearbeiten"}),t.jsxs("table",{className:"w-full border-collapse text-left text-xs",children:[t.jsx("thead",{children:t.jsxs("tr",{className:"border-b border-slate-200 dark:border-slate-700 text-slate-500 bg-slate-50 dark:bg-slate-900/50",children:[l.fields.map(e=>t.jsxs("th",{className:"p-2 font-bold font-mono",children:[e.name," ",t.jsxs("span",{className:"text-[10px] text-slate-400 font-normal",children:["(",e.type,")"]}),e.isPrimaryKey&&t.jsx("span",{className:"ml-1 text-[9px] bg-amber-100 text-amber-800 px-1 rounded",children:"PK"})]},e.id)),t.jsx("th",{className:"p-2 w-10"})]})}),t.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-slate-700",children:d.map((e,o)=>t.jsxs("tr",{className:"hover:bg-slate-50/50 dark:hover:bg-slate-800/30",children:[l.fields.map(s=>{const n=e[s.name]??"";let i="text",a=n;if((s==null?void 0:s.type)==="INTEGER"||(s==null?void 0:s.type)==="DECIMAL"||(s==null?void 0:s.type)==="REAL")i="number";else if((s==null?void 0:s.type)==="DATE"){if(i="date",n){const r=new Date(n);isNaN(r.getTime())||(a=r.toISOString().split("T")[0])}}else if((s==null?void 0:s.type)==="TIME")i="time",typeof n=="string"&&n.length>5&&(a=n.substring(0,5));else if((s==null?void 0:s.type)==="DATETIME"||(s==null?void 0:s.type)==="TIMESTAMP"){if(i="datetime-local",n){const r=new Date(n);isNaN(r.getTime())||(a=r.toISOString().slice(0,16))}}else(s==null?void 0:s.type)==="BOOLEAN"&&(i="checkbox",a=!!n&&String(n).toLowerCase()!=="false"&&String(n)!=="0");return t.jsx("td",{className:"p-1 text-center",children:i==="checkbox"?t.jsx("input",{type:"checkbox",checked:a,onChange:r=>j(o,s.name,r.target.checked),className:"w-4 h-4 text-emerald-500 rounded border-slate-300 focus:ring-emerald-500"}):t.jsx("input",{type:i,value:a,onChange:r=>j(o,s.name,r.target.value),className:"w-full bg-transparent p-1.5 focus:bg-white dark:focus:bg-slate-900 rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-emerald-500 font-mono text-xs dark:text-white"})},s.id)}),t.jsx("td",{className:"p-1 text-center",children:t.jsx("button",{onClick:()=>S(o),className:"text-slate-400 hover:text-red-500 p-1.5 rounded",children:t.jsx(A,{size:12})})})]},o))})]})]})]}),t.jsxs("div",{className:"w-full md:w-[480px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col overflow-hidden text-slate-300 h-full",children:[t.jsxs("div",{className:"p-3 bg-slate-950 border-b border-slate-800 flex justify-between items-center shrink-0",children:[t.jsx("div",{className:"flex gap-2",children:["sql","prisma","drizzle","knex"].map(e=>t.jsx("button",{onClick:()=>v(e),className:`text-xs px-2 py-1 rounded font-bold transition-all ${N===e?"bg-emerald-500 text-slate-950":"text-slate-400 hover:text-white"}`,children:e.toUpperCase()},e))}),t.jsxs("button",{onClick:()=>f(w()),className:"text-xs flex items-center gap-1 hover:text-white text-slate-400",children:[u?t.jsx(I,{size:14,className:"text-emerald-400"}):t.jsx(L,{size:14})," ",t.jsx("span",{children:u?"Kopiert!":"Kopieren"})]})]}),t.jsx("div",{className:"flex-grow p-4 overflow-y-auto font-mono text-[11px] leading-relaxed select-all bg-slate-950",children:t.jsx("pre",{className:"whitespace-pre",children:w()})})]})]})]})};export{V as DataSeederView};
