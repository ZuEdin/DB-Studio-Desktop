
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { DbType } from '../../types/index';
import { X, Save, Server, Database, User, Key, FileCode, CheckCircle, Globe } from 'lucide-react';
import { useProjectStore } from '../../stores/useProjectStore';
import { DbConnectionProfile, listDbConnections } from '../../services/nativeDbService';
import { isTauriRuntime } from '../../services/tauriIpc';

interface ConnectionSettingsModalProps {
  dbType: DbType;
  currentConnectionString: string;
  onSave: (connectionString: string) => void;
  onClose: () => void;
}

export const ConnectionSettingsModal: React.FC<ConnectionSettingsModalProps> = ({ dbType, currentConnectionString, onSave, onClose }) => {
  const { t } = useTranslation();
  const [server, setServer] = useState('localhost');
  const [database, setDatabase] = useState('my_db');
  const [user, setUser] = useState('root');
  const [password, setPassword] = useState('');
  const [port, setPort] = useState('');
  const [sqliteFile, setSqliteFile] = useState('app.db');
  const [noSqlUri, setNoSqlUri] = useState('mongodb://localhost:27017');
  const [trusted, setTrusted] = useState(true); // For SQL Server
  const projectStore = useProjectStore();
  const [onlineProfiles, setOnlineProfiles] = useState<DbConnectionProfile[]>([]);
  const [onlineConnectionId, setOnlineConnectionId] = useState(
    projectStore.backendConfig?.onlineConnectionId || ''
  );
  const [onlineLiveMode, setOnlineLiveMode] = useState(
    Boolean(projectStore.backendConfig?.onlineLiveMode)
  );

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void listDbConnections().then(setOnlineProfiles).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentConnectionString) return;

    if (dbType === DbType.SQLite) {
       const match = currentConnectionString.match(/Data Source=(.*?)(?:;|$)/i);
       if (match) setSqliteFile(match[1]);
    } else if (dbType === DbType.NoSQL) {
       // Simple check if it looks like a URI
       if (currentConnectionString.startsWith('mongodb://') || currentConnectionString.startsWith('mongodb+srv://')) {
           setNoSqlUri(currentConnectionString);
       }
    } else {
       // Parse standard connection string parts
       const sMatch = currentConnectionString.match(/(?:Server|Data Source|Host)=(.*?)(?:;|$)/i);
       if(sMatch) setServer(sMatch[1]);

       const dMatch = currentConnectionString.match(/(?:Database|Initial Catalog)=(.*?)(?:;|$)/i);
       if(dMatch) setDatabase(dMatch[1]);

       const uMatch = currentConnectionString.match(/(?:User Id|Uid|User)=(.*?)(?:;|$)/i);
       if(uMatch) { 
           setUser(uMatch[1]); 
           setTrusted(false); 
       } else if (currentConnectionString.toLowerCase().includes('trusted_connection=true')) {
           setTrusted(true);
       }

       const pMatch = currentConnectionString.match(/(?:Password|Pwd)=(.*?)(?:;|$)/i);
       if(pMatch) setPassword(pMatch[1]);
       
       const portMatch = currentConnectionString.match(/(?:Port)=(.*?)(?:;|$)/i);
       if (portMatch) setPort(portMatch[1]);
    }
  }, [currentConnectionString, dbType]);

  const handleSave = () => {
      let cs = '';
      if (dbType === DbType.SQLite) {
          cs = `Data Source=${sqliteFile}`;
      } else if (dbType === DbType.NoSQL) {
          cs = noSqlUri;
      } else if (dbType === DbType.MySQL) {
          const portPart = port ? `Port=${port};` : '';
          cs = `Server=${server};${portPart}Database=${database};User Id=${user};Password=${password};`;
      } else {
          // SQL Server
          if (trusted) {
              cs = `Server=${server};Database=${database};Trusted_Connection=True;TrustServerCertificate=True;`;
          } else {
              cs = `Server=${server};Database=${database};User Id=${user};Password=${password};TrustServerCertificate=True;`;
          }
      }
      projectStore.setBackendConfig({
          ...projectStore.backendConfig,
          dbConnection: cs,
          onlineConnectionId: onlineConnectionId || undefined,
          onlineLiveMode: onlineConnectionId ? onlineLiveMode : false,
      });
      onSave(cs);
      onClose();
  };

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div 
      className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4 animate-in fade-in-25 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md border border-slate-300 flex flex-col max-h-[min(92vh,680px)] overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="flex justify-between items-center p-4 bg-slate-100 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <Server className="text-blue-600" size={20} />
            <h2 className="text-lg font-bold text-slate-800">{t('modals.connection.title')}</h2>
          </div>
          <button 
            onClick={onClose} 
            className="text-slate-500 hover:text-slate-800 p-1 rounded hover:bg-slate-200 transition-colors"
            title={t('modals.connection.close_title')}
          >
            <X size={20} />
          </button>
        </div>
        
        <div className="p-6 space-y-4 flex-1 overflow-y-auto">
          <div className="text-xs font-bold uppercase text-slate-500 tracking-wider mb-2">{t('modals.connection.settings_heading', { type: dbType })}</div>
          
          {dbType === DbType.SQLite ? (
             <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.db_file')}</label>
                <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                    <FileCode size={16} className="text-slate-400" />
                    <input 
                        type="text" 
                        value={sqliteFile} 
                        onChange={e => setSqliteFile(e.target.value)} 
                        className="flex-1 outline-none text-sm"
                        placeholder="app.db"
                    />
                </div>
             </div>
          ) : dbType === DbType.NoSQL ? (
             <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.uri_label')}</label>
                <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                    <Globe size={16} className="text-slate-400" />
                    <input 
                        type="text" 
                        value={noSqlUri} 
                        onChange={e => setNoSqlUri(e.target.value)} 
                        className="flex-1 outline-none text-sm"
                        placeholder="mongodb://localhost:27017/my_db"
                    />
                </div>
                <p className="text-xs text-slate-500 mt-2">{t('modals.connection.uri_hint')}</p>
             </div>
          ) : (
             <>
                <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-2">
                        <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.server_host')}</label>
                        <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                            <Server size={16} className="text-slate-400" />
                            <input 
                                type="text" 
                                value={server} 
                                onChange={e => setServer(e.target.value)} 
                                className="flex-1 outline-none text-sm"
                                placeholder="localhost"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.port')}</label>
                        <input 
                            type="text" 
                            value={port} 
                            onChange={e => setPort(e.target.value)} 
                            className="w-full border border-slate-300 rounded p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder={dbType === 'MySQL' ? '3306' : '1433'}
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.db_name')}</label>
                    <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                        <Database size={16} className="text-slate-400" />
                        <input 
                            type="text" 
                            value={database} 
                            onChange={e => setDatabase(e.target.value)} 
                            className="flex-1 outline-none text-sm"
                            placeholder="my_database"
                        />
                    </div>
                </div>

                {dbType === 'SQL' && (
                    <div className="flex items-center gap-2 py-2">
                        <input 
                            type="checkbox" 
                            id="trusted"
                            checked={trusted} 
                            onChange={e => setTrusted(e.target.checked)}
                            className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="trusted" className="text-sm text-slate-700">{t('modals.connection.win_auth')}</label>
                    </div>
                )}

                {(!trusted || dbType === 'MySQL') && (
                    <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-1">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.user')}</label>
                            <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                                <User size={16} className="text-slate-400" />
                                <input 
                                    type="text" 
                                    value={user} 
                                    onChange={e => setUser(e.target.value)} 
                                    className="flex-1 outline-none text-sm"
                                    placeholder="root"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">{t('modals.connection.password')}</label>
                            <div className="flex items-center gap-2 border border-slate-300 rounded p-2 focus-within:ring-2 focus-within:ring-blue-500">
                                <Key size={16} className="text-slate-400" />
                                <input 
                                    type="password" 
                                    value={password} 
                                    onChange={e => setPassword(e.target.value)} 
                                    className="flex-1 outline-none text-sm"
                                    placeholder="***"
                                />
                            </div>
                        </div>
                    </div>
                )}
             </>
          )}

          {isTauriRuntime() && (
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 space-y-2">
              <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <Server size={14} className="text-indigo-600" />
                <span>{t('modals.connection.online_title')}</span>
              </div>
              <p className="text-[11px] text-indigo-700">
                {t('modals.connection.online_desc')}
              </p>
              <select
                value={onlineConnectionId}
                onChange={(e) => setOnlineConnectionId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white border border-indigo-300 text-xs text-slate-800"
              >
                <option value="">{t('modals.connection.online_none')}</option>
                {onlineProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.engine.toUpperCase()} · {p.host}/{p.database})
                  </option>
                ))}
              </select>
              {onlineConnectionId && (
                <label className="flex items-center gap-2 text-xs text-indigo-900 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlineLiveMode}
                    onChange={(e) => setOnlineLiveMode(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  <span>{t('modals.connection.online_live')}</span>
                </label>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 p-4 bg-slate-50 border-t border-slate-200">
          <button onClick={onClose} className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2 rounded text-sm">{t('modals.common.cancel')}</button>
          <button onClick={handleSave} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm font-semibold flex items-center gap-2">
              <CheckCircle size={16} /> {t('modals.common.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
