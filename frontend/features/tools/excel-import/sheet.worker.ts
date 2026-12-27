import { readSheetRows } from './readWorkbook';

self.onmessage = ({ data: { bytes, name, index } }) => {
  try {
    self.postMessage(readSheetRows(bytes, name, index));
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
