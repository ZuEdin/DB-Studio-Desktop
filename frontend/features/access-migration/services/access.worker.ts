import './workerGlobals';
import { BrowserAccess } from './browserAccess';

self.onmessage = async ({ data: { buffer, name, password } }) => {
  try {
    self.postMessage({ result: await BrowserAccess.parseAccessBuffer(buffer, name, password) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
