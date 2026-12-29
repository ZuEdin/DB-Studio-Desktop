import { expect, it } from 'vitest';
import i18n from '../i18n';
import { resources } from '../locales/resources';
import { actionQueries } from '../locales/actionQueries';
import { actionFilter } from '../features/queries/utils/actionCriteria';
import { actionText, QueryValidationError } from '../features/queries/utils/actionText';

it.each([['de-AT', 'de'], ['en-US', 'en'], ['fr-CA', 'fr']])('resolves %s via %s', async (language, expected) => {
  await i18n.changeLanguage(language);
  expect(i18n.resolvedLanguage).toBe(expected);
});

for (const language of Object.keys(resources) as (keyof typeof resources)[]) {
  it('resolves query prompts, errors and range examples in ' + language, async () => {
    await i18n.changeLanguage(language);
    const texts = actionQueries[language];
    expect(i18n.resolvedLanguage).toBe(language);
    expect(i18n.t('actionQueries.recreate')).toBe(texts.recreate);
    expect(i18n.t('actionQueries.defaultName', { name: 'Test' })).toBe(texts.defaultName.replace('{{name}}', 'Test'));
    expect(new QueryValidationError('owner').message).toBe(texts.owner);
    expect(actionText('added', 21)).toBe(texts.added.replace('{{n}}', '21'));
    const value = i18n.t('queries_ex.delete_wizard.between_placeholder');
    const matches = actionFilter({ id: 't', name: 'T', fields: [{ id: 'n', name: 'n', type: 'INTEGER' }] },
      [{ id: 'c', fieldId: 'n', operator: 'between', value }]);
    expect([9, 10, 25, 50, 51].filter(n => matches({ n }))).toEqual([10, 25, 50]);
  });
}
