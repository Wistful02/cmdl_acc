const { spawnSync } = require("node:child_process");

exports.default = async function afterPack(context) {
  if (process.platform !== "darwin") return;

  const result = spawnSync("find", [context.appOutDir, "-exec", "xattr", "-c", "{}", "+"], {
    encoding: "utf8"
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "Failed to clear macOS extended attributes");
  }
};
