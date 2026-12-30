import { actionQueries } from './actionQueries';
import { dialogTextEn } from './dialogText';
import { fileOptions } from './fileOptions';

export type LazyLocaleCode =
  | 'es'
  | 'nl'
  | 'pl'
  | 'pt'
  | 'sv'
  | 'da'
  | 'cs'
  | 'tr'
  | 'ja'
  | 'ko'
  | 'zh-CN'
  | 'uk';

const LAZY_LOCALE_LOADERS: Record<LazyLocaleCode, () => Promise<{ default: Record<string, unknown> }>> = {
  es: () => import('./generated/es'),
  nl: () => import('./generated/nl'),
  pl: () => import('./generated/pl'),
  pt: () => import('./generated/pt'),
  sv: () => import('./generated/sv'),
  da: () => import('./generated/da'),
  cs: () => import('./generated/cs'),
  tr: () => import('./generated/tr'),
  ja: () => import('./generated/ja'),
  ko: () => import('./generated/ko'),
  'zh-CN': () => import('./generated/zh-CN'),
  uk: () => import('./generated/uk'),
};

export function isLazyLocale(lng: string): lng is LazyLocaleCode {
  return Object.prototype.hasOwnProperty.call(LAZY_LOCALE_LOADERS, lng);
}

export async function loadGeneratedLocaleBundle(lng: LazyLocaleCode): Promise<Record<string, unknown>> {
  const mod = await LAZY_LOCALE_LOADERS[lng]();
  return {
    actionQueries: actionQueries[lng],
    ...(mod.default || {}),
    dialogText: dialogTextEn,
    fileOptions: fileOptions[lng],
  };
}
