import { GitBranch, MergeRequest, RemoteConfig, SchemaCommit } from './types';

export function getVcStorageKeys(projectKey: string) {
  return {
    commitsKey: `dbstudio_git_commits_${projectKey}`,
    branchesKey: `dbstudio_git_branches_${projectKey}`,
    activeBranchKey: `dbstudio_git_active_branch_${projectKey}`,
    remoteKey: `dbstudio_git_remote_${projectKey}`,
    mrsKey: `dbstudio_git_mrs_${projectKey}`,
  };
}

export function loadLocalVcState(projectKey: string) {
  const keys = getVcStorageKeys(projectKey);
  const rawBranches = localStorage.getItem(keys.branchesKey);
  const branches: GitBranch[] = rawBranches
    ? JSON.parse(rawBranches)
    : [{ name: 'main', createdAt: Date.now(), isProtected: true }];
  if (!rawBranches) localStorage.setItem(keys.branchesKey, JSON.stringify(branches));

  const activeBranch = localStorage.getItem(keys.activeBranchKey) || 'main';
  let remote: RemoteConfig | null = null;
  const rawRemote = localStorage.getItem(keys.remoteKey);
  if (rawRemote) {
    try {
      remote = { ...JSON.parse(rawRemote), token: '' };
    } catch {
      remote = null;
    }
  }

  const rawMrs = localStorage.getItem(keys.mrsKey);
  const mergeRequests: MergeRequest[] = rawMrs ? JSON.parse(rawMrs) : [];

  let commits: SchemaCommit[] | null = null;
  const rawCommits = localStorage.getItem(keys.commitsKey);
  if (rawCommits) {
    try {
      commits = JSON.parse(rawCommits);
    } catch {
      commits = null;
    }
  }

  return { keys, branches, activeBranch, remote, mergeRequests, commits };
}
