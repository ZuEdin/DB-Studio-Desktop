import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FolderOpen,
  FolderPlus,
  Play,
  Plus,
  Power,
  Puzzle,
  ShieldCheck,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  PLUGIN_CATALOG,
  usePluginStore,
} from '../../../stores/usePluginStore';
import { useUIStore } from '../../../stores/useUIStore';
import {
  executePluginButton,
  executePluginScript,
  getEffectivePermissions,
  PluginManifestVerification,
  verifyPluginManifest,
} from '../../../services/pluginRuntimeService';
import { revealInExplorer } from '../../../services/localOpsService';
import { invokeIpc, isTauriRuntime } from '../../../services/tauriIpc';
import {
  DbStudioPlugin,
  PluginActionType,
  PluginEventHook,
  PluginEventType,
  PluginRibbonButton,
  PluginRibbonTargetTab,
} from '../../../types/plugins';

const TARGET_TABS: Array<{ id: PluginRibbonTargetTab; label: string }> = [
  { id: 'plugins', label: 'fileOptions.ownTab' },
  { id: 'home', label: 'fileOptions.home' },
  { id: 'create', label: 'fileOptions.create' },
  { id: 'external', label: 'fileOptions.external' },
  { id: 'pages', label: 'fileOptions.pages' },
  { id: 'projekte', label: 'fileOptions.projects' },
  { id: 'security', label: 'fileOptions.security' },
  { id: 'deploy', label: 'fileOptions.deploy' },
  { id: 'table_design', label: 'fileOptions.tableDesign' },
  { id: 'query_design', label: 'fileOptions.queryDesign' },
  { id: 'form_design', label: 'fileOptions.formDesign' },
  { id: 'report_design', label: 'fileOptions.reportDesign' },
  { id: 'workflow_design', label: 'fileOptions.workflowDesign' },
  { id: 'er_diagram', label: 'fileOptions.relationships' },
  { id: 'page_design', label: 'fileOptions.pageDesign' },
];

const EVENT_HOOK_TYPES: Array<{ id: PluginEventType; label: string }> = [
  { id: 'FORM_BEFORE_SAVE', label: 'fileOptions.beforeSave' },
  { id: 'FORM_AFTER_SAVE', label: 'fileOptions.afterSave' },
  { id: 'FORM_FIELD_CHANGE', label: 'fileOptions.fieldChange' },
  { id: 'PRINT_REPORT', label: 'fileOptions.printReport' },
  { id: 'FORM_PRINT', label: 'fileOptions.printForm' },
];

const ICON_OPTIONS = [
  'Puzzle',
  'Zap',
  'ShieldCheck',
  'Activity',
  'Printer',
  'Database',
  'Code',
  'FileText',
  'Settings',
  'Sparkles',
  'Play',
  'Globe',
  'Wrench',
  'Layers',
  'Terminal',
  'CheckCircle2',
  'Bell',
];

export const AddInsManagerPanel: React.FC = () => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    plugins,
    installPlugin,
    uninstallPlugin,
    togglePlugin,
    updatePluginMeta,
    addButtonToPlugin,
    updateButtonInPlugin,
    removeButtonFromPlugin,
    addHookToPlugin,
    updateHookInPlugin,
    removeHookFromPlugin,
  } = usePluginStore();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [verifyResults, setVerifyResults] = useState<
    Record<string, PluginManifestVerification>
  >({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAuthor, setNewAuthor] = useState(t('fileOptions.user'));
  const [newVersion, setNewVersion] = useState('1.0.0');
  const [newDescription, setNewDescription] = useState('');

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<DbStudioPlugin>;
      if (!parsed.name || !parsed.id) {
        ui.addToast(
          t(
            'backstage.addins.invalid_file',
            'Ungültiges Plugin-Format (id und name erforderlich).'
          ),
          'error'
        );
        return;
      }
      installPlugin({
        id: String(parsed.id),
        name: String(parsed.name),
        version: String(parsed.version || '1.0.0'),
        author: String(parsed.author || t('fileOptions.outside')),
        description: String(parsed.description || ''),
        enabled: parsed.enabled ?? true,
        source: 'file',
        buttons: Array.isArray(parsed.buttons) ? parsed.buttons : [],
        hooks: Array.isArray(parsed.hooks) ? parsed.hooks : [],
      });
      setExpandedId(String(parsed.id));
      ui.addToast(
        t('backstage.addins.installed_toast', 'Plugin „{{name}}“ installiert.', {
          name: parsed.name,
        }),
        'success'
      );
    } catch (err) {
      ui.addToast(
        t('fileOptions.pluginError', { error: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateCustomPlugin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const id =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString(36);

    const defaultBtn: PluginRibbonButton = {
      id: `btn-${Date.now().toString(36)}`,
      label: cleanName.slice(0, 18),
      icon: 'Puzzle',
      targetTab: 'plugins',
      groupName: cleanName,
      order: 10,
      size: 'large',
      actionType: 'toast',
      actionPayload: t('fileOptions.ran', { name: cleanName }),
      tooltip: cleanName,
    };

    installPlugin({
      id,
      name: cleanName,
      version: newVersion.trim() || '1.0.0',
      author: newAuthor.trim() || t('fileOptions.user'),
      description:
        newDescription.trim() || t('fileOptions.custom'),
      enabled: true,
      source: 'custom',
      buttons: [defaultBtn],
      hooks: [],
    });

    setNewName('');
    setNewDescription('');
    setShowCreateForm(false);
    setExpandedId(id);
    ui.addToast(t('fileOptions.created', { name: cleanName }), 'success');
  };

  const handleExportPlugin = (plugin: DbStudioPlugin) => {
    const json = JSON.stringify(plugin, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plugin.id}.dbplugin.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddButton = (plugin: DbStudioPlugin) => {
    const btn: PluginRibbonButton = {
      id: `btn-${Date.now().toString(36)}`,
      label: t('fileOptions.newButton'),
      icon: 'Zap',
      targetTab: 'plugins',
      groupName: plugin.name,
      order: (plugin.buttons.length + 1) * 10,
      size: 'large',
      actionType: 'toast',
      actionPayload: t('fileOptions.actionRan', { name: plugin.name }),
      tooltip: '',
    };
    addButtonToPlugin(plugin.id, btn);
  };

  const handleAddHook = (plugin: DbStudioPlugin) => {
    const hook: PluginEventHook = {
      id: `hook-${Date.now().toString(36)}`,
      event: 'FORM_AFTER_SAVE',
      enabled: true,
      description: t('fileOptions.newHook'),
      script: `ctx.toast(${JSON.stringify(t('fileOptions.hookRan', { name: plugin.name }))}, 'info');`,
    };
    addHookToPlugin(plugin.id, hook);
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Puzzle size={16} className="text-indigo-400" />
            <h2 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider">
              {t('backstage.addins.title', 'Add-Ins & Plugins')}
            </h2>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl">
            {t(
              'backstage.addins.subtitle',
              'Installieren Sie Erweiterungen, greifen Sie über Event-Hooks in Formulare und Berichte ein und positionieren Sie eigene Menüband-Buttons flexibel in beliebigen Tabs.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isTauriRuntime() && (
            <button
              type="button"
              onClick={() => {
                void invokeIpc<string>('get_plugins_dir')
                  .then((dir) => revealInExplorer(dir))
                  .catch((err) =>
                    ui.addToast(t('fileOptions.folderError', { error: err?.message || err }), 'error')
                  );
              }}
              title={t('backstage.addins.open_folder_title')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-200 border border-[#4a4a4a] text-xs font-semibold transition-colors cursor-pointer"
            >
              <FolderOpen size={13} className="text-amber-400" />
              <span>{t('backstage.addins.open_folder', '%APPDATA% Ordner')}</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.dbplugin,.dbplugin.json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-200 border border-[#4a4a4a] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Upload size={13} className="text-indigo-400" />
            <span>{t('backstage.addins.import_btn', 'Plugin-Datei laden (.json)')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <FolderPlus size={13} />
            <span>{t('backstage.addins.create_btn', 'Neues Add-In erstellen')}</span>
          </button>
        </div>
      </div>

      {/* Neues eigenes Add-In Formular */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCustomPlugin}
          className="p-4 rounded-lg bg-[#282828] border border-indigo-500/40 space-y-3"
        >
          <div className="text-xs font-semibold text-indigo-300">
            {t('backstage.addins.create_title', 'Eigenes Add-In anlegen')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                {t('backstage.addins.field_name', 'Name')} *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('fileOptions.addinExample')}
                className="w-full px-2.5 py-1.5 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                {t('backstage.addins.field_author', 'Autor')}
              </label>
              <input
                type="text"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                {t('backstage.addins.field_version', 'Version')}
              </label>
              <input
                type="text"
                value={newVersion}
                onChange={(e) => setNewVersion(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-neutral-400 mb-1">
              {t('backstage.addins.field_description', 'Beschreibung')}
            </label>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={t('fileOptions.addinHelp')}
              className="w-full px-2.5 py-1.5 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#444] text-xs text-neutral-200 cursor-pointer"
            >
              {t('tables.common.cancel')}
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
            >
              {t('backstage.addins.save_new', 'Erstellen & konfigurieren')}
            </button>
          </div>
        </form>
      )}

      {/* Installierte Plugins */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
          {t('backstage.addins.installed_heading', 'Installierte Add-Ins')} ({plugins.length})
        </div>

        {plugins.length === 0 ? (
          <div className="p-4 rounded-lg bg-[#2a2a2a] border border-dashed border-[#444] text-xs text-neutral-400 text-center">
            {t(
              'backstage.addins.empty',
              'Noch keine Add-Ins installiert. Wählen Sie unten eine Vorlage aus dem Katalog oder importieren Sie eine Plugin-Datei.'
            )}
          </div>
        ) : (
          plugins.map((plugin) => {
            const isExpanded = expandedId === plugin.id;
            return (
              <div
                key={plugin.id}
                className="rounded-lg bg-[#2a2a2a] border border-[#404040] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 p-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : plugin.id)
                    }
                    className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown size={15} className="text-neutral-400 shrink-0" />
                    ) : (
                      <ChevronRight size={15} className="text-neutral-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-neutral-100 truncate">
                          {plugin.name}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#383838] text-neutral-300">
                          v{plugin.version}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            plugin.enabled
                              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                              : 'bg-neutral-800 text-neutral-400 border border-neutral-600/40'
                          }`}
                        >
                          {plugin.enabled
                            ? t('backstage.addins.active', 'Aktiv')
                            : t('backstage.addins.inactive', 'Deaktiviert')}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          {plugin.buttons.length} {t('sharedBtns.buttons')} {plugin.hooks.length} Hooks
                        </span>
                      </div>
                      {plugin.description && (
                        <div className="text-[11px] text-neutral-400 truncate mt-0.5">
                          {plugin.description}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePlugin(plugin.id)}
                      title={plugin.enabled ? t('sharedBtns.disable') : t('sharedBtns.enable')}
                      className={`p-1.5 rounded border text-xs transition-colors cursor-pointer ${
                        plugin.enabled
                          ? 'bg-emerald-900/30 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50'
                          : 'bg-[#353535] border-[#4a4a4a] text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      <Power size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportPlugin(plugin)}
                      title={t('sharedBtns.exportAsDbpluginJson')}
                      className="p-1.5 rounded bg-[#353535] hover:bg-[#444] border border-[#4a4a4a] text-neutral-300 cursor-pointer"
                    >
                      <Download size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => uninstallPlugin(plugin.id)}
                      title={t('sharedBtns.uninstall')}
                      className="p-1.5 rounded bg-red-950/40 hover:bg-red-900/50 border border-red-500/30 text-red-300 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#3b3b3b] p-3.5 bg-[#232323] space-y-4">
                    {/* Berechtigungen & Signaturprüfung (Sandbox) */}
                    {(() => {
                      const perms = getEffectivePermissions(plugin);
                      const verification = verifyResults[plugin.id];
                      const permItems: Array<{
                        key: keyof typeof perms;
                        label: string;
                      }> = [
                        { key: 'allowProjectRead', label: t('fileOptions.read') },
                        { key: 'allowProjectWrite', label: t('fileOptions.write') },
                        { key: 'allowUiNavigation', label: t('fileOptions.navigate') },
                        { key: 'allowNetwork', label: t('fileOptions.network') },
                        { key: 'allowCliExecution', label: t('fileOptions.cli') },
                      ];
                      return (
                        <div className="p-3 rounded bg-[#2c2c2c] border border-[#3f3f3f] space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
                              <ShieldCheck size={13} />
                              {t('fileOptions.permissions')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void verifyPluginManifest(plugin)
                                  .then((res) => {
                                    setVerifyResults((prev) => ({
                                      ...prev,
                                      [plugin.id]: res,
                                    }));
                                    ui.addToast(
                                      res.valid
                                        ? t('fileOptions.valid', { digest: res.digest })
                                        : t('fileOptions.warnings'),
                                      res.valid ? 'success' : 'warning'
                                    );
                                  })
                                  .catch((err) =>
                                    ui.addToast(
                                      t('fileOptions.checkFailed', { error: err?.message || err }),
                                      'error'
                                    )
                                  );
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-700/30 hover:bg-emerald-700/50 border border-emerald-500/40 text-[11px] text-emerald-200 font-semibold cursor-pointer"
                            >
                              {t('sharedBtns.validateManifest')}
                            </button>
                          </div>

                          <div className="flex items-center gap-4 flex-wrap">
                            {permItems.map((item) => (
                              <label
                                key={item.key}
                                className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={perms[item.key]}
                                  onChange={(e) =>
                                    updatePluginMeta(plugin.id, {
                                      permissions: {
                                        ...perms,
                                        [item.key]: e.target.checked,
                                      },
                                    })
                                  }
                                />
                                <span>{item.label}</span>
                              </label>
                            ))}
                          </div>

                          {verification && (
                            <div className="text-[11px] bg-[#1e1e1e] p-2 rounded border border-[#3a3a3a] space-y-1">
                              <div className="font-mono text-neutral-300">
                                SHA-256: {verification.sha256 || verification.digest}
                              </div>
                              {verification.ed25519Verified !== null &&
                                verification.ed25519Verified !== undefined && (
                                  <div
                                    className={
                                      verification.ed25519Verified
                                        ? 'text-emerald-300 font-semibold'
                                        : 'text-red-300 font-semibold'
                                    }
                                  >
                                    {t('fileOptions.signature')}{' '}
                                    {verification.ed25519Verified
                                      ? t('fileOptions.verified')
                                      : t('fileOptions.invalid')}
                                  </div>
                                )}
                              {verification.warnings.map((w, i) => (
                                <div key={i} className="text-amber-300">
                                  • {w}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Menüband-Buttons positionieren */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                          {t(
                            'backstage.addins.buttons_heading',
                            'Menüband-Buttons & Positionierung'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddButton(plugin)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-[11px] text-indigo-200 font-semibold cursor-pointer"
                        >
                          <Plus size={12} />
                          <span>{t('backstage.addins.add_button', 'Button hinzufügen')}</span>
                        </button>
                      </div>

                      {plugin.buttons.length === 0 ? (
                        <div className="text-[11px] text-neutral-500 italic">
                          {t('fileOptions.noButtons')}
                        </div>
                      ) : (
                        plugin.buttons.map((btn) => (
                          <div
                            key={btn.id}
                            className="p-3 rounded bg-[#2c2c2c] border border-[#3f3f3f] space-y-2.5"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                              <div>
                                <label className="block text-[10px] text-neutral-400 mb-0.5">
                                  {t('fileOptions.buttonText')}
                                </label>
                                <input
                                  type="text"
                                  value={btn.label}
                                  onChange={(e) =>
                                    updateButtonInPlugin(plugin.id, btn.id, {
                                      label: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] text-neutral-400 mb-0.5">
                                  {t('fileOptions.target')}
                                </label>
                                <select
                                  value={btn.targetTab}
                                  onChange={(e) =>
                                    updateButtonInPlugin(plugin.id, btn.id, {
                                      targetTab: e.target.value as PluginRibbonTargetTab,
                                    })
                                  }
                                  className="w-full px-2 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                >
                                  {TARGET_TABS.map((tab) => (
                                    <option key={tab.id} value={tab.id}>
                                      {t(tab.label)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] text-neutral-400 mb-0.5">
                                  {t('fileOptions.group')}
                                </label>
                                <input
                                  type="text"
                                  value={btn.groupName}
                                  onChange={(e) =>
                                    updateButtonInPlugin(plugin.id, btn.id, {
                                      groupName: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] text-neutral-400 mb-0.5">
                                  {t('fileOptions.icon')}
                                </label>
                                <div className="flex gap-1">
                                  <select
                                    value={btn.icon}
                                    onChange={(e) =>
                                      updateButtonInPlugin(plugin.id, btn.id, {
                                        icon: e.target.value,
                                      })
                                    }
                                    className="w-full px-1.5 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                  >
                                    {ICON_OPTIONS.map((ic) => (
                                      <option key={ic} value={ic}>
                                        {ic}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={btn.size}
                                    onChange={(e) =>
                                      updateButtonInPlugin(plugin.id, btn.id, {
                                        size: e.target.value as 'large' | 'small',
                                      })
                                    }
                                    className="px-1.5 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                  >
                                    <option value="large">{t('fileOptions.large')}</option>
                                    <option value="small">{t('fileOptions.small')}</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] text-neutral-400 mb-0.5">
                                  {t('fileOptions.action')}
                                </label>
                                <div className="flex gap-1">
                                  <select
                                    value={btn.actionType}
                                    onChange={(e) =>
                                      updateButtonInPlugin(plugin.id, btn.id, {
                                        actionType: e.target.value as PluginActionType,
                                      })
                                    }
                                    className="w-full px-1.5 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                  >
                                    <option value="script">JavaScript</option>
                                    <option value="toast">{t('fileOptions.toast')}</option>
                                    <option value="open_view">{t('fileOptions.view')}</option>
                                    <option value="open_plugin_view">{t('fileOptions.panel')}</option>
                                    <option value="open_url">{t('fileOptions.url')}</option>
                                  </select>
                                  <input
                                    type="number"
                                    value={btn.order}
                                    onChange={(e) =>
                                      updateButtonInPlugin(plugin.id, btn.id, {
                                        order: Number(e.target.value) || 0,
                                      })
                                    }
                                    title={t('fileOptions.order')}
                                    className="w-14 px-1.5 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-start gap-2">
                              <textarea
                                rows={2}
                                value={btn.actionPayload}
                                onChange={(e) =>
                                  updateButtonInPlugin(plugin.id, btn.id, {
                                    actionPayload: e.target.value,
                                  })
                                }
                                placeholder={
                                  btn.actionType === 'script'
                                    ? t('fileOptions.js')
                                    : btn.actionType === 'open_view'
                                      ? t('fileOptions.viewExample')
                                      : btn.actionType === 'open_plugin_view'
                                        ? t('fileOptions.html')
                                        : t('fileOptions.text')
                                }
                                className="flex-1 px-2.5 py-1.5 rounded bg-[#1b1b1b] border border-[#444] text-[11px] font-mono text-neutral-200"
                              />
                              <button
                                type="button"
                                onClick={() => executePluginButton(plugin, btn)}
                                title={t('sharedBtns.testButtonAction')}
                                className="px-2.5 py-1.5 rounded bg-emerald-700/40 hover:bg-emerald-700/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Play size={12} />
                                <span>{t('sharedBtns.testAction')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => removeButtonFromPlugin(plugin.id, btn.id)}
                                title={t('sharedBtns.removeButton')}
                                className="p-1.5 rounded bg-red-950/40 hover:bg-red-900/50 border border-red-500/30 text-red-300 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Event-Hooks */}
                    <div className="space-y-2.5 pt-2 border-t border-[#363636]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                          {t(
                            'backstage.addins.hooks_heading',
                            'Event-Hooks (Eingriffe in Abläufe)'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddHook(plugin)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600/20 hover:bg-amber-600/40 border border-amber-500/40 text-[11px] text-amber-200 font-semibold cursor-pointer"
                        >
                          <Zap size={12} />
                          <span>{t('backstage.addins.add_hook', 'Event-Hook hinzufügen')}</span>
                        </button>
                      </div>

                      {plugin.hooks.length === 0 ? (
                        <div className="text-[11px] text-neutral-500 italic">
                          {t('fileOptions.noHooks')}
                        </div>
                      ) : (
                        plugin.hooks.map((hook) => (
                          <div
                            key={hook.id}
                            className="p-3 rounded bg-[#2c2c2c] border border-[#3f3f3f] space-y-2"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <select
                                value={hook.event}
                                onChange={(e) =>
                                  updateHookInPlugin(plugin.id, hook.id, {
                                    event: e.target.value as PluginEventType,
                                  })
                                }
                                className="px-2 py-1 rounded bg-[#1f1f1f] border border-[#444] text-xs text-neutral-100"
                              >
                                {EVENT_HOOK_TYPES.map((ev) => (
                                  <option key={ev.id} value={ev.id}>
                                    {t(ev.label)}
                                  </option>
                                ))}
                              </select>

                              <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={hook.enabled}
                                  onChange={(e) =>
                                    updateHookInPlugin(plugin.id, hook.id, {
                                      enabled: e.target.checked,
                                    })
                                  }
                                />
                                <span>{t('fileOptions.active')}</span>
                              </label>

                              <div className="flex-1" />

                              <button
                                type="button"
                                onClick={() =>
                                  executePluginScript(
                                    hook.script,
                                    plugin.name,
                                    hook.event,
                                    { test: true }
                                  )
                                }
                                className="px-2 py-1 rounded bg-emerald-700/40 hover:bg-emerald-700/60 border border-emerald-500/40 text-emerald-200 text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Play size={11} />
                                <span>{t('sharedBtns.testAction')}</span>
                              </button>
                              <button title={t('backend.common.delete')}
                                type="button"
                                onClick={() => removeHookFromPlugin(plugin.id, hook.id)}
                                className="p-1 rounded bg-red-950/40 hover:bg-red-900/50 border border-red-500/30 text-red-300 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>

                            <textarea
                              rows={2}
                              value={hook.script}
                              onChange={(e) =>
                                updateHookInPlugin(plugin.id, hook.id, {
                                  script: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded bg-[#1b1b1b] border border-[#444] text-[11px] font-mono text-neutral-200"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Katalog */}
      <div className="space-y-2.5 pt-2 border-t border-[#444]">
        <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
          {t('backstage.addins.catalog_heading', 'Verfügbarer Add-In Katalog')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PLUGIN_CATALOG.map((item) => {
            const name = t(`fileOptions.${item.id}`, item.name);
            const description = t(`fileOptions.${item.id}Desc`, item.description || '');
            const isInstalled = plugins.some((p) => p.id === item.id);
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-lg bg-[#2a2a2a] border border-[#404040] flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-100">
                      {name}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      v{item.version}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                    {description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    installPlugin({ ...item, name, description });
                    setExpandedId(item.id);
                    ui.addToast(t('backstage.addins.installed_toast', { name }), 'success');
                  }}
                  className={`w-full py-1.5 px-3 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    isInstalled
                      ? 'bg-[#363636] hover:bg-[#444] text-neutral-200 border border-[#4c4c4c]'
                      : 'bg-indigo-600/80 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {isInstalled
                    ? t('backstage.addins.reinstall', 'Neu installieren / Zurücksetzen')
                    : t('backstage.addins.install', 'Installieren')}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
