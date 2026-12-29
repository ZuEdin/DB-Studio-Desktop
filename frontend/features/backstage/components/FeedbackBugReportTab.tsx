import React, { useState, useEffect } from 'react';
import { APP_VERSION } from '../../../constants/appVersion';
import { useTranslation } from 'react-i18next';
import { 
  Bug, 
  Send, 
  Copy, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  RefreshCw, 
  FileText, 
  Cpu, 
  Database, 
  ShieldAlert, 
  Laptop, 
  ExternalLink,
  MessageSquare,
  Sparkles,
  ClipboardList
} from 'lucide-react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { useBridgeStore } from '../../../stores/useBridgeStore';
import { saveLocalTicket } from '../../../services/ticketStorageService';
import { Ticket } from '../../../types';

const GITHUB_REPO_URL = 'https://github.com/ZuEdin/DB-Studio-Desktop';
const GITHUB_ISSUES_NEW_URL = `${GITHUB_REPO_URL}/issues/new`;
const GITHUB_DISCUSSIONS_URL = `${GITHUB_REPO_URL}/discussions`;
const MAX_GITHUB_URL_LENGTH = 6500;

async function openExternalBrowserUrl(url: string): Promise<void> {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

interface FeedbackBugReportTabProps {
  onGoToTickets?: () => void;
}

export const FeedbackBugReportTab: React.FC<FeedbackBugReportTabProps> = ({ onGoToTickets }) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();
  const bridge = useBridgeStore();

  // Form State
  const [reportKind, setReportKind] = useState<'bug' | 'feature'>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [category, setCategory] = useState<'ui' | 'database' | 'code_export' | 'einvoice' | 'performance' | 'other'>('ui');
  const [includeSystemDiagnostics, setIncludeSystemDiagnostics] = useState(true);

  // Status feedback
  const [copied, setCopied] = useState(false);
  const [savedToTickets, setSavedToTickets] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Live System Diagnosis State
  const [diagnostics, setDiagnostics] = useState<any>(null);

  const gatherDiagnostics = () => {
    const tableCount = store.tables?.length || 0;
    const queryCount = store.queries?.length || 0;
    const formCount = store.forms?.length || 0;
    const reportCount = store.reports?.length || 0;
    const totalFields = (store.tables || []).reduce((sum, t) => sum + (t.fields?.length || 0), 0);

    const diag = {
      timestamp: new Date().toISOString(),
      app: {
        name: 'DB Studio Pro',
        version: `${APP_VERSION} (Tauri 2 Desktop)`,
        mode: 'Tauri 2 + Rust Backend',
        theme: ui.darkMode ? 'Dark Mode' : 'Light Mode'
      },
      currentView: {
        type: ui.currentView?.type || 'unknown',
        activeTab: ui.activeTab || 'home',
        activeObject: ui.activeObject?.name || ui.activeObject?.id || null
      },
      project: {
        id: store.projectId || 'none',
        name: store.projectName || t('bug_report.unnamed_project'),
        tablesCount: tableCount,
        fieldsCount: totalFields,
        queriesCount: queryCount,
        formsCount: formCount,
        reportsCount: reportCount,
        hasUnsavedChanges: ui.isDirty
      },
      bridge: {
        isOnline: bridge.isOnline,
        host: bridge.config?.host || 'localhost:5000'
      },
      environment: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown',
        platform: typeof navigator !== 'undefined' ? navigator.platform : 'Unknown',
        language: typeof navigator !== 'undefined' ? navigator.language : 'de-DE',
        screenResolution: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A',
        indexedDbAvailable: typeof window !== 'undefined' && 'indexedDB' in window
      }
    };
    setDiagnostics(diag);
    return diag;
  };

  useEffect(() => {
    gatherDiagnostics();
  }, [store.projectId, store.tables, ui.currentView, bridge.isOnline]);

  const generateReportPayload = () => {
    return {
      reportType: 'BUG_REPORT',
      title: title.trim() || t('bug_report.unnamed_report'),
      description: description.trim(),
      stepsToReproduce: stepsToReproduce.trim(),
      severity,
      category,
      createdAt: new Date().toISOString(),
      systemDiagnostics: includeSystemDiagnostics ? diagnostics : { note: 'Vom Benutzer deaktiviert' }
    };
  };

  const generateReportMarkdown = () => {
    const payload = generateReportPayload();
    return `### 🐛 [BUG REPORT] ${payload.title}
**Dringlichkeit:** ${severity.toUpperCase()} | **Kategorie:** ${category}
**Erstellt am:** ${new Date().toLocaleString('de-DE')}
**Aktive Ansicht:** ${payload.systemDiagnostics?.currentView?.type || 'N/A'} (Tab: ${payload.systemDiagnostics?.currentView?.activeTab || 'N/A'})

#### 📝 Beschreibung
${payload.description || 'Keine nähere Beschreibung angegeben.'}

#### 🔄 Schritte zur Reproduktion
${payload.stepsToReproduce || '1. \n2. \n3. '}

${includeSystemDiagnostics ? `
<details>
<summary>🖥️ System- und Projekt-Diagnosedaten</summary>

\`\`\`json
${JSON.stringify(payload.systemDiagnostics, null, 2)}
\`\`\`
</details>
` : ''}`;
  };

  const buildPublicDiagnostics = () => {
    const diag = diagnostics || gatherDiagnostics();
    return {
      app: {
        name: diag.app.name,
        version: diag.app.version,
        theme: diag.app.theme,
      },
      currentView: {
        type: diag.currentView.type,
        activeTab: diag.currentView.activeTab,
      },
      projectSummary: {
        tablesCount: diag.project.tablesCount,
        fieldsCount: diag.project.fieldsCount,
        queriesCount: diag.project.queriesCount,
        formsCount: diag.project.formsCount,
        reportsCount: diag.project.reportsCount,
      },
      environment: {
        platform: diag.environment.platform,
        language: diag.environment.language,
        screenResolution: diag.environment.screenResolution,
      },
    };
  };

  const generateGitHubIssueMarkdown = () => {
    const publicDiag = includeSystemDiagnostics ? buildPublicDiagnostics() : null;
    const isFeature = reportKind === 'feature';
    const header = isFeature
      ? `### Feature / Feedback\n**Kategorie:** \`${category}\``
      : `### Bug Report\n**Dringlichkeit:** \`${severity}\` | **Kategorie:** \`${category}\``;

    const stepsSection = !isFeature
      ? `\n#### Schritte zur Reproduktion\n${stepsToReproduce.trim() || '1. \n2. \n3. '}\n`
      : (stepsToReproduce.trim() ? `\n#### Kontext / Anwendungsfall\n${stepsToReproduce.trim()}\n` : '');

    const diagSection = publicDiag
      ? `\n<details>\n<summary>System-Diagnose (anonymisiert)</summary>\n\n\`\`\`json\n${JSON.stringify(publicDiag, null, 2)}\n\`\`\`\n</details>`
      : '';

    return `${header}\n\n#### Beschreibung\n${description.trim() || '_Bitte beschreiben._'}\n${stepsSection}${diagSection}`;
  };

  const handleOpenGitHubIssue = async () => {
    const prefix = reportKind === 'feature' ? '[Feature]' : '[Bug]';
    const cleanTitle = title.trim() ? `${prefix} ${title.trim()}` : `${prefix} ${t('bug_report.unnamed_report')}`;
    const body = generateGitHubIssueMarkdown();
    const labels = [
      reportKind === 'feature' ? 'enhancement' : 'bug',
      ...(reportKind === 'bug' && (severity === 'high' || severity === 'critical') ? [severity] : []),
    ].join(',');

    const params = new URLSearchParams({
      title: cleanTitle,
      body,
      labels,
    });
    const fullUrl = `${GITHUB_ISSUES_NEW_URL}?${params.toString()}`;

    try {
      if (fullUrl.length > MAX_GITHUB_URL_LENGTH) {
        await navigator.clipboard.writeText(body);
        const shortParams = new URLSearchParams({
          title: cleanTitle,
          body: '<!-- Der vollständige Bericht wurde in die Zwischenablage kopiert. Bitte mit Strg+V hier einfügen. -->',
          labels,
        });
        await openExternalBrowserUrl(`${GITHUB_ISSUES_NEW_URL}?${shortParams.toString()}`);
        ui.addToast(t('dialogText.githubFeedback.openedIssueClipboardToast'), 'info');
        return;
      }

      await openExternalBrowserUrl(fullUrl);
      ui.addToast(t('dialogText.githubFeedback.openedIssueToast'), 'success');
    } catch (e) {
      console.error(e);
      try {
        await navigator.clipboard.writeText(body);
      } catch {
        // ignore clipboard fallback error
      }
      ui.addToast(t('dialogText.githubFeedback.openUrlError'), 'error');
    }
  };

  const handleOpenGitHubDiscussions = async () => {
    try {
      await openExternalBrowserUrl(GITHUB_DISCUSSIONS_URL);
      ui.addToast(t('dialogText.githubFeedback.openedDiscussionsToast'), 'info');
    } catch (e) {
      console.error(e);
      ui.addToast(t('dialogText.githubFeedback.openUrlError'), 'error');
    }
  };

  const handleCopyReport = () => {
    const md = generateReportMarkdown();
    navigator.clipboard.writeText(md);
    setCopied(true);
    ui.addToast(t('bug_report.copied_toast'), "info");
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadDiagnosticsJson = () => {
    const payload = generateReportPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `db-studio-bug-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    ui.addToast(t('bug_report.json_toast'), "success");
  };

  const handleSaveToTicketBoard = async () => {
    if (!title.trim()) {
      ui.addToast(t('bug_report.missing_title'), "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const priorityMap: Record<string, 'low' | 'medium' | 'high'> = {
        low: 'low',
        medium: 'medium',
        high: 'high',
        critical: 'high'
      };

      const ticketPriority = priorityMap[severity] || 'medium';
      const fullDesc = `${description.trim()}\n\n---\n**Schritte:**\n${stepsToReproduce.trim()}\n\n**Kategorie:** ${category}\n**Ansicht:** ${diagnostics?.currentView?.type || 'N/A'}`;

      const newTicket: Ticket = {
        id: 'ticket-bug-' + crypto.randomUUID(),
        title: `[BUG] ${title.trim()}`,
        description: fullDesc,
        status: 'todo',
        priority: ticketPriority,
        assignedTo: 'u1',
        assignedToName: 'Me',
        createdBy: 'u1',
        createdByName: 'Bug-Reporter',
        createdAt: Date.now()
      };

      await saveLocalTicket(newTicket);
      setSavedToTickets(true);
      ui.addToast(t('bug_report.ticket_saved'), "success");
      setTimeout(() => setSavedToTickets(false), 3000);
    } catch (e) {
      console.error(e);
      ui.addToast(t('bug_report.ticket_error'), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#2b2b2b] text-neutral-100 overflow-y-auto px-6 sm:px-10 py-6 select-none">
      {/* Header */}
      <div className="mb-6 border-b border-[#383838] pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-950/80 text-rose-300 px-2.5 py-0.5 rounded border border-rose-800 flex items-center gap-1.5">
              <Bug size={12} className="text-rose-400" /> {t('bug_report.badge')}
            </span>
            <span className="text-xs text-neutral-400">{t('bug_report.subbadge')}</span>
          </div>
          <h1 className="text-2xl font-light tracking-tight text-white flex items-center gap-2.5">
            {t('bug_report.title')}
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            {t('bug_report.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={gatherDiagnostics}
            className="px-3 py-1.5 rounded-lg bg-[#333333] hover:bg-[#3d3d3d] border border-[#484848] text-xs text-neutral-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            title={t('bug_report.refresh_title')}
          >
            <RefreshCw size={13} />
            <span>{t('bug_report.refresh_btn')}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Left 2 Columns: Bug Report Form */}
        <div className="lg:col-span-2 space-y-5">
          {/* Main Info Card */}
          <div className="bg-[#333333] border border-[#444444] rounded-2xl p-6 space-y-4 shadow-sm">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <FileText size={16} className="text-indigo-400" />
              {t('bug_report.section_details')}
            </h2>

            {/* Report Kind Toggle */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                {t('dialogText.githubFeedback.reportKindLabel')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReportKind('bug')}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    reportKind === 'bug'
                      ? 'bg-rose-950/60 border-rose-500/70 text-rose-200'
                      : 'bg-[#242424] border-[#444444] text-neutral-400 hover:text-white'
                  }`}
                >
                  <Bug size={14} />
                  <span>{t('dialogText.githubFeedback.kindBug')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportKind('feature')}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    reportKind === 'feature'
                      ? 'bg-indigo-950/60 border-indigo-500/70 text-indigo-200'
                      : 'bg-[#242424] border-[#444444] text-neutral-400 hover:text-white'
                  }`}
                >
                  <Sparkles size={14} />
                  <span>{t('dialogText.githubFeedback.kindFeature')}</span>
                </button>
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                {t('bug_report.label_title')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('bug_report.ph_title')}
                className="w-full bg-[#242424] border border-[#444444] focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none transition-colors"
              />
            </div>

            {/* Category & Severity Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  {t('bug_report.label_severity')}
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as any)}
                  className="w-full bg-[#242424] border border-[#444444] focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-white outline-none cursor-pointer"
                >
                  <option value="low">{t('bug_report.sev_low')}</option>
                  <option value="medium">{t('bug_report.sev_medium')}</option>
                  <option value="high">{t('bug_report.sev_high')}</option>
                  <option value="critical">{t('bug_report.sev_critical')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  {t('bug_report.label_category')}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full bg-[#242424] border border-[#444444] focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-white outline-none cursor-pointer"
                >
                  <option value="ui">{t('bug_report.cat_ui')}</option>
                  <option value="database">{t('bug_report.cat_database')}</option>
                  <option value="code_export">{t('bug_report.cat_code_export')}</option>
                  <option value="einvoice">{t('bug_report.cat_einvoice')}</option>
                  <option value="performance">{t('bug_report.cat_performance')}</option>
                  <option value="other">{t('bug_report.cat_other')}</option>
                </select>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                {t('bug_report.label_description')}
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={t('bug_report.ph_description')}
                className="w-full bg-[#242424] border border-[#444444] focus:border-indigo-500 rounded-lg p-3 text-xs text-white placeholder-neutral-500 outline-none resize-y transition-colors"
              />
            </div>

            {/* Steps to Reproduce */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                {t('bug_report.label_steps')}
              </label>
              <textarea
                value={stepsToReproduce}
                onChange={(e) => setStepsToReproduce(e.target.value)}
                rows={3}
                placeholder={t('bug_report.ph_steps')}
                className="w-full bg-[#242424] border border-[#444444] focus:border-indigo-500 rounded-lg p-3 text-xs text-white placeholder-neutral-500 outline-none resize-y font-mono text-[11px] transition-colors"
              />
            </div>

            {/* Checkbox for Diagnostics */}
            <div className="pt-2 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="check-diagnostics"
                  checked={includeSystemDiagnostics}
                  onChange={(e) => setIncludeSystemDiagnostics(e.target.checked)}
                  className="rounded accent-indigo-500 cursor-pointer size-4"
                />
                <label htmlFor="check-diagnostics" className="text-xs text-neutral-300 cursor-pointer select-none">
                  {t('bug_report.attach_diag')}
                </label>
              </div>
              <p className="text-[11px] text-neutral-400 pl-6">
                {t('dialogText.githubFeedback.privacyHint')}
              </p>
            </div>
          </div>

          {/* Action Buttons Toolbar */}
          <div className="bg-[#333333] border border-[#444444] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleOpenGitHubIssue}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <ExternalLink size={15} />
                <span>{t('dialogText.githubFeedback.openIssueBtn')}</span>
              </button>

              <button
                onClick={handleOpenGitHubDiscussions}
                className="px-4 py-2.5 rounded-xl bg-[#2b2b2b] hover:bg-[#383838] border border-emerald-700/60 text-emerald-300 hover:text-emerald-200 text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
              >
                <MessageSquare size={15} />
                <span>{t('dialogText.githubFeedback.openDiscussionsBtn')}</span>
              </button>

              <button
                onClick={handleSaveToTicketBoard}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <ClipboardList size={15} />
                <span>{t('bug_report.save_ticket_btn')}</span>
              </button>

              <button
                onClick={handleCopyReport}
                className="px-4 py-2.5 rounded-xl bg-[#2b2b2b] hover:bg-[#383838] border border-[#484848] text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
              >
                <Copy size={15} className={copied ? 'text-emerald-400' : 'text-neutral-400'} />
                <span>{copied ? t('bug_report.copied_btn') : t('bug_report.copy_btn')}</span>
              </button>

              <button
                onClick={handleDownloadDiagnosticsJson}
                className="px-4 py-2.5 rounded-xl bg-[#2b2b2b] hover:bg-[#383838] border border-[#484848] text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
              >
                <Download size={15} className="text-neutral-400" />
                <span>{t('bug_report.download_json')}</span>
              </button>
            </div>

            {savedToTickets && (
              <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                <CheckCircle2 size={14} /> {t('bug_report.ticket_created')}
              </span>
            )}
          </div>
        </div>

        {/* Right 1 Column: Live Diagnostic Overview */}
        <div className="space-y-5">
          <div className="bg-[#333333] border border-[#444444] rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#444444] pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200 flex items-center gap-1.5">
                <Cpu size={15} className="text-emerald-400" />
                {t('bug_report.live_diag_title')}
              </h3>
              <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/80 border border-emerald-800 px-2 py-0.5 rounded">
                {t('bug_report.live_check')}
              </span>
            </div>

            {diagnostics && (
              <div className="space-y-3 text-xs">
                <div className="bg-[#242424] p-3 rounded-xl border border-[#3d3d3d] space-y-1.5">
                  <div className="text-[11px] font-bold text-indigo-300">{t('bug_report.diag_software')}</div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_app')}</span> <span className="font-mono text-white">{diagnostics.app.name}</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_build')}</span> <span className="font-mono text-neutral-400">{diagnostics.app.version}</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_tab')}</span> <span className="font-mono text-amber-400">{diagnostics.currentView.activeTab}</span>
                  </div>
                </div>

                <div className="bg-[#242424] p-3 rounded-xl border border-[#3d3d3d] space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-300">{t('bug_report.diag_project')}</div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_proj_name')}</span> <span className="font-mono text-white">{diagnostics.project.name}</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_tables_cols')}</span> <span className="font-mono text-neutral-400">{diagnostics.project.tablesCount} / {diagnostics.project.fieldsCount}</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_queries_forms')}</span> <span className="font-mono text-neutral-400">{diagnostics.project.queriesCount} / {diagnostics.project.formsCount}</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_unsaved')}</span> <span className={`font-mono font-bold ${diagnostics.project.hasUnsavedChanges ? 'text-amber-400' : 'text-emerald-400'}`}>{diagnostics.project.hasUnsavedChanges ? t('bug_report.yes_dirty') : t('bug_report.no_dirty')}</span>
                  </div>
                </div>

                <div className="bg-[#242424] p-3 rounded-xl border border-[#3d3d3d] space-y-1.5">
                  <div className="text-[11px] font-bold text-sky-300">{t('bug_report.diag_env')}</div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_runtime')}</span> <span className="font-mono text-emerald-400">Tauri 2 + Rust</span>
                  </div>
                  <div className="text-neutral-300 flex justify-between">
                    <span>{t('bug_report.diag_resolution')}</span> <span className="font-mono text-neutral-400">{diagnostics.environment.screenResolution}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Help Info Box */}
          <div className="bg-[#2b2938] border border-indigo-500/30 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
              <Info size={16} className="text-indigo-400" />
              <span>{t('bug_report.where_title')}</span>
            </div>
            <p className="text-[11px] text-neutral-300 leading-relaxed">
              {t('bug_report.where_desc')}
            </p>
            <ul className="text-[11px] text-neutral-400 space-y-1 list-disc list-inside">
              <li>{t('dialogText.githubFeedback.whereGithub')}</li>
              <li>{t('bug_report.where_1')}</li>
              <li>{t('bug_report.where_2')}</li>
              <li>{t('bug_report.where_3')}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
