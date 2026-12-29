import React, { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useUIStore } from '../../../stores/useUIStore';

interface ApiTokenEntryPublic {
  key: string;
  label: string;
  provider: string;
  storageBackend: string;
  preview: string;
  updatedAtMs: number;
}

interface SecretStorageStatus {
  backend: string;
  label: string;
  osVaultAvailable: boolean;
}

const TOKEN_PRESETS = [
  { key: 'GEMINI_API_KEY', label: 'Google Gemini API', provider: 'google' },
  { key: 'OPENAI_API_KEY', label: 'OpenAI API', provider: 'openai' },
  { key: 'WEBHOOK_BEARER_TOKEN', label: 'Webhook Bearer Token', provider: 'webhook' },
  { key: 'STRIPE_SECRET_KEY', label: 'Stripe API Key', provider: 'stripe' },
  { key: 'CUSTOM_REST_API_TOKEN', label: 'Eigener REST-API Token', provider: 'custom' },
];

export const ApiTokensVaultPanel: React.FC = () => {
  const ui = useUIStore();
  const [status, setStatus] = useState<SecretStorageStatus | null>(null);
  const [tokens, setTokens] = useState<ApiTokenEntryPublic[]>([]);
  const [loading, setLoading] = useState(true);

  const [keyName, setKeyName] = useState('');
  const [label, setLabel] = useState('');
  const [provider, setProvider] = useState('custom');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [st, list] = await Promise.all([
        invoke<SecretStorageStatus>('get_secret_storage_status'),
        invoke<ApiTokenEntryPublic[]>('list_api_tokens'),
      ]);
      setStatus(st);
      setTokens(list);
    } catch (err: any) {
      ui.addToast(`Tresor konnte nicht geladen werden: ${err?.message || err}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [ui]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isTauriRuntime()) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim() || !value.trim()) {
      ui.addToast('Bitte Schlüsselname und Token-Wert eingeben.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const saved = await invoke<ApiTokenEntryPublic>('save_api_token', {
        key: keyName.trim(),
        value: value.trim(),
        label: label.trim() || keyName.trim(),
        provider: provider.trim() || 'custom',
      });
      setTokens((prev) => [...prev.filter((t) => t.key !== saved.key), saved].sort((a, b) => a.key.localeCompare(b.key)));
      setKeyName('');
      setLabel('');
      setValue('');
      ui.addToast(`API-Token '${saved.key}' sicher im OS-Tresor gespeichert.`, 'success');
    } catch (err: any) {
      ui.addToast(String(err?.message || err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tokenKey: string) => {
    try {
      await invoke<boolean>('delete_api_token', { key: tokenKey });
      setTokens((prev) => prev.filter((t) => t.key !== tokenKey));
      ui.addToast(`API-Token '${tokenKey}' wurde aus dem OS-Tresor entfernt.`, 'info');
    } catch (err: any) {
      ui.addToast(String(err?.message || err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Tresor-Status */}
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <ShieldCheck size={18} className="text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">OS-Tresor für API-Tokens &amp; Geheimnisse</h3>
              <p className="text-xs text-neutral-400">
                Alle hinterlegten Tokens liegen direkt im Betriebssystem-Schlüsselbund (Windows Credential Manager, macOS Keychain, Linux Secret Service) – niemals im Klartext auf der Festplatte.
              </p>
            </div>
          </div>
          {status && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5 shrink-0">
              <CheckCircle2 size={12} />
              <span>{status.label}</span>
            </span>
          )}
        </div>

        {/* Schnellvorlagen */}
        <div className="pt-2 border-t border-[#444444] space-y-2">
          <div className="text-[11px] font-semibold text-neutral-400">Schnellauswahl:</div>
          <div className="flex flex-wrap gap-1.5">
            {TOKEN_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => {
                  setKeyName(preset.key);
                  setLabel(preset.label);
                  setProvider(preset.provider);
                }}
                className="px-2.5 py-1 rounded-md bg-[#282828] hover:bg-[#3a3a3a] border border-[#454545] text-[11px] text-neutral-200 cursor-pointer transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Neues Token speichern */}
        <form onSubmit={handleSave} className="space-y-3 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                Schlüsselname (Identifier)
              </label>
              <input
                type="text"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="z. B. GEMINI_API_KEY"
                className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                Bezeichnung (optional)
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="z. B. Google Gemini Produktion"
                className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 mb-1 flex items-center gap-1.5">
              <KeyRound size={12} className="text-amber-400" />
              API-Token / Geheimnis
            </label>
            <input
              type="password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Token hier einfügen…"
              className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !keyName.trim() || !value.trim()}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            <span>{saving ? 'Speichere im OS-Tresor…' : 'Sicher im OS-Tresor speichern'}</span>
          </button>
        </form>
      </div>

      {/* Gespeicherte Tokens */}
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
            <Lock size={14} className="text-indigo-400" />
            <span>Hinterlegte API-Tokens ({tokens.length})</span>
          </h4>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-xs text-neutral-400 py-2">
            <Loader2 size={13} className="animate-spin" />
            <span>Lade Tresor-Einträge…</span>
          </div>
        ) : tokens.length === 0 ? (
          <p className="text-xs text-neutral-400">
            Noch keine API-Tokens hinterlegt. Wähle oben eine Vorlage oder vergib einen eigenen Schlüsselnamen.
          </p>
        ) : (
          <div className="space-y-2">
            {tokens.map((entry) => (
              <div
                key={entry.key}
                className="p-3 rounded-lg bg-[#282828] border border-[#3e3e3e] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <span className="font-mono text-indigo-300">{entry.key}</span>
                    {entry.label !== entry.key && (
                      <span className="text-neutral-400 font-normal">({entry.label})</span>
                    )}
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>
                      Wert: <code className="text-neutral-300">{entry.preview}</code>
                    </span>
                    <span>·</span>
                    <span>Tresor: {entry.storageBackend}</span>
                    <span>·</span>
                    <span>{new Date(entry.updatedAtMs).toLocaleString('de-DE')}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(entry.key)}
                  className="px-2.5 py-1.5 rounded bg-red-950/50 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Trash2 size={12} />
                  <span>Löschen</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
