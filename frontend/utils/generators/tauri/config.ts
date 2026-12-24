import { BackendConfig, VirtualFile } from '../../../types/index';

export const generateTauriConfigs = (
  config: BackendConfig,
  root: string
): VirtualFile[] => {
  const files: VirtualFile[] = [];

  // package.json
  const packageJson = {
    name: `${config.projectName.toLowerCase()}-tauri`,
    version: "1.0.0",
    description: "Generated Tauri Desktop App with Native SQLite and Remote SQL Connectors",
    scripts: {
      "tauri": "tauri",
      "dev": "tauri dev",
      "build": "tauri build",
      "frontend:install": "cd Frontend && npm install",
      "frontend:build": "cd Frontend && npm run build",
      "install-all": "npm install && cd Frontend && npm install"
    },
    devDependencies: {
      "@tauri-apps/cli": "^2.5.0"
    }
  };

  files.push({
    name: 'package.json',
    path: `${root}/package.json`,
    content: JSON.stringify(packageJson, null, 2),
    language: 'json'
  });

  const safePkgName = config.projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^[-_]+|[-_]+$/g, '') || 'myproject';
  const safeBundleId = config.projectName.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'app';

  // Cargo.toml
  const cargoToml = `[package]
name = "${safePkgName}-app"
version = "0.1.0"
description = "Native Tauri Desktop Client for ${config.projectName}"
authors = ["DB Studio Pro Generator"]
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
rusqlite = { version = "0.31", features = ["bundled"] }
`;

  files.push({
    name: 'Cargo.toml',
    path: `${root}/src-tauri/Cargo.toml`,
    content: cargoToml,
    language: 'toml'
  });

  // tauri.conf.json
  const tauriConf = {
    productName: config.projectName,
    version: "1.0.0",
    identifier: `com.${safeBundleId}.desktop`,
    build: {
      beforeDevCommand: "npm run dev --prefix Frontend",
      beforeBuildCommand: "npm run build --prefix Frontend",
      frontendDist: "../dist"
    },
    app: {
      withGlobalTauri: true,
      windows: [
        {
          title: `${config.projectName} Desktop Studio`,
          width: 1280,
          height: 900,
          resizable: true,
          fullscreen: false
        }
      ],
      security: {
        csp: null
      }
    },
    bundle: {
      active: true,
      targets: "all",
      icon: [
        "icons/32x32.png",
        "icons/128x128.png",
        "icons/128x128@2x.png",
        "icons/icon.icns",
        "icons/icon.ico"
      ]
    }
  };

  files.push({
    name: 'tauri.conf.json',
    path: `${root}/src-tauri/tauri.conf.json`,
    content: JSON.stringify(tauriConf, null, 2),
    language: 'json'
  });

  return files;
};
