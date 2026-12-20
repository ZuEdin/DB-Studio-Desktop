import{j as e,n as I,D,d as C,an as R,$ as E,C as M,ai as z}from"./index-CMtEgSQx.js";import{a as i}from"./vendor-monaco-0VxFDmV6.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";const _=({config:l,tables:d,onUpdateConfig:c,showMessage:x})=>{var g,f,k;const[o,j]=i.useState(((g=l.multiTenancy)==null?void 0:g.enabled)||!1),[a,m]=i.useState(((f=l.multiTenancy)==null?void 0:f.strategy)||"discriminator"),[n,N]=i.useState(((k=l.multiTenancy)==null?void 0:k.tenantField)||"tenant_id"),[s,b]=i.useState(d.slice(0,3).map(t=>t.id)),[h,u]=i.useState(!1),w=()=>{c&&c({...l,multiTenancy:{enabled:o,strategy:a,tenantField:n}}),x("Erfolg","Multi-Tenancy Konfiguration erfolgreich aktualisiert.","success")},S=t=>{navigator.clipboard.writeText(t),u(!0),setTimeout(()=>u(!1),2e3),x("Erfolg","SaaS Scaffold Code kopiert!","success")},y=t=>{s.includes(t)?b(s.filter(r=>r!==t)):b([...s,t])},p=()=>{if(a==="discriminator"){const t=s.map(r=>{var T;return(T=d.find(v=>v.id===r))==null?void 0:T.name}).filter(Boolean);return`/**
 * MULTI-TENANT ARCHITECTURE: SHARED SCHEMA STRATEGY
 * Automatisch generiertes Scoping-Middleware- & Query-Scaffolding.
 * Jede SaaS-Tabelle besitzt ein [${n}] Feld zur Trennung.
 */

import { Request, Response, NextFunction } from 'express';
import { db } from './db';

export interface TenantRequest extends Request {
    tenantId?: string;
}

/**
 * Middleware: Ermittelt den Tenant anhand des 'X-Tenant-ID' Headers oder Subdomains.
 */
export function tenantContextMiddleware(req: TenantRequest, res: Response, next: NextFunction) {
    const tenantHeader = req.header('X-Tenant-ID');
    
    // Fallback auf Subdomain (z.B. client1.my-saas.com)
    const host = req.headers.host || '';
    const subdomain = host.split('.')[0];
    
    const tenantId = tenantHeader || (subdomain !== 'www' && subdomain !== 'app' ? subdomain : null);
    
    if (!tenantId) {
        return res.status(400).json({ 
            error: 'SaaS Error', 
            message: 'Mandanten-Identifikator fehlt im Header (X-Tenant-ID) oder Subdomain.' 
        });
    }
    
    req.tenantId = tenantId;
    next();
}

/**
 * Datenbank Query Wrapper für automatischen Tenant-Scope.
 * Verhindert Rauschen oder Daten-Leaks zwischen Mandanten vollständig!
 */
export const TenantScope = {
    /**
     * Führt SELECT auf einer mandantenfähigen Tabelle aus (mit automatischem WHERE)
     */
    async findMany(tableName: string, tenantId: string, filter: any = {}) {
        const isMultiTenant = [
            ${t.map(r=>`'${r}'`).join(", ")}
        ].includes(tableName);
        
        if (isMultiTenant) {
            return db(tableName).where({ ...filter, ${n}: tenantId });
        }
        
        return db(tableName).where(filter);
    },

    /**
     * Erstellt einen neuen Datensatz mit dem korrekten TenantId-Schlüssel
     */
    async create(tableName: string, tenantId: string, data: any) {
        return db(tableName).insert({
            ...data,
            ${n}: tenantId
        }).returning('*');
    }
};

// Beispiel Express Route:
// router.get('/orders', tenantContextMiddleware, async (req: TenantRequest, res) => {
//    const orders = await TenantScope.findMany('orders', req.tenantId!);
//    res.json(orders);
// });`}else return`/**
 * MULTI-TENANT ARCHITECTURE: DATABASE-PER-TENANT STRATEGY
 * Dynamische Datenbank-Router, Pooling und Verbindungs-Umschaltung
 * Jeder Mandant besitzt seine eigene, physisch getrennte SQL-Datenbank!
 */

import { Request, Response, NextFunction } from 'express';
import knex, { Knex } from 'knex';

// Cache für aktive Datenbank-Pools
const tenantPools: Record<string, Knex> = {};

/**
 * Liefert die Datenbank-Konfiguration für einen bestimmten Tenant aus der Registry
 */
async function getTenantDbConfig(tenantId: string) {
    // In der Produktion laden Sie dies aus einer Master-Datenbank
    return {
        client: 'pg',
        connection: {
            host: process.env.DB_MASTER_HOST || '127.0.0.1',
            user: 'db_user',
            password: 'secret_password',
            database: \`saas_tenant_\${tenantId}\`, // Dynamischer DB Name
            port: 5432
        },
        pool: { min: 2, max: 10 }
    };
}

/**
 * Ermittelt oder erstellt den passenden Connection Pool für diesen Mandanten
 */
export async function getTenantConnection(tenantId: string): Promise<Knex> {
    if (tenantPools[tenantId]) {
        return tenantPools[tenantId];
    }
    
    const config = await getTenantDbConfig(tenantId);
    const pool = knex(config);
    
    // Speichern im Cache
    tenantPools[tenantId] = pool;
    return pool;
}

/**
 * Express Middleware zum Bereitstellen der dynamischen Knex Instanz im Request
 */
export interface MultiTenantRequest extends Request {
    tenantId?: string;
    db?: Knex;
}

export async function useDynamicTenantDb(req: MultiTenantRequest, res: Response, next: NextFunction) {
    const tenantId = req.header('X-Tenant-ID');
    
    if (!tenantId) {
        return res.status(400).json({ error: 'Missing tenant identifier.' });
    }
    
    try {
        req.tenantId = tenantId;
        req.db = await getTenantConnection(tenantId);
        next();
    } catch (err: any) {
        res.status(500).json({ error: 'Database Route Fail', details: err.message });
    }
}

// Verwendung im Controller:
// app.get('/api/users', useDynamicTenantDb, async (req: MultiTenantRequest, res) => {
//     const users = await req.db!('users').select('*');
//     res.json(users);
// });`};return e.jsxs("div",{className:"h-full flex flex-col bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800",children:[e.jsxs("div",{className:"p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700",children:[e.jsxs("h2",{className:"text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2",children:[e.jsx(I,{size:20,className:"text-amber-500"})," Multi-Tenant (SaaS) Architecture Setup"]}),e.jsx("p",{className:"text-xs text-slate-500",children:"Konfigurieren Sie Mandantenfähigkeit für Ihre App. Wählen Sie zwischen logischer Trennung (Column) oder physischer Isolation (mehrere DBs)."})]}),e.jsxs("div",{className:"flex-1 overflow-hidden flex flex-col md:flex-row",children:[e.jsxs("div",{className:"flex-1 overflow-y-auto p-4 md:p-6 space-y-6",children:[e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between",children:[e.jsxs("div",{children:[e.jsx("h3",{className:"text-sm font-bold text-slate-800 dark:text-white",children:"SaaS Mandantenfähigkeit (Multi-Tenancy) aktivieren"}),e.jsx("p",{className:"text-xs text-slate-500 mt-1",children:"Bereitet den Code für die sichere Bereitstellung für Hunderte separate Firmen/Kunden vor."})]}),e.jsxs("label",{className:"relative inline-flex items-center cursor-pointer select-none",children:[e.jsx("input",{type:"checkbox",checked:o,onChange:t=>j(t.target.checked),className:"sr-only peer"}),e.jsx("div",{className:"w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:width-5 after:transition-all dark:border-slate-600 peer-checked:bg-amber-500"})]})]}),o&&e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm",children:[e.jsx("h3",{className:"text-sm font-bold text-slate-800 dark:text-white",children:"Multi-Tenant Strategie auswählen"}),e.jsxs("div",{className:"grid grid-cols-2 gap-4",children:[e.jsxs("div",{onClick:()=>m("discriminator"),className:`p-4 rounded-xl border-2 cursor-pointer transition-all ${a==="discriminator"?"border-amber-500 bg-amber-50/20 dark:bg-amber-950/10":"border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900"}`,children:[e.jsxs("div",{className:"flex items-center gap-2 mb-2",children:[e.jsx(D,{size:16,className:"text-amber-500"}),e.jsx("span",{className:"text-xs font-bold text-slate-800 dark:text-white",children:"Shared Schema (Logisch)"})]}),e.jsxs("p",{className:"text-[11px] text-slate-500 leading-normal",children:["Alle Mandanten teilen sich eine einzige Datenbank. Ein Diskriminator-Feld (z.B. ",e.jsx("code",{className:"font-mono bg-slate-100 p-0.5 text-red-500",children:"tenant_id"}),") trennt die Daten. Günstig, extrem performant & einfach zu migrieren."]})]}),e.jsxs("div",{onClick:()=>m("database"),className:`p-4 rounded-xl border-2 cursor-pointer transition-all ${a==="database"?"border-amber-500 bg-amber-50/20 dark:bg-amber-950/10":"border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900"}`,children:[e.jsxs("div",{className:"flex items-center gap-2 mb-2",children:[e.jsx(C,{size:16,className:"text-amber-500"}),e.jsx("span",{className:"text-xs font-bold text-slate-800 dark:text-white",children:"Schema-per-Tenant / DB (Physisch)"})]}),e.jsx("p",{className:"text-[11px] text-slate-500 leading-normal",children:"Jeder Kunde besitzt seine eigene relationale Datenbank. Höchste physische Datensicherheit und Isolation. Bestens geeignet für große Firmen-Lösungen oder strenge Compliance-Richtlinien."})]})]})]}),a==="discriminator"?e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm",children:[e.jsx("h3",{className:"text-sm font-bold text-slate-800 dark:text-white",children:"Shared Schema Optionen"}),e.jsx("div",{className:"grid grid-cols-2 gap-4",children:e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1",children:"Diskriminator-Feld (Spalten-Name)"}),e.jsx("input",{type:"text",value:n,onChange:t=>N(t.target.value.replace(/[^a-z0-9_]/g,"")),className:"w-full text-xs font-mono border p-2 rounded bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white"})]})}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2",children:"Für welche Tabellen soll Tenant-Isolation erzwungen werden?"}),e.jsx("div",{className:"grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border rounded border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900",children:d.map(t=>e.jsxs("label",{className:"flex items-center gap-2 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer text-xs",children:[e.jsx("input",{type:"checkbox",checked:s.includes(t.id),onChange:()=>y(t.id),className:"rounded text-amber-500 border-slate-300 focus:ring-amber-400"}),e.jsx("span",{className:"font-semibold text-slate-700 dark:text-slate-300 font-mono",children:t.name})]},t.id))})]})]}):e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3 shadow-sm",children:[e.jsxs("h3",{className:"text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5 text-amber-600",children:[e.jsx(R,{size:16})," Compliance & Sicherheits-Hinweis"]}),e.jsx("p",{className:"text-xs text-slate-600 dark:text-slate-300 leading-relaxed",children:"Die DB-per-Tenant Strategie erzeugt dynamische Verbindungspools im Arbeitsspeicher des Node.js-Servers. Stellen Sie sicher, dass Ihre Hostings-Plattform genügend Dateihandles und offene Verbindungen (max_connections) unterstützt, da für jeden Tenant ein Mini-Pool erzeugt wird."})]}),e.jsx("div",{className:"flex justify-end",children:e.jsx("button",{onClick:w,className:"bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2 rounded-lg shadow transition-colors",children:"SaaS Struktur übernehmen"})})]})]}),e.jsxs("div",{className:"w-full md:w-[480px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col overflow-hidden text-slate-300 h-full",children:[e.jsxs("div",{className:"p-3 bg-slate-950 border-b border-slate-800 flex justify-between items-center shrink-0",children:[e.jsxs("span",{className:"text-xs font-bold text-slate-400 flex items-center gap-1.5",children:[e.jsx(E,{size:14,className:"text-amber-500"})," SaaS / Tenant Scaffolding Code"]}),e.jsxs("button",{onClick:()=>S(p()),className:"text-xs flex items-center gap-1 hover:text-white text-slate-400",children:[h?e.jsx(M,{size:14,className:"text-emerald-400"}):e.jsx(z,{size:14})," ",e.jsx("span",{children:h?"Kopiert!":"Kopieren"})]})]}),e.jsx("div",{className:"flex-grow p-4 overflow-y-auto font-mono text-[11px] leading-relaxed select-all bg-slate-950",children:e.jsx("pre",{className:"whitespace-pre",children:p()})})]})]})]})};export{_ as MultiTenancyWizard};
