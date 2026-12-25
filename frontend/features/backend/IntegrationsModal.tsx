
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IntegrationsConfig, SsoConfig, WebhookConfig, StorageConfig, AiIntegrationConfig, CollaborationConfig } from '../../types/index';
import { X, Save, HardDrive, Key, CloudLightning, Plus, Trash2, Bot, MessageCircle, Wifi } from 'lucide-react';

interface IntegrationsModalProps {
  config: IntegrationsConfig | undefined;
  onSave: (config: IntegrationsConfig) => void;
  onClose: () => void;
}

export const IntegrationsModal: React.FC<IntegrationsModalProps> = ({ config, onSave, onClose }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'storage' | 'sso' | 'webhooks' | 'ai' | 'chat'>('storage');
  
  const [storage, setStorage] = useState<StorageConfig>(config?.storage || { provider: 'local' });
  const [sso, setSso] = useState<SsoConfig[]>(config?.sso || []);
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>(config?.webhooks || []);
  const [aiConfig, setAiConfig] = useState<AiIntegrationConfig>(config?.ai || { provider: 'gemini', modelName: 'gemini-2.5-flash' });
  const [chatConfig, setChatConfig] = useState<CollaborationConfig>(config?.collaboration || { provider: 'none' });

  const handleSave = () => {
    onSave({ storage, sso, webhooks, ai: aiConfig, collaboration: chatConfig });
    onClose();
  };

  const addSso = () => setSso([...sso, { provider: 'google', clientId: '' }]);
  const updateSso = (idx: number, updates: Partial<SsoConfig>) => {
      const newSso = [...sso];
      newSso[idx] = { ...newSso[idx], ...updates };
      setSso(newSso);
  };
  const removeSso = (idx: number) => setSso(sso.filter((_, i) => i !== idx));

  const addWebhook = () => setWebhooks([...webhooks, { url: '', events: ['create'] }]);
  const updateWebhook = (idx: number, updates: Partial<WebhookConfig>) => {
      const newWebhooks = [...webhooks];
      newWebhooks[idx] = { ...newWebhooks[idx], ...updates };
      setWebhooks(newWebhooks);
  };
  const removeWebhook = (idx: number) => setWebhooks(webhooks.filter((_, i) => i !== idx));

  // Close on Escape
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div 
      className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-3 sm:p-6 animate-in fade-in-25 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl border border-slate-300 flex flex-col max-h-[min(92vh,720px)] h-full overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex justify-between items-center p-5 bg-slate-900 text-white shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
               <CloudLightning size={24} className="text-yellow-400"/> {t('backend.integrations.title')}
            </h2>
            <p className="text-slate-400 text-sm mt-1">{t('backend.integrations.subtitle')}</p>
          </div>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors"
            title={t('backend.common.closeEsc')}
          >
            <X size={24} />
          </button>
        </div>

        {/* Sidebar + Content */}
        <div className="flex flex-1 overflow-hidden">
            <div className="w-64 bg-slate-50 border-r border-slate-200 p-4 space-y-2">
                <button 
                    onClick={() => setActiveTab('storage')}
                    className={`w-full text-left p-3 rounded flex items-center gap-3 transition-colors ${activeTab === 'storage' ? 'bg-white shadow text-blue-600 font-bold border border-slate-200' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                    <HardDrive size={18} /> {t('backend.integrations.tabStorage')}
                </button>
                <button 
                    onClick={() => setActiveTab('sso')}
                    className={`w-full text-left p-3 rounded flex items-center gap-3 transition-colors ${activeTab === 'sso' ? 'bg-white shadow text-blue-600 font-bold border border-slate-200' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                    <Key size={18} /> {t('backend.integrations.tabSso')}
                </button>
                <button 
                    onClick={() => setActiveTab('webhooks')}
                    className={`w-full text-left p-3 rounded flex items-center gap-3 transition-colors ${activeTab === 'webhooks' ? 'bg-white shadow text-blue-600 font-bold border border-slate-200' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                    <CloudLightning size={18} /> {t('backend.integrations.tabWebhooks')}
                </button>
                <button 
                    onClick={() => setActiveTab('ai')}
                    className={`w-full text-left p-3 rounded flex items-center gap-3 transition-colors ${activeTab === 'ai' ? 'bg-white shadow text-purple-600 font-bold border border-slate-200' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                    <Bot size={18} /> {t('backend.integrations.tabAi')}
                </button>
                <button 
                    onClick={() => setActiveTab('chat')}
                    className={`w-full text-left p-3 rounded flex items-center gap-3 transition-colors ${activeTab === 'chat' ? 'bg-white shadow text-green-600 font-bold border border-slate-200' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                    <MessageCircle size={18} /> {t('backend.integrations.tabChat')}
                </button>
            </div>

            <div className="flex-1 p-8 overflow-y-auto bg-white">
                
                {/* STORAGE TAB */}
                {activeTab === 'storage' && (
                    <div className="space-y-6 animate-in slide-in-from-right-4">
                        <div className="bg-blue-50 border border-blue-200 p-4 rounded text-sm text-blue-800">
                            {t('backend.integrations.storageInfo')}
                        </div>
                        
                        <div>
                            <label className="block font-bold text-slate-700 mb-2">{t('backend.integrations.providerLabel')}</label>
                            <select 
                                value={storage.provider}
                                onChange={e => setStorage({ ...storage, provider: e.target.value as any })}
                                className="w-full border p-2 rounded"
                            >
                                <option value="local">{t('backend.integrations.providerLocal')}</option>
                                <option value="s3">{t('backend.integrations.providerS3')}</option>
                                <option value="azure">{t('backend.integrations.providerAzure')}</option>
                            </select>
                        </div>

                        {storage.provider === 's3' && (
                            <div className="space-y-4 border-t pt-4">
                                <h4 className="font-bold text-slate-600">{t('dialogText.integrations.awsConfiguration')}</h4>
                                <input 
                                    type="text" placeholder="Bucket Name" className="w-full border p-2 rounded"
                                    value={storage.bucketName || ''} onChange={e => setStorage({...storage, bucketName: e.target.value})}
                                />
                                <input 
                                    type="text" placeholder={t('dialogText.integrations.regionEGEuCentral')} className="w-full border p-2 rounded"
                                    value={storage.region || ''} onChange={e => setStorage({...storage, region: e.target.value})}
                                />
                                <div className="p-3 bg-yellow-50 text-yellow-800 text-xs rounded border border-yellow-200">
                                    {t('dialogText.integrations.theGeneratedCodeReadsThe')} <code>process.env</code> {t('dialogText.integrations.loaded')}
                                </div>
                            </div>
                        )}
                        {storage.provider === 'azure' && (
                            <div className="space-y-4 border-t pt-4">
                                <h4 className="font-bold text-slate-600">{t('dialogText.integrations.azureConfiguration')}</h4>
                                <input 
                                    type="text" placeholder="Container Name" className="w-full border p-2 rounded"
                                    value={storage.bucketName || ''} onChange={e => setStorage({...storage, bucketName: e.target.value})}
                                />
                                <input 
                                    type="text" placeholder="Connection String (Env Var Key)" className="w-full border p-2 rounded"
                                    value={storage.connectionString || 'AZURE_STORAGE_CONNECTION_STRING'} onChange={e => setStorage({...storage, connectionString: e.target.value})}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* SSO TAB */}
                {activeTab === 'sso' && (
                    <div className="space-y-6 animate-in slide-in-from-right-4">
                        <div className="bg-purple-50 border border-purple-200 p-4 rounded text-sm text-purple-800">
                            {t('dialogText.integrations.allowUsersToSignIn')}
                        </div>
                        
                        {sso.map((provider, idx) => (
                            <div key={idx} className="border p-4 rounded-lg space-y-3 relative group">
                                <button title={t('backend.common.delete')} onClick={() => removeSso(idx)} className="absolute top-2 right-2 text-slate-300 hover:text-red-500"><Trash2 size={16}/></button>
                                <div className="flex gap-4">
                                    <div className="w-1/3">
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('dialogText.integrations.provider')}</label>
                                        <select 
                                            className="w-full border rounded p-2"
                                            value={provider.provider}
                                            onChange={e => updateSso(idx, { provider: e.target.value as any })}
                                        >
                                            <option value="google">Google</option>
                                            <option value="microsoft">Microsoft 365</option>
                                        </select>
                                    </div>
                                    <div className="flex-1">
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Client ID</label>
                                        <input 
                                            type="text" className="w-full border rounded p-2"
                                            value={provider.clientId}
                                            onChange={e => updateSso(idx, { clientId: e.target.value })}
                                        />
                                    </div>
                                </div>
                                {provider.provider === 'microsoft' && (
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tenant ID (Optional)</label>
                                        <input 
                                            type="text" className="w-full border rounded p-2"
                                            value={provider.tenantId || ''}
                                            onChange={e => updateSso(idx, { tenantId: e.target.value })}
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
                        <button onClick={addSso} className="flex items-center gap-2 text-blue-600 font-bold text-sm hover:underline"><Plus size={16}/> {t('backend.integrations.addProvider')}</button>
                    </div>
                )}

                {/* WEBHOOKS TAB */}
                {activeTab === 'webhooks' && (
                    <div className="space-y-6 animate-in slide-in-from-right-4">
                        <div className="bg-orange-50 border border-orange-200 p-4 rounded text-sm text-orange-800">
                            {t('dialogText.integrations.sendDataChangesToExternal')}
                        </div>

                        {webhooks.map((hook, idx) => (
                            <div key={idx} className="border p-4 rounded-lg space-y-3 relative">
                                <button title={t('backend.common.delete')} onClick={() => removeWebhook(idx)} className="absolute top-2 right-2 text-slate-300 hover:text-red-500"><Trash2 size={16}/></button>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('dialogText.integrations.webhookUrlDestination')}</label>
                                    <input 
                                        type="text" className="w-full border rounded p-2 font-mono text-sm"
                                        placeholder="https://hooks.zapier.com/..."
                                        value={hook.url}
                                        onChange={e => updateWebhook(idx, { url: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('dialogText.integrations.triggers')}</label>
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={hook.events.includes('create')}
                                                onChange={e => {
                                                    const events = e.target.checked 
                                                        ? [...hook.events, 'create'] 
                                                        : hook.events.filter(ev => ev !== 'create');
                                                    updateWebhook(idx, { events: events as any });
                                                }}
                                            /> {t('dialogText.integrations.create')}
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={hook.events.includes('update')}
                                                onChange={e => {
                                                    const events = e.target.checked 
                                                        ? [...hook.events, 'update'] 
                                                        : hook.events.filter(ev => ev !== 'update');
                                                    updateWebhook(idx, { events: events as any });
                                                }}
                                            /> {t('dialogText.integrations.update')}
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={hook.events.includes('delete')}
                                                onChange={e => {
                                                    const events = e.target.checked 
                                                        ? [...hook.events, 'delete'] 
                                                        : hook.events.filter(ev => ev !== 'delete');
                                                    updateWebhook(idx, { events: events as any });
                                                }}
                                            /> {t('dialogText.integrations.delete')}
                                        </label>
                                    </div>
                                </div>
                            </div>
                        ))}
                        <button onClick={addWebhook} className="flex items-center gap-2 text-blue-600 font-bold text-sm hover:underline"><Plus size={16}/> {t('backend.integrations.addWebhook')}</button>
                    </div>
                )}

                {/* AI / LLM TAB */}
                {activeTab === 'ai' && (
                    <div className="space-y-6 animate-in slide-in-from-right-4">
                        <div className="bg-purple-50 border border-purple-200 p-4 rounded text-sm text-purple-800 flex items-start gap-3">
                            <Bot size={24} className="shrink-0 mt-1"/>
                            <div>
                                <strong>{t('dialogText.integrations.aiIntegration')}</strong> {t('dialogText.integrations.chooseTheProviderForAi')}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-2">AI Provider</label>
                            <select 
                                value={aiConfig.provider} 
                                onChange={e => setAiConfig({...aiConfig, provider: e.target.value as any})}
                                className="w-full border border-slate-300 rounded p-2"
                            >
                                <option value="gemini">{t('dialogText.integrations.googleGeminiRecommended')}</option>
                                <option value="openai">OpenAI (GPT-4 / GPT-3.5)</option>
                                <option value="ollama">{t('dialogText.integrations.ollamaLocalSelfHosted')}</option>
                                <option value="azure_openai">Azure OpenAI</option>
                            </select>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">API Key</label>
                                <div className="relative">
                                    <Key size={14} className="absolute left-2 top-2.5 text-slate-400"/>
                                    <input 
                                        type="password" 
                                        className="w-full border border-slate-300 rounded p-2 pl-8 text-sm font-mono"
                                        placeholder="sk-..."
                                        value={aiConfig.apiKey || ''}
                                        onChange={e => setAiConfig({...aiConfig, apiKey: e.target.value})}
                                    />
                                </div>
                                <p className="text-[10px] text-slate-400 mt-1">{t('dialogText.integrations.encryptedOrSuppliedThroughAn')}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">{t('dialogText.integrations.modelName')}</label>
                                <input 
                                    type="text" 
                                    className="w-full border border-slate-300 rounded p-2 text-sm"
                                    placeholder={aiConfig.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o'}
                                    value={aiConfig.modelName || ''}
                                    onChange={e => setAiConfig({...aiConfig, modelName: e.target.value})}
                                />
                            </div>
                        </div>

                        {(aiConfig.provider === 'ollama' || aiConfig.provider === 'azure_openai') && (
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">Endpoint URL</label>
                                <input 
                                    type="text" 
                                    className="w-full border border-slate-300 rounded p-2 text-sm font-mono"
                                    placeholder={aiConfig.provider === 'ollama' ? 'http://localhost:11434' : 'https://my-resource.openai.azure.com'}
                                    value={aiConfig.endpointUrl || ''}
                                    onChange={e => setAiConfig({...aiConfig, endpointUrl: e.target.value})}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* CHAT / REALTIME TAB */}
                {activeTab === 'chat' && (
                    <div className="space-y-6 animate-in slide-in-from-right-4">
                        <div className="bg-green-50 border border-green-200 p-4 rounded text-sm text-green-800 flex items-start gap-3">
                            <Wifi size={24} className="shrink-0 mt-1"/>
                            <div>
                                <strong>{t('dialogText.integrations.realTimeCollaboration')}</strong> {t('dialogText.integrations.chooseAServiceForLive')}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-2">Service Provider</label>
                            <select 
                                value={chatConfig.provider} 
                                onChange={e => setChatConfig({...chatConfig, provider: e.target.value as any})}
                                className="w-full border border-slate-300 rounded p-2"
                            >
                                <option value="none">{t('dialogText.integrations.noneDisabled')}</option>
                                <option value="signalr">SignalR (Microsoft / Self-Hosted)</option>
                                <option value="socketio">Socket.IO (Node.js / Self-Hosted)</option>
                                <option value="pusher">Pusher (Managed Service)</option>
                            </select>
                        </div>

                        {chatConfig.provider !== 'none' && (
                            <div className="space-y-4 pt-2 border-t">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">Server URL / Endpoint</label>
                                    <input 
                                        type="text" 
                                        className="w-full border border-slate-300 rounded p-2 text-sm"
                                        placeholder={chatConfig.provider === 'pusher' ? 'cluster-eu' : 'http://localhost:5000'}
                                        value={chatConfig.serverUrl || ''}
                                        onChange={e => setChatConfig({...chatConfig, serverUrl: e.target.value})}
                                    />
                                </div>
                                {chatConfig.provider === 'pusher' && (
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-1">API Key (Pusher Key)</label>
                                        <input 
                                            type="text" 
                                            className="w-full border border-slate-300 rounded p-2 text-sm"
                                            value={chatConfig.apiKey || ''}
                                            onChange={e => setChatConfig({...chatConfig, apiKey: e.target.value})}
                                        />
                                    </div>
                                )}
                                {chatConfig.provider === 'signalr' && (
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-1">{t('dialogText.integrations.hubPath')}</label>
                                        <input 
                                            type="text" 
                                            className="w-full border border-slate-300 rounded p-2 text-sm"
                                            placeholder="/hubs/chat"
                                            value={chatConfig.hubPath || '/hubs/chat'}
                                            onChange={e => setChatConfig({...chatConfig, hubPath: e.target.value})}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

            </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-5 bg-slate-50 border-t border-slate-200 shrink-0">
          <button onClick={onClose} className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-6 py-2 rounded-lg text-sm font-medium transition-colors">
            {t('backend.common.cancel')}
          </button>
          <button onClick={handleSave} className="bg-slate-900 hover:bg-black text-white px-6 py-2 rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm transition-colors">
            <Save size={18} /> {t('backend.common.saveConfig')}
          </button>
        </div>
      </div>
    </div>
  );
};
