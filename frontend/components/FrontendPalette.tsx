import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BackendConfig } from '../types';
import { frontendColors, foreground, type FrontendColors } from '../utils/generators/frontendTheme';

const palettes: FrontendColors[] = [
  { primary: '#2563eb', accent: '#7c3aed' },
  { primary: '#0f766e', accent: '#ea580c' },
  { primary: '#6d28d9', accent: '#db2777' },
  { primary: '#334155', accent: '#0284c7' },
];

interface Props {
  config: Pick<BackendConfig, 'frontendColors' | 'whitelabel'>;
  onChange: (colors?: FrontendColors) => void;
}

export function FrontendPalette({ config, onChange }: Props) {
  const { t } = useTranslation();
  const colors = frontendColors(config);
  return (
    <fieldset className="rounded-lg border border-current/20 p-3 text-xs">
      <legend className="px-1 font-semibold">{t('small_mod.themes.palette_heading')}</legend>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-2">
          {palettes.map(({ primary, accent }) => (
            <button type="button" key={primary}
              aria-label={`${t('small_mod.themes.primary_color')} ${primary}, ${t('small_mod.themes.accent_color')} ${accent}`}
              aria-pressed={colors.primary === primary && colors.accent === accent}
              className="h-6 w-6 rounded-full border border-black/10 aria-pressed:outline aria-pressed:outline-offset-2"
              style={{ background: `linear-gradient(135deg, ${primary} 55%, ${accent} 55%)` }}
              onClick={() => onChange({ primary, accent })} />
          ))}
        </div>
        {(['primary', 'accent'] as const).map(key => (
          <label key={key} className="flex items-center gap-1">
            <input type="color" className="w-8 h-7 cursor-pointer bg-transparent" value={colors[key]}
              onChange={event => onChange({ ...colors, [key]: event.target.value })} />
            {t(`small_mod.themes.${key}_color`)}
          </label>
        ))}
        <span aria-hidden="true" className="rounded px-3 py-1.5 font-semibold"
          style={{ background: colors.primary, color: foreground(colors.primary), outline: `2px solid ${colors.accent}`, outlineOffset: 2 }}>
          {t('pages.common.preview')}
        </span>
        <button type="button" className="ml-auto underline disabled:opacity-50"
          disabled={!config.frontendColors} onClick={() => onChange(undefined)}>
          {t('ribbonButtons.reset')}
        </button>
      </div>
    </fieldset>
  );
}
