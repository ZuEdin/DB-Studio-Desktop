import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ShieldAlert, Key, Users, History, Lock, Server, CheckCircle2 } from 'lucide-react';

export const EnterpriseSecuritySection: React.FC = () => {
  const { t } = useTranslation();
  const securityFeatures = [
    {
      icon: <Users className="text-blue-400" size={20} />,
      title: t('dashboard.info.security.f1_title'),
      desc: t('dashboard.info.security.f1_desc')
    },
    {
      icon: <ShieldAlert className="text-rose-400" size={20} />,
      title: t('dashboard.info.security.f2_title'),
      desc: t('dashboard.info.security.f2_desc')
    },
    {
      icon: <Server className="text-emerald-400" size={20} />,
      title: t('dashboard.info.security.f3_title'),
      desc: t('dashboard.info.security.f3_desc')
    },
    {
      icon: <History className="text-purple-400" size={20} />,
      title: t('dashboard.info.security.f4_title'),
      desc: t('dashboard.info.security.f4_desc')
    }
  ];

  return (
    <div className="py-16 px-6 bg-slate-950 text-white border-b border-slate-800" id="enterprise-security-section">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest bg-rose-500/10 text-rose-400 border border-rose-500/30 mb-3">
            <ShieldCheck size={13} /> {t('dashboard.info.security.badge')}
          </div>
          <h2 className="text-2xl md:text-4xl font-extrabold text-white tracking-tight">
            {t('dashboard.info.security.title')}
          </h2>
          <p className="text-slate-300 text-sm md:text-base max-w-3xl mx-auto mt-3 leading-relaxed">
            {t('dashboard.info.security.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {securityFeatures.map((feat, idx) => (
            <div key={idx} className="p-5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between">
              <div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 w-fit mb-3.5">
                  {feat.icon}
                </div>
                <h3 className="text-base font-bold text-slate-100 mb-1.5">{feat.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Security Highlights Banner */}
        <div className="p-5 rounded-xl bg-slate-900 border border-blue-900/50 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30 shrink-0">
              <Lock size={24} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">{t('dashboard.info.security.banner_title')}</h4>
              <p className="text-xs text-slate-300">
                {t('dashboard.info.security.banner_desc')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 text-emerald-300 border border-slate-700 flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-400" /> {t('dashboard.info.security.banner_badge')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
