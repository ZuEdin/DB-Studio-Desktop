import{u as N,j as e,ak as k,a8 as y,X as _,Q as b,aO as C,C as D,aj as P,M as B}from"./index-CAfJYjae.js";import{a as m}from"./vendor-monaco-0VxFDmV6.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";class ${static generateDesktopPackage(t){return t.engine==="tauri"?this.generateTauriFiles(t):this.generateElectronFiles(t)}static generateTauriFiles(t){const n={$schema:"https://schema.tauri.app/config/2",productName:t.appName,version:t.version,identifier:t.bundleIdentifier,build:{beforeDevCommand:"npm run dev",devUrl:"http://localhost:3000",beforeBuildCommand:"npm run build",frontendDist:"../dist"},app:{windows:[{title:t.windowTitle,width:t.width,height:t.height,resizable:t.resizable,fullscreen:!1}],security:{csp:null}},bundle:{active:!0,targets:"all",icon:["icons/32x32.png","icons/128x128.png","icons/128x128@2x.png","icons/icon.icns","icons/icon.ico"]}},r=`[package]
name = "${t.appName.toLowerCase().replace(/[^a-z0-9]/g,"_")}"
version = "${t.version}"
description = "${t.appName} - Native Enterprise Desktop Client"
authors = ["DB Studio Pro Architecture Team"]
edition = "2021"

[lib]
name = "${t.appName.toLowerCase().replace(/[^a-z0-9]/g,"_")}_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2.0.0", features = [] }

[dependencies]
tauri = { version = "2.0.0", features = ["tray-icon"] }
tauri-plugin-shell = "2.0.0"
tauri-plugin-fs = "2.0.0"
tauri-plugin-dialog = "2.0.0"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
`,s=`// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

// GAEB / DATANORM Direct File Stream Command
#[tauri::command]
fn read_enterprise_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_system_hardware_info() -> serde_json::Value {
    serde_json::json!({
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "version": "${t.version}",
        "engine": "Tauri 2.0 (Rust)",
        "offlineCapable": true
    })
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_enterprise_file,
            get_system_hardware_info
        ])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten der Tauri 2.0 Desktop-Anwendung");
}
`,i=`name: 🚀 1-Klick Desktop Release (Windows .msi & macOS .dmg)

on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

jobs:
  release:
    permissions:
      contents: write
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: 'windows-latest'
            args: '--target x86_64-pc-windows-msvc'
          - platform: 'macos-latest'
            args: '--target universal-apple-darwin'
          - platform: 'ubuntu-22.04'
            args: ''

    runs-on: \${{ matrix.platform }}
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Rust Stable
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: \${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin,x86_64-apple-darwin' || '' }}

      - name: Install Linux Dependencies (Ubuntu only)
        if: matrix.platform == 'ubuntu-22.04'
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf

      - name: Install Frontend Dependencies
        run: npm ci

      - name: Build Desktop Binaries via Tauri Action
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        with:
          tagName: v\${{ github.ref_name }}
          releaseName: '${t.appName} v__VERSION__'
          releaseBody: 'Automatisch generiertes Enterprise Desktop Release für Windows (.msi / .exe), macOS (.dmg) und Linux (.AppImage).'
          releaseDraft: false
          prerelease: false
          args: \${{ matrix.args }}
`;return[{filePath:"src-tauri/tauri.conf.json",description:"Tauri 2.0 Hauptkonfiguration",code:JSON.stringify(n,null,2)},{filePath:"src-tauri/Cargo.toml",description:"Rust Paket- & Dependency-Definition",code:r},{filePath:"src-tauri/src/main.rs",description:"Rust Native Entrypoint & System-Bridge",code:s},{filePath:".github/workflows/desktop-release.yml",description:"Automatisierte GitHub Actions Multi-OS CI/CD Build-Pipeline",code:i}]}static generateElectronFiles(t){const n=`import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: '${t.windowTitle}',
    width: ${t.width},
    height: ${t.height},
    resizable: ${t.resizable},
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
    icon: path.join(__dirname, '../assets/icon.png'),
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Native IPC Bridges for GAEB / File Systems
ipcMain.handle('read-local-file', async (_event, filePath: string) => {
  try {
    return await fs.promises.readFile(filePath, 'utf-8');
  } catch (err: any) {
    throw new Error('Datei konnte nicht gelesen werden: ' + err.message);
  }
});

ipcMain.handle('select-file-dialog', async (_event, filters: any[]) => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: filters || [{ name: 'Alle Dateien', extensions: ['*'] }],
  });
  return result.filePaths[0] || null;
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
`,r=`import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronBridge', {
  platform: process.platform,
  version: '${t.version}',
  readLocalFile: (filePath: string) => ipcRenderer.invoke('read-local-file', filePath),
  selectFileDialog: (filters?: any[]) => ipcRenderer.invoke('select-file-dialog', filters),
  isDesktop: true,
});
`,s=`appId: ${t.bundleIdentifier}
productName: "${t.appName}"
copyright: "Copyright © 2026 ${t.appName} Inc."
directories:
  output: release
  buildResources: build
files:
  - dist/**/*
  - electron/**/*
win:
  target:
    - target: nsis
      arch:
        - x64
        - arm64
    - target: msi
      arch:
        - x64
  icon: assets/icon.ico
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: always
mac:
  target:
    - target: dmg
      arch:
        - universal
    - target: zip
  icon: assets/icon.icns
  category: public.app-category.business
linux:
  target:
    - AppImage
    - deb
  category: Office
`,i=JSON.stringify({name:t.appName.toLowerCase().replace(/[^a-z0-9]/g,"-"),version:t.version,main:"electron/dist/main.js",scripts:{"electron:dev":'concurrently "npm run dev" "wait-on http://localhost:3000 && electron ."',"electron:build":"npm run build && electron-builder"},devDependencies:{electron:"^34.0.0","electron-builder":"^25.1.8",concurrently:"^9.1.0","wait-on":"^8.0.0"}},null,2);return[{filePath:"electron/main.ts",description:"Electron Main Process (Node.js & Native Bridge)",code:n},{filePath:"electron/preload.ts",description:"Sichere ContextBridge Preload-Datei",code:r},{filePath:"electron-builder.yml",description:"Electron-Builder Konfiguration (.exe, .msi, .dmg)",code:s},{filePath:"package.desktop.json",description:"Desktop npm Scripts & Abhängigkeiten",code:i}]}}const F=({isOpen:x,onClose:t,onShowToast:n})=>{const{projectName:r}=N(),[s,i]=m.useState({appName:r?`${r} Desktop`:"Enterprise Calc & Estimation Studio",bundleIdentifier:"com.enterprisestudio.app",version:"1.0.0",engine:"tauri",windowTitle:r?`${r} - Enterprise Edition`:"Enterprise Estimation Studio",width:1400,height:900,resizable:!0,enableNativeFs:!0,enablePrinter:!0,enableAutoUpdate:!0}),[d,w]=m.useState(""),[h,g]=m.useState(!1);if(!x)return null;const l=$.generateDesktopPackage(s),o=l.find(a=>a.filePath===d)||l[0],v=()=>{o&&(navigator.clipboard.writeText(o.code),g(!0),n&&n(`"${o.filePath}" kopiert!`,"success"),setTimeout(()=>g(!1),2e3))},j=()=>{const a=l.map(u=>`// ==========================================================================
// PATH: ${u.filePath} (${u.description})
// ==========================================================================

${u.code}
`).join(`

`),c=new Blob([a],{type:"text/plain;charset=utf-8"}),f=URL.createObjectURL(c),p=document.createElement("a");p.href=f,p.download=`${s.appName.replace(/\s+/g,"_")}-${s.engine.toUpperCase()}-DesktopConfig.txt`,p.click(),URL.revokeObjectURL(f),n&&n("Desktop-Konfiguration exportiert!","success")};return e.jsx("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200",children:e.jsxs("div",{className:"bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden text-slate-100",children:[e.jsxs("div",{className:"flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"p-2.5 rounded-lg bg-teal-600/20 text-teal-400 border border-teal-500/30",children:e.jsx(k,{size:22})}),e.jsxs("div",{children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("h2",{className:"text-lg font-bold text-white tracking-tight",children:"1-Klick Desktop Wrapper Generator (Tauri 2.0 & Electron)"}),e.jsx("span",{className:"text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30",children:"Windows (.msi/.exe) • macOS (.dmg) • Linux"})]}),e.jsx("p",{className:"text-xs text-slate-400",children:"Transformiert die Web-App in eine native Desktop-Anwendung mit vollem Offline-Dateisystem-Zugriff für GAEB/Datanorm"})]})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsxs("button",{onClick:j,className:"flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold shadow-md transition-colors cursor-pointer",children:[e.jsx(y,{size:14}),"Konfiguration herunterladen"]}),e.jsx("button",{onClick:t,className:"p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer",children:e.jsx(_,{size:18})})]})]}),e.jsxs("div",{className:"flex-1 flex overflow-hidden",children:[e.jsxs("div",{className:"w-80 border-r border-slate-800 bg-slate-950/50 flex flex-col overflow-y-auto p-4 space-y-5",children:[e.jsxs("div",{children:[e.jsx("label",{className:"text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2",children:"Desktop Engine & Runtime"}),e.jsxs("div",{className:"grid grid-cols-2 gap-2",children:[e.jsxs("button",{onClick:()=>i({...s,engine:"tauri"}),className:`p-2.5 rounded-lg border text-left flex flex-col transition-all cursor-pointer ${s.engine==="tauri"?"bg-teal-600/20 border-teal-500 text-white":"bg-slate-900 border-slate-800 text-slate-400 hover:text-white"}`,children:[e.jsxs("div",{className:"flex items-center justify-between w-full",children:[e.jsx("span",{className:"font-bold text-xs",children:"Tauri 2.0"}),s.engine==="tauri"&&e.jsx(b,{size:13,className:"text-teal-400"})]}),e.jsx("span",{className:"text-[10px] text-slate-400 mt-1",children:"Rust-basiert (~5MB, extrem schnell)"})]}),e.jsxs("button",{onClick:()=>i({...s,engine:"electron"}),className:`p-2.5 rounded-lg border text-left flex flex-col transition-all cursor-pointer ${s.engine==="electron"?"bg-teal-600/20 border-teal-500 text-white":"bg-slate-900 border-slate-800 text-slate-400 hover:text-white"}`,children:[e.jsxs("div",{className:"flex items-center justify-between w-full",children:[e.jsx("span",{className:"font-bold text-xs",children:"Electron 34"}),s.engine==="electron"&&e.jsx(b,{size:13,className:"text-teal-400"})]}),e.jsx("span",{className:"text-[10px] text-slate-400 mt-1",children:"Node.js Main Process & IPC"})]})]})]}),e.jsxs("div",{className:"space-y-3 text-xs",children:[e.jsxs("div",{children:[e.jsx("span",{className:"text-slate-400 block mb-1",children:"App Name:"}),e.jsx("input",{type:"text",value:s.appName,onChange:a=>i({...s,appName:a.target.value}),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs focus:border-teal-500 outline-none"})]}),e.jsxs("div",{children:[e.jsx("span",{className:"text-slate-400 block mb-1",children:"Bundle ID:"}),e.jsx("input",{type:"text",value:s.bundleIdentifier,onChange:a=>i({...s,bundleIdentifier:a.target.value}),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono text-xs focus:border-teal-500 outline-none"})]}),e.jsxs("div",{className:"grid grid-cols-2 gap-2",children:[e.jsxs("div",{children:[e.jsx("span",{className:"text-slate-400 block mb-1",children:"Breite (px):"}),e.jsx("input",{type:"number",value:s.width,onChange:a=>i({...s,width:parseInt(a.target.value)||1200}),className:"w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-white text-xs outline-none"})]}),e.jsxs("div",{children:[e.jsx("span",{className:"text-slate-400 block mb-1",children:"Höhe (px):"}),e.jsx("input",{type:"number",value:s.height,onChange:a=>i({...s,height:parseInt(a.target.value)||800}),className:"w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-white text-xs outline-none"})]})]}),e.jsxs("div",{className:"pt-2 border-t border-slate-800/80 space-y-2",children:[e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:s.enableNativeFs,onChange:a=>i({...s,enableNativeFs:a.target.checked}),className:"rounded border-slate-700 text-teal-600 bg-slate-800"}),e.jsx("span",{className:"text-slate-300",children:"Natives Dateisystem (GAEB/Datanorm)"})]}),e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:s.enableAutoUpdate,onChange:a=>i({...s,enableAutoUpdate:a.target.checked}),className:"rounded border-slate-700 text-teal-600 bg-slate-800"}),e.jsx("span",{className:"text-slate-300",children:"Auto-Update & CI/CD Pipeline"})]})]})]}),e.jsxs("div",{className:"flex-1 flex flex-col min-h-0 pt-2 border-t border-slate-800",children:[e.jsxs("label",{className:"text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2",children:["Paketdateien (",l.length,")"]}),e.jsx("div",{className:"flex-1 overflow-y-auto space-y-1 pr-1",children:l.map(a=>{const c=d===a.filePath||!d&&a===l[0];return e.jsx("button",{onClick:()=>w(a.filePath),className:`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${c?"bg-teal-600/30 text-teal-200 border border-teal-500/40 font-medium":"hover:bg-slate-800/60 text-slate-400 hover:text-slate-200"}`,children:e.jsxs("div",{className:"flex items-center gap-2 truncate",children:[e.jsx(C,{size:14,className:c?"text-teal-400":"text-slate-500"}),e.jsx("span",{className:"truncate",children:a.filePath})]})},a.filePath)})})]})]}),e.jsxs("div",{className:"flex-1 flex flex-col bg-slate-950 overflow-hidden",children:[e.jsxs("div",{className:"flex items-center justify-between px-5 py-2.5 border-b border-slate-800/80 bg-slate-900/50",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("span",{className:"font-mono text-xs text-teal-300 font-semibold",children:o.filePath}),e.jsxs("span",{className:"text-xs text-slate-500",children:["— ",o.description]})]}),e.jsxs("button",{onClick:v,className:"flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs transition-colors cursor-pointer",children:[h?e.jsx(D,{size:13,className:"text-emerald-400"}):e.jsx(P,{size:13}),e.jsx("span",{children:h?"Kopiert!":"Code kopieren"})]})]}),e.jsx("div",{className:"flex-1 p-4 overflow-auto font-mono text-xs text-slate-200 bg-[#0d1117] leading-relaxed",children:e.jsx("pre",{children:e.jsx("code",{children:o.code})})}),e.jsxs("div",{className:"px-5 py-2.5 border-t border-slate-800/80 bg-slate-950 flex items-center justify-between text-xs text-slate-400",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx(B,{size:14,className:"text-teal-400"}),e.jsx("span",{children:"Build-Befehl:"}),e.jsx("code",{className:"bg-slate-800 px-2 py-0.5 rounded text-teal-300 font-mono text-[11px]",children:s.engine==="tauri"?"npm run tauri build":"npm run electron:build"})]}),e.jsx("span",{className:"text-emerald-400 font-medium",children:"Bereit für Windows/macOS Installer"})]})]})]})]})})};export{F as DesktopPackageModal};
