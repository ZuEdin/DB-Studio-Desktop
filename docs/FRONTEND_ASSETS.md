# Frontend-Farben und Offline-Dateien

**Deutsch** · [English](FRONTEND_ASSETS.en.md)

## Farben festlegen

Beim Anlegen der Datenbank oder unter **Deployment → Frontend** eine der vier Paletten anklicken. Die beiden Farbfelder ändern Primärfarbe und Akzent einzeln. Das Beispiel zeigt die automatisch gewählte Schriftfarbe und den Fokusrahmen. **Zurücksetzen** entfernt die projektspezifische Auswahl. Dann gelten wieder die Branding-Farben oder die Standardpalette. Im separaten Full-Stack-Dialog gilt die Auswahl für die aktuelle Vorschau und den Export.

Im erzeugten Projekt stehen die Variablen im Abschnitt `:root` der Hauptdatei.

| Ziel | Datei |
| --- | --- |
| React | `src/index.css` |
| Vue | `src/style.css` |
| Angular und Angular Modern | `src/styles.css` |
| Blazor, MudBlazor, MAUI Hybrid | `wwwroot/css/app.css` |
| MAUI Native | Farbressourcen in `App.xaml` |
| Full-Stack-Dialog | `src/index.css` |

Electron und Tauri enthalten die Dateien in ihren jeweiligen Frontend-Ordnern. Für eigene Schaltflächen lassen sich die Variablen direkt verwenden.

```css
.action {
  background: var(--app-primary);
  color: var(--app-on-primary);
}
.action:focus-visible {
  outline: 2px solid var(--app-accent);
}
```

Nach einer manuellen Änderung den Kontrast der Vordergrundfarben `--app-on-primary` und `--app-on-accent` prüfen. Eigene Widget- und Statusfarben bleiben unabhängig.

## Was liegt offline vor?

Studio enthält Inter, Roboto, Open Sans, Merriweather, JetBrains Mono und Plus Jakarta Sans. Der Webexport enthält nur die gewählte Schriftfamilie mit eingebetteten WOFF2-Dateien in `fonts.css`. Native MAUI-Ansichten verwenden die Systemschrift. Bei Bootstrap sind das Stylesheet samt Icons und das JavaScript-Bundle lokal. MudBlazor verwendet seine NuGet-Ressourcen.

`src/tailwind.css` enthält die beim Studio-Build aus den Vorlagen ermittelten Klassen. Für eigene oder dynamisch erzeugte Klassen in einem exportierten npm-Projekt nach Installation der Entwicklungswerkzeuge `npm run styles:build` ausführen. Dynamisch zusammengesetzte Klassennamen gegebenenfalls in die Tailwind-`safelist` aufnehmen. Eigene Farben in der Hauptdatei bleiben beim Neuaufbau erhalten.

Diese Dateien brauchen beim Start keinen CDN-Zugriff. Zum erstmaligen Kompilieren einer App werden zusätzlich die jeweiligen SDKs und Paketabhängigkeiten benötigt. Selbst eingefügte externe URLs in eigenem CSS, Logos und Komponenten können weiterhin Netzwerkzugriffe auslösen.

## Paketquellen und Cache aktualisieren

1. In `frontend/package.json` die gewünschte Version oder eine geprüfte HTTPS-Adresse zum Paketarchiv eintragen. Unter `devDependencies` stehen `bootstrap`, `bootstrap-icons`, die Pakete unter `@fontsource-variable/` sowie `tailwindcss-v3` für die Exporte. Das Studio selbst verwendet Tailwind 4. Für SheetJS ist der Eintrag `dependencies.xlsx` maßgeblich. Bei einem reinen Linkwechsel die Integrität des Pakets mit der bisherigen Lockdatei vergleichen.
2. Im Projektstamm ausführen.

   ```powershell
   npm --prefix frontend run assets:refresh
   npm run licenses
   ```

   Der erste Befehl bevorzugt den npm-Cache, aktualisiert die Lockdatei, prüft die Exporte und baut die Studio-Weboberfläche neu. Für neue Pakete ist einmalig Zugriff auf die Quelle nötig. Die Paketdatei und die Lockdatei gemeinsam übernehmen.
3. Für die installierte Desktop-App das [Desktop-Paket neu bauen](INSTALLATION.md#4-desktop-app-starten-oder-bauen) und aktualisieren. Die Rust-Laufzeiten lesen beim Kompilieren Quelle und Version von SheetJS und Tailwind aus der Lockdatei. Vorschauen schließen und betroffene gemeinsame Laufzeiten über **Aktualisieren** erneuern.
4. Bestehende Exporte separat aktualisieren. Bei eigenen Änderungen die neuen Dateien zuerst vergleichen. Für Excel siehe [bestehende Exporte aktualisieren](EXCEL_UPDATE.md).
