import { useTranslation } from 'react-i18next';
import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Save, Server, ShieldCheck } from 'lucide-react';
import { getApiUrl } from '../../stores/useConfigStore';
import { getAuthHeaders } from '../../stores/useAuthStore';
import { invokeIpc, isTauriRuntime } from '../../services/tauriIpc';
import { sendLocalSmtpEmail } from '../../services/nativeDesktopService';
import { useUIStore } from '../../stores/useUIStore';

interface SmtpFormState {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export const SmtpSettings: React.FC = () => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const [form, setForm] = useState<SmtpFormState>({
    enabled: false,
    host: '',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    from: '',
  });
  const [activeSource, setActiveSource] = useState<'SMTP_ENV' | 'SMTP_UI' | 'DEMO_FALLBACK'>('DEMO_FALLBACK');
  const [envConfigured, setEnvConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        if (isTauriRuntime()) {
          const saved = await invokeIpc<string | null>('load_secure_secret', { key: 'smtp_config' });
          if (saved) {
            const parsed = JSON.parse(saved) as SmtpFormState;
            setForm(parsed);
            setActiveSource(parsed.enabled ? 'SMTP_UI' : 'DEMO_FALLBACK');
          }
          return;
        }
        const res = await fetch(getApiUrl('/api/mailer/config'), { headers: getAuthHeaders() });
        if (res.ok) {
          const data = await res.json();
          setActiveSource(data.activeSource || 'DEMO_FALLBACK');
          setEnvConfigured(Boolean(data.envConfigured));
          if (data.config) setForm(data.config);
        }
      } catch {
        // Silent fallback if backend unreachable
      } finally {
        setIsLoading(false);
      }
    };
    void loadConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setTestResult(null);
    try {
      if (isTauriRuntime()) {
        await invokeIpc('save_secure_secret', {
          key: 'smtp_config',
          value: JSON.stringify(form),
        });
        setActiveSource(form.enabled ? 'SMTP_UI' : 'DEMO_FALLBACK');
        ui.addToast('SMTP-Konfiguration per Windows DPAPI verschlüsselt gespeichert.', 'success');
        return;
      }
      const res = await fetch(getApiUrl('/api/mailer/config'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Speichern fehlgeschlagen');
      setActiveSource(data.activeSource || 'DEMO_FALLBACK');
      if (data.config) setForm(data.config);
      ui.addToast('SMTP-Konfiguration verschlüsselt gespeichert.', 'success');
    } catch (err: any) {
      ui.addToast(err.message || 'Fehler beim Speichern', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      if (isTauriRuntime()) {
        const nativeRes = await sendLocalSmtpEmail({
          host: form.host,
          port: Number(form.port) || 587,
          username: form.user,
          password: form.pass,
          from: form.from,
          to: form.from || form.user,
          subject: 'DB Studio Pro Desktop – SMTP-Verbindungstest',
          body: 'Dieser Test wurde direkt über die native Rust-SMTP-Engine gesendet.',
        });
        setTestResult({ success: nativeRes.success, message: nativeRes.message });
        return;
      }
      const res = await fetch(getApiUrl('/api/mailer/test'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setTestResult({ success: false, message: data.error || 'SMTP-Test fehlgeschlagen' });
      } else {
        setTestResult({ success: true, message: data.message });
      }
    } catch (err: any) {
      if (isTauriRuntime() && host && user && from) {
        try {
          const nativeRes = await sendLocalSmtpEmail({
            host,
            port: Number(port) || 587,
            username: user,
            password: pass,
            from,
            to: from,
            subject: 'DB Studio Pro – Nativer SMTP Test',
            text: 'Dieser Test wurde direkt über die Rust-SMTP-Engine (lettre) versendet.',
          });
          setTestResult(nativeRes);
          return;
        } catch (nativeErr: any) {
          setTestResult({ success: false, message: nativeErr?.message || String(nativeErr) });
          return;
        }
      }
      setTestResult({ success: false, message: err.message });
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 size={14} className="animate-spin" /> Lade SMTP-Konfiguration...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-4 bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs text-xs">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
        <div>
          <h3 className="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
            <Mail size={16} className="text-blue-500" /> SMTP E-Mail-Zustellung (Nodemailer)
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Echte SMTP-Zustellung über <code>.env</code> oder UI-Einstellungen (AES-256-GCM verschlüsselt), sonst Demo-Fallback.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
            activeSource === 'DEMO_FALLBACK'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {activeSource === 'SMTP_ENV' ? 'Aktiv: .env SMTP' : activeSource === 'SMTP_UI' ? 'Aktiv: UI SMTP' : 'Aktiv: Demo-Fallback'}
        </span>
      </div>

      {envConfigured && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 flex items-center gap-2">
          <Server size={14} className="shrink-0" />
          <span>Umgebungsvariablen (<code>SMTP_HOST</code>) sind gesetzt und haben Vorrang vor den UI-Einstellungen.</span>
        </div>
      )}

      <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          className="rounded text-blue-600"
        />
        <span>UI-SMTP-Relay aktivieren</span>
      </label>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2">
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">SMTP Host</label>
          <input
            type="text"
            placeholder="smtp.beispiel.de"
            value={form.host}
            onChange={(e) => setForm({ ...form, host: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Port</label>
          <input
            type="number"
            value={form.port}
            onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 587 })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Benutzername</label>
          <input
            type="text"
            placeholder="mailer@beispiel.de"
            value={form.user}
            onChange={(e) => setForm({ ...form, user: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Passwort / App-Key</label>
          <input
            type="password"
            placeholder="••••••••"
            value={form.pass}
            onChange={(e) => setForm({ ...form, pass: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Absender-Adresse (From)</label>
          <input
            type="text"
            placeholder="DB Studio <noreply@beispiel.de>"
            value={form.from}
            onChange={(e) => setForm({ ...form, from: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer pt-4 font-semibold text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={form.secure}
            onChange={(e) => setForm({ ...form, secure: e.target.checked })}
            className="rounded text-blue-600"
          />
          <span>SMTPS / SSL (Port 465) erzwingen</span>
        </label>
      </div>

      {testResult && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 ${
            testResult.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
          }`}
        >
          {testResult.success ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{testResult.message}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={handleTest}
          disabled={isTesting}
          className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 font-semibold flex items-center gap-1.5"
        >
          {isTesting ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
          <span>{t('ftp_deploy.test_conn')}</span>
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5"
        >
          {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          <span>{t('sharedBtns.saveSmtp')}</span>
        </button>
      </div>
    </form>
  );
};
