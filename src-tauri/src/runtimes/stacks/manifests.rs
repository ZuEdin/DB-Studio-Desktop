use std::fs;
use std::path::Path;

// Use the same install sources and resolved versions as the Studio build.
pub(super) fn studio_packages() -> &'static serde_json::Value {
  static PACKAGES: std::sync::OnceLock<serde_json::Value> = std::sync::OnceLock::new();
  PACKAGES.get_or_init(|| {
    let lock: serde_json::Value = serde_json::from_str(include_str!("../../../../frontend/package-lock.json"))
      .expect("Invalid Studio lockfile");
    let packages = &lock["packages"];
    serde_json::json!({
      "xlsx": packages[""]["dependencies"]["xlsx"],
      "xlsx_version": packages["node_modules/xlsx"]["version"],
      "tailwindcss": packages[""]["devDependencies"]["tailwindcss-v3"].as_str().unwrap()
        .trim_start_matches("npm:tailwindcss@"),
      "tailwind_version": packages["node_modules/tailwindcss-v3"]["version"]
    })
  })
}

pub fn stack_package_json(stack_id: &str) -> Option<String> {
  match stack_id {
    "react-vite" => Some(
      r#"{
  "name": "dbstudio-shared-react-vite",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "@tanstack/react-query": "^5.51.1",
    "lucide-react": "^0.460.0",
    "zustand": "^4.5.0",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.3.0",
    "axios": "^1.7.9",
    "react-router-dom": "^6.28.0",
    "react-joyride": "^2.8.2",
    "react-big-calendar": "^1.13.0",
    "date-fns": "^3.6.0",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.1",
    "react-markdown": "^9.0.1",
    "remark-gfm": "^4.0.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.18",
    "@types/react-dom": "^18.3.1",
    "@types/react-big-calendar": "^1.8.9",
    "@types/node": "^22.14.0",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.38",
    "tailwindcss": null,
    "typescript": "^5.8.2",
    "vite": "^6.2.0"
  }
}
"#,
    ),
    "angular-app" => Some(
      r#"{
  "name": "dbstudio-shared-angular-app",
  "private": true,
  "version": "1.0.0",
  "dependencies": {
    "@angular/animations": "^19.0.0",
    "@angular/common": "^19.0.0",
    "@angular/compiler": "^19.0.0",
    "@angular/core": "^19.0.0",
    "@angular/forms": "^19.0.0",
    "@angular/platform-browser": "^19.0.0",
    "@angular/platform-browser-dynamic": "^19.0.0",
    "@angular/router": "^19.0.0",
    "rxjs": "~7.8.1",
    "tslib": "^2.6.3",
    "zone.js": "~0.15.0",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.2",
    "lucide-angular": "0.487.0"
  },
  "devDependencies": {
    "@angular-devkit/build-angular": "^19.0.0",
    "@angular/cli": "^19.0.0",
    "@angular/compiler-cli": "^19.0.0",
    "typescript": "~5.6.2",
    "tailwindcss": null,
    "postcss": "^8.4.49",
    "autoprefixer": "^10.4.20"
  }
}
"#,
    ),
    "vue-vite" => Some(r#"{
  "name": "shared-vue-vite-runtime",
  "private": true,
  "version": "1.0.0",
  "dependencies": {
    "vue": "^3.4.21",
    "vue-router": "^4.3.0",
    "pinia": "^2.1.7",
    "lucide-vue-next": "^0.363.0",
    "axios": "^1.6.8",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.2"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.4",
    "vue-tsc": "^2.0.11",
    "vite": "^5.2.8",
    "tailwindcss": null,
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.38",
    "typescript": "^5.4.5"
  }
}"#),
    "node-express" => Some(
      r#"{
  "name": "dbstudio-shared-node-express",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "dependencies": {
    "express": "^5.2.1",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "sql.js": "^1.10.2"
  },
  "devDependencies": {
    "@types/express": "^5.0.6",
    "@types/cors": "^2.8.17",
    "@types/node": "^22.14.0",
    "tsx": "^4.23.0",
    "typescript": "^5.8.2"
  }
}
"#,
    ),
    "tauri-desktop" => Some(
      r#"{
  "name": "dbstudio-shared-tauri-desktop",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "dependencies": {
    "@tauri-apps/api": "^2.5.0",
    "xlsx": null
  },
  "devDependencies": {
    "@tauri-apps/cli": "^2.5.0"
  }
}
"#,
    ),
    _ => None,
  }
  .map(|template| {
    let mut manifest: serde_json::Value = serde_json::from_str(template).expect("Invalid runtime template");
    if manifest["dependencies"].get("xlsx").is_some() {
      manifest["dependencies"]["xlsx"] = studio_packages()["xlsx"].clone();
    }
    if manifest["devDependencies"].get("tailwindcss").is_some() {
      manifest["devDependencies"]["tailwindcss"] = studio_packages()["tailwindcss"].clone();
    }
    serde_json::to_string_pretty(&manifest).unwrap()
  })
}

// A pre-upgrade pool can already contain xlsx, so presence alone is insufficient.
pub fn frontend_packages_ready(stack_dir: &Path, stack: &str) -> bool {
  if !matches!(stack, "react-vite" | "angular-app" | "vue-vite" | "tauri-desktop") {
    return true;
  }
  let installed = |name: &str, version: &str| {
    fs::read_to_string(stack_dir.join("node_modules").join(name).join("package.json"))
      .ok()
      .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
      .is_some_and(|pkg| pkg["name"] == name && pkg["version"] == studio_packages()[version])
  };
  installed("xlsx", "xlsx_version") && (stack == "tauri-desktop" || installed("tailwindcss", "tailwind_version"))
}
