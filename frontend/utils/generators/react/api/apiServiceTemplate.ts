import { BackendConfig } from '../../../../types/index';

export function buildReactApiServiceTemplate(
  config: BackendConfig,
  STORES_DATA: any[],
  querySqlEntries: Record<string, string>,
  queryFallbackEntries: Record<string, any[]>
): string {
  const apiService = `import axios from 'axios';
const getApiUrl = () => {
    let raw = (import.meta as any).env?.VITE_API_URL || '';
    if (raw) {
        let u = raw.trim();
        if (!u.endsWith('/')) u += '/';
        if (!u.includes('/api/')) u = u.replace(/\\/+$/, '') + '/api/';
        return u;
    }
    return typeof window !== 'undefined' && window.location.protocol.startsWith('http')
        ? (window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1') ? 'http://localhost:${config.port}/api/' : window.location.origin + '/api/')
        : 'http://localhost:${config.port}/api/';
};
export const isLocalMode = (): boolean => {
    if (typeof window === 'undefined') return false;
    const w = window as any;
    if (w.electronAPI || w.__TAURI__ || w.__TAURI_INTERNALS__ || window.location.protocol === 'file:' || window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost') return true;
    if (localStorage.getItem('app_mode') === 'local') return true;
    return false;
};
const API_URL = getApiUrl();

// withCredentials: true is required for Windows Auth (Negotiate) to work cross-origin
export const api = axios.create({ 
    baseURL: API_URL,
    withCredentials: true 
});

const DB_NAME = '${config.projectName.toLowerCase()}_db';
const DB_VERSION = 1;

const STORES = ${JSON.stringify(STORES_DATA, null, 2)};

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

export interface PagedResponse<T> {
    data: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

const openDB = (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (e) => {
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
const generateSimulatedJwt = (payload: any) => {
    try {
        const jsonStr = JSON.stringify(payload);
        const encodedPayload = btoa(encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (match, p1) => {
            return String.fromCharCode(parseInt(p1, 16));
        }));
        const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
        const signature = 'simulated-signature';
        return \`\${header}.\${encodedPayload}.\${signature}\`;
    } catch (e) {
        return 'mock.jwt.token';
    }
};

const getUserStoreName = (db: IDBDatabase): string => {
    const names = Array.from(db.objectStoreNames);
    const found = names.find(n => {
        const ln = n.toLowerCase().replace(/_|-/g, '');
        return ln === 'sysusers' || ln === 'users';
    });
    return found || 'users';
};

const parseEndpoint = (endpoint: string) => {
    const parts = endpoint.split('/').filter(Boolean);
    if (parts[0] === 'queries') {
        return { type: 'query', target: parts[1], id: undefined };
    }
    return { type: 'table', target: parts[0], id: parts[1] };
};

const findStoreConfig = (target: string) => {
    return STORES.find(s => 
        s.name.toLowerCase() === target.toLowerCase() || 
        (s.tableName && s.tableName.toLowerCase() === target.toLowerCase()) ||
        s.name.toLowerCase().replace(/_|-/g, '') === target.toLowerCase().replace(/_|-/g, '')
    );
};

export const get = async <T>(endpoint: string, params?: any): Promise<PagedResponse<T> | any> => {
    if (endpoint.startsWith('auth/')) {
        if (endpoint === 'auth/me') {
            const token = localStorage.getItem('auth_token');
            const savedUser = localStorage.getItem('auth_user');
            if (token && savedUser) {
                return { user: JSON.parse(savedUser) };
            }
            return null;
        }
        return null;
    }

    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    const cleanParams: any = {};
    if (params) {
        Object.keys(params).forEach(k => {
            const val = params[k];
            if (val !== undefined && val !== null && val !== '') {
                cleanParams[k] = val;
            }
        });
    }

    if (!isLocalMode()) {
        try {
            const token = localStorage.getItem('auth_token');
            const headers: any = {};
            if (token) {
                headers['Authorization'] = 'Bearer ' + token;
            }
            const response = await api.get(cleanEndpoint, { params: cleanParams, headers });
            if (response && response.data !== undefined && response.data !== null) {
                if (Array.isArray(response.data)) {
                    let arrRows = [...response.data];
                    if (cleanParams.search) {
                        const term = String(cleanParams.search).toLowerCase();
                        arrRows = arrRows.filter((row: any) => Object.values(row || {}).some(v => String(v ?? '').toLowerCase().includes(term)));
                    }
                    if (cleanParams.filters) {
                        try {
                            const fObj = typeof cleanParams.filters === 'string' ? JSON.parse(cleanParams.filters) : cleanParams.filters;
                            Object.entries(fObj || {}).forEach(([colKey, rawVal]) => {
                                const terms = String(rawVal ?? '').toLowerCase().trim().split(/\\s+/).filter(Boolean);
                                if (!terms.length) return;
                                arrRows = arrRows.filter((row: any) => {
                                    const matchKey = Object.keys(row || {}).find(k => k.toLowerCase() === colKey.toLowerCase());
                                    const cellStr = String(matchKey ? row[matchKey] : '').toLowerCase();
                                    return terms.every(t => cellStr.includes(t));
                                });
                            });
                        } catch {}
                    }
                    const p = Number(cleanParams.page || 1);
                    const ps = Number(cleanParams.pageSize || 20);
                    const tot = arrRows.length;
                    const start = (p - 1) * ps;
                    return { data: arrRows.slice(start, start + ps), total: tot, page: p, pageSize: ps, totalPages: Math.ceil(tot / ps) || 1 };
                }
                return response.data;
            }
        } catch (apiErr) {
            // Fallback to IndexedDB simulation if server API request fails or is offline
        }
    } else {
        const w = window as any;
        if (w.electronAPI?.readJson) {
            try {
                const localRes = await w.electronAPI.readJson(cleanEndpoint);
                if (localRes !== undefined && localRes !== null) return localRes;
            } catch(e) {}
        }
    }

    const { type, target, id } = parseEndpoint(endpoint);
    
    if (type === 'query') {
        const w = window as any;
        const tauriInvoke = w.__TAURI__?.core?.invoke || w.__TAURI_INTERNALS__?.invoke;
        const sql = QUERY_SQL_MAP[target] || QUERY_SQL_MAP[target.toLowerCase()];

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
            const fallback = QUERY_FALLBACK_DATA[target] || QUERY_FALLBACK_DATA[target.toLowerCase()];
            if (Array.isArray(fallback)) {
                rows = [...fallback];
            }
        }

        if (rows !== null) {
            if (params?.search) {
                const term = String(params.search).toLowerCase();
                rows = rows.filter(row => Object.values(row).some(val => String(val ?? '').toLowerCase().includes(term)));
            }
            const page = Number(params?.page || 1);
            const pageSize = Number(params?.pageSize || 20);
            const total = rows.length;
            const totalPages = Math.ceil(total / pageSize) || 1;
            const startIdx = (page - 1) * pageSize;
            const pagedRows = rows.slice(startIdx, startIdx + pageSize);
            return { data: pagedRows, total, page, pageSize, totalPages };
        }

        const storeConfig = findStoreConfig(target);
        if (storeConfig) {
            const db = await openDB();
            if (db.objectStoreNames.contains(storeConfig.name)) {
                return new Promise((resolve, reject) => {
                    const tx = db.transaction(storeConfig.name, 'readonly');
                    const store = tx.objectStore(storeConfig.name);
                    const request = store.getAll();
                    request.onsuccess = () => {
                        let storeRows = request.result || [];
                        if (params?.search) {
                            const term = String(params.search).toLowerCase();
                            storeRows = storeRows.filter(row => Object.values(row).some(val => String(val).toLowerCase().includes(term)));
                        }
                        const page = Number(params?.page || 1);
                        const pageSize = Number(params?.pageSize || 20);
                        const total = storeRows.length;
                        const totalPages = Math.ceil(total / pageSize) || 1;
                        const startIdx = (page - 1) * pageSize;
                        const pagedRows = storeRows.slice(startIdx, startIdx + pageSize).map(row => normalizeKeys(row, storeConfig));
                        resolve({ data: pagedRows, total, page, pageSize, totalPages });
                    };
                    request.onerror = () => reject(request.error);
                });
            }
        }
        return { data: [], total: 0, page: 1, pageSize: 20, totalPages: 1 };
    }

    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) {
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
                            String(val ?? '').toLowerCase().includes(term)
                        );
                    });
                }
                if (params?.filters) {
                    try {
                        const fObj = typeof params.filters === 'string' ? JSON.parse(params.filters) : params.filters;
                        Object.entries(fObj || {}).forEach(([colKey, rawVal]) => {
                            const terms = String(rawVal ?? '').toLowerCase().trim().split(/\\s+/).filter(Boolean);
                            if (!terms.length) return;
                            rows = rows.filter(row => {
                                const matchKey = Object.keys(row || {}).find(k => k.toLowerCase() === colKey.toLowerCase());
                                const cellStr = String(matchKey ? row[matchKey] : '').toLowerCase();
                                return terms.every(t => cellStr.includes(t));
                            });
                        });
                    } catch {}
                }
                
                const page = Number(params?.page || 1);
                const pageSize = Number(params?.pageSize || 20);
                const total = rows.length;
                const totalPages = Math.ceil(total / pageSize);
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
};

export const post = async <T>(endpoint: string, data: any): Promise<T> => {
    const cleanEndpoint = (endpoint || '').replace(/^\\/+/g, '');
    if (endpoint.startsWith('auth/')) {
        if (!isLocalMode()) {
            try {
                const response = await api.post(cleanEndpoint, data);
                if (response && response.data) {
                    if (response.data.token) {
                        localStorage.setItem('auth_token', response.data.token);
                        if (response.data.user) localStorage.setItem('auth_user', JSON.stringify(response.data.user));
                    }
                    return response.data;
                }
            } catch (err) {
                // fallback
            }
        }
        if (endpoint === 'auth/login') {
            return loginUser(data) as any;
        }
        if (endpoint === 'auth/register') {
            return registerUser(data) as any;
        }
        if (endpoint === 'auth/login-sso') {
            const token = generateSimulatedJwt({ unique_name: data.provider || 'sso', role: 'User' });
            const user = { username: (data.provider || 'sso') + 'User', email: 'sso@example.com', role: 'User' };
            localStorage.setItem('auth_token', token);
            localStorage.setItem('auth_user', JSON.stringify(user));
            return { token, user } as any;
        }
        throw new Error('Unsupported auth endpoint: ' + endpoint);
    }

    if (!isLocalMode()) {
        try {
            const token = localStorage.getItem('auth_token');
            const headers: any = {};
            if (token) headers['Authorization'] = 'Bearer ' + token;
            const response = await api.post(cleanEndpoint, data, { headers });
            if (response && response.data !== undefined) {
                return response.data;
            }
        } catch (apiErr) {
            // Fallback to IndexedDB simulation
        }
    }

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

    const payload = normalizeKeysOnWrite({ ...data }, storeConfig);
    
    if (payload[keyPath] === undefined || payload[keyPath] === null || payload[keyPath] === '') {
        const numericKeys = records.map(r => Number(r[keyPath])).filter(n => !isNaN(n));
        if (numericKeys.length > 0) {
            payload[keyPath] = Math.max(...numericKeys) + 1;
        } else {
            payload[keyPath] = Date.now();
        }
    }
    if (storeConfig && storeConfig.pkFieldName && payload[storeConfig.pkFieldName] === undefined) {
        payload[storeConfig.pkFieldName] = payload[keyPath];
    }
    if (payload['id'] === undefined) {
        payload['id'] = payload[keyPath];
    }

    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(payload);
        request.onsuccess = () => resolve(normalizeKeys(payload, storeConfig) as T);
        request.onerror = () => reject(request.error);
    });
};

export const put = async <T>(endpoint: string, dataOrId?: any, dataPayload?: any): Promise<T> => {
    let endpointPath = endpoint || '';
    let payloadData = dataOrId;
    if (dataPayload !== undefined) {
        endpointPath = endpointPath + '/' + dataOrId;
        payloadData = dataPayload;
    }
    const cleanEndpoint = endpointPath.replace(/^\\/+/g, '');
    if (!isLocalMode()) {
        try {
            const token = localStorage.getItem('auth_token');
            const headers: any = {};
            if (token) headers['Authorization'] = 'Bearer ' + token;
            const response = await api.put(cleanEndpoint, payloadData, { headers });
            if (response && response.data !== undefined) {
                return response.data;
            }
        } catch (apiErr) {
            // Fallback to IndexedDB simulation
        }
    }

    const { target, id } = parseEndpoint(cleanEndpoint);
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;
    const keyPath = storeConfig ? storeConfig.keyPath : 'id';

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) {
        throw new Error('Store not found: ' + storeName);
    }

    const payload = normalizeKeysOnWrite({ ...payloadData }, storeConfig);
    if (id) {
        payload[keyPath] = isNaN(Number(id)) ? id : Number(id);
    }

    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.put(payload);
        request.onsuccess = () => resolve(normalizeKeys(payload, storeConfig) as T);
        request.onerror = () => reject(request.error);
    });
};

export const remove = async (endpoint: string, itemId?: any): Promise<any> => {
    let endpointPath = endpoint || '';
    if (itemId !== undefined && itemId !== null) {
        endpointPath = endpointPath + '/' + itemId;
    }
    const cleanEndpoint = endpointPath.replace(/^\\/+/g, '');
    if (!isLocalMode()) {
        try {
            const token = localStorage.getItem('auth_token');
            const headers: any = {};
            if (token) headers['Authorization'] = 'Bearer ' + token;
            const response = await api.delete(cleanEndpoint, { headers });
            if (response && response.data !== undefined) {
                return response.data;
            }
        } catch (apiErr) {
            // Fallback to IndexedDB simulation
        }
    }

    const { target, id } = parseEndpoint(cleanEndpoint);
    const storeConfig = findStoreConfig(target);
    const storeName = storeConfig ? storeConfig.name : target;

    if (!id) throw new Error('Delete requires an ID');

    const db = await openDB();
    if (!db.objectStoreNames.contains(storeName)) {
        throw new Error('Store not found: ' + storeName);
    }

    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const parsedId = isNaN(Number(id)) ? id : Number(id);
        const request = store.delete(parsedId);
        request.onsuccess = () => resolve({ success: true });
        request.onerror = () => reject(request.error);
    });
};

export const del = remove;

// Local Auth API using IndexedDB
export const loginUser = async (credentials: any) => {
    const db = await openDB();
    const storeName = getUserStoreName(db);
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => {
            const users = request.result || [];
            const user = users.find((u: any) => {
                const uName = (u.Username || u.username || '').toLowerCase();
                return uName === credentials.username.toLowerCase();
            });

            const passwordMatches = user && (
                user.PasswordHash === credentials.password ||
                user.passwordHash === credentials.password ||
                user.Password === credentials.password ||
                user.password === credentials.password
            );

            if (user && passwordMatches) {
                const uName = user.Username || user.username || credentials.username;
                const uEmail = user.Email || user.email || (uName + '@demo.com');
                const roleId = user.RoleId !== undefined ? user.RoleId : (user.roleId !== undefined ? user.roleId : 4);
                let role = user.Role || user.role || 'User';
                if (roleId === 1) role = 'Admin';
                else if (roleId === 2) role = 'Manager';
                else if (roleId === 3) role = 'Editor';
                else if (roleId === 4) role = 'User';

                const token = generateSimulatedJwt({ unique_name: uName, role });
                localStorage.setItem('auth_token', token);
                localStorage.setItem('auth_user', JSON.stringify({ username: uName, email: uEmail, role }));
                resolve({ token, user: { username: uName, email: uEmail, role } });
            } else {
                if (credentials.username === 'admin' && (credentials.password === 'admin' || credentials.password === 'admin123')) {
                    const token = generateSimulatedJwt({ unique_name: 'admin', role: 'Admin' });
                    localStorage.setItem('auth_token', token);
                    localStorage.setItem('auth_user', JSON.stringify({ username: 'admin', email: 'admin@example.com', role: 'Admin' }));
                    resolve({ token, user: { username: 'admin', email: 'admin@example.com', role: 'Admin' } });
                } else if (credentials.username === 'user' && (credentials.password === 'user' || credentials.password === 'user123')) {
                    const token = generateSimulatedJwt({ unique_name: 'user', role: 'User' });
                    localStorage.setItem('auth_token', token);
                    localStorage.setItem('auth_user', JSON.stringify({ username: 'user', email: 'user@example.com', role: 'User' }));
                    resolve({ token, user: { username: 'user', email: 'user@example.com', role: 'User' } });
                } else {
                    reject(new Error('Ungültige Anmeldedaten'));
                }
            }
        };
        request.onerror = () => reject(request.error);
    });
};

export const registerUser = async (userData: any) => {
    const db = await openDB();
    const storeName = getUserStoreName(db);
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        
        const pkField: any = (Array.isArray(store.keyPath) ? store.keyPath[0] : store.keyPath) || 'id';
        const payload: any = {};
        
        if (pkField === 'username') {
            payload.username = userData.username;
            payload.Username = userData.username;
        } else {
            payload[pkField] = Date.now();
        }
        payload.Username = userData.username;
        payload.username = userData.username;
        payload.PasswordHash = userData.password;
        payload.password = userData.password;
        payload.Email = userData.email;
        payload.email = userData.email;
        payload.RoleId = 4;
        payload.roleId = 4;
        payload.IsActive = true;
        payload.isActive = true;

        const request = store.put(payload);
        request.onsuccess = () => resolve({ success: true });
        request.onerror = () => reject(request.error);
    });
};

export const changePassword = async (data: any) => {
    const db = await openDB();
    const savedUser = localStorage.getItem('auth_user');
    if (!savedUser) throw new Error('Not logged in');
    const { username } = JSON.parse(savedUser);
    const storeName = getUserStoreName(db);

    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const getReq = store.getAll();
        getReq.onsuccess = () => {
            const users = getReq.result || [];
            const user = users.find((u: any) => {
                const uName = (u.Username || u.username || '').toLowerCase();
                return uName === username.toLowerCase();
            });

            if (user) {
                if (user.PasswordHash !== undefined) user.PasswordHash = data.newPassword;
                if (user.passwordHash !== undefined) user.passwordHash = data.newPassword;
                if (user.Password !== undefined) user.Password = data.newPassword;
                if (user.password !== undefined) user.password = data.newPassword;
                
                const putReq = store.put(user);
                putReq.onsuccess = () => resolve({ success: true });
                putReq.onerror = () => reject(putReq.error);
            } else {
                reject(new Error('User not found'));
            }
        };
        getReq.onerror = () => reject(getReq.error);
    });
};

export const logoutUser = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    window.location.href = '/login';
};

`;;
  
  return apiService;
}
