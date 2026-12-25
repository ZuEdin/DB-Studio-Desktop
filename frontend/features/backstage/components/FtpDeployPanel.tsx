import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listen } from '@tauri-apps/api/event';
import {
  Activity,
  FolderSearch,
  Globe,
  Loader2,
  Plus,
  Save,
  Square,
  Trash2,
  UploadCloud,
  Wifi,
} from 'lucide-react';
import {
  cancelFtpUpload,
  checkDeploymentHealth,
  deleteDeployProfile,
  DeployProfile,
  DeployProtocol,
  detectDeployFiles,
  DetectDeployFilesResult,
  listDeployProfiles,
  saveDeployProfile,
  testFtpConnection,
  uploadDeployFiles,
} from '../../../services/localOpsService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';

const emptyProfile = (name: string): DeployProfile => ({
  id: '',
  name,
  protocol: 'ftp',
  host: '',
  port: 21,
  username: '',
  password: '',
  remotePath: '/',
  healthCheckUrl: '',
  lastDeployedAtMs: null,
});

export const FtpDeployPanel: React.FC = () => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();
  const deployDir = store.backendConfig?.localDeployDir || '';

  const [profiles, setProfiles] = useState<DeployProfile[]>([]);
  const [form, setForm] = useState<DeployProfile>(() => emptyProfile(t('ftp_deploy.default_profile_name')));
  const [detected, setDetected] = useState<DetectDeployFilesResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await listDeployProfiles();
      setProfiles(list);
      if (list.length > 0 && !form.id) {
        setForm(list[0]);
      }
    } catch {
      // ignore
    }
  }, [form.id]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    void listen<{ percent: number; message: string; done: boolean }>('upload-progress', (ev) => {
      if (!ev.payload) return;
      if (ev.payload.done) {
        setUploadProgress(null);
      } else {
        setUploadProgress({ percent: ev.payload.percent, message: ev.payload.message });
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  if (!isTauriRuntime()) {
    return null;
  }

  const handleSaveProfile = async () => {
    setBusy('save');
    setStatusMsg(null);
    try {
      const updated = await saveDeployProfile(form);
      setProfiles(updated);
      const saved = updated.find((p) => p.host === form.host && p.name === form.name) || updated[updated.length - 1];
      if (saved) setForm(saved);
      setStatusMsg({ text: t('ftp_deploy.profile_saved'), ok: true });
      ui.addToast(t('ftp_deploy.profile_saved'), 'success');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteProfile = async () => {
    if (!form.id) return;
    setBusy('delete');
    try {
      const updated = await deleteDeployProfile(form.id);
      setProfiles(updated);
      setForm(updated[0] || emptyProfile(t('ftp_deploy.default_profile_name')));
      setStatusMsg({ text: t('ftp_deploy.profile_deleted'), ok: true });
    } catch (err: any) {
      ui.addToast(err?.message || String(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDetectFiles = async () => {
    if (!deployDir) {
      ui.addToast(t('ftp_deploy.select_deploy_dir'), 'warning');
      return;
    }
    setBusy('detect');
    setStatusMsg(null);
    try {
      const res = await detectDeployFiles(deployDir);
      setDetected(res);
      setStatusMsg({
        text: t('ftp_deploy.detected_msg', { count: res.fileCount, size: res.totalSizeKb, root: res.buildRoot }),
        ok: true,
      });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || String(err), ok: false });
    } finally {
      setBusy(null);
    }
  };

  const handleTestConnection = async () => {
    setBusy('test');
    setStatusMsg(null);
    try {
      const res = await testFtpConnection(form);
      setStatusMsg({ text: res.message, ok: res.success });
      ui.addToast(res.message, res.success ? 'success' : 'error');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(t('ftp_deploy.test_failed', { msg }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleUpload = async () => {
    if (!deployDir) {
      ui.addToast(t('ftp_deploy.select_deploy_dir'), 'warning');
      return;
    }
    setBusy('upload');
    setStatusMsg(null);
    try {
      const res = await uploadDeployFiles(deployDir, form);
      setStatusMsg({ text: res.message, ok: res.success });
      ui.addToast(res.message, res.success ? 'success' : 'warning');
      await loadProfiles();
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(t('ftp_deploy.upload_failed', { msg }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleHealthCheck = async () => {
    if (!form.healthCheckUrl?.trim()) {
      ui.addToast(t('ftp_deploy.enter_health_url'), 'warning');
      return;
    }
    setBusy('health');
    setStatusMsg(null);
    try {
      const res = await checkDeploymentHealth(form.healthCheckUrl);
      setStatusMsg({ text: `Health-Check: ${res.message}`, ok: res.ok });
      ui.addToast(`Health-Check: ${res.message}`, res.ok ? 'success' : 'warning');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setStatusMsg({ text: msg, ok: false });
      ui.addToast(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Globe size={16} className="text-sky-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            {t('ftp_deploy.title')}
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
            <option value="">{t('ftp_deploy.select_profile')}</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.protocol.toUpperCase()} · {p.host})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setForm(emptyProfile(t('ftp_deploy.default_profile_name')));
              setStatusMsg(null);
            }}
            className="px-2.5 py-1 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-200 text-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} /> {t('ftp_deploy.new_btn')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <input
          type="text"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder={t('ftp_deploy.ph_name')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        />
        <select
          value={form.protocol}
          onChange={(e) => {
            const protocol = e.target.value as DeployProtocol;
            setForm({
              ...form,
              protocol,
              port: protocol === 'sftp' ? 22 : 21,
            });
          }}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        >
          <option value="ftp">FTP (Port 21)</option>
          <option value="ftps">FTPS / TLS (Port 21)</option>
          <option value="sftp">SFTP / SCP (Port 22)</option>
        </select>
        <input
          type="text"
          value={form.host}
          onChange={(e) => setForm({ ...form, host: e.target.value })}
          placeholder={t('ftp_deploy.ph_host')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        />
        <input
          type="number"
          value={form.port}
          onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 21 })}
          placeholder={t('ftp_deploy.ph_port')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs font-mono text-neutral-100"
        />
        <input
          type="text"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          placeholder={t('ftp_deploy.ph_user')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        />
        <input
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder={t('ftp_deploy.ph_pass')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        />
        <input
          type="text"
          value={form.remotePath}
          onChange={(e) => setForm({ ...form, remotePath: e.target.value })}
          placeholder={t('ftp_deploy.ph_remote')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs font-mono text-neutral-100"
        />
        <input
          type="text"
          value={form.healthCheckUrl || ''}
          onChange={(e) => setForm({ ...form, healthCheckUrl: e.target.value })}
          placeholder={t('ftp_deploy.ph_health')}
          className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleSaveProfile()}
          disabled={busy !== null}
          className="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Save size={12} /> {t('ftp_deploy.save_profile')}
        </button>
        {form.id && (
          <button
            type="button"
            onClick={() => void handleDeleteProfile()}
            disabled={busy !== null}
            className="px-2.5 py-1.5 rounded bg-red-900/60 hover:bg-red-800 text-red-200 text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 size={12} /> {t('ftp_deploy.delete_btn')}
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleTestConnection()}
          disabled={busy !== null || !form.host.trim()}
          className="px-2.5 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] disabled:opacity-50 text-neutral-100 text-xs flex items-center gap-1 cursor-pointer"
        >
          {busy === 'test' ? <Loader2 size={12} className="animate-spin" /> : <Wifi size={12} />}
          <span>{t('ftp_deploy.test_conn')}</span>
        </button>
        <button
          type="button"
          onClick={() => void handleDetectFiles()}
          disabled={busy !== null || !deployDir}
          className="px-2.5 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] disabled:opacity-50 text-neutral-100 text-xs flex items-center gap-1 cursor-pointer"
        >
          <FolderSearch size={12} /> {t('ftp_deploy.detect_files')}
        </button>
        <button
          type="button"
          onClick={() => void handleUpload()}
          disabled={busy !== null || !deployDir || !form.host.trim()}
          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          {busy === 'upload' ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <UploadCloud size={12} />
          )}
          <span>{busy === 'upload' ? t('ftp_deploy.uploading') : t('ftp_deploy.upload_now')}</span>
        </button>
        {busy === 'upload' && (
          <button
            type="button"
            onClick={() => void cancelFtpUpload()}
            className="px-2.5 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-xs flex items-center gap-1 cursor-pointer"
          >
            <Square size={12} /> {t('ftp_deploy.cancel_upload')}
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleHealthCheck()}
          disabled={busy !== null || !form.healthCheckUrl?.trim()}
          className="px-2.5 py-1.5 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white text-xs flex items-center gap-1 cursor-pointer"
        >
          <Activity size={12} /> {t('ftp_deploy.health_check')}
        </button>
      </div>

      {uploadProgress && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-neutral-300">
            <span className="truncate">{uploadProgress.message}</span>
            <span className="font-mono font-bold text-emerald-400">{uploadProgress.percent}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#222222] overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${Math.max(4, uploadProgress.percent)}%` }}
            />
          </div>
        </div>
      )}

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

      {detected && (
        <div className="p-3 rounded-lg bg-[#2a2a2a] border border-[#404040] text-[11px] text-neutral-300 space-y-1">
          <div className="font-semibold text-neutral-100">
            {t('ftp_deploy.detected_folder')} <span className="font-mono">{detected.buildRoot}</span> {t('ftp_deploy.files_info', { count: detected.fileCount, size: detected.totalSizeKb })}
          </div>
          {detected.sampleFiles.length > 0 && (
            <div className="font-mono text-[10px] text-neutral-400 truncate">
              {t('ftp_deploy.examples')} {detected.sampleFiles.join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
