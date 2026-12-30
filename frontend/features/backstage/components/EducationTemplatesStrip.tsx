import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, GraduationCap, Wrench } from 'lucide-react';
import { EDUCATION_PROJECT_TEMPLATES, type EducationProjectTemplate } from '../../../data/educationTemplates';

interface EducationTemplatesStripProps {
  onSelectTemplate: (templateId: string, templateName: string) => void;
  highlighted?: boolean;
}

const ACCENT_STYLES: Record<
  EducationProjectTemplate['accent'],
  { card: string; iconWrap: string; badge: string }
> = {
  emerald: {
    card: 'border-emerald-500/40 hover:border-emerald-400',
    iconWrap: 'bg-emerald-950/50 border-emerald-500/30 text-emerald-400',
    badge: 'text-emerald-300 bg-emerald-950/70 border-emerald-500/30',
  },
  amber: {
    card: 'border-amber-500/40 hover:border-amber-400',
    iconWrap: 'bg-amber-950/50 border-amber-500/30 text-amber-400',
    badge: 'text-amber-300 bg-amber-950/70 border-amber-500/30',
  },
  sky: {
    card: 'border-sky-500/40 hover:border-sky-400',
    iconWrap: 'bg-sky-950/50 border-sky-500/30 text-sky-400',
    badge: 'text-sky-300 bg-sky-950/70 border-sky-500/30',
  },
};

export const EducationTemplatesStrip: React.FC<EducationTemplatesStripProps> = ({
  onSelectTemplate,
  highlighted = false,
}) => {
  const { i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');

  const renderIcon = (id: EducationProjectTemplate['id']) => {
    if (id === 'edu_01_bibliothek') return <BookOpen size={20} />;
    if (id === 'edu_02_werkzeugvermietung') return <Wrench size={20} />;
    return <GraduationCap size={20} />;
  };

  return (
    <div
      className={`mb-8 rounded-xl border p-4 ${
        highlighted
          ? 'bg-emerald-950/25 border-emerald-500/40'
          : 'bg-[#313131] border-[#424242]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <GraduationCap size={16} className="text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-100">
            {isGerman
              ? 'Education-Übungsprojekte (1-Klick-Vorlagen · .dbsp v2.0)'
              : 'Education Exercise Projects (1-Click Templates · .dbsp v2.0)'}
          </h2>
        </div>
        <span className="text-[11px] text-neutral-400">
          {isGerman
            ? 'Inkl. Tabellen, Beispieldaten & 1:N-Beziehungen für den Unterricht'
            : 'Includes tables, sample rows & 1:N relationships for classroom use'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {EDUCATION_PROJECT_TEMPLATES.map((tpl) => {
          const style = ACCENT_STYLES[tpl.accent];
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl.id, isGerman ? tpl.titleDe : tpl.titleEn)}
              className={`group flex items-start gap-3 rounded-lg border bg-[#333333] hover:bg-[#3d3d3d] p-3.5 text-left transition-all cursor-pointer shadow-xs ${style.card}`}
            >
              <div
                className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${style.iconWrap}`}
              >
                {renderIcon(tpl.id)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white leading-snug">
                  {isGerman ? tpl.titleDe : tpl.titleEn}
                </div>
                <div className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
                  {isGerman ? tpl.subtitleDe : tpl.subtitleEn}
                </div>
                <span
                  className={`inline-block mt-2 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${style.badge}`}
                >
                  {isGerman ? tpl.badgeDe : tpl.badgeEn}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
