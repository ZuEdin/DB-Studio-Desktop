import React from 'react';
import { useTranslation } from 'react-i18next';
import { Database, FileInput, FileOutput, Server, CheckCircle2 } from 'lucide-react';

export const DatabasesAndDriversSection: React.FC = () => {
  const { t } = useTranslation();

  const drivers = [
    {
      name: 'SQLite / .dbsp',
      engine: 'rusqlite + sql.js',
      desc: t('about_sections.databases.drv_sqlite_desc'),
      badge: t('about_sections.databases.badge_local'),
    },
    {
      name: 'MySQL / MariaDB',
      engine: 'sqlx-mysql (Rust)',
      desc: t('about_sections.databases.drv_mysql_desc'),
      badge: t('about_sections.databases.badge_live'),
    },
    {
      name: 'PostgreSQL',
      engine: 'sqlx-postgres (Rust)',
      desc: t('about_sections.databases.drv_pg_desc'),
      badge: t('about_sections.databases.badge_live'),
    },
    {
      name: 'Microsoft SQL Server',
      engine: 'tiberius (Rust)',
      desc: t('about_sections.databases.drv_mssql_desc'),
      badge: t('about_sections.databases.badge_live'),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Server size={20} className="text-emerald-400" />
          <h2 className="text-lg font-bold text-white">{t('about_sections.databases.drivers_title')}</h2>
        </div>
        <p className="text-xs text-neutral-300 leading-relaxed">
          {t('about_sections.databases.drivers_desc')}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {drivers.map((drv) => (
            <div
              key={drv.name}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-white flex items-center gap-2">
                  <Database size={15} className="text-emerald-400" />
                  {drv.name}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {drv.badge}
                </span>
              </div>
              <div className="text-[11px] font-mono text-indigo-300">{drv.engine}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{drv.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileInput size={16} className="text-amber-400" /> {t('about_sections.databases.import_title')}
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.import_access')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.import_sqlite')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.import_csv')}</span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileOutput size={16} className="text-sky-400" /> {t('about_sections.databases.export_title')}
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.export_dbsp')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.export_access')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-sky-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.databases.export_sql')}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
