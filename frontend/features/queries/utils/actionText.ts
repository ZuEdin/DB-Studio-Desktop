import i18n from 'i18next';
import { actionQueries } from '../../../locales/actionQueries';

export class QueryValidationError extends Error {
  constructor(readonly key: keyof typeof actionQueries.de, readonly field?: string) {
    super(actionText(key) + (field ? ' · ' + field : ''));
  }
}

// The query engine can also run before the React language provider is initialized.
export function actionText(key: keyof typeof actionQueries.de, n?: number): string {
  const fallback = actionQueries.de[key];
  if (!i18n.isInitialized) return fallback.replace('{{n}}', String(n));
  return i18n.t('actionQueries.' + key, { defaultValue: fallback, n });
}
