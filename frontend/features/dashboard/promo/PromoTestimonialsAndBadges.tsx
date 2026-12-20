import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  ShieldCheck, 
  CheckCircle2, 
  Award, 
  Zap, 
  HeartHandshake, 
  Sparkles, 
  Compass, 
  MessageSquarePlus, 
  Check, 
  ArrowRight,
  Code2,
  Lock,
  GitPullRequest,
  Users
} from 'lucide-react';

export const PromoTestimonialsAndBadges: React.FC = () => {
  const { t } = useTranslation();
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'feature' | 'access' | 'bug'>('feature');

  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    setFeedbackSent(true);
    setTimeout(() => {
      setFeedbackText('');
      setFeedbackSent(false);
    }, 4000);
  };

  return (
    <div className="space-y-10 max-w-5xl mx-auto">
      {/* 1. Core Technical Guarantee Badges (Flat Design) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-center space-y-1 shadow-sm">
          <div className="text-indigo-400 font-bold text-base sm:text-lg flex items-center justify-center gap-1.5">
            <Award size={18} /> {t('dashboard.promo.testimonials.g1_title')}
          </div>
          <div className="text-[11px] text-slate-400">
            {t('dashboard.promo.testimonials.g1_desc')}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-center space-y-1 shadow-sm">
          <div className="text-emerald-400 font-bold text-base sm:text-lg flex items-center justify-center gap-1.5">
            <ShieldCheck size={18} /> {t('dashboard.promo.testimonials.g2_title')}
          </div>
          <div className="text-[11px] text-slate-400">
            {t('dashboard.promo.testimonials.g2_desc')}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-center space-y-1 shadow-sm">
          <div className="text-amber-400 font-bold text-base sm:text-lg flex items-center justify-center gap-1.5">
            <Zap size={18} /> {t('dashboard.promo.testimonials.g3_title')}
          </div>
          <div className="text-[11px] text-slate-400">
            {t('dashboard.promo.testimonials.g3_desc')}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-center space-y-1 shadow-sm">
          <div className="text-sky-400 font-bold text-base sm:text-lg flex items-center justify-center gap-1.5">
            <HeartHandshake size={18} /> {t('dashboard.promo.testimonials.g4_title')}
          </div>
          <div className="text-[11px] text-slate-400">
            {t('dashboard.promo.testimonials.g4_desc')}
          </div>
        </div>
      </div>

      {/* 2. Honest "Geheimtipp in aktiver Entwicklung" Statement Box */}
      <div className="bg-slate-950 border border-amber-500/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
                <Sparkles size={13} className="text-amber-400" /> {t('dashboard.promo.testimonials.honest_badge')}
              </span>
              <span className="text-xs text-slate-400 font-mono">{t('dashboard.promo.testimonials.honest_preview')}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-white">
              {t('dashboard.promo.testimonials.honest_title')}
            </h3>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 shrink-0 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Compass size={20} />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400">{t('dashboard.promo.testimonials.honest_status_lbl')}</div>
              <div className="text-xs font-black text-amber-300">{t('dashboard.promo.testimonials.honest_status_val')}</div>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
          {t('dashboard.promo.testimonials.honest_p1')}<strong>{t('dashboard.promo.testimonials.honest_p_bold')}</strong>{t('dashboard.promo.testimonials.honest_p2')}
        </p>

        {/* 4 Concrete Advantages of Being an Early Adopter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-indigo-400 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-indigo-950 border border-indigo-700 flex items-center justify-center text-[10px] text-indigo-300 font-mono">1</span>
              {t('dashboard.promo.testimonials.adv1_t')}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.testimonials.adv1_d')}
            </p>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-emerald-400 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-950 border border-emerald-700 flex items-center justify-center text-[10px] text-emerald-300 font-mono">2</span>
              {t('dashboard.promo.testimonials.adv2_t')}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.testimonials.adv2_d')}
            </p>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-amber-400 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-amber-950 border border-amber-700 flex items-center justify-center text-[10px] text-amber-300 font-mono">3</span>
              {t('dashboard.promo.testimonials.adv3_t')}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.testimonials.adv3_d_1')}<code className="text-amber-300 font-mono">.mdb</code>{t('dashboard.promo.testimonials.adv3_d_2')}<code className="text-amber-300 font-mono">.accdb</code>{t('dashboard.promo.testimonials.adv3_d_3')}
            </p>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-sky-400 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-sky-950 border border-sky-700 flex items-center justify-center text-[10px] text-sky-300 font-mono">4</span>
              {t('dashboard.promo.testimonials.adv4_t')}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.testimonials.adv4_d')}
            </p>
          </div>
        </div>
      </div>

      {/* 3. Real Status Breakdown: Was ist fertig vs. Was entsteht gerade */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
              <CheckCircle2 size={16} /> {t('dashboard.promo.testimonials.ready_title')}
            </div>
            <span className="text-[10px] font-bold bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800">
              {t('dashboard.promo.testimonials.ready_badge')}
            </span>
          </div>
          <ul className="text-xs text-slate-300 space-y-2">
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>{t('dashboard.promo.testimonials.r1_b')}</strong>{t('dashboard.promo.testimonials.r1_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>{t('dashboard.promo.testimonials.r2_b')}</strong>{t('dashboard.promo.testimonials.r2_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>{t('dashboard.promo.testimonials.r3_b')}</strong>{t('dashboard.promo.testimonials.r3_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>{t('dashboard.promo.testimonials.r4_b')}</strong>{t('dashboard.promo.testimonials.r4_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>{t('dashboard.promo.testimonials.r5_b')}</strong>{t('dashboard.promo.testimonials.r5_d')}</span>
            </li>
          </ul>
        </div>

        <div className="bg-slate-950 border border-indigo-500/40 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-2">
              <GitPullRequest size={16} /> {t('dashboard.promo.testimonials.wip_title')}
            </div>
            <span className="text-[10px] font-bold bg-indigo-950 text-indigo-300 px-2 py-0.5 rounded border border-indigo-800">
              {t('dashboard.promo.testimonials.wip_badge')}
            </span>
          </div>
          <ul className="text-xs text-slate-300 space-y-2">
            <li className="flex items-start gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-indigo-900 border border-indigo-700 flex items-center justify-center text-[9px] text-indigo-300 font-bold shrink-0 mt-0.5">●</span>
              <span><strong>{t('dashboard.promo.testimonials.w1_b')}</strong>{t('dashboard.promo.testimonials.w1_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-indigo-900 border border-indigo-700 flex items-center justify-center text-[9px] text-indigo-300 font-bold shrink-0 mt-0.5">●</span>
              <span><strong>{t('dashboard.promo.testimonials.w2_b')}</strong>{t('dashboard.promo.testimonials.w2_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-indigo-900 border border-indigo-700 flex items-center justify-center text-[9px] text-indigo-300 font-bold shrink-0 mt-0.5">●</span>
              <span><strong>{t('dashboard.promo.testimonials.w3_b')}</strong>{t('dashboard.promo.testimonials.w3_d')}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-indigo-900 border border-indigo-700 flex items-center justify-center text-[9px] text-indigo-300 font-bold shrink-0 mt-0.5">●</span>
              <span><strong>{t('dashboard.promo.testimonials.w4_b')}</strong>{t('dashboard.promo.testimonials.w4_d')}</span>
            </li>
          </ul>
        </div>
      </div>

      {/* 4. Early Adopter Feedback & Pilot Participation Box */}
      <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-4 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <MessageSquarePlus size={20} />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-white">
                {t('dashboard.promo.testimonials.fb_title')}
              </h4>
              <p className="text-xs text-slate-400">
                {t('dashboard.promo.testimonials.fb_subtitle')}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-800/80 px-3 py-1 rounded-full w-fit">
            {t('dashboard.promo.testimonials.fb_badge')}
          </span>
        </div>

        {feedbackSent ? (
          <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 text-center space-y-1.5 animate-in fade-in">
            <div className="text-sm font-bold text-emerald-300 flex items-center justify-center gap-2">
              <CheckCircle2 size={16} /> {t('dashboard.promo.testimonials.fb_thanks_title')}
            </div>
            <p className="text-xs text-slate-300">
              {t('dashboard.promo.testimonials.fb_thanks_desc')}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSendFeedback} className="space-y-3 pt-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFeedbackType('feature')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  feedbackType === 'feature'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {t('dashboard.promo.testimonials.fb_type_feature')}
              </button>
              <button
                type="button"
                onClick={() => setFeedbackType('access')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  feedbackType === 'access'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {t('dashboard.promo.testimonials.fb_type_access')}
              </button>
              <button
                type="button"
                onClick={() => setFeedbackType('bug')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  feedbackType === 'bug'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {t('dashboard.promo.testimonials.fb_type_bug')}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={feedbackText}
                onChange={e => setFeedbackText(e.target.value)}
                placeholder={
                  feedbackType === 'feature'
                    ? t('dashboard.promo.testimonials.fb_ph_feature')
                    : feedbackType === 'access'
                    ? t('dashboard.promo.testimonials.fb_ph_access')
                    : t('dashboard.promo.testimonials.fb_ph_bug')
                }
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!feedbackText.trim()}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm shadow-indigo-600/30"
              >
                {t('dashboard.promo.testimonials.fb_send')} <ArrowRight size={13} />
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 5. Clear Bottom Trust Statement */}
      <div className="text-center pt-2">
        <p className="text-xs text-slate-400 flex items-center justify-center gap-2 max-w-2xl mx-auto">
          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
          <span>
            <strong>{t('dashboard.promo.testimonials.trust_bold')}</strong>{t('dashboard.promo.testimonials.trust_text')}
          </span>
        </p>
      </div>
    </div>
  );
};

