# Frontend colors and offline assets

[Deutsch](FRONTEND_ASSETS.md) · **English**

## Choose colors

When creating a database or under **Deployment → Frontend**, choose one of four palettes. Adjust the primary and accent colors independently. The preview shows the foreground color and focus outline. **Reset** clears project overrides and restores the branding colors or defaults. The separate full-stack dialog applies the selection to its current preview and export.

Find the `:root` variables in the generated project’s main stylesheet.

| Target | File |
| --- | --- |
| React | `src/index.css` |
| Vue | `src/style.css` |
| Angular and Angular Modern | `src/styles.css` |
| Blazor, MudBlazor, MAUI Hybrid | `wwwroot/css/app.css` |
| MAUI Native | Color resources in `App.xaml` |
| Full-stack dialog | `src/index.css` |

For Electron and Tauri, look inside the corresponding frontend folder. Use the variables in your own styles.

```css
.action {
  background: var(--app-primary);
  color: var(--app-on-primary);
}
.action:focus-visible {
  outline: 2px solid var(--app-accent);
}
```

After a manual change, check the contrast of `--app-on-primary` and `--app-on-accent`. Widget-specific colors and status colors remain independent.

## What is available offline?

Studio includes Inter, Roboto, Open Sans, Merriweather, JetBrains Mono and Plus Jakarta Sans. Each web export includes the chosen family as embedded WOFF2 data in `fonts.css`. Native MAUI views use the system font. Bootstrap exports include the CSS, icons and JavaScript bundle locally. MudBlazor uses its NuGet assets.

The Studio build scans the templates to generate `src/tailwind.css`. For new classes, install the exported npm project’s development tools and run `npm run styles:build`. You may need to add dynamically constructed class names to the Tailwind `safelist`. Rebuilding preserves palette edits in the main stylesheet.

These assets need no CDN requests at runtime. Building from scratch still requires the target SDKs and dependencies. External URLs added to custom CSS, logos or components may trigger network requests.

## Refresh package sources and cached files

1. Set the desired version or verified HTTPS archive URL in `frontend/package.json`. Look under `devDependencies` for `bootstrap`, `bootstrap-icons`, `@fontsource-variable/` packages and `tailwindcss-v3` for exports. Studio itself uses Tailwind 4. For SheetJS, update `dependencies.xlsx`. If only the URL changes, compare package integrity with the previous lockfile.
2. Run these commands from the repository root.

   ```powershell
   npm --prefix frontend run assets:refresh
   npm run licenses
   ```

   The first command prefers the local npm cache, updates the lockfile, tests exports and rebuilds the Studio frontend. New packages need access to the source once. Keep the manifest and lockfile together.
3. [Rebuild the desktop package](INSTALLATION.en.md#4-run-or-build-the-desktop-app) and update the installation. At compile time, Rust reads the SheetJS and Tailwind sources and versions from the lockfile. Stop previews and use **Update** for affected shared runtimes.
4. Update existing exports separately. Compare the generated files with local edits first. For Excel exports, check `npm ls xlsx --all` in the exported frontend and verify workbook import and export after rebuilding.
