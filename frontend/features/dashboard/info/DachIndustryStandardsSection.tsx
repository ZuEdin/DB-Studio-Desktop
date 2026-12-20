import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, FileText, QrCode, HardHat, CheckCircle2, ArrowRight } from 'lucide-react';

export const DachIndustryStandardsSection: React.FC = () => {
  const { t } = useTranslation();
  const standards = [
    {
      icon: <HardHat className="text-amber-500" size={22} />,
      badge: t('dashboard.info.dach.s1_badge'),
      badgeColor: "bg-amber-500/10 text-amber-300 border-amber-500/30",
      title: t('dashboard.info.dach.s1_title'),
      desc: t('dashboard.info.dach.s1_desc')
    },
    {
      icon: <Layers className="text-blue-500" size={22} />,
      badge: t('dashboard.info.dach.s2_badge'),
      badgeColor: "bg-blue-500/10 text-blue-300 border-blue-500/30",
      title: t('dashboard.info.dach.s2_title'),
      desc: t('dashboard.info.dach.s2_desc')
    },
    {
      icon: <FileText className="text-emerald-500" size={22} />,
      badge: t('dashboard.info.dach.s3_badge'),
      badgeColor: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
      title: t('dashboard.info.dach.s3_title'),
      desc: t('dashboard.info.dach.s3_desc')
    },
    {
      icon: <QrCode className="text-rose-500" size={22} />,
      badge: t('dashboard.info.dach.s4_badge'),
      badgeColor: "bg-rose-500/10 text-rose-300 border-rose-500/30",
      title: t('dashboard.info.dach.s4_title'),
      desc: t('dashboard.info.dach.s4_desc')
    }
  ];

  return (
    <div className="py-16 px-6 bg-slate-900 text-white border-b border-slate-800" id="dach-standards-section">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 mb-3">
            <Layers size={13} /> {t('dashboard.info.dach.badge')}
          </div>
          <h2 className="text-2xl md:text-4xl font-extrabold text-white tracking-tight">
            {t('dashboard.info.dach.title')}
          </h2>
          <p className="text-slate-300 text-sm md:text-base max-w-3xl mx-auto mt-3 leading-relaxed">
            {t('dashboard.info.dach.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {standards.map((std, idx) => (
            <div key={idx} className="p-6 rounded-2xl bg-slate-950 border border-slate-800 hover:border-indigo-500/40 transition-all flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    {std.icon}
                  </div>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${std.badgeColor}`}>
                    {std.badge}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{std.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{std.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
