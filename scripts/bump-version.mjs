import fs from "node:fs";
import path from "node:path";

const nextVersion = process.argv[2];
if (!nextVersion || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(nextVersion)) {
  console.error("Usage: npm run version:bump <semver> (e.g. 1.0.1)");
  process.exit(1);
}

const root = process.cwd();

// 1. package.json
const pkgPath = path.join(root, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

// 2. src-tauri/tauri.conf.json
const tauriConfPath = path.join(root, "src-tauri", "tauri.conf.json");
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
tauriConf.version = nextVersion;
fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + "\n");

// 3. src-tauri/Cargo.toml
const cargoPath = path.join(root, "src-tauri", "Cargo.toml");
const cargoText = fs.readFileSync(cargoPath, "utf8");
const updatedCargo = cargoText.replace(
  /^version\s*=\s*"[^"]+"/m,
  `version = "${nextVersion}"`
);
fs.writeFileSync(cargoPath, updatedCargo);

console.log(`Updated version to ${nextVersion} across package.json, tauri.conf.json, and Cargo.toml`);
