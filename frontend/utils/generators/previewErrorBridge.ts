import type { VirtualFile } from '../../types/index';

const BRIDGE_MARKER = 'data-dbstudio-preview-bridge';

export const PREVIEW_ERROR_BRIDGE_SCRIPT = `<script ${BRIDGE_MARKER}="1">
(function(){
  if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
  var send = function(level, message, source, stack) {
    try {
      window.parent.postMessage({
        type: 'DBSTUDIO_PREVIEW_LOG',
        level: level,
        message: String(message || ''),
        source: source ? String(source) : '',
        stack: stack ? String(stack) : '',
        timestampMs: Date.now()
      }, '*');
    } catch (_) {}
  };
  var fmt = function(args) {
    return Array.prototype.slice.call(args).map(function(a) {
      if (a instanceof Error) return a.message + (a.stack ? '\\n' + a.stack : '');
      if (typeof a === 'object' && a !== null) {
        try { return JSON.stringify(a); } catch (_) { return String(a); }
      }
      return String(a);
    }).join(' ');
  };
  window.addEventListener('error', function(e) {
    var msg = String(e.message || 'Unhandled script error');
    var src = e.filename ? (e.filename + ':' + (e.lineno || 0) + ':' + (e.colno || 0)) : '';
    var st = e.error && e.error.stack ? String(e.error.stack) : '';
    // Ignore Tauri WebView2 iframe bootstrap noise (not an application error)
    if (!e.filename && msg.indexOf("reading 'plugins'") !== -1) return;
    send('error', msg, src, st);
  });
  window.addEventListener('unhandledrejection', function(e) {
    var r = e.reason;
    var msg = r instanceof Error ? r.message : (typeof r === 'string' ? r : fmt([r]));
    var st = r instanceof Error && r.stack ? r.stack : '';
    send('error', 'Unhandled Promise Rejection: ' + msg, 'Promise', st);
  });
  var origErr = console.error;
  console.error = function() {
    send('error', fmt(arguments), 'console.error', '');
    return origErr.apply(console, arguments);
  };
  var origWarn = console.warn;
  console.warn = function() {
    send('warn', fmt(arguments), 'console.warn', '');
    return origWarn.apply(console, arguments);
  };
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      return origFetch(input, init).then(function(res) {
        if (!res.ok) {
          send('network', 'HTTP ' + res.status + ' ' + res.statusText + ' (' + url + ')', 'fetch', '');
        }
        return res;
      }, function(err) {
        send('network', 'Fetch failed (' + url + '): ' + (err && err.message ? err.message : String(err)), 'fetch', '');
        throw err;
      });
    };
  }
})();
</script>`;

/**
 * Injects the zero-overhead iframe error bridge into generated HTML entrypoints
 * so DB Studio Pro's Runner window and detached JS Console capture browser JS & API errors live.
 */
export function injectPreviewErrorBridgeIntoFiles(files: VirtualFile[]): VirtualFile[] {
  return files.map((file) => {
    if (file.name.toLowerCase() !== 'index.html' || !file.content) return file;
    if (file.content.includes(BRIDGE_MARKER)) return file;
    const headCloseIdx = file.content.toLowerCase().indexOf('</head>');
    if (headCloseIdx < 0) return file;
    const updated =
      file.content.slice(0, headCloseIdx) +
      `  ${PREVIEW_ERROR_BRIDGE_SCRIPT}\n` +
      file.content.slice(headCloseIdx);
    return { ...file, content: updated };
  });
}
