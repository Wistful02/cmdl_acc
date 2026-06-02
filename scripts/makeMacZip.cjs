const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const packageJson = require(path.join(root, "package.json"));
const appPath = path.join(root, "release", "mac-arm64", "CMDL Accounting.app");
const zipPath = path.join(root, "release", `CMDL Accounting-${packageJson.version}-mac-arm64.zip`);

if (!fs.existsSync(appPath)) {
  console.error(`Missing app bundle: ${appPath}`);
  console.error("Run npm run package:mac first.");
  process.exit(1);
}

fs.mkdirSync(path.dirname(zipPath), { recursive: true });
if (fs.existsSync(zipPath)) fs.rmSync(zipPath);

const result = spawnSync(
  "ditto",
  ["-c", "-k", "--sequesterRsrc", "--keepParent", appPath, zipPath],
  { stdio: "inherit" }
);

if (result.status !== 0) process.exit(result.status ?? 1);

console.log(`Created ${zipPath}`);
