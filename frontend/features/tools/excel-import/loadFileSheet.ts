import type { readSheetRows } from './readWorkbook';

// Keep only the File between selections. Terminating the parser releases its cell objects.
export async function loadFileSheet(file: File, signal: AbortSignal, index?: number) {
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  if (typeof Worker === 'undefined') {
    const parser = await import('./readWorkbook');
    return parser.readSheetRows(bytes, file.name, index);
  }
  const worker = new Worker(new URL('./sheet.worker.ts', import.meta.url), { type: 'module' });
  let abort: (() => void) | undefined;
  try {
    return await new Promise<ReturnType<typeof readSheetRows>>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort);
      worker.onerror = event => reject(new Error(event.message || 'Excel-Datei konnte nicht gelesen werden.'));
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.postMessage({ bytes, name: file.name, index }, [bytes]);
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    worker.terminate();
  }
}
