import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { ExternalLink, Puzzle, RefreshCw, ShieldCheck } from 'lucide-react';
import { usePluginStore } from '../../stores/usePluginStore';

interface PluginPanelViewProps {
  pluginId: string;
  title?: string;
  html?: string;
  url?: string;
}

export const PluginPanelView: React.FC<PluginPanelViewProps> = ({
  pluginId,
  title,
  html,
  url,
}) => {
  const { t } = useTranslation();
  const plugin = usePluginStore((s) => s.plugins.find((p) => p.id === pluginId));
  const [reloadNonce, setReloadNonce] = useState(0);

  const safeUrl = url && /^https?:\/\//i.test(url.trim()) ? url.trim() : undefined;
  const displayTitle = title || plugin?.name || `Add-In (${pluginId})`;
  const defaultHtml = `<!doctype html>
<html>
  <head><meta charset="utf-8" /></head>
  <body style="font-family:system-ui,sans-serif;background:#1e1e1e;color:#e5e5e5;padding:24px;">
    <h2 style="margin-top:0;">${displayTitle}</h2>
    <p>${plugin?.description || 'Dieses Add-In hat noch keinen HTML- oder URL-Inhalt hinterlegt.'}</p>
  </body>
</html>`;

  return (
    <div className="flex flex-col h-full w-full bg-white dark:bg-slate-950">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-2 min-w-0">
          <Puzzle size={16} className="text-indigo-500 shrink-0" />
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
            {displayTitle}
          </span>
          {plugin && (
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
              v{plugin.version}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={13} />
            Sandbox
          </span>
        </div>

        <div className="flex items-center gap-2">
          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded text-xs bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
            >
              <ExternalLink size={12} />
              Extern öffnen
            </a>
          )}
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-2.5 py-1 rounded text-xs bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={12} />
            {t('small_mod.runner.reload_btn')}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {safeUrl ? (
          <iframe
            key={`url-${reloadNonce}`}
            src={safeUrl}
            title={displayTitle}
            sandbox="allow-scripts allow-forms allow-same-origin"
            className="w-full h-full border-0 bg-white"
          />
        ) : (
          <iframe
            key={`html-${reloadNonce}`}
            srcDoc={html || defaultHtml}
            title={displayTitle}
            sandbox="allow-scripts allow-forms"
            className="w-full h-full border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
};
