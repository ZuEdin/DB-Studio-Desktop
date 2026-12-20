import { useEffect, useState } from 'react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { GitBranch as GitBranchType, MergeRequest, RemoteConfig, SchemaCommit } from './types';
import {
  connectGitRemote,
  createRemotePullRequest,
  fetchGitRemoteConfig,
  pullFromRemote,
  pushToRemote,
  syncRemoteBranches,
} from './gitApiService';
import { getVcStorageKeys, loadLocalVcState } from './vcStorageHelpers';

export function useVersionControl() {
  const store = useProjectStore();
  const ui = useUIStore();
  const projectKey = store.projectId || 'default';
  const keys = getVcStorageKeys(projectKey);

  const [commits, setCommits] = useState<SchemaCommit[]>([]);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [branches, setBranches] = useState<GitBranchType[]>([]);
  const [activeBranch, setActiveBranch] = useState('main');
  const [remote, setRemote] = useState<RemoteConfig>({
    provider: null,
    repoName: '',
    connected: false,
    token: '',
    username: '',
  });
  const [mergeRequests, setMergeRequests] = useState<MergeRequest[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const generateDefaultCommits = () => {
    const initial: SchemaCommit = {
      id: 'c_init',
      sha: 'f72a1bc',
      message: 'Initiales Datenbankschema-Snapshot',
      author: 'Workspace',
      timestamp: Date.now(),
      tables: JSON.parse(JSON.stringify(store.tables || [])),
      relationships: JSON.parse(JSON.stringify(store.relationships || [])),
      branch: 'main',
    };
    setCommits([initial]);
    setSelectedCommitId(initial.id);
    localStorage.setItem(keys.commitsKey, JSON.stringify([initial]));
  };

  useEffect(() => {
    const loaded = loadLocalVcState(projectKey);
    setBranches(loaded.branches);
    setActiveBranch(loaded.activeBranch);
    if (loaded.remote) setRemote(loaded.remote);
    setMergeRequests(loaded.mergeRequests);

    if (loaded.commits) {
      setCommits(loaded.commits);
      if (loaded.commits.length > 0) setSelectedCommitId(loaded.commits[0].id);
    } else {
      generateDefaultCommits();
    }

    void fetchGitRemoteConfig(projectKey).then((cfg) => {
      if (cfg && cfg.connected) {
        setRemote({
          provider: cfg.provider || null,
          repoName: cfg.repoName || '',
          username: cfg.username || '',
          baseUrl: cfg.baseUrl,
          connected: true,
          hasToken: Boolean(cfg.hasToken),
          token: '',
        });
      }
    });
  }, [projectKey]);

  const handleSelectBranch = (branchName: string) => {
    setActiveBranch(branchName);
    localStorage.setItem(keys.activeBranchKey, branchName);
    const branchCommits = commits.filter((c) => c.branch === branchName);
    if (branchCommits.length > 0) {
      const latest = branchCommits[0];
      setSelectedCommitId(latest.id);
      store.executeAction((s) => {
        s.tables = JSON.parse(JSON.stringify(latest.tables));
        s.relationships = JSON.parse(JSON.stringify(latest.relationships));
      });
    }
    ui.addToast(`Branch '${branchName}' aktiviert.`, 'info');
  };

  const handleCreateBranch = async (branchName: string) => {
    if (remote.connected) {
      setIsSyncing(true);
      try {
        const remoteBranches = await syncRemoteBranches(projectKey, remote, branchName, activeBranch);
        if (remoteBranches.length > 0) {
          setBranches(remoteBranches);
          localStorage.setItem(keys.branchesKey, JSON.stringify(remoteBranches));
        }
      } catch (err: any) {
        ui.addToast(`Remote-Branch Hinweis: ${err.message}`, 'warning');
      } finally {
        setIsSyncing(false);
      }
    }

    const updated = branches.some((b) => b.name === branchName)
      ? branches
      : [...branches, { name: branchName, createdAt: Date.now(), isProtected: false }];
    setBranches(updated);
    localStorage.setItem(keys.branchesKey, JSON.stringify(updated));

    const newCommit: SchemaCommit = {
      id: crypto.randomUUID(),
      sha: Math.random().toString(16).substring(2, 9),
      message: `Branch ${branchName} erstellt`,
      author: remote.username || 'Me',
      timestamp: Date.now(),
      tables: JSON.parse(JSON.stringify(store.tables || [])),
      relationships: JSON.parse(JSON.stringify(store.relationships || [])),
      branch: branchName,
    };
    const nextCommits = [newCommit, ...commits];
    setCommits(nextCommits);
    setSelectedCommitId(newCommit.id);
    localStorage.setItem(keys.commitsKey, JSON.stringify(nextCommits));
    handleSelectBranch(branchName);
  };

  const handleDeleteBranch = (branchName: string) => {
    const filtered = branches.filter((b) => b.name !== branchName);
    setBranches(filtered);
    localStorage.setItem(keys.branchesKey, JSON.stringify(filtered));
    if (activeBranch === branchName) handleSelectBranch('main');
  };

  const handleUpdateRemote = async (newRemote: RemoteConfig) => {
    setIsSyncing(true);
    try {
      const res = await connectGitRemote(projectKey, newRemote);
      if (!newRemote.connected) {
        setRemote({ provider: null, repoName: '', username: '', token: '', connected: false, hasToken: false });
        localStorage.removeItem(keys.remoteKey);
        ui.addToast('Remote-Verbindung getrennt.', 'info');
        return;
      }

      const persistedMeta: RemoteConfig = {
        ...newRemote,
        repoName: res.repoName || newRemote.repoName,
        connected: true,
        hasToken: Boolean(res.hasToken || newRemote.token),
        token: '',
      };
      setRemote(persistedMeta);
      localStorage.setItem(keys.remoteKey, JSON.stringify(persistedMeta));

      const remoteBranches = await syncRemoteBranches(projectKey, persistedMeta).catch(() => []);
      if (remoteBranches.length > 0) {
        setBranches(remoteBranches);
        localStorage.setItem(keys.branchesKey, JSON.stringify(remoteBranches));
      }
      ui.addToast(`Verbunden mit ${persistedMeta.repoName} (${persistedMeta.provider}).`, 'success');
    } catch (err: any) {
      ui.addToast(`Git-Verbindung fehlgeschlagen: ${err.message}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePush = async () => {
    if (!remote.connected) return;
    setIsSyncing(true);
    try {
      const latestMsg = commits.find((c) => c.branch === activeBranch)?.message || 'chore(schema): DB Studio Pro sync';
      const res = await pushToRemote(
        projectKey,
        remote,
        activeBranch,
        latestMsg,
        store.tables || [],
        store.relationships || []
      );
      ui.addToast(`Push auf '${activeBranch}' erfolgreich (Commit ${res.sha}).`, 'success');
    } catch (err: any) {
      ui.addToast(`Git Push fehlgeschlagen: ${err.message}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePull = async () => {
    if (!remote.connected) return;
    setIsSyncing(true);
    try {
      const data = await pullFromRemote(projectKey, remote, activeBranch);
      if (Array.isArray(data.commits) && data.commits.length > 0) {
        const mapped: SchemaCommit[] = data.commits.map((rc: any, idx: number) => ({
          id: `remote_${rc.sha}_${idx}`,
          sha: rc.sha,
          message: rc.message,
          author: rc.author,
          timestamp: rc.timestamp,
          tables: idx === 0 && Array.isArray(data.remoteSchema?.tables) ? data.remoteSchema.tables : JSON.parse(JSON.stringify(store.tables || [])),
          relationships: idx === 0 && Array.isArray(data.remoteSchema?.relationships) ? data.remoteSchema.relationships : JSON.parse(JSON.stringify(store.relationships || [])),
          branch: activeBranch,
        }));
        const merged = [...mapped, ...commits.filter((c) => c.branch !== activeBranch)];
        setCommits(merged);
        setSelectedCommitId(mapped[0].id);
        localStorage.setItem(keys.commitsKey, JSON.stringify(merged));
      }
      if (data.remoteSchema?.tables) {
        store.executeAction((s) => {
          s.tables = data.remoteSchema.tables;
          s.relationships = data.remoteSchema.relationships || [];
        });
        ui.addToast(`Schema von '${activeBranch}' abgerufen.`, 'success');
      } else {
        ui.addToast(`Remote-Commits geladen (noch keine .dbstudio/schema.json).`, 'info');
      }
    } catch (err: any) {
      ui.addToast(`Git Pull fehlgeschlagen: ${err.message}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateMR = async (
    title: string,
    description: string,
    source: string,
    target: string,
    provider: 'github' | 'gitlab'
  ) => {
    let remoteResult: any = null;
    if (remote.connected) {
      setIsSyncing(true);
      try {
        remoteResult = await createRemotePullRequest(projectKey, remote, title, description, source, target);
      } catch (err: any) {
        ui.addToast(`Remote PR/MR Fehler: ${err.message}`, 'error');
        setIsSyncing(false);
        return;
      }
      setIsSyncing(false);
    }

    const newMR: MergeRequest = {
      id: crypto.randomUUID(),
      title,
      description,
      sourceBranch: source,
      targetBranch: target,
      status: 'open',
      provider,
      author: remote.username || 'Me',
      createdAt: Date.now(),
      sha: remoteResult?.sha || Math.random().toString(16).substring(2, 9),
      url: remoteResult?.url,
    };
    const updated = [newMR, ...mergeRequests];
    setMergeRequests(updated);
    localStorage.setItem(keys.mrsKey, JSON.stringify(updated));
    ui.addToast(
      remoteResult?.number ? `${provider === 'gitlab' ? 'MR !' : 'PR #'}${remoteResult.number} erstellt!` : 'PR/MR gespeichert.',
      'success'
    );
  };

  const handleMergeMR = (mrId: string) => {
    const mr = mergeRequests.find((m) => m.id === mrId);
    if (!mr) return;
    const latest = commits.find((c) => c.branch === mr.sourceBranch);
    if (!latest) return;
    const mergeCommit: SchemaCommit = {
      id: crypto.randomUUID(),
      sha: Math.random().toString(16).substring(2, 9),
      message: `Merge branch '${mr.sourceBranch}' into ${mr.targetBranch}`,
      author: remote.username || 'Maintainer',
      timestamp: Date.now(),
      tables: JSON.parse(JSON.stringify(latest.tables)),
      relationships: JSON.parse(JSON.stringify(latest.relationships)),
      branch: mr.targetBranch,
    };
    const updatedMRs = mergeRequests.map((m) => (m.id === mrId ? { ...m, status: 'merged' as const } : m));
    setMergeRequests(updatedMRs);
    localStorage.setItem(keys.mrsKey, JSON.stringify(updatedMRs));
    const nextCommits = [mergeCommit, ...commits];
    setCommits(nextCommits);
    localStorage.setItem(keys.commitsKey, JSON.stringify(nextCommits));
    setActiveBranch(mr.targetBranch);
    localStorage.setItem(keys.activeBranchKey, mr.targetBranch);
    setSelectedCommitId(mergeCommit.id);
    store.executeAction((s) => {
      s.tables = JSON.parse(JSON.stringify(mergeCommit.tables));
      s.relationships = JSON.parse(JSON.stringify(mergeCommit.relationships));
    });
  };

  const handleDeleteMR = (mrId: string) => {
    const filtered = mergeRequests.filter((m) => m.id !== mrId);
    setMergeRequests(filtered);
    localStorage.setItem(keys.mrsKey, JSON.stringify(filtered));
  };
  const createLocalCommit = (message: string, author: string) => {
    const newCommit: SchemaCommit = {
      id: crypto.randomUUID(),
      sha: Math.random().toString(16).substring(2, 9),
      message: message.trim(),
      author,
      timestamp: Date.now(),
      tables: JSON.parse(JSON.stringify(store.tables || [])),
      relationships: JSON.parse(JSON.stringify(store.relationships || [])),
      branch: activeBranch,
    };
    const updated = [newCommit, ...commits];
    setCommits(updated);
    setSelectedCommitId(newCommit.id);
    localStorage.setItem(keys.commitsKey, JSON.stringify(updated));
    ui.addToast(`Schema auf Branch '${activeBranch}' eingecheckt.`, 'success');
  };
  const handleCheckoutCommit = (commit: SchemaCommit) => {
    store.executeAction((s) => {
      s.tables = JSON.parse(JSON.stringify(commit.tables));
      s.relationships = JSON.parse(JSON.stringify(commit.relationships));
    });
    ui.addToast(`Workspace auf Commit '${commit.sha}' zurückgesetzt.`, 'success');
  };
  const handleDeleteCommit = (id: string) => {
    const filtered = commits.filter((c) => c.id !== id);
    setCommits(filtered);
    localStorage.setItem(keys.commitsKey, JSON.stringify(filtered));
    if (selectedCommitId === id) setSelectedCommitId(filtered[0]?.id || null);
  };
  return {
    store, commits, filteredCommits: commits.filter((c) => c.branch === activeBranch),
    selectedCommitId, setSelectedCommitId, branches, activeBranch, remote,
    mergeRequests, isSyncing, generateDefaultCommits, handleSelectBranch,
    handleCreateBranch, handleDeleteBranch, handleUpdateRemote, handlePush,
    handlePull, handleCreateMR, handleMergeMR, handleDeleteMR,
    createLocalCommit, handleCheckoutCommit, handleDeleteCommit,
  };
}
