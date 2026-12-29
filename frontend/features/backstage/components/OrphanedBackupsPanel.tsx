import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DatabaseBackup, RefreshCcw, Trash2 } from 'lucide-react';
import { getAllProjects } from '../../../services/storageService';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import {
  classifyOrphanedBackupKeys,
  formatBackupLabel,
  listAllBackups,
  purgeBackupKeys,
  removeBackup,
  type BackupKey,
  type OrphanedBackupEntry,
} from '../../queries/utils/tableBackups';

export const OrphanedBackupsPanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ui = useUIStore();
  const currentProjectId = useProjectStore((s) => s.projectId);
  const currentQueries = useProjectStore((s) => s.queries);
  const [orphans, setOrphans] = useState<OrphanedBackupEntry[]>([]);
  const [totalBackups, setTotalBackups] = useState(0);
  const [loading, setLoading] = useState(false);

  const scan = useCallback(async () => {
    setLoading(true);
    try {
      const [allKeys, projects] = await Promise.all([listAllBackups(), getAllProjects()]);
      const activeIds = new Set(projects.map((p) => p.id));
      if (currentProjectId) activeIds.add(currentProjectId);
      const queriesByProject = new Map<string, Set<string>>();
      if (currentProjectId) {
        queriesByProject.set(
          currentProjectId,
          new Set(currentQueries.filter((q) => q.type === 'MAKE_TABLE').map((q) => q.id))
        );
      }
      setTotalBackups(allKeys.length);
      setOrphans(classifyOrphanedBackupKeys(allKeys, activeIds, queriesByProject));
    } catch {
      ui.addToast(t('dialogText.runnerJsConsole.orphanedBackupsError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [currentProjectId, currentQueries, t, ui]);

  useEffect(() => {
    void scan();
  }, [scan]);

  const handleDeleteOne = async (key: BackupKey) => {
    setLoading(true);
    try {
      await removeBackup(key);
      ui.addToast(t('dialogText.runnerJsConsole.orphanedBackupsDeletedOne'), 'success');
      await scan();
    } catch {
      ui.addToast(t('dialogText.runnerJsConsole.orphanedBackupsError'), 'error');
      setLoading(false);
    }
  };

  const handlePurgeAll = async () => {
    if (!orphans.length) return;
    setLoading(true);
    try {
      const count = await purgeBackupKeys(orphans.map((o) => o.key));
      ui.addToast(t('dialogText.runnerJsConsole.orphanedBackupsPurged', { count }), 'success');
      await scan();
    } catch {
      ui.addToast(t('dialogText.runnerJsConsole.orphanedBackupsError'), 'error');
      setLoading(false);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <DatabaseBackup size={16} className="text-teal-400" />
          <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
            {t('dialogText.runnerJsConsole.orphanedBackupsTitle')}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void scan()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] border border-[#4a4a4a] text-neutral-200 text-xs cursor-pointer disabled:opacity-50"
          >
            <RefreshCcw size={12} />
            {t('dialogText.runnerJsConsole.orphanedBackupsScan')}
          </button>
          {orphans.length > 0 && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handlePurgeAll()}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-900/60 hover:bg-rose-800/70 border border-rose-500/40 text-rose-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Trash2 size={12} />
              {t('dialogText.runnerJsConsole.orphanedBackupsPurgeAll', { count: orphans.length })}
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-neutral-400 leading-relaxed">
        {t('dialogText.runnerJsConsole.orphanedBackupsDesc')}
      </p>

      {orphans.length === 0 ? (
        <div className="text-[11.5px] text-neutral-400 bg-[#2a2a2a] px-3 py-2.5 rounded-lg border border-[#404040]">
          {t('dialogText.runnerJsConsole.orphanedBackupsNone', { total: totalBackups })}
        </div>
      ) : (
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {orphans.map(({ key, reason }) => (
            <div
              key={key[3]}
              className="flex flex-wrap items-center justify-between gap-2 bg-[#2a2a2a] px-3 py-2 rounded-lg border border-[#404040] text-xs"
            >
              <div className="min-w-0">
                <div className="font-mono text-neutral-100 truncate">
                  {formatBackupLabel(key[4], key[2])}
                </div>
                <div className="text-[10.5px] text-neutral-400">
                  {new Date(key[2]).toLocaleString(i18n.resolvedLanguage)} · {key[5]} {t('actionQueries.rows')} ·{' '}
                  <span className="text-amber-300">
                    {t(
                      reason === 'deleted_project'
                        ? 'dialogText.runnerJsConsole.orphanedBackupsReasonProject'
                        : 'dialogText.runnerJsConsole.orphanedBackupsReasonQuery'
                    )}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleDeleteOne(key)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-rose-200 text-[11px] cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={11} />
                {t('dialogText.runnerJsConsole.orphanedBackupsDeleteOne')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
