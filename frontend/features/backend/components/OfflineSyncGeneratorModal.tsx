import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, BackendConfig, VirtualFile, DbType } from '../../../types/index';
import { 
  X, RefreshCw, Database, Server, HardDrive, Shield, Check, 
  Copy, Download, Zap, Terminal, Sparkles, FileText, CheckCircle2, 
  Layers, ArrowRight, Clock, Trash2, GitMerge, AlertCircle, Laptop
} from 'lucide-react';
import Editor from '@monaco-editor/react';
import JSZip from 'jszip';
import { 
  generateOfflineSyncFiles, 
  OfflineSyncOptions, 
  DEFAULT_OFFLINE_SYNC_OPTIONS,
  enrichTableWithSyncFields,
  getSyncMetadataFields
} from '../../../utils/generators/offlineSyncGenerator';

interface OfflineSyncGeneratorModalProps {
  tables: Table[];
  backendConfig: BackendConfig;
  onUpdateTables: (tables: Table[]) => void;
  onSaveConfig: (config: BackendConfig) => void;
  onClose: () => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
  addToast?: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export const OfflineSyncGeneratorModal: React.FC<OfflineSyncGeneratorModalProps> = ({
  tables,
  backendConfig,
  onUpdateTables,
  onSaveConfig,
  onClose,
  showMessage,
  addToast
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'config' | 'code' | 'architecture'>('config');
  
  // Local Config State
  const [options, setOptions] = useState<OfflineSyncOptions>({
    ...DEFAULT_OFFLINE_SYNC_OPTIONS,
    ...(backendConfig.offlineSync || {}),
    ...(backendConfig.deploymentConfig?.offlineSync || {})
  });

  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [isCopied, setIsCopied] = useState(false);

  // Generate virtual sync files dynamically based on current options
  const generatedFiles: VirtualFile[] = useMemo(() => {
    return generateOfflineSyncFiles(tables, backendConfig, options);
  }, [tables, backendConfig, options]);

  const currentFile = generatedFiles[selectedFileIndex] || generatedFiles[0];

  // Count how many tables already have sync fields
  const syncFields = getSyncMetadataFields(options);
  const tablesWithSyncFieldsCount = useMemo(() => {
    const softDelName = options.softDeleteField.toLowerCase();
    const updatedName = options.updatedAtField.toLowerCase();
    return tables.filter(t => 
      t.fields.some(f => f.name.toLowerCase() === softDelName) &&
      t.fields.some(f => f.name.toLowerCase() === updatedName)
    ).length;
  }, [tables, options]);

  // Handler: Add Sync Fields to all tables in the current project
  const handleAutoInjectFieldsToAllTables = () => {
    const updatedTables = tables.map(t => enrichTableWithSyncFields(t, options));
    onUpdateTables(updatedTables);
    
    if (addToast) {
      addToast(t('dialogText.offlineSyncGenerator.addedSyncColumnsEtcTo', { deleted: options.softDeleteField, updated: options.updatedAtField, total: tables.length }), 'success');
    } else {
      showMessage(t('dialogText.offlineSyncGenerator.success'), t('dialogText.offlineSyncGenerator.addedSyncMetadataToAll', { total: tables.length }), 'success');
    }
  };

  // Handler: Save Options into Project Backend Config
  const handleSave = () => {
    const targetLang = options.remoteBackendType || backendConfig.language;
    const targetDeployment = options.clientTarget === 'tauri' ? 'tauri' : (backendConfig.deploymentConfig?.target || 'offline_sync');
    const newConfig: BackendConfig = {
      ...backendConfig,
      language: targetLang,
      offlineSync: {
        ...options,
        enabled: true
      },
      deploymentConfig: {
        ...(backendConfig.deploymentConfig || { target: targetDeployment }),
        target: targetDeployment,
        offlineSync: {
          ...options,
          enabled: true
        }
      }
    };
    onSaveConfig(newConfig);
    if (addToast) {
      addToast(t('dialogText.offlineSyncGenerator.offlineSyncSavedServer', { server: targetLang.toUpperCase(), client: options.clientTarget === 'tauri' ? 'Tauri (SQLite)' : 'Client' }), 'success');
    } else {
      showMessage(t('dialogText.offlineSyncGenerator.saved'), t('dialogText.offlineSyncGenerator.offlineSyncSettingsSavedServer', { server: targetLang.toUpperCase() }), 'success');
    }
  };

  // Handler: Download All Files as ZIP
  const handleDownloadZip = async () => {
    const zip = new JSZip();
    generatedFiles.forEach(file => {
      const relativePath = file.path.replace(`Backend/${backendConfig.projectName}/offline-sync/`, '');
      zip.file(relativePath, file.content);
    });

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `offline-sync-${backendConfig.projectName.toLowerCase()}.zip`;
    a.click();
    URL.revokeObjectURL(url);

    if (addToast) {
      addToast(t('dialogText.offlineSyncGenerator.offlineSyncPackageZipDownloaded'), 'success');
    }
  };

  const handleCopyCode = () => {
    if (currentFile) {
      navigator.clipboard.writeText(currentFile.content);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  // Close on Escape
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div 
      className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-3 sm:p-6 animate-in fade-in-25 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-6xl border border-slate-300 dark:border-slate-800 overflow-hidden flex flex-col max-h-[min(92vh,800px)] h-full animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 px-6 flex justify-between items-center border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/20 p-2.5 rounded-lg border border-emerald-500/30 text-emerald-400">
              <RefreshCw className="w-5 h-5 animate-spin-reverse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight">{t('backend.offlineSync.title')}</h2>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase">
                  SQLite ➔ MySQL / Cloud
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {t('backend.offlineSync.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadZip}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-semibold transition-colors"
            >
              <Download size={14} className="text-emerald-400" /> {t('backendButtons.zip')}
            </button>
            <button
              onClick={handleSave}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-bold shadow-md shadow-emerald-900/30 transition-all"
            >
              <Check size={14} /> {t('backend.common.save')}
            </button>
            <button 
              onClick={onClose} 
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors ml-2"
              title={t('backend.common.closeEsc')}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-100 dark:bg-slate-950/80 px-6 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('config')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md flex items-center gap-2 transition-colors ${
                activeTab === 'config'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Layers size={14} /> {t('backend.offlineSync.tabConfig')}
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md flex items-center gap-2 transition-colors ${
                activeTab === 'code'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Terminal size={14} /> {t('backend.offlineSync.tabCode', { count: generatedFiles.length })}
            </button>
            <button
              onClick={() => setActiveTab('architecture')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md flex items-center gap-2 transition-colors ${
                activeTab === 'architecture'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <GitMerge size={14} /> {t('backend.offlineSync.tabArch')}
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">{t('dialogText.offlineSyncGenerator.projectTablesWithSyncStatus')}</span>
            <span className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
              tablesWithSyncFieldsCount === tables.length
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            }`}>
              {tablesWithSyncFieldsCount} / {tables.length} {t('dialogText.offlineSyncGenerator.tables')}
            </span>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-hidden">
          {activeTab === 'config' && (
            <div className="p-6 overflow-y-auto h-full space-y-6">
              
              {/* Quick Auto-Inject Banner */}
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="text-emerald-500 w-5 h-5" />
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                      {t('dialogText.offlineSyncGenerator.addMetadataToAllTables')}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                    {t('dialogText.offlineSyncGenerator.addTheRequiredSyncColumns')}<code className="bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">{options.softDeleteField}</code>, <code className="bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">{options.updatedAtField}</code>, <code className="bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">{options.createdAtField}</code>, <code className="bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">{options.syncVersionField}</code>, <code className="bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">{options.clientIdField}</code>{t('dialogText.offlineSyncGenerator.toAllExisting')} {tables.length} {t('dialogText.offlineSyncGenerator.tablesInTheCurrentProject')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoInjectFieldsToAllTables}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-2 shadow-md hover:shadow-lg transition-all shrink-0"
                >
                  <Zap size={15} /> {t('backend.offlineSync.autoInjectBtn')}
                </button>
              </div>

              {/* Grid 2 Columns: Engines & Sync Rules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Column 1: Database Engines & Technologies */}
                <div className="bg-slate-50 dark:bg-slate-950/40 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
                    <Database size={15} className="text-blue-500" /> {t('dialogText.offlineSyncGenerator.remoteBackendAndClientPlatform')}
                  </h4>

                  {/* Remote Sync Backend API Selector */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.remoteSyncBackendApiLanguage')}
                    </label>
                    <select
                      value={options.remoteBackendType || (backendConfig.language === 'php' ? 'php' : backendConfig.language === 'dotnet' ? 'dotnet' : 'dotnet')}
                      onChange={e => {
                        const val = e.target.value as any;
                        setOptions({ ...options, remoteBackendType: val });
                      }}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="dotnet">.NET 10/9/8 C# (SyncController.cs & EF Core)</option>
                      <option value="php">PHP Native (SyncController.php & PDO)</option>
                      <option value="nodejs">Node.js (Express + TypeScript syncApiRoutes.ts)</option>
                      <option value="laravel">PHP Laravel API (SyncController.php)</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {t('dialogText.offlineSyncGenerator.chooseWhetherTheRemoteServer')} <strong>.NET (C#)</strong> {t('dialogText.offlineSyncGenerator.or')} <strong>PHP</strong> {t('dialogText.offlineSyncGenerator.runs')}
                    </p>
                  </div>

                  {/* Client / Desktop Shell Selector */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.clientPlatformDesktopNativeWeb')}
                    </label>
                    <select
                      value={options.clientTarget || (backendConfig.deploymentConfig?.target === 'tauri' ? 'tauri' : 'tauri')}
                      onChange={e => {
                        const val = e.target.value as any;
                        setOptions({ ...options, clientTarget: val });
                      }}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="tauri">Tauri App (Rust + Native SQLite Desktop)</option>
                      <option value="electron">Electron Desktop (Node.js + SQLite3)</option>
                      <option value="browser">Web Browser / PWA (IndexedDB / SQLite WASM)</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {t('dialogText.offlineSyncGenerator.theClientUsesTauriAnd')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.localClientEngineOffline')}
                    </label>
                    <select
                      value={options.localEngine}
                      onChange={e => setOptions({ ...options, localEngine: e.target.value as any })}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="sqlite">SQLite 3 (Standard Desktop / Native / File)</option>
                      <option value="sqlcipher">{t('dialogText.offlineSyncGenerator.sqlcipherAes256EncryptedSqlite')}</option>
                      <option value="indexeddb">IndexedDB / SQLite WASM (Browser Offline Storage)</option>
                      <option value="powersync">PowerSync Edge Engine</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {t('dialogText.offlineSyncGenerator.dataIsStoredLocallyIn')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.remoteCloudServerEngineOnline')}
                    </label>
                    <select
                      value={options.remoteEngine}
                      onChange={e => setOptions({ ...options, remoteEngine: e.target.value as any })}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="mysql">{t('dialogText.offlineSyncGenerator.mysql80InnodbWith')}</option>
                      <option value="mariadb">MariaDB 10.6+</option>
                      <option value="postgres">PostgreSQL 15+ (JSONB & Timestamps)</option>
                      <option value="mssql">Microsoft SQL Server</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {t('dialogText.offlineSyncGenerator.centralCloudServerThatDevices')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.backgroundSyncInterval')}
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min="5"
                        max="3600"
                        value={options.syncIntervalSeconds}
                        onChange={e => setOptions({ ...options, syncIntervalSeconds: parseInt(e.target.value) || 30 })}
                        className="w-24 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-xs font-mono text-center text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-400">{t('dialogText.offlineSyncGenerator.secondsAutomaticallyOnReconnect')}</span>
                    </div>
                  </div>
                </div>

                {/* Column 2: Conflict & Field Names */}
                <div className="bg-slate-50 dark:bg-slate-950/40 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
                    <Shield size={15} className="text-emerald-500" /> {t('dialogText.offlineSyncGenerator.conflictResolutionAndColumns')}
                  </h4>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {t('dialogText.offlineSyncGenerator.conflictResolutionStrategy')}
                    </label>
                    <select
                      value={options.conflictStrategy}
                      onChange={e => setOptions({ ...options, conflictStrategy: e.target.value as any })}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="last_write_wins">{t('dialogText.offlineSyncGenerator.lastWriteWinsLwwUsing')}</option>
                      <option value="server_wins">{t('dialogText.offlineSyncGenerator.serverWins')}</option>
                      <option value="client_wins">{t('dialogText.offlineSyncGenerator.localClientWins')}</option>
                      <option value="manual_review">{t('dialogText.offlineSyncGenerator.crdtRevisionConflictFlagFor')}</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">{t('dialogText.offlineSyncGenerator.softDeleteColumn')}</label>
                      <input
                        type="text"
                        value={options.softDeleteField}
                        onChange={e => setOptions({ ...options, softDeleteField: e.target.value })}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">{t('dialogText.offlineSyncGenerator.updatedTimestamp')}</label>
                      <input
                        type="text"
                        value={options.updatedAtField}
                        onChange={e => setOptions({ ...options, updatedAtField: e.target.value })}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">{t('dialogText.offlineSyncGenerator.createdTimestamp')}</label>
                      <input
                        type="text"
                        value={options.createdAtField}
                        onChange={e => setOptions({ ...options, createdAtField: e.target.value })}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">{t('dialogText.offlineSyncGenerator.revisionCounter')}</label>
                      <input
                        type="text"
                        value={options.syncVersionField}
                        onChange={e => setOptions({ ...options, syncVersionField: e.target.value })}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded p-2 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={options.generateTriggers}
                        onChange={e => setOptions({ ...options, generateTriggers: e.target.checked })}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      {t('dialogText.offlineSyncGenerator.generateAutomaticSqliteTriggersFor')} <code className="font-mono text-blue-600 dark:text-blue-400">{options.updatedAtField}</code> {t('dialogText.offlineSyncGenerator.updates')}
                    </label>
                  </div>
                </div>

              </div>

              {/* Table Sync Overview */}
              <div className="bg-slate-50 dark:bg-slate-950/40 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider">
                  {t('dialogText.offlineSyncGenerator.allSynchronizedProjectTables')}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {tables.map(table => {
                    const hasDeleted = table.fields.some(f => f.name.toLowerCase() === options.softDeleteField.toLowerCase());
                    const hasUpdated = table.fields.some(f => f.name.toLowerCase() === options.updatedAtField.toLowerCase());
                    const isSynced = hasDeleted && hasUpdated;

                    return (
                      <div
                        key={table.id}
                        className="bg-white dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-800 dark:text-slate-100">{table.name}</div>
                          <div className="text-[10px] text-slate-500">{table.fields.length} {t('dialogText.offlineSyncGenerator.columns')}</div>
                        </div>
                        <div>
                          {isSynced ? (
                            <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1">
                              <CheckCircle2 size={11} /> {t('backend.offlineSync.ready')}
                            </span>
                          ) : (
                            <span className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1">
                              <Clock size={11} /> {t('backend.offlineSync.colsMissing')}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {activeTab === 'code' && (
            <div className="flex h-full overflow-hidden">
              
              {/* File Selector Sidebar */}
              <div className="w-80 bg-slate-50 dark:bg-slate-950/60 border-r border-slate-200 dark:border-slate-800 p-3 overflow-y-auto space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1 mb-1">
                  {t('dialogText.offlineSyncGenerator.generatedSyncFiles')}
                </div>
                {generatedFiles.map((file, idx) => {
                  const isSelected = idx === selectedFileIndex;
                  const filename = file.path.split('/').pop();
                  return (
                    <button
                      key={file.path}
                      onClick={() => setSelectedFileIndex(idx)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2.5 transition-all ${
                        isSelected
                          ? 'bg-blue-600 text-white font-bold shadow-sm'
                          : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <FileText size={14} className={isSelected ? 'text-white' : 'text-blue-500'} />
                      <div className="truncate flex-1">
                        <div className="truncate">{filename}</div>
                        <div className={`text-[9px] truncate ${isSelected ? 'text-blue-100' : 'text-slate-400'}`}>
                          {file.language.toUpperCase()} • {file.content.split('\n').length} {t('backendButtons.lines')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Code Viewer */}
              <div className="flex-1 flex flex-col bg-slate-900">
                <div className="p-3 px-4 bg-slate-950 border-b border-slate-800 flex justify-between items-center text-xs text-slate-300">
                  <div className="font-mono text-emerald-400 flex items-center gap-2">
                    <span>{currentFile?.path}</span>
                  </div>
                  <button
                    onClick={handleCopyCode}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs px-2.5 py-1 rounded flex items-center gap-1.5 font-semibold transition-colors"
                  >
                    {isCopied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    {isCopied ? t('backend.common.copied') : t('backend.offlineSync.copyCode')}
                  </button>
                </div>
                <div className="flex-1">
                  <Editor
                    height="100%"
                    language={currentFile?.language || 'sql'}
                    theme="vs-dark"
                    value={currentFile?.content || ''}
                    options={{
                      readOnly: true,
                      minimap: { enabled: false },
                      fontSize: 12,
                      wordWrap: 'on',
                      scrollBeyondLastLine: false,
                    }}
                  />
                </div>
              </div>

            </div>
          )}

          {activeTab === 'architecture' && (
            <div className="p-8 overflow-y-auto h-full space-y-8 bg-slate-900 text-slate-100">
              
              <div className="text-center max-w-2xl mx-auto space-y-2">
                <h3 className="text-xl font-extrabold text-white">
                  {t('dialogText.offlineSyncGenerator.twoWaySynchronization')}
                </h3>
                <p className="text-xs text-slate-400">
                  {t('dialogText.offlineSyncGenerator.offlineDataModelWithDelta')}
                </p>
              </div>

              {/* Visual Pipeline Flow */}
              <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-4 relative">
                
                {/* Node 1 */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center text-center space-y-3 relative group hover:border-emerald-500/50 transition-all">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                    <Laptop size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-white">1. Client / Edge</h4>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {t('dialogText.offlineSyncGenerator.local')} <strong>SQLite</strong> {t('dialogText.offlineSyncGenerator.database')}
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2 rounded text-[9px] text-slate-400 text-left w-full font-mono space-y-0.5">
                    <div>{t('dialogText.offlineSyncGenerator.worksOffline')}</div>
                    <div>• Soft-Delete (_is_deleted=1)</div>
                    <div>{t('dialogText.offlineSyncGenerator.localChangeQueue')}</div>
                  </div>
                </div>

                {/* Node 2 */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center text-center space-y-3 relative group hover:border-blue-500/50 transition-all">
                  <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                    <RefreshCw size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-white">2. Sync Worker</h4>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {t('dialogText.offlineSyncGenerator.backgroundDeltaEngine')}
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2 rounded text-[9px] text-slate-400 text-left w-full font-mono space-y-0.5">
                    <div>{t('dialogText.offlineSyncGenerator.interval')} {options.syncIntervalSeconds}s</div>
                    <div>• Online Event Listener</div>
                    <div>{t('dialogText.offlineSyncGenerator.clientIdStamping')}</div>
                  </div>
                </div>

                {/* Node 3 */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center text-center space-y-3 relative group hover:border-amber-500/50 transition-all">
                  <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                    <Server size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-white">3. Sync API Gateway</h4>
                    <p className="text-[10px] text-slate-400 mt-1">
                      REST Push & Pull Routes
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2 rounded text-[9px] text-slate-400 text-left w-full font-mono space-y-0.5">
                    <div>• POST /api/sync/push</div>
                    <div>• POST /api/sync/pull</div>
                    <div>• Last-Write-Wins LWW</div>
                  </div>
                </div>

                {/* Node 4 */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center text-center space-y-3 relative group hover:border-purple-500/50 transition-all">
                  <div className="w-12 h-12 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                    <HardDrive size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-white">4. Cloud Database</h4>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Online <strong>{options.remoteEngine.toUpperCase()}</strong> 8.0+
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2 rounded text-[9px] text-slate-400 text-left w-full font-mono space-y-0.5">
                    <div>{t('dialogText.offlineSyncGenerator.deltaIndexes')}</div>
                    <div>• ON UPDATE CURRENT_TIMESTAMP</div>
                    <div>• Multi-Device Master</div>
                  </div>
                </div>

              </div>

              {/* Explanatory Cards */}
              <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                  <h5 className="font-bold text-emerald-400 flex items-center gap-2">
                    <CheckCircle2 size={15} /> {t('dialogText.offlineSyncGenerator.whyUseSoftDeletes')}{options.softDeleteField})?
                  </h5>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    {t('dialogText.offlineSyncGenerator.whenAUserDeletesA')} <code>DELETE</code> {t('dialogText.offlineSyncGenerator.insteadItSets')} <code>{options.softDeleteField} = 1</code> {t('dialogText.offlineSyncGenerator.and')} <code>{options.updatedAtField} = NOW()</code> {t('dialogText.offlineSyncGenerator.whenTheConnectionReturnsThe')}
                  </p>
                </div>

                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                  <h5 className="font-bold text-blue-400 flex items-center gap-2">
                    <GitMerge size={15} /> {t('dialogText.offlineSyncGenerator.lastWriteWinsConflictResolution')}{options.conflictStrategy})
                  </h5>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    {t('dialogText.offlineSyncGenerator.whenTwoPeopleEditThe')} <code>{options.updatedAtField}</code> {t('dialogText.offlineSyncGenerator.andTheRevisionCounter')} <code>{options.syncVersionField}</code>{t('dialogText.offlineSyncGenerator.theMostRecentChangeWins')}
                  </p>
                </div>
              </div>

            </div>
          )}
        </div>

      </div>
    </div>
  );
};
