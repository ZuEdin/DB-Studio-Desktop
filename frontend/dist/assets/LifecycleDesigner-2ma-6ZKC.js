import{j as e,ag as Z,D as F,g as G,P as w,ar as b,b as L,$ as U,C as V,ai as B}from"./index-CMtEgSQx.js";import{a as r}from"./vendor-monaco-0VxFDmV6.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";const Y=({config:_,tables:o,onUpdateConfig:H,showMessage:a})=>{var v;const[p,E]=r.useState(((v=o[0])==null?void 0:v.id)||""),[y,R]=r.useState("status"),[l,h]=r.useState(["OPEN","IN_PROGRESS","RESOLVED","CLOSED"]),[f,g]=r.useState(""),[i,u]=r.useState([{id:"1",fromState:"OPEN",toState:"IN_PROGRESS"},{id:"2",fromState:"IN_PROGRESS",toState:"RESOLVED"},{id:"3",fromState:"IN_PROGRESS",toState:"OPEN"},{id:"4",fromState:"RESOLVED",toState:"CLOSED",requiredRole:"ADMIN"}]),[d,T]=r.useState("OPEN"),[c,$]=r.useState("IN_PROGRESS"),[S,C]=r.useState(""),[j,k]=r.useState(!1),m=o.find(t=>t.id===p)||o[0],I=()=>{const t=f.toUpperCase().trim().replace(/[^A-Z0-9_]/g,"");if(!t){a("Fehler","Bitte geben Sie einen gültigen Statusnamen ein.","error");return}if(l.includes(t)){a("Fehler","Dieser Status existiert bereits.","error");return}h([...l,t]),g(""),a("Erfolg",`Status ${t} wurde hinzugefügt.`,"success")},D=t=>{if(l.length<=2){a("Fehler","Es müssen mindestens zwei Status-Werte existieren.","error");return}h(l.filter(s=>s!==t)),u(i.filter(s=>s.fromState!==t&&s.toState!==t))},A=()=>{if(d===c){a("Fehler","Start- und Zielstatus dürfen nicht identisch sein.","error");return}if(i.some(x=>x.fromState===d&&x.toState===c)){a("Fehler","Diese Transition existiert bereits.","error");return}const s={id:crypto.randomUUID(),fromState:d,toState:c,requiredRole:S||void 0};u([...i,s]),a("Erfolg","Transition wurde erfolgreich hinzugefügt.","success")},z=t=>{u(i.filter(s=>s.id!==t))},O=t=>{navigator.clipboard.writeText(t),k(!0),setTimeout(()=>k(!1),2e3),a("Erfolg","Status-Maschine Code wurde kopiert!","success")},N=()=>{const t=(m==null?void 0:m.name)||"Entity",s=l.map(n=>`    ${n} = '${n}',`).join(`
`),x=i.map(n=>{const P=n.requiredRole?` && userRole === '${n.requiredRole}'`:"";return`        if (from === ${t}Status.${n.fromState} && to === ${t}Status.${n.toState}${P}) return true;`}).join(`
`);return`/**
 * Automatisch generierter Lifecycle State Machine Validator für die Tabelle [${t}]
 * Erstellt Enums, Transition-Validierungen und Event-Hooks für das Backend.
 */

export enum ${t}Status {
${s}
}

export interface TransitionContext {
    userId: string;
    userRole?: string;
    timestamp: number;
}

export class ${t}LifecycleManager {
    
    /**
     * Prüft, ob eine Transition von einem Zustand in einen anderen erlaubt ist
     */
    public static isValidTransition(
        from: ${t}Status, 
        to: ${t}Status, 
        userRole?: string
    ): boolean {
        // Gleicher Zustand ist immer erlaubt (No-Op)
        if (from === to) return true;

${x||"        // Keine Transitionen konfiguriert"}

        return false;
    }

    /**
     * Führt die Transition aus und triggert registrierte Hooks/Events
     */
    public static async transitionEntity(
        entityId: string,
        fromState: ${t}Status,
        toState: ${t}Status,
        context: TransitionContext,
        onUpdateDatabase: (id: string, nextState: ${t}Status) => Promise<void>
    ): Promise<{ success: boolean; message: string }> {
        
        // 1. Guard checken
        const allowed = this.isValidTransition(fromState, toState, context.userRole);
        if (!allowed) {
            return { 
                success: false, 
                message: \`Transition von \${fromState} nach \${toState} ist nicht erlaubt oder unzureichende Rechte (\${context.userRole || 'GUEST'}).\` 
            };
        }

        try {
            // 2. Pre-Transition Hook auslösen
            await this.onBeforeTransition(entityId, fromState, toState, context);

            // 3. Status in DB persistent updaten
            await onUpdateDatabase(entityId, toState);

            // 4. Post-Transition Hook auslösen
            await this.onAfterTransition(entityId, fromState, toState, context);

            return { success: true, message: 'Status erfolgreich aktualisiert' };
        } catch (error: any) {
            return { success: false, message: \`Hook Fehler: \${error.message}\` };
        }
    }

    /**
     * Event Trigger vor dem Speichern in der Datenbank
     */
    private static async onBeforeTransition(entityId: string, from: ${t}Status, to: ${t}Status, ctx: TransitionContext) {
        console.log(\`[BEFORE_TRANSITION] Entity \${entityId} wechselt von \${from} zu \${to} durch User \${ctx.userId}\`);
        // Hier können Sie Validierungen oder externe API-Schnittstellen einbauen
    }

    /**
     * Event Trigger nach erfolgreichem Datenbank-Commit
     */
    private static async onAfterTransition(entityId: string, from: ${t}Status, to: ${t}Status, ctx: TransitionContext) {
        console.log(\`[AFTER_TRANSITION] Entity \${entityId} hat erfolgreich auf \${to} gewechselt.\`);
        // Ideal für Email-Benachrichtigungen, Slack Webhooks, Audit Logs, etc.
    }
}`};return e.jsxs("div",{className:"h-full flex flex-col bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800",children:[e.jsxs("div",{className:"p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700",children:[e.jsxs("h2",{className:"text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2",children:[e.jsx(Z,{size:20,className:"text-purple-500"})," Visual State Machine (Lifecycle Designer)"]}),e.jsx("p",{className:"text-xs text-slate-500",children:"Definieren Sie Zustände, erlaubte Zustandsübergänge und Zugriffsberechtigungen für Geschäfts-Entitäten."})]}),e.jsxs("div",{className:"flex-1 overflow-hidden flex flex-col md:flex-row",children:[e.jsxs("div",{className:"flex-1 overflow-y-auto p-4 md:p-6 space-y-6",children:[e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm",children:[e.jsxs("h3",{className:"text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5",children:[e.jsx(F,{size:16,className:"text-indigo-500"})," Ziel-Modell & Tabellenauswahl"]}),e.jsxs("div",{className:"grid grid-cols-2 gap-4",children:[e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1",children:"Entity-Tabelle"}),e.jsx("select",{value:p,onChange:t=>E(t.target.value),className:"w-full text-xs border p-2 rounded bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white",children:o.map(t=>e.jsx("option",{value:t.id,children:t.name},t.id))})]}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1",children:"Status Feldname"}),e.jsx("input",{type:"text",value:y,onChange:t=>R(t.target.value),className:"w-full text-xs font-mono border p-2 rounded bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white",placeholder:"z.B. status"})]})]})]}),e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm",children:[e.jsxs("div",{className:"flex justify-between items-center border-b border-slate-100 dark:border-slate-700 pb-2",children:[e.jsxs("h3",{className:"text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5",children:[e.jsx(G,{size:16,className:"text-purple-500"})," Definierte Zustände (States)"]}),e.jsxs("div",{className:"flex gap-1.5 items-center",children:[e.jsx("input",{type:"text",placeholder:"Status-Name",value:f,onChange:t=>g(t.target.value),className:"text-xs font-mono border p-1 rounded bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 dark:text-white"}),e.jsxs("button",{onClick:I,className:"text-[10px] flex items-center gap-1 bg-purple-50 text-purple-700 hover:bg-purple-100 px-2 py-1 rounded font-semibold dark:bg-purple-900/30 dark:text-purple-300",children:[e.jsx(w,{size:10})," Add State"]})]})]}),e.jsx("div",{className:"flex flex-wrap gap-2",children:l.map(t=>e.jsxs("div",{className:"flex items-center gap-1.5 bg-purple-50 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300 px-2.5 py-1.5 rounded-lg border border-purple-100 dark:border-purple-900 text-xs font-bold font-mono",children:[e.jsx("span",{children:t}),e.jsx("button",{onClick:()=>D(t),className:"text-purple-400 hover:text-red-500 font-normal",children:"×"})]},t))})]}),e.jsxs("div",{className:"bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm",children:[e.jsxs("h3",{className:"text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5",children:[e.jsx(b,{size:16,className:"text-emerald-500"})," Erlaubte Zustandsübergänge (Transitionen)"]}),e.jsxs("div",{className:"grid grid-cols-4 gap-3 items-end p-3 rounded-lg border border-slate-100 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-900",children:[e.jsxs("div",{children:[e.jsx("label",{className:"block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1",children:"Von Zustand"}),e.jsx("select",{value:d,onChange:t=>T(t.target.value),className:"w-full text-xs border p-1.5 rounded bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 dark:text-white",children:l.map(t=>e.jsx("option",{value:t,children:t},t))})]}),e.jsx("div",{className:"flex justify-center pb-2 text-slate-400",children:e.jsx(b,{size:16})}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1",children:"Zu Zustand"}),e.jsx("select",{value:c,onChange:t=>$(t.target.value),className:"w-full text-xs border p-1.5 rounded bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 dark:text-white",children:l.map(t=>e.jsx("option",{value:t,children:t},t))})]}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1",children:"Rolle (Optional)"}),e.jsxs("div",{className:"flex gap-2",children:[e.jsxs("select",{value:S,onChange:t=>C(t.target.value),className:"w-full text-xs border p-1.5 rounded bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 dark:text-white",children:[e.jsx("option",{value:"",children:"Jeder"}),e.jsx("option",{value:"ADMIN",children:"ADMIN"}),e.jsx("option",{value:"MANAGER",children:"MANAGER"}),e.jsx("option",{value:"USER",children:"USER"})]}),e.jsxs("button",{onClick:A,className:"bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded flex items-center gap-1",children:[e.jsx(w,{size:12})," Hinzufügen"]})]})]})]}),e.jsx("div",{className:"space-y-1",children:i.map(t=>e.jsxs("div",{className:"flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-xs font-mono",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("span",{className:"font-bold text-slate-700 dark:text-slate-300",children:t.fromState}),e.jsx(b,{size:12,className:"text-slate-400"}),e.jsx("span",{className:"font-bold text-slate-700 dark:text-slate-300",children:t.toState}),t.requiredRole&&e.jsxs("span",{className:"ml-4 px-1.5 py-0.5 bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300 rounded text-[9px] font-bold",children:["Role: ",t.requiredRole]})]}),e.jsx("button",{onClick:()=>z(t.id),className:"text-slate-400 hover:text-red-500 p-1",children:e.jsx(L,{size:12})})]},t.id))})]})]}),e.jsxs("div",{className:"w-full md:w-[480px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col overflow-hidden text-slate-300 h-full",children:[e.jsxs("div",{className:"p-3 bg-slate-950 border-b border-slate-800 flex justify-between items-center shrink-0",children:[e.jsxs("span",{className:"text-xs font-bold text-slate-400 flex items-center gap-1.5",children:[e.jsx(U,{size:14,className:"text-purple-500"})," Generierter TypeScript-Code"]}),e.jsxs("button",{onClick:()=>O(N()),className:"text-xs flex items-center gap-1 hover:text-white text-slate-400",children:[j?e.jsx(V,{size:14,className:"text-emerald-400"}):e.jsx(B,{size:14})," ",e.jsx("span",{children:j?"Kopiert!":"Kopieren"})]})]}),e.jsx("div",{className:"flex-grow p-4 overflow-y-auto font-mono text-[11px] leading-relaxed select-all bg-slate-950",children:e.jsx("pre",{className:"whitespace-pre",children:N()})})]})]})]})};export{Y as LifecycleDesigner};
