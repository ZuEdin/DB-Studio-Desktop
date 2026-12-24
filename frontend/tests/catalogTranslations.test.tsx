import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { resources } from '../locales/resources';
import appI18n from '../i18n';
import {
  getBuiltinTemplates, templateText, saveTableAsTemplate, getCustomTemplates,
  importCustomTemplatesJson, tableCreatedMessage,
} from '../services/tableTemplateService';
import { INDUSTRY_TABLE_TEMPLATES } from '../features/tables/config/industryTableTemplates';
import { DACH_BUSINESS_TEMPLATES } from '../features/templates/dachBusinessTemplates';
import { ExternalDataTab } from '../components/ribbon/tabs/ExternalDataTab';
import { CloudBridgeGroups } from '../components/ribbon/tabs/deploy/CloudBridgeGroups';
import { CoreOpsGroups } from '../components/ribbon/tabs/deploy/CoreOpsGroups';
import { EcosystemRibbonGroups } from '../components/ribbon/tabs/deploy/EcosystemRibbonGroups';

const runtime = vi.hoisted(() => ({ desktop: false }));
vi.mock('../services/tauriIpc', () => ({ isTauriRuntime: () => runtime.desktop }));
vi.mock('../components/ribbon/RibbonDropdownButton', () => ({
  RibbonDropdownButton: ({ menuHeader, items }: {
    menuHeader: string;
    items: { label: string; description: string; badge: string }[];
  }) => <>{menuHeader}{items.map(item => [item.label, item.description, item.badge].join(' '))}</>,
}));

describe('localized template catalogs and ribbons', () => {
  it('keeps template IDs unique and preserves user content across language changes', async () => {
    const templates = getBuiltinTemplates();
    expect(new Set(templates.map(t => t.id)).size).toBe(templates.length);
    const i18n = createInstance();
    await i18n.init({ resources, lng: 'de', fallbackLng: false });
    const contact = templates.find(t => t.id === 'tpl_kontakte')!;
    expect(templateText(contact, i18n.t).name).toBe('Kontakte');
    await i18n.changeLanguage('en');
    expect(templateText(contact, i18n.t).name).toBe('Contacts');
    expect(contact.name).toBe('Kontakte');
    expect(templateText({ ...contact, isCustom: true, name: 'Meine', description: 'Original' }, i18n.t))
      .toMatchObject({ name: 'Meine', description: 'Original', categoryLabel: 'Custom templates' });
  });

  it('localizes custom template storage, JSON errors and creation feedback', async () => {
    const originalLanguage = appI18n.language;
    let stored = '[]';
    vi.stubGlobal('localStorage', {
      getItem: () => stored,
      setItem: (_key: string, value: string) => { stored = value; },
    });
    try {
      await appI18n.changeLanguage('en');
      const saved = saveTableAsTemplate({ id: 'a', name: 'Orders', fields: [], data: [] });
      expect(saved.categoryLabel).toBe('Custom templates');
      expect(saved.description).toBe('Custom template based on Orders');
      expect(importCustomTemplatesJson('{').error).toBe('Invalid JSON format');
      expect(importCustomTemplatesJson('{"name":"Sample","fields":[]}').success).toBe(true);
      expect(getCustomTemplates()[1].categoryLabel).toBe('Custom templates');
      expect(tableCreatedMessage('Contacts_1', getBuiltinTemplates()[0])).toContain('“Contacts”');
      await appI18n.changeLanguage('de');
      expect(getCustomTemplates()[0].description).toBe('Benutzerdefinierte Vorlage basierend auf Orders');
      expect(getCustomTemplates()[0].categoryLabel).toBe('Eigene Vorlagen');
      expect(importCustomTemplatesJson('{').error).toBe('Ungültiges JSON-Format');
    } finally {
      vi.unstubAllGlobals();
      await appI18n.changeLanguage(originalLanguage);
    }
  });

  it.each(Object.keys(resources))('resolves %s without German fallback', async lng => {
    const i18n = createInstance();
    await i18n.init({ resources, lng, fallbackLng: false });
    const check = (key: string) => expect(i18n.exists(key), key).toBe(true);
    check('sidebar_extra.dach_hub');
    for (const tpl of getBuiltinTemplates()) {
      check('tables.templates_modal.cat_' + tpl.category);
      check('catalog.' + tpl.id + '_name');
      check('catalog.' + tpl.id + '_description');
    }
    for (const group of INDUSTRY_TABLE_TEMPLATES) {
      for (const entry of [group, ...group.templates]) {
        check('catalog.' + entry.id + '_name');
        check('catalog.' + entry.id + '_description');
      }
    }
    for (const tpl of DACH_BUSINESS_TEMPLATES) {
      const prefix = 'catalog.' + tpl.id + '_';
      for (const field of ['name', 'badge', 'description']) check(prefix + field);
      tpl.highlights.forEach((_, i) => check(prefix + 'highlight' + i));
    }
    const onAction = vi.fn();
    for (const mode of ['desktop', 'bridge', 'relay']) {
      runtime.desktop = mode === 'desktop';
      const html = renderToStaticMarkup(
        <I18nextProvider i18n={i18n}>
          <ExternalDataTab onAction={onAction} />
          <CoreOpsGroups onAction={onAction} />
          <EcosystemRibbonGroups onAction={onAction} />
          <CloudBridgeGroups onAction={onAction} isBridgeOnline={false}
            isRelayBridge={mode === 'relay'} bridgeLabelText="TestBridge" />
        </I18nextProvider>
      );
      expect(html).not.toMatch(/catalog\.|deploy_ribbon\.|\{\{bridge\}\}/);
      if (mode === 'bridge') expect(html).toContain('TestBridge');
      if (lng === 'en') {
        expect(html).toContain('Construction site offline sync');
        expect(html).toContain('Run on local PC');
        expect(html.includes('Clean project folder')).toBe(runtime.desktop);
      }
    }
  });
});
