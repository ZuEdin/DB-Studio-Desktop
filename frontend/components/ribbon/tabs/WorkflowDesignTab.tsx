import React from 'react';
import { 
  Play, 
  Save, 
  Settings, 
  Plus, 
  TerminalSquare, 
  Mail, 
  FileSpreadsheet, 
  Database, 
  HelpCircle, 
  RotateCcw, 
  Globe, 
  CheckCircle2, 
  Terminal,
  Zap
} from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { useTranslation } from 'react-i18next';

interface WorkflowDesignTabProps {
  onAction: (action: string) => void;
}

export const WorkflowDesignTab: React.FC<WorkflowDesignTabProps> = ({ onAction }) => {
  const { t } = useTranslation();

  return (
    <div className="flex gap-1 h-full" id="workflow-design-tab">
      <RibbonGroup label={t('ribbonButtons.runAndSave')}>
        <RibbonButton 
          icon={<Save className="text-emerald-600" />} 
          label={t('ribbonButtons.saveWorkflow')}
          onClick={() => onAction('save_workflow')} 
        />
        <RibbonButton 
          icon={<Play className="text-green-600" />} 
          label={t('ribbonButtons.startTestRun')}
          onClick={() => onAction('test_workflow')} 
        />
        <RibbonButton 
          icon={<Terminal className="text-slate-700" />} 
          label={t('ribbonButtons.debugConsole')}
          onClick={() => onAction('toggle_workflow_console')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.insertNodes')}>
        <RibbonButton 
          icon={<Zap className="text-indigo-600" />} 
          label={t('ribbonButtons.triggerEvent')}
          onClick={() => onAction('add_trigger_node')} 
        />
        <RibbonButton 
          icon={<Database className="text-emerald-600" />} 
          label={t('ribbonButtons.databaseAction')}
          onClick={() => onAction('add_db_action_node')} 
        />
        <RibbonButton 
          icon={<Mail className="text-blue-600" />} 
          label={t('ribbonButtons.sendEmail')}
          onClick={() => onAction('add_email_node')} 
        />
        <RibbonButton 
          icon={<FileSpreadsheet className="text-purple-600" />} 
          label={t('ribbonButtons.exportPdfExcel')}
          onClick={() => onAction('add_export_node')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.logicAndControl')}>
        <RibbonButton 
          icon={<HelpCircle className="text-amber-600" />} 
          label={t('workflows.nodes.condition.category')}
          onClick={() => onAction('add_condition_node')} 
        />
        <RibbonButton 
          icon={<RotateCcw className="text-orange-600" />} 
          label={t('workflows.nodes.loop.category')}
          onClick={() => onAction('add_loop_node')} 
        />
        <RibbonButton 
          icon={<Globe className="text-sky-600" />} 
          label={t('workflows.designer.api_label')}
          onClick={() => onAction('add_api_node')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.noCodeAndIntegration')}>
        <RibbonButton 
          icon={<Zap className="text-orange-500" />} 
          label={t('ribbonButtons.exportToN8nAndZapier')}
          onClick={() => onAction('open_automation_modal')} 
        />
        <RibbonButton 
          icon={<Globe className="text-cyan-500" />} 
          label={t('ribbonButtons.webhookReceiver')}
          onClick={() => onAction('open_webhook_hub')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.status')} isLast>
        <RibbonButton 
          icon={<CheckCircle2 className="text-emerald-600" />} 
          label={t('ribbonButtons.toggleActivation')}
          onClick={() => onAction('toggle_workflow_active')} 
        />
      </RibbonGroup>
    </div>
  );
};
