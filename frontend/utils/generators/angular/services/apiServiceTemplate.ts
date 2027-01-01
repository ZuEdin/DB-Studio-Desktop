import { BackendConfig } from '../../../../types/index';

export function buildAngularApiServiceTemplate(
  config: BackendConfig,
  STORES_DATA: any[],
  querySqlEntries: Record<string, string>,
  queryFallbackEntries: Record<string, any[]>
): string {
  const apiService = `import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, from, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

const DB_NAME = '${config.projectName.toLowerCase()}_db';
const DB_VERSION = 1;
const STORES: any[] = ${JSON.stringify(STORES_DATA, null, 2)};

const QUERY_SQL_MAP: Record<string, string> = ${JSON.stringify(querySqlEntries, null, 2)};

const QUERY_FALLBACK_DATA: Record<string, any[]> = ${JSON.stringify(queryFallbackEntries, null, 2)};

const normalizeKeys = (row: any, storeConfig: any) => {
    if (!row) return row;
    const normalized = { ...row };
    if (storeConfig && storeConfig.fields) {
        storeConfig.fields.forEach((fName: string) => {
            const camelKey = fName.charAt(0).toLowerCase() + fName.slice(1);
            const pascalKey = fName.charAt(0).toUpperCase() + fName.slice(1);
            const rowKeys = Object.keys(row);
            const matchedKey = rowKeys.find(k => k.toLowerCase() === fName.toLowerCase());
            if (matchedKey !== undefined) {
                normalized[camelKey] = row[matchedKey];
                normalized[pascalKey] = row[matchedKey];
                normalized[fName] = row[matchedKey];
            }
        });
    } else {
        Object.keys(row).forEach(key => {
            const camel = key.charAt(0).toLowerCase() + key.slice(1);
            if (normalized[camel] === undefined) {
                normalized[camel] = row[key];
            }
        });
    }
    return normalized;
};

const normalizeKeysOnWrite = (row: any, storeConfig: any) => {
    if (!row) return row;
    const normalized = { ...row };
    if (storeConfig && storeConfig.fields) {
        storeConfig.fields.forEach((fName: string) => {
            const camelKey = fName.charAt(0).toLowerCase() + fName.slice(1);
            const pascalKey = fName.charAt(0).toUpperCase() + fName.slice(1);
            if (row[camelKey] !== undefined) {
                normalized[fName] = row[camelKey];
                normalized[pascalKey] = row[camelKey];
            } else if (row[fName] !== undefined) {
                normalized[camelKey] = row[fName];
                normalized[pascalKey] = row[fName];
            }
        });
    }
    return normalized;
};

const openDB = (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            return reject(new Error('IndexedDB not supported'));
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            STORES.forEach(store => {
                if (!db.objectStoreNames.contains(store.name)) {
                    db.createObjectStore(store.name, { keyPath: store.keyPath || 'id', autoIncrement: true });
                }
            });
            if (!db.objectStoreNames.contains('users')) {
                db.createObjectStore('users', { keyPath: 'username' });
            }
        };
        request.onsuccess = () => {
            const db = request.result;
            const seedKey = 'db_seeded_' + DB_NAME + '_v' + DB_VERSION + '_' + STORES.map(s => s.name + '_' + (s.fields?.join('-') || '') + '_' + (s.data?.length || 0)).join('_');
            if (!localStorage.getItem(seedKey)) {
                const promises = STORES.map(store => {
                    if (store.data && store.data.length > 0 && db.objectStoreNames.contains(store.name)) {
                        return new Promise<void>((res) => {
                            try {
                                const tx = db.transaction(store.name, 'readwrite');
                                const objStore = tx.objectStore(store.name);
                                const clearReq = objStore.clear();
                                clearReq.onsuccess = () => {
                                    store.data.forEach((rawRow: any, idx: number) => {
                                        try {
                                            const row = normalizeKeysOnWrite({ ...rawRow }, store);
                                            const kp = store.keyPath || 'id';
                                            if (row[kp] === undefined || row[kp] === null || row[kp] === '') {
                                                const foundKey = Object.keys(row).find(k => k.toLowerCase() === kp.toLowerCase() || k.toLowerCase() === 'id');
                                                if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && row[foundKey] !== '') {
                                                    row[kp] = row[foundKey];
                                                } else {
                                                    row[kp] = idx + 1;
                                                }
                                            }
                                            if (store.pkFieldName && row[store.pkFieldName] === undefined) {
                                                row[store.pkFieldName] = row[kp];
                                            }
                                            if (row['id'] === undefined) {
                                                row['id'] = row[kp];
                                            }
                                            objStore.put(row);
                                        } catch (rowErr) {
                                            console.warn('[IDB Seeding] Row skipped:', rowErr);
                                        }
                                    });
                                    tx.oncomplete = () => res();
                                    tx.onerror = () => res();
                                };
                                clearReq.onerror = () => res();
                            } catch (err) {
                                res();
                            }
                        });
                    }
                    return Promise.resolve();
                });
                
                Promise.all(promises).then(() => {
                    localStorage.setItem(seedKey, 'true');
                    resolve(db);
                }).catch(() => {
                    resolve(db);
                });
            } else {
                resolve(db);
            }
        };
        request.onerror = () => reject(request.error);
    });
};

const parseEndpoint = (endpoint: string) => {
    const parts = (endpoint || '').split('/').filter(Boolean);
    if (parts[0] === 'queries') {
        return { type: 'query', target: parts[1], id: undefined };
    }
    return { type: 'table', target: parts[0], id: parts[1] };
};

const findStoreConfig = (target: string) => {
    if (!target) return undefined;
    return STORES.find(s => 
        s.name.toLowerCase() === target.toLowerCase() || 
        (s.tableName && s.tableName.toLowerCase() === target.toLowerCase()) ||
        s.name.toLowerCase().replace(/_|-/g, '') === target.toLowerCase().replace(/_|-/g, '')
    );
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  private baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) { }

  public isLocalMode(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as any;
    return Boolean(w.electronAPI || w.__TAURI__ || w.__TAURI_INTERNALS__ || window.location.protocol === 'file:' || window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost' || localStorage.getItem('app_mode') === 'local');
  }

  private getUrl(ep: string): string {
    let base = this.baseUrl ? (this.baseUrl.endsWith('/') ? this.baseUrl : this.baseUrl + '/') : '/api/';
    if (typeof window !== 'undefined' && (window.location.protocol === 'file:' || !window.location.origin.startsWith('http') || base.startsWith('file:') || base === '/api/' || base === 'api/')) {
      if (window.location.protocol === 'file:' || !window.location.origin.startsWith('http')) {
        if (!base || !base.startsWith('http')) {
          base = 'http://localhost:${config.port || 3000}/api/';
        }
      } else if (window.location.origin && window.location.origin.startsWith('http')) {
        if (base === '/api/' || base === 'api/' || base.startsWith('file:')) {
          base = window.location.origin + '/api/';
        }
      }
    }
    const cleanEp = (ep || '').replace(/^\\/+/g, '');
    return base + cleanEp;
  }

  private async getLocalData(endpoint: string, params?: any): Promise<any> {
    const w = window as any;
    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    if (w.electronAPI?.readJson) {
      try {
        const localRes = await w.electronAPI.readJson(cleanEndpoint);
        if (localRes !== undefined && localRes !== null) return localRes;
      } catch(e) {}
    }
    return this.getDBData(endpoint, params);
  }

  private async getDBData(endpoint: string, params?: any): Promise<any> {
    const { type, target, id } = parseEndpoint(endpoint);
    if (type === 'query') {
        const w = window as any;
        const tauriInvoke = w.__TAURI__?.core?.invoke || w.__TAURI_INTERNALS__?.invoke;
        const sql = QUERY_SQL_MAP[target] || QUERY_SQL_MAP[(target || '').toLowerCase()];
        let rows: any[] | null = null;
        if (tauriInvoke && sql) {
            try {
                const res: any = await tauriInvoke('execute_local_query', { sql });
                if (res && res.success && typeof res.data === 'string') {
                    const parsed = JSON.parse(res.data);
                    if (Array.isArray(parsed)) rows = parsed;
                }
            } catch (e) {
                console.warn('[Tauri Query Fallback]', e);
            }
        }
        if (rows === null) {
            const fallback = QUERY_FALLBACK_DATA[target] || QUERY_FALLBACK_DATA[(target || '').toLowerCase()];
            rows = Array.isArray(fallback) ? [...fallback] : [];
        }
        if (params?.search) {
            const term = String(params.search).toLowerCase();
            rows = rows.filter(row => Object.values(row || {}).some(val => String(val ?? '').toLowerCase().includes(term)));
        }
        const page = Number(params?.page || 1);
        const pageSize = Number(params?.pageSize || 20);
        const total = rows.length;
        const totalPages = Math.ceil(total / pageSize) || 1;
        const startIdx = (page - 1) * pageSize;
        return { data: rows.slice(startIdx, startIdx + pageSize), total, page, pageSize, totalPages };
    }
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;
    const db = await openDB().catch(() => null);
    if (!db || !db.objectStoreNames.contains(storeName)) {
        return id ? null : { data: [], total: 0, page: 1, pageSize: 20, totalPages: 1 };
    }

    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        
        if (id) {
            const parsedId = isNaN(Number(id)) ? id : Number(id);
            const request = store.get(parsedId);
            request.onsuccess = () => {
                resolve(normalizeKeys(request.result, storeConfig) || null);
            };
            request.onerror = () => reject(request.error);
        } else {
            const request = store.getAll();
            request.onsuccess = () => {
                let rows = request.result || [];
                
                if (params?.search) {
                    const term = String(params.search).toLowerCase();
                    rows = rows.filter(row => {
                        return Object.values(row).some(val => 
                            String(val).toLowerCase().includes(term)
                        );
                    });
                }
                
                const page = Number(params?.page || 1);
                const pageSize = Number(params?.pageSize || 20);
                const total = rows.length;
                const totalPages = Math.ceil(total / pageSize) || 1;
                const startIdx = (page - 1) * pageSize;
                const pagedRows = rows.slice(startIdx, startIdx + pageSize).map(row => normalizeKeys(row, storeConfig));
                
                resolve({
                    data: pagedRows,
                    total,
                    page,
                    pageSize,
                    totalPages
                });
            };
            request.onerror = () => reject(request.error);
        }
    });
  }

  private async postLocalData(endpoint: string, data: any): Promise<any> {
    const w = window as any;
    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    if (w.electronAPI?.writeJson) {
      try {
        const localRes = await w.electronAPI.writeJson(cleanEndpoint, data);
        if (localRes !== undefined && localRes !== null) return localRes;
      } catch(e) {}
    }
    return this.postDBData(endpoint, data);
  }

  private async postDBData(endpoint: string, data: any): Promise<any> {
    const { target } = parseEndpoint(endpoint);
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;
    const keyPath = storeConfig ? storeConfig.keyPath : 'id';

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) {
        throw new Error('Store not found: ' + storeName);
    }

    const records = await new Promise<any[]>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });

    let maxId = 0;
    records.forEach(r => {
        const val = Number(r[keyPath]);
        if (!isNaN(val) && val > maxId) maxId = val;
    });

    const writeRecord = normalizeKeysOnWrite({ ...data }, storeConfig);
    if (!writeRecord[keyPath]) {
        writeRecord[keyPath] = maxId + 1;
    }

    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(writeRecord);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });

    return normalizeKeys(writeRecord, storeConfig);
  }

  private async putLocalData(endpoint: string, id: any, data: any): Promise<any> {
    const w = window as any;
    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    if (w.electronAPI?.writeJson) {
      try {
        const localRes = await w.electronAPI.writeJson(\`\${cleanEndpoint}/\${id}\`, data);
        if (localRes !== undefined && localRes !== null) return localRes;
      } catch(e) {}
    }
    return this.putDBData(endpoint, id, data);
  }

  private async putDBData(endpoint: string, id: any, data: any): Promise<any> {
    const { target } = parseEndpoint(endpoint);
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;
    const keyPath = storeConfig ? storeConfig.keyPath : 'id';

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) {
        throw new Error('Store not found: ' + storeName);
    }

    const parsedId = isNaN(Number(id)) ? id : Number(id);
    const existing = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(parsedId);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });

    const updated = normalizeKeysOnWrite({ ...existing, ...data, [keyPath]: parsedId }, storeConfig);

    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(updated);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });

    return normalizeKeys(updated, storeConfig);
  }

  private async deleteLocalData(endpoint: string, id: any): Promise<void> {
    const w = window as any;
    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    if (w.electronAPI?.deleteJson) {
      try {
        await w.electronAPI.deleteJson(\`\${cleanEndpoint}/\${id}\`);
        return;
      } catch(e) {}
    }
    return this.deleteDBData(endpoint, id);
  }

  private async deleteDBData(endpoint: string, id: any): Promise<void> {
    const { target } = parseEndpoint(endpoint);
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) return;

    const parsedId = isNaN(Number(id)) ? id : Number(id);

    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(parsedId);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
  }

  get<T>(endpoint: string, params: any = {}): Observable<T> {
    if (this.isLocalMode()) {
      return from(this.getLocalData(endpoint, params) as Promise<T>);
    }
    return this.http.get<T>(this.getUrl(endpoint), { params, withCredentials: true }).pipe(
      catchError(() => from(this.getLocalData(endpoint, params) as Promise<T>))
    );
  }

  getAll(endpoint: string, page: number = 1, pageSize: number = 20, search: string = '', extraParams: any = {}): Observable<any> {
    const queryParams = { page, pageSize, search, ...extraParams };
    if (this.isLocalMode()) {
      return from(this.getLocalData(endpoint, queryParams));
    }
    let params = new HttpParams()
        .set('page', page.toString())
        .set('pageSize', pageSize.toString());
    
    if (search) {
        params = params.set('search', search);
    }

    if (extraParams) {
        Object.keys(extraParams).forEach(key => {
            if (extraParams[key] !== null && extraParams[key] !== undefined && extraParams[key] !== '') {
                params = params.set(key, extraParams[key].toString());
            }
        });
    }

    return this.http.get<any>(this.getUrl(endpoint), { params, withCredentials: true }).pipe(
      map(response => {
          if (Array.isArray(response)) {
              return { data: response, total: response.length, page: 1, totalPages: 1 };
          }
          if (response && response.data && Array.isArray(response.data)) {
              return response;
          }
          return { data: [], total: 0, page: 1, totalPages: 0 };
      }),
      catchError(() => from(this.getLocalData(endpoint, queryParams)))
    );
  }

  getById(endpoint: string, id: any): Observable<any> {
    if (this.isLocalMode()) {
      return from(this.getLocalData(\`\${endpoint}/\${id}\`));
    }
    return this.http.get<any>(this.getUrl(endpoint) + '/' + id, { withCredentials: true }).pipe(
      catchError(() => from(this.getLocalData(\`\${endpoint}/\${id}\`)))
    );
  }

  create(endpoint: string, item: any): Observable<any> {
    if (this.isLocalMode()) {
      return from(this.postLocalData(endpoint, item));
    }
    return this.http.post<any>(this.getUrl(endpoint), item, { withCredentials: true }).pipe(
      catchError(() => from(this.postLocalData(endpoint, item)))
    );
  }

  update(endpoint: string, id: any, item: any): Observable<any> {
    if (this.isLocalMode()) {
      return from(this.putLocalData(endpoint, id, item));
    }
    return this.http.put<any>(this.getUrl(endpoint) + '/' + id, item, { withCredentials: true }).pipe(
      catchError(() => from(this.putLocalData(endpoint, id, item)))
    );
  }

  delete(endpoint: string, id: any): Observable<void> {
    if (this.isLocalMode()) {
      return from(this.deleteLocalData(endpoint, id));
    }
    return this.http.delete<void>(this.getUrl(endpoint) + '/' + id, { withCredentials: true }).pipe(
      catchError(() => from(this.deleteLocalData(endpoint, id)))
    );
  }
}`;
  return apiService;
}
