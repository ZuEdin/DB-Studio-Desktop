import React from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { Table } from '../../../types/index';
import { WebhookEndpoint } from '../services/webhookIngestionEngine';

interface WebhookSecurityTabProps {
  selectedEndpoint?: WebhookEndpoint;
  tables: Table[];
  onCopy: (text: string) => void;
}

export const WebhookSecurityTab: React.FC<WebhookSecurityTabProps> = ({
  selectedEndpoint,
  tables,
  onCopy,
}) => {
  const { t } = useTranslation();
  const hookId = selectedEndpoint?.id || 'ep_custom_bau';
  const targetName = tables.find((t) => t.id === selectedEndpoint?.targetTableId)?.name || 'DB';

  const nodeVerificationSnippet = `// Produktiver Express Endpunkt: POST /api/webhooks/ingest/${hookId}
import crypto from 'crypto';

const sigHeader = req.headers['x-db-studio-signature']; // sha256=<hex>
const expectedHex = crypto
  .createHmac('sha256', process.env.WEBHOOK_SECRET || '${selectedEndpoint?.secretToken || 'whsec_live_key'}')
  .update(req.rawBody)
  .digest('hex');

// Timing-safe Vergleich im Express Server aktiv -> Ziel: Tabelle '${targetName}'`;

  return (
    <div className="space-y-3">
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-indigo-400">
            {t('small_mod.webhooks.security_heading', { hookId })}
          </span>
          <button
            onClick={() => onCopy(nodeVerificationSnippet)}
            className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-bold"
          >
            <Copy size={12} /> {t('small_mod.webhooks.copy_btn')}
          </button>
        </div>
        <pre className="bg-slate-900 p-3 rounded-lg text-[11px] font-mono text-slate-300 overflow-x-auto">
          {nodeVerificationSnippet}
        </pre>
      </div>
    </div>
  );
};
