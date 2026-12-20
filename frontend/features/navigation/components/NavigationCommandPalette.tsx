import React from 'react';
import { useTranslation } from 'react-i18next';
import { Command } from 'lucide-react';
import { NavigationItem } from '../../../types/index';
import { renderNavIconComponent } from '../utils/navigationIcons';

interface NavigationCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commandSearch: string;
  setCommandSearch: (val: string) => void;
  filteredSearchList: NavigationItem[];
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export const NavigationCommandPalette: React.FC<NavigationCommandPaletteProps> = ({
  isOpen,
  onClose,
  commandSearch,
  setCommandSearch,
  filteredSearchList,
  showMessage
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-white rounded-2xl border border-slate-300 w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[460px] animate-scale-up">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3 bg-slate-50 sticky top-0">
          <Command size={18} className="text-slate-500 animate-spin" />
          <input
            type="text"
            placeholder={t('navigation.palette.placeholder')}
            value={commandSearch}
            onChange={e => setCommandSearch(e.target.value)}
            className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none font-medium"
            autoFocus
          />
          <button
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-slate-600 bg-slate-200 border border-slate-300 rounded-lg px-2 py-1 font-mono cursor-pointer"
          >
            {t('navigation.palette.esc')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 px-3 py-1.5 block">
            {t('navigation.palette.index_header', { count: filteredSearchList.length })}
          </span>

          {filteredSearchList.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              {t('navigation.palette.no_results', { query: commandSearch })}
            </div>
          ) : (
            filteredSearchList.map(it => (
              <button
                key={it.id}
                onClick={() => {
                  onClose();
                  showMessage(
                    t('navigation.palette.nav_trigger'),
                    t('navigation.palette.nav_redirect', { route: it.route, roles: it.requiredRoles.join(', ') }),
                    'success'
                  );
                }}
                className="w-full text-left p-2.5 rounded-xl hover:bg-sky-50 flex items-center justify-between border border-transparent hover:border-sky-200 group transition-all duration-150 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderNavIconComponent(it.icon, 16, 'text-slate-400 group-hover:text-sky-600')}
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-slate-800 group-hover:text-sky-950 truncate">{it.title}</span>
                    <span className="text-[10px] text-slate-400 font-mono italic truncate">{it.route}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {it.requiredRoles.map(role => (
                    <span key={role} className="text-[8px] bg-slate-100 border border-slate-200 px-1 py-0.5 rounded font-mono font-bold text-slate-600">
                      {role}
                    </span>
                  ))}
                  <span className="text-[11px] font-bold text-sky-600 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                    {t('navigation.palette.open_enter')}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="bg-slate-50 border-t border-slate-100 p-2 text-center text-[10px] text-slate-400 font-medium">
          {t('navigation.palette.footer_tip')}
        </div>
      </div>
    </div>
  );
};
