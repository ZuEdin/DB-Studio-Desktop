import { Cpu, CreditCard, GitBranch, Terminal, Zap } from 'lucide-react';

export type InboundChannelKey = 'stripe' | 'github' | 'iot' | 'n8n' | 'custom';

export interface InboundChannelConfig {
  name: string;
  provider: string;
  icon: typeof CreditCard;
  color: string;
  endpoint: string;
  headerName: string;
  defaultSecret: string;
  samplePayload: Record<string, any>;
}

export const INBOUND_CHANNEL_CONFIGS: Record<InboundChannelKey, InboundChannelConfig> = {
  stripe: {
    name: 'Stripe Payment & Invoices Hub',
    provider: 'Stripe',
    icon: CreditCard,
    color: 'indigo',
    endpoint: '/api/webhooks/inbound/stripe',
    headerName: 'X-DB-Studio-Signature',
    defaultSecret: 'whsec_test_51MzQ849201948',
    samplePayload: {
      id: 'evt_stripe_payment_001',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_998234',
          amount: 45000,
          currency: 'eur',
          status: 'succeeded',
          customer_email: 'buchhaltung@kunde.de',
        },
      },
    },
  },
  github: {
    name: 'GitHub Git Repository & CI Events',
    provider: 'GitHub',
    icon: GitBranch,
    color: 'purple',
    endpoint: '/api/webhooks/inbound/github',
    headerName: 'X-Hub-Signature-256',
    defaultSecret: 'gh_webhook_secret_x99a',
    samplePayload: {
      ref: 'refs/heads/main',
      action: 'opened',
      issue: {
        number: 42,
        title: 'Neue Materialanforderung Bauabschnitt B',
        user: { login: 'bauleiter_mueller' },
      },
      repository: { name: 'dbstudio-construction-project' },
    },
  },
  iot: {
    name: 'IoT Sensor & Telemetrie Ingestion Hub',
    provider: 'IoT Sensor Hub',
    icon: Cpu,
    color: 'emerald',
    endpoint: '/api/webhooks/inbound/iot',
    headerName: 'X-DB-Studio-Signature',
    defaultSecret: '',
    samplePayload: {
      deviceId: 'SENSOR_BETON_FEUCHTE_09',
      metric: 'humidity_percent',
      value: 88.4,
      unit: '%',
      alarmLevel: 'WARNUNG_BETON_TROCKNUNG',
      timestamp: new Date().toISOString(),
    },
  },
  n8n: {
    name: 'n8n Automation Event Bridge',
    provider: 'n8n',
    icon: Zap,
    color: 'orange',
    endpoint: '/api/webhooks/inbound/n8n',
    headerName: 'X-DB-Studio-Signature',
    defaultSecret: '',
    samplePayload: {
      workflowName: 'Auftrag zu Rechnung Flow',
      executionId: 'n8n_exec_9876',
      data: {
        auftragsNummer: 'AUF-2026-0819',
        gesamtBetrag: 12450.0,
        status: 'Freigegeben',
      },
    },
  },
  custom: {
    name: 'Individueller REST Webhook Endpunkt',
    provider: 'Generic JSON',
    icon: Terminal,
    color: 'blue',
    endpoint: '/api/webhooks/inbound/custom',
    headerName: 'X-DB-Studio-Signature',
    defaultSecret: 'custom_sec_bau_2026',
    samplePayload: {
      baustelle_id: 'BS-2026-Berlin',
      event: 'custom.order.created',
      source: 'ERP_SAP_INTERFACE',
      timestamp: new Date().toISOString(),
      items: [{ sku: 'ART-101', qty: 25, price: 19.9 }],
    },
  },
};
