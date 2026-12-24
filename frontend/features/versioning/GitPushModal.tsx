
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, GitBranch, UploadCloud, Lock, CheckCircle } from 'lucide-react';
import { cloudService } from '../../services/cloudService';

interface GitPushModalProps {
  onClose: () => void;
  onSuccess: () => void;
  files: any[]; // The generated files to push
}

export const GitPushModal: React.FC<GitPushModalProps> = ({ onClose, onSuccess, files }) => {
  const { t } = useTranslation();
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [message, setMessage] = useState(t('small_mod.versioning.default_msg'));
  const [isPushing, setIsPushing] = useState(false);

  const handlePush = async () => {
      setIsPushing(true);
      try {
          await cloudService.pushToGit('mock-id', files, message);
          onSuccess();
          onClose();
      } catch (e) {
          alert(t('small_mod.versioning.push_failed'));
      }
      setIsPushing(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-md border border-slate-300 overflow-hidden">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
            <h3 className="font-bold flex items-center gap-2"><GitBranch size={18} className="text-orange-400"/> {t('small_mod.versioning.title')}</h3>
            <button title={t('tables.common.close')} onClick={onClose}><X size={18}/></button>
        </div>
        
        <div className="p-6 space-y-4">
            <div className="bg-slate-50 border border-slate-200 p-3 rounded text-sm text-slate-600 mb-4">
                <p>{t('small_mod.versioning.info_prefix')} <strong>{t('small_mod.versioning.info_count', { count: files.length })}</strong> {t('small_mod.versioning.info_suffix')}</p>
            </div>

            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.repo_url')}</label>
                <input 
                    type="text" 
                    className="w-full border border-slate-300 rounded p-2 text-sm"
                    placeholder="https://github.com/user/project.git"
                    value={repoUrl}
                    onChange={e => setRepoUrl(e.target.value)}
                />
            </div>

            <div className="flex gap-4">
                <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.branch')}</label>
                    <input 
                        type="text" 
                        className="w-full border border-slate-300 rounded p-2 text-sm font-mono"
                        value={branch}
                        onChange={e => setBranch(e.target.value)}
                    />
                </div>
                <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.auth_token')}</label>
                    <div className="relative">
                        <Lock size={14} className="absolute left-2 top-2.5 text-slate-400"/>
                        <input 
                            type="password" 
                            className="w-full border border-slate-300 rounded p-2 pl-8 text-sm"
                            placeholder="ghp_..."
                        />
                    </div>
                </div>
            </div>

            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.commit_msg')}</label>
                <textarea 
                    className="w-full border border-slate-300 rounded p-2 text-sm h-20"
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                />
            </div>
        </div>

        <div className="p-4 bg-slate-50 border-t flex justify-end gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded">{t('small_mod.common.cancel')}</button>
            <button 
                onClick={handlePush} 
                disabled={isPushing || !repoUrl}
                className="px-4 py-2 text-sm bg-slate-900 text-white hover:bg-black rounded flex items-center gap-2 disabled:opacity-50"
            >
                {isPushing ? t('small_mod.versioning.pushing') : <><UploadCloud size={16}/> {t('small_mod.versioning.push_commit')}</>}
            </button>
        </div>
      </div>
    </div>
  );
};
