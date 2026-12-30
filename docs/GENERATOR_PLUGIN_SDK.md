# DB Studio Generator Plugin SDK (`GeneratorPluginV1`)

**Schema:** [`docs/schemas/generator-plugin-v1.schema.json`](schemas/generator-plugin-v1.schema.json)

Drittanbieter und Teams können eigene Ziel-Stacks (z. B. Go/Fiber, Spring Boot, Ruby on Rails, SvelteKit) als deterministisches Generator-Plugin anbinden, das nahtlos mit `.dbsp` v2.0, inkrementeller Regenerierung (`Generated/` vs. `Custom/`) und dem 15-Punkte-Quality-Gate zusammenarbeitet.

---

## 1. Plugin-Manifest (`dbstudio-generator.json`)

```json
{
  "apiVersion": "1.0",
  "id": "go-fiber-svelte",
  "name": "Go Fiber + SvelteKit Generator",
  "version": "1.0.0",
  "stackId": "go-svelte",
  "targetLanguage": "go",
  "entryPoint": "./dist/generate.mjs",
  "supportsIncrementalLayers": true,
  "supportsFailClosedAuth": true,
  "supportedDialects": ["postgres", "sqlite"]
}
```

## 2. Vertrag der `generate(project)`-Funktion

Jedes Generator-Plugin nimmt ein validiertes `.dbsp` v2.0 JSON-Objekt entgegen und liefert ein deterministisches Array von Datei-Einträgen zurück:

```ts
export interface GeneratorPluginFile {
  path: string;
  content: string;
  ownership: 'generated' | 'custom_scaffold';
}

export function generate(dbspProject: unknown): GeneratorPluginFile[] {
  // 1. Generierte Modelle/Routen immer mit ownership: 'generated' unter Generated/
  // 2. Erweiterungspunkte immer mit ownership: 'custom_scaffold' unter Custom/
  // 3. Kein hartcodiertes JWT_SECRET; Fail-Closed Auth + .env.example mitliefern
  return [];
}
```

## 3. Qualitätssicherung
- Contract-Parität über `node scripts/run-contract-tests.mjs --parent kunden --child bestellungen --base-url <url>` prüfen.
- Determinismus sicherstellen (keine Zeitstempel oder Zufalls-UUIDs in generierten Quelldateien).
