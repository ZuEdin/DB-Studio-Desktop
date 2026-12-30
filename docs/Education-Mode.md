# DB Studio Pro – Education Mode (Schulen, HTL & Ausbildung)

DB Studio Pro ist kostenlos (Apache 2.0), läuft **100 % offline** ohne Cloud-Konto und eignet sich ideal für den Datenbank- und Softwareentwicklungs-Unterricht.

---

## 1. Education Mode aktivieren
Oben rechts im Ribbon auf **Profil** klicken → **„Education Mode (Schule & Ausbildung)“** wählen.
- Sichtbare Bereiche: **Datei**, **Start**, **Erstellen** (Tabellen, Abfragen, Formulare, Berichte, Beziehungen) und **Externe Daten** (Excel/CSV/SQL-Import).
- Ausgeblendet: Enterprise-Tabs (Docker, FTP/SFTP, Active Directory, GAEB/DATANORM, Multi-Tenancy), damit sich Lernende auf Normalisierung, `1:N`-Beziehungen, SQL und Berichte konzentrieren können.

---

## 2. Silent-MSI-Verteilung für Schulnetzwerke (Windows)

```powershell
# Stille Installation (ohne Benutzerinteraktion)
msiexec /i "DB Studio Pro_2.6.0_x64_de-DE.msi" /qn /norestart

# Stille Deinstallation
msiexec /x "DB Studio Pro_2.6.0_x64_de-DE.msi" /qn /norestart
```

---

## 3. Empfohlene Unterrichts-Übungen (45–90 Min.)
1. **Excel → Relationale Datenbank:** Multi-Sheet-Excel importieren (z. B. `Kundenliste`, `Werkzeugliste`, `Vermietungen`), im Import-Assistenten `1:N`-Fremdschlüssel (`kunde_id`, `werkzeug_id`) statt `1:1` prüfen und Beziehungen anlegen.
2. **SQL & Visuelle Abfragen:** `JOIN`, `WHERE`, `GROUP BY`, `HAVING` und berechnete Felder (`soll_eur - bezahlt_eur`) im QBE-Designer erstellen und das generierte SQL vergleichen.
3. **Formulare, Berichte & Export:** Master-Detail-Formular und Summenbericht erstellen, anschließend als SQLite oder Excel/PDF exportieren.
