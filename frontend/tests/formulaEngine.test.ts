import { describe, expect, it } from 'vitest';
import { evaluateCanonicalFormula, toCanonicalFormula, toLocalizedFormula } from '../utils/formulaEngine';
import { ReportExpressionEngine } from '../features/reports/utils/reportExpressionEngine';
import { evaluateFormFormula } from '../features/forms/utils/formCalculationEngine';

describe('Phase B1 – Zentrale kanonisch-englische Formel-Engine', () => {
  const fixedDate = new Date(2026, 11, 29, 17, 5, 9);

  it('kanonisiert lokalisierte Formeln (DE/FR) ins Englische und respektiert Strings', () => {
    expect(toCanonicalFormula('=Format(Jetzt(); "TT.MM.JJJJ")')).toBe('=FORMAT(NOW(), "TT.MM.JJJJ")');
    expect(toCanonicalFormula('=Mittelwert([Betrag])')).toBe('=AVG([Betrag])');
    expect(toCanonicalFormula('=Wenn(UND([Betrag] > 100; NICHT([Storno])); "Hoch"; "Normal")')).toBe(
      '=IF(AND([Betrag] > 100, NOT([Storno])), "Hoch", "Normal")'
    );
    expect(toCanonicalFormula('=FALL WENN [Betrag] >= 500 DANN "VIP" SONST "Standard" ENDE')).toBe(
      '=CASE WHEN [Betrag] >= 500 THEN "VIP" ELSE "Standard" END'
    );
    expect(toCanonicalFormula('="Seite " & [Seite] & " von " & [Seiten]')).toBe(
      '="Seite " & [Page] & " von " & [Pages]'
    );
    expect(toCanonicalFormula('=MOYENNE([Montant])')).toBe('=AVG([Montant])');
  });

  it('lokalisiert kanonische Formeln in die UI-Sprache mit automatischem Englisch-Fallback', () => {
    const canon = '=IF([Betrag] > 100, AVG([Betrag]), 0)';
    expect(toLocalizedFormula(canon, 'de-AT')).toBe('=Wenn([Betrag] > 100; Mittelwert([Betrag]); 0)');
    expect(toLocalizedFormula(canon, 'fr-CA')).toBe('=SI([Betrag] > 100; MOYENNE([Betrag]); 0)');
    // Unbekannte / nicht übersetzte Sprache fällt sauber auf Englisch zurück
    expect(toLocalizedFormula(canon, 'ja-JP')).toBe(canon);
    expect(toLocalizedFormula(canon, 'en-US')).toBe(canon);
  });

  it('wertet =Format(Jetzt(); "TT.MM.JJJJ") und =FORMAT(NOW(), ...) im Bericht korrekt aus (kein Rohtext)', () => {
    expect(
      ReportExpressionEngine.evaluate('=Format(Jetzt(); "TT.MM.JJJJ")', { currentDate: fixedDate })
    ).toBe('29.12.2026');
    expect(
      ReportExpressionEngine.evaluate('=FORMAT(NOW(), "YYYY-MM-DD HH:mm:ss")', { currentDate: fixedDate })
    ).toBe('2026-12-29 17:05:09');
    expect(
      ReportExpressionEngine.evaluate('=Datum()', { currentDate: fixedDate })
    ).toBe('29.12.2026');
  });

  it('wertet Wenn/IF, UND/ODER/NICHT, CASE WHEN/DANN/SONST, Runden, Seiten und Aggregate aus', () => {
    const ctx = {
      pageNumber: 2,
      totalPages: 5,
      currentItem: { Betrag: 250, Storno: false, Name: '  Müller  ' },
      allItems: [{ Betrag: 100 }, { Betrag: 200 }, { Betrag: 300 }],
    };

    expect(evaluateCanonicalFormula('=Wenn(UND([Betrag] > 100; NICHT([Storno])); "Hoch"; "Normal")', ctx)).toBe('Hoch');
    expect(evaluateCanonicalFormula('=FALL WENN [Betrag] >= 500 DANN "VIP" SONST "Standard" ENDE', ctx)).toBe('Standard');
    expect(evaluateCanonicalFormula('=Runden([Betrag] * 1.19; 2)', ctx)).toBe(297.5);
    expect(evaluateCanonicalFormula('=TRIM([Name])', ctx)).toBe('Müller');
    expect(evaluateCanonicalFormula('="Seite " & [Seite] & " von " & [Seiten]', ctx)).toBe('Seite 2 von 5');
    expect(evaluateCanonicalFormula('=Mittelwert([Betrag])', ctx)).toBe(200);
    expect(ReportExpressionEngine.evaluate('=Mittelwert([Betrag])', ctx)).toBe('200,00 €');
  });

  it('wertet in Formularen (C1) Format/Datum/Wenn/Sonst sowie Subform-Aggregate gemeinsam aus', () => {
    const rec = { Menge: 4, Preis: 25, Status: 'offen' };
    const subforms = { Positionen: [{ Betrag: 50 }, { Betrag: 75 }] };

    expect(
      evaluateFormFormula('=Format(Jetzt(); "TT.MM.JJJJ")', rec, { currentDate: fixedDate })
    ).toBe('29.12.2026');
    expect(
      evaluateFormFormula('=Wenn(UND([Menge] >= 4; [Status] = "offen"); "Prüfen"; "OK")', rec)
    ).toBe('Prüfen');
    expect(
      evaluateFormFormula('=FALL WENN [Menge] * [Preis] >= 100 DANN "Rabatt" SONST "Regulär" ENDE', rec)
    ).toBe('Rabatt');
    expect(
      evaluateFormFormula('=[Menge] * [Preis] + Summe(Positionen.Betrag)', rec, { subforms })
    ).toBe(225);
  });
});
