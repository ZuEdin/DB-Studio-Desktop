import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Database,
  Download,
  Lock,
  Play,
  Plus,
  Save,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Wifi,
} from 'lucide-react';
import {
  DbConnectionProfile,
  deleteDbConnection,
  listDbConnections,
  onlineDbImportTables,
  onlineDbInspectSchema,
  onlineDbQuery,
  onlineDbTestConnection,
  OnlineDbEngine,
  OnlineQueryResult,
  OnlineSslMode,
  OnlineTableMeta,
  saveDbConnection,
} from '../../../services/nativeDbService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';

const emptyConnection = (): DbConnectionProfile => ({
  id: '',
  name: 'Neuer Online-Server',
  engine: 'postgres',
  host: 'localhost',
  port: 5432,
  database: '',
  username: '',
  password: '',
  sslMode: 'prefer',
  readOnly: true,
  sshEnabled: false,
  sshHost: '',
  sshPort: 22,
  sshUser: '',
  sshKeyPath: '',
  lastConnectedAtMs: null,
});

export const OnlineDbManagerPanel: React.FC = () => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();

  const [profiles, setProfiles] = useState<DbConnectionProfile[]>([]);
  const [form, setForm] = useState<DbConnectionProfile>(emptyConnection);
  const [schema, setSchema] = useState<OnlineTableMeta[]>([]);
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [sqlText, setSqlText] = useState('SELECT 1 AS status;');
  const [queryResult, setQueryResult] = useState<OnlineQueryResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await listDbConnections();
      setProfiles(list);
      if (list.length > 0 && !form.id) {
        setForm(list[0]);
      }
    } catch {
      // ignore
    }
  }, [form.id]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  if (!isTauriRuntime()) {
    return null;
  }

  const handleSave = async () => {
    setBusy('save');
    setStatusMsg(null);
    try {
      const updated = await saveDbConnection(form);
      setProfiles(updated);
      const saved =
        updated.find((p) => p.host === form.host && p.name === form.name) ||
        updated[updated.length - 1];
      if (saved) setForm(saved);
      setStatusMsg({ text: 'Verbindungsprofil (DPAPI-verschlüsselt) gespeichert.', ok: true });
      ui.addToast('DB-Verbindungsprofil gespeichert.', 'success');
    } catch (err: any) {
      setStatusMsg({ text: err?.message || String(err), ok: false });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    setBusy('delete');
    try {
      const updated = await deleteDbConnection(form.id);
      setProfiles(updated);
      setForm(updated[0] || emptyConnection());
      setSchema([]);
      setQueryResult(null);
      setStatusMsg({ text: 'Profil gelöscht.', ok: true });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || String(err), ok: false });
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    setBusy('test');
    setStatusMsg(null);
    try {
      const res = await onlineDbTestConnection(form);
      setStatusMsg({ text: res.message, ok: res.success });
      ui.addToast(res.message, 'success');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleInspect = async () => {
    setBusy('inspect');
    setStatusMsg(null);
    try {
      const tables = await onlineDbInspectSchema(form);
      setSchema(tables);
      setSelectedTables(tables.map((t) => t.name));
      setStatusMsg({ text: `${tables.length} Tabelle(n) auf dem Server gefunden.`, ok: true });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || String(err), ok: false });
    } finally {
      setBusy(null);
    }
  };

  const handleRunSql = async (allowDestructive = false) => {
    setBusy('query');
    setStatusMsg(null);
    try {
      const res = await onlineDbQuery(form, sqlText, allowDestructive);
      setQueryResult(res);
      setStatusMsg({
        text: `Query ausgeführt (${res.latencyMs} ms · ${res.rows.length} Zeilen / ${res.rowsAffected} betroffen).`,
        ok: true,
      });
    } catch (err: any) {
      const msg = err?.message || String(err);
      if (msg.startsWith('CONFIRM_REQUIRED:')) {
        const reason = msg.replace('CONFIRM_REQUIRED:', '');
        if (window.confirm(`Sicherheitswarnung:\n\n${reason}\n\nTrotzdem ausführen?`)) {
          setBusy(null);
          await handleRunSql(true);
          return;
        }
      }
      setStatusMsg({ text: msg, ok: false });
    } finally {
      setBusy(null);
    }
  };

  const handleImportToProject = async () => {
    if (!store.projectId) {
      ui.addToast('Bitte zuerst ein .dbsp-Projekt öffnen, um Tabellen zu importieren.', 'warning');
      return;
    }
    setBusy('import');
    setStatusMsg(null);
    try {
      const tables = await onlineDbImportTables(form, selectedTables, 500);
      tables.forEach((t) => store.addTable(t));
      ui.setIsDirty(true);
      const msg = `${tables.length} Online-Tabelle(n) direkt ins aktive .dbsp-Projekt importiert.`;
      setStatusMsg({ text: msg, ok: true });
      ui.addToast(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4 text-neutral-100">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Server size={16} className="text-indigo-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Native Online-Datenbanken (PostgreSQL, MySQL, MS SQL) + SSH-Tunnel
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={form.id}
            onChange={(e) => {
              const found = profiles.find((p) => p.id === e.target.value);
              if (found) setForm(found);
            }}
            className="px-2.5 py-1 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
          >
            <option value="">-- Profil wählen --</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.engine.toUpperCase()} · {p.host})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setForm(emptyConnection());
              setSchema([]);
              setQueryResult(null);
              setStatusMsg(null);
            }}
            className="px-2.5 py-1 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} /> {t('backstage.nav.new')}
          </button>
        </div>
      </div>

      {/* Verbindungsfelder */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <input
          type="text"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Profilname"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        />
        <select
          value={form.engine}
          onChange={(e) => {
            const engine = e.target.value as OnlineDbEngine;
            const defaultPort = engine === 'postgres' ? 5432 : engine === 'mysql' ? 3306 : 1433;
            setForm({ ...form, engine, port: defaultPort });
          }}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        >
          <option value="postgres">PostgreSQL (5432)</option>
          <option value="mysql">MySQL / MariaDB (3306)</option>
          <option value="mssql">MS SQL Server (1433)</option>
        </select>
        <input
          type="text"
          value={form.host}
          onChange={(e) => setForm({ ...form, host: e.target.value })}
          placeholder="Host / IP"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        />
        <input
          type="number"
          value={form.port}
          onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 5432 })}
          placeholder="Port"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs font-mono"
        />
        <input
          type="text"
          value={form.database}
          onChange={(e) => setForm({ ...form, database: e.target.value })}
          placeholder="Datenbankname"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        />
        <input
          type="text"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          placeholder="Benutzername"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        />
        <input
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="Passwort (DPAPI-geschützt)"
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        />
        <select
          value={form.sslMode}
          onChange={(e) => setForm({ ...form, sslMode: e.target.value as OnlineSslMode })}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs"
        >
          <option value="prefer">SSL: Prefer</option>
          <option value="require">SSL: Require (TLS)</option>
          <option value="disable">SSL: Deaktiviert</option>
        </select>
      </div>

      {/* Schutz- & SSH-Optionen */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <label className="flex items-center gap-1.5 cursor-pointer text-emerald-300 font-semibold">
          <input
            type="checkbox"
            checked={form.readOnly}
            onChange={(e) => setForm({ ...form, readOnly: e.target.checked })}
            className="accent-emerald-500"
          />
          <ShieldCheck size={14} />
          <span>Read-Only-Schutz (blockiert INSERT/UPDATE/DELETE/DROP)</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer text-sky-300 font-semibold">
          <input
            type="checkbox"
            checked={form.sshEnabled}
            onChange={(e) => setForm({ ...form, sshEnabled: e.target.checked })}
            className="accent-sky-500"
          />
          <Lock size={14} />
          <span>Über SSH-Tunnel verbinden</span>
        </label>
      </div>

      {form.sshEnabled && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-3 rounded-lg bg-[#282828] border border-sky-700/40">
          <input
            type="text"
            value={form.sshHost || ''}
            onChange={(e) => setForm({ ...form, sshHost: e.target.value })}
            placeholder="SSH-Host (z. B. meinserver.de)"
            className="px-2.5 py-1.5 rounded bg-[#202020] border border-[#4a4a4a] text-xs"
          />
          <input
            type="number"
            value={form.sshPort || 22}
            onChange={(e) => setForm({ ...form, sshPort: Number(e.target.value) || 22 })}
            placeholder="SSH-Port (22)"
            className="px-2.5 py-1.5 rounded bg-[#202020] border border-[#4a4a4a] text-xs font-mono"
          />
          <input
            type="text"
            value={form.sshUser || ''}
            onChange={(e) => setForm({ ...form, sshUser: e.target.value })}
            placeholder="SSH-Benutzer"
            className="px-2.5 py-1.5 rounded bg-[#202020] border border-[#4a4a4a] text-xs"
          />
          <input
            type="text"
            value={form.sshKeyPath || ''}
            onChange={(e) => setForm({ ...form, sshKeyPath: e.target.value })}
            placeholder="SSH-Key-Pfad (optional, z. B. C:\Users\...\.ssh\id_ed25519)"
            className="px-2.5 py-1.5 rounded bg-[#202020] border border-[#4a4a4a] text-xs"
          />
        </div>
      )}

      {/* Aktions-Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={busy !== null}
          className="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Save size={12} /> {t('ftp_deploy.save_profile')}
        </button>
        {form.id && (
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={busy !== null}
            className="px-2.5 py-1.5 rounded bg-red-900/60 hover:bg-red-800 text-red-200 text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 size={12} /> {t('backstage.home.row_delete')}
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={busy !== null || !form.host.trim()}
          className="px-2.5 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] disabled:opacity-50 text-xs flex items-center gap-1 cursor-pointer"
        >
          <Wifi size={12} /> {busy === 'test' ? t('toolButtons.testing') : t('ftp_deploy.test_conn')}
        </button>
        <button
          type="button"
          onClick={() => void handleInspect()}
          disabled={busy !== null || !form.host.trim()}
          className="px-2.5 py-1.5 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white text-xs flex items-center gap-1 cursor-pointer"
        >
          <Database size={12} /> {busy === 'inspect' ? t('toolButtons.loadingSchema') : t('toolButtons.loadTables')}
        </button>
        {schema.length > 0 && (
          <button
            type="button"
            onClick={() => void handleImportToProject()}
            disabled={busy !== null || selectedTables.length === 0}
            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download size={12} /> {t('toolButtons.importDbsp', { n: selectedTables.length })}
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          className={`px-3 py-2 rounded-lg text-xs border ${
            statusMsg.ok
              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
              : 'bg-amber-950/50 border-amber-700/50 text-amber-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Schema-Auswahl */}
      {schema.length > 0 && (
        <div className="p-3 rounded-lg bg-[#262626] border border-[#404040] space-y-2 max-h-40 overflow-y-auto">
          <div className="text-[11px] font-bold text-neutral-300">
            Gefundene Tabellen ({schema.length}):
          </div>
          <div className="flex flex-wrap gap-2">
            {schema.map((t) => {
              const checked = selectedTables.includes(t.name);
              return (
                <label
                  key={t.name}
                  className="px-2 py-1 rounded bg-[#333333] border border-[#4a4a4a] text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedTables((prev) =>
                        e.target.checked ? [...prev, t.name] : prev.filter((x) => x !== t.name)
                      );
                    }}
                  />
                  <span>{t.name}</span>
                  <span className="text-[10px] text-neutral-400">({t.fields.length})</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Direkte SQL-Konsole */}
      <div className="p-3 rounded-lg bg-[#262626] border border-[#404040] space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
            <Terminal size={13} className="text-amber-400" />
            <span>Direkte Online-SQL-Abfrage</span>
          </div>
          <button
            type="button"
            onClick={() => void handleRunSql(false)}
            disabled={busy !== null || !form.host.trim()}
            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Play size={12} /> {busy === 'query' ? t('small_mod.scheduler.trigger_running') : t('tools.onlineDb.runSql')}
          </button>
        </div>
        <textarea
          value={sqlText}
          onChange={(e) => setSqlText(e.target.value)}
          rows={3}
          className="w-full p-2 rounded bg-[#1c1c1c] border border-[#454545] text-xs font-mono text-neutral-100"
        />
        {queryResult && queryResult.rows.length > 0 && (
          <div className="overflow-x-auto max-h-44 border border-[#3d3d3d] rounded">
            <table className="w-full text-[11px] text-left">
              <thead className="bg-[#303030] text-neutral-300">
                <tr>
                  {queryResult.columns.map((c) => (
                    <th key={c} className="px-2 py-1 border-b border-[#444]">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queryResult.rows.slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="border-b border-[#333]">
                    {queryResult.columns.map((c) => (
                      <td key={c} className="px-2 py-1 font-mono text-neutral-200 truncate max-w-[200px]">
                        {row[c] === null || row[c] === undefined ? 'NULL' : String(row[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
