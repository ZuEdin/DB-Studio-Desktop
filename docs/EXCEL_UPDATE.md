# Excel-Update für bestehende Projekte

DB Studio und die Vorlagen für React, Vue, Angular und Angular Modern verwenden SheetJS CE 0.20.3 aus der [offiziellen Paketquelle](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/). Die alte npm-Version 0.18.5 ist von [CVE-2023-30533](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) und [CVE-2024-22363](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9) betroffen. Bis zur Aktualisierung keine fremden Dateien in alten Builds öffnen.

## Eigenständig exportierte Anwendung aktualisieren

1. Im Frontend-Ordner mit der eigenen `package.json` arbeiten. Eigene Änderungen sichern. Bei einem verknüpften `node_modules` zuerst den Abschnitt zu gemeinsamen Laufzeiten beachten.
2. Bei Angular **19** mit `lucide-angular@^0.460.0` den Eintrag in derselben `package.json` auf `"lucide-angular": "0.487.0"` setzen. Die alte Version unterstützt Angular bis 18.
3. Im Frontend-Ordner ausführen.

   ```powershell
   npm install --save-exact https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
   npm ls xlsx --all
   npm run build
   ```

4. Im Paketbaum alle Vorkommen prüfen. Erwartet wird `xlsx@0.20.3`. Bei weiteren alten Kopien den jeweiligen übergeordneten Paketpfad mit `npm explain xlsx` ermitteln und aktualisieren. Die neue `package.json` und `package-lock.json` gemeinsam versionieren. Die Erstinstallation braucht Zugriff auf `cdn.sheetjs.com` oder einen entsprechend vorbereiteten Paketcache.
5. Vor der Auslieferung eine Tabelle mit Datum, Leerzelle, Umlaut und Betrag exportieren und die Werte kontrollieren. Bei vorhandenem Import dasselbe Blatt erneut laden. Eine beschädigte Datei muss abgelehnt werden. Erst danach den neuen Build verteilen und alte Builds ersetzen.

## Gemeinsame Laufzeiten in DB Studio

Laufende Vorschauen schließen. In der aktualisierten Desktop-App die verwendeten Laufzeiten für React, Vue, Angular oder Tauri aktualisieren und die Vorschau neu starten. Der Runner prüft beim Verknüpfen die installierte SheetJS-Version. Ein lokaler Laufzeitwechsel ändert weder alte Projektmanifeste noch ausgelieferte Bundles. Für einen unabhängigen Build eine Projektkopie ohne die Verknüpfung verwenden und die Schritte oben durchführen.

## Prüfung im Studio-Repository wiederholen

Die folgenden PowerShell-Befehle erzeugen nur die vier Paketmanifeste im ausgewählten Testordner und installieren deren Abhängigkeiten ohne Installationsskripte. Das Prüfskript vergleicht Version und Paketintegrität mit der Studio-Lockdatei und prüft das Lesen und Schreiben von XLS und XLSX. Die generierten Benutzeroberflächen werden dabei nicht gestartet.

```powershell
$env:EXCEL_EXPORT = Join-Path (Get-Location) 'excel-deps.local'
npm --prefix frontend run test -- tests/excelDependencies.test.ts
if ($LASTEXITCODE) { throw 'Generatorprüfung fehlgeschlagen' }
foreach ($app in 'react','vue','angular','angular-modern') {
  npm --prefix (Join-Path $env:EXCEL_EXPORT $app) install --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE) { throw "Installation fehlgeschlagen für $app" }
}
node scripts/verify-excel-exports.mjs $env:EXCEL_EXPORT
Remove-Item Env:EXCEL_EXPORT
```
