import React from 'react';
import { ShieldCheck, FileCheck2, Lock, CheckCircle2 } from 'lucide-react';

export const DachAndSecuritySection: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 size={20} className="text-amber-400" />
            <h2 className="text-base font-bold text-white">DACH-Branchen &amp; E-Rechnung</h2>
          </div>
          <ul className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>ZUGFeRD / XRechnung &amp; Swiss QR:</strong> Vorlagen, Berichtsstrukturen und
                Validierungshilfen für elektronische Rechnungen in Deutschland, Österreich und der Schweiz.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Kalkulation &amp; Handwerk / LV:</strong> Branchenvorlagen für Leistungsverzeichnisse,
                Aufmaß, Angebote, Rechnungen und Nachkalkulation.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>GoBD &amp; DSGVO-Unterstützung:</strong> Audit-Protokollierung, Revisionsfelder und
                lokale Datenhaltung ohne Cloud-Zwang.
              </span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-rose-400" />
            <h2 className="text-base font-bold text-white">Sicherheit &amp; Zugriffssteuerung</h2>
          </div>
          <ul className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>
                <strong>Windows-Benutzer &amp; Active Directory:</strong> Automatische Erkennung des
                angemeldeten Windows-Benutzers und der Domäne über das Rust-Backend.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>
                <strong>RBAC &amp; Row-Level Security (RLS):</strong> Rollen-, Berechtigungs- und
                Tabellenregeln direkt im Projekt konfigurierbar und für Ziel-Backends exportierbar.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>
                <strong>Lokale Ausführung:</strong> Alle Projektdaten bleiben standardmäßig lokal auf
                deinem Rechner in der <code className="text-rose-300">.dbsp</code>-Datei.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
