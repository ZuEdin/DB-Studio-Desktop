import{u as v,j as e,cB as N,X as C,Q as S,aN as y,M as w,C as P,ai as D,a8 as k,d5 as h}from"./index-CMtEgSQx.js";import{a as p}from"./vendor-monaco-0VxFDmV6.js";import{C as M}from"./camera-PNpjaSLN.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";class T{static generateCapacitorProject(o="DBStudioCompanion",n="com.dbstudio.companion"){const s=[],l={appId:n,appName:o,webDir:"dist",server:{androidScheme:"https"},plugins:{CapacitorSQLite:{iosDatabaseLocation:"Library/CapacitorDatabase",iosIsEncryption:!1,androidIsEncryption:!1},Camera:{permissions:["camera","photos"]}}};s.push({filePath:"capacitor.config.json",language:"json",content:JSON.stringify(l,null,2),description:"Capacitor 6 Konfiguration mit SQLite- & Kamera-Rechten"});const c={name:n.toLowerCase(),version:"1.0.0",private:!0,scripts:{build:"vite build","cap:sync":"cap sync","cap:android":"cap run android","cap:ios":"cap run ios"},dependencies:{"@capacitor/core":"^6.0.0","@capacitor/android":"^6.0.0","@capacitor/ios":"^6.0.0","@capacitor/camera":"^6.0.0","@capacitor-community/sqlite":"^6.0.0","@capacitor/geolocation":"^6.0.0",react:"^18.3.1","react-dom":"^18.3.1"},devDependencies:{"@capacitor/cli":"^6.0.0",typescript:"^5.4.5",vite:"^5.2.11"}};s.push({filePath:"package.json",language:"json",content:JSON.stringify(c,null,2),description:"NPM Abhängigkeiten für Capacitor Mobile Build"}),s.push({filePath:"src/services/nativeCameraService.ts",language:"typescript",content:`// Native Mobile Camera & Offline Photo Storage Service
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export interface CapturedConstructionPhoto {
  id: string;
  dataUrl: string;
  timestamp: string;
  latitude?: number;
  longitude?: number;
  note?: string;
}

export async function takeConstructionPhoto(): Promise<CapturedConstructionPhoto> {
  const photo = await Camera.getPhoto({
    quality: 80,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Camera,
  });

  return {
    id: 'photo_' + Date.now(),
    dataUrl: photo.dataUrl || '',
    timestamp: new Date().toISOString(),
  };
}
`,description:"Nativer Foto- & Mängelerfassungs-Service für Baustellen-Tablets"});const m={build:{beforeDevCommand:"npm run dev",beforeBuildCommand:"npm run build",devUrl:"http://localhost:3000",frontendDist:"../dist"},package:{name:o.toLowerCase(),version:"1.0.0"},tauri:{allowlist:{all:!1,fs:{all:!0,scope:["$APPDATA/*","$DOCUMENT/*"]},dialog:{all:!0}},bundle:{active:!0,identifier:n,icon:["icons/icon.png"]}}};return s.push({filePath:"src-tauri/tauri.conf.json",language:"json",content:JSON.stringify(m,null,2),description:"Tauri 2.0 Rust Desktop & Mobile Konfiguration"}),s.push({filePath:"MOBILE_BUILD_GUIDE.md",language:"markdown",content:`# Mobile Companion Build & Deployment Anleitung

## Schritt 1: Projekt-Dateien einrichten
1. Speichern Sie alle generierten Dateien in einem neuen Projektordner.
2. Führen Sie im Terminal aus:
   \`\`\`bash
   npm install
   npm run build
   \`\`\`

## Schritt 2: Android Plattform hinzufügen
\`\`\`bash
npx cap add android
npx cap sync
npx cap open android
\`\`\`
*In Android Studio: Klick auf "Run" zum Starten auf dem Baustellen-Tablet oder Emulator.*

## Schritt 3: iOS Plattform hinzufügen (macOS)
\`\`\`bash
npx cap add ios
npx cap sync
npx cap open ios
\`\`\`
`,description:"Schritt-für-Schritt Build-Anleitung für Android & iOS"}),s}}const R=({isOpen:f,onClose:o})=>{v();const[n,s]=p.useState(0),[l,c]=p.useState(!1),[x,m]=p.useState("DBStudioMobile"),[u,g]=p.useState("de.handwerk.dbstudio");if(!f)return null;const d=T.generateCapacitorProject(x,u),t=d[n]||d[0],b=()=>{t&&h.getState().requireConfirmation(`Mobile Code-Kopie (${t.filePath})`,()=>{navigator.clipboard.writeText(t.content),c(!0),setTimeout(()=>c(!1),2e3)})},j=()=>{t&&h.getState().requireConfirmation(`Mobile Datei-Export (${t.filePath})`,()=>{const a=new Blob([t.content],{type:"text/plain;charset=utf-8"}),r=URL.createObjectURL(a),i=document.createElement("a");i.href=r,i.download=t.filePath.split("/").pop()||"file.txt",document.body.appendChild(i),i.click(),document.body.removeChild(i),URL.revokeObjectURL(r)})};return e.jsx("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none",children:e.jsxs("div",{className:"bg-slate-900 border border-slate-700 w-full max-w-5xl h-[86vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-200",children:[e.jsxs("div",{className:"px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400",children:e.jsx(N,{size:22})}),e.jsxs("div",{children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("h2",{className:"text-base font-bold text-white",children:"Native Mobile Companion Scaffolding (Capacitor & Tauri)"}),e.jsx("span",{className:"text-[10px] font-mono bg-orange-950 text-orange-300 px-2 py-0.5 rounded border border-orange-800 font-bold",children:"iOS & Android Ready"})]}),e.jsx("p",{className:"text-xs text-slate-400",children:"1-Klick Scaffolding für Baustellen-Tablets mit nativer Kamera, Geolocation und Offline-SQLite."})]})]}),e.jsx("button",{onClick:o,className:"p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer",children:e.jsx(C,{size:18})})]}),e.jsxs("div",{className:"px-6 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsxs("div",{className:"flex items-center gap-1.5",children:[e.jsx("span",{className:"text-slate-400",children:"App Name:"}),e.jsx("input",{type:"text",value:x,onChange:a=>m(a.target.value),className:"bg-slate-950 border border-slate-800 rounded px-2 py-1 text-white font-mono text-xs w-36 outline-none"})]}),e.jsxs("div",{className:"flex items-center gap-1.5",children:[e.jsx("span",{className:"text-slate-400",children:"Bundle ID:"}),e.jsx("input",{type:"text",value:u,onChange:a=>g(a.target.value),className:"bg-slate-950 border border-slate-800 rounded px-2 py-1 text-white font-mono text-xs w-44 outline-none"})]})]}),e.jsxs("div",{className:"flex items-center gap-2 text-emerald-400 font-bold",children:[e.jsx(S,{size:15}),e.jsx("span",{children:"Capacitor 6 + Tauri 2.0 konfiguriert"})]})]}),e.jsxs("div",{className:"flex-1 flex overflow-hidden",children:[e.jsxs("div",{className:"w-72 bg-slate-950/80 border-r border-slate-800 p-4 flex flex-col justify-between",children:[e.jsxs("div",{className:"space-y-3",children:[e.jsxs("div",{className:"text-[11px] font-bold uppercase text-slate-400",children:["Scaffolding-Dateien (",d.length,")"]}),e.jsx("div",{className:"space-y-1.5",children:d.map((a,r)=>e.jsxs("button",{onClick:()=>s(r),className:`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold text-left transition-all cursor-pointer ${n===r?"bg-orange-600/30 text-orange-300 border border-orange-500/50":"bg-slate-900 text-slate-400 hover:text-white"}`,children:[e.jsxs("div",{className:"flex items-center gap-2 truncate",children:[e.jsx(y,{size:14}),e.jsx("span",{className:"truncate",children:a.filePath})]}),e.jsx("span",{className:"text-[10px] font-mono uppercase bg-slate-800 px-1 rounded",children:a.language})]},a.filePath))})]}),e.jsxs("div",{className:"p-3 bg-slate-900 rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1",children:[e.jsxs("div",{className:"font-bold text-slate-300 flex items-center gap-1.5",children:[e.jsx(M,{size:13,className:"text-orange-400"}),e.jsx("span",{children:"Hardware-Features"})]}),e.jsx("div",{children:"• Native Kamera & Foto-Kompression"}),e.jsx("div",{children:"• Offline SQLite Storage"}),e.jsx("div",{children:"• GPS / Geolocation für Baustellen"})]})]}),e.jsxs("div",{className:"flex-1 flex flex-col bg-slate-950 overflow-hidden",children:[e.jsxs("div",{className:"px-5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx(w,{size:14,className:"text-orange-400"}),e.jsx("span",{className:"text-xs font-mono font-bold text-white",children:t==null?void 0:t.filePath}),(t==null?void 0:t.description)&&e.jsxs("span",{className:"text-xs text-slate-400 font-normal",children:["— ",t.description]})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsxs("button",{onClick:b,className:"flex items-center gap-1 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold cursor-pointer",children:[l?e.jsx(P,{size:13,className:"text-emerald-400"}):e.jsx(D,{size:13}),e.jsx("span",{children:l?"Kopiert":"Kopieren"})]}),e.jsxs("button",{onClick:j,className:"flex items-center gap-1 px-3 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-bold cursor-pointer",children:[e.jsx(k,{size:13}),e.jsx("span",{children:"Datei herunterladen"})]})]})]}),e.jsx("div",{className:"flex-1 p-5 overflow-auto",children:e.jsx("pre",{className:"font-mono text-xs text-orange-200 leading-relaxed",children:t==null?void 0:t.content})})]})]})]})})};export{R as MobileWrapperExportModal};
