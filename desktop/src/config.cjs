// Desktop settings, kept in config.json in the app's data folder.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const DEFAULTS = { hostOnNetwork: false, port: 3000 };

function file(dataDir) {
  return path.join(dataDir, "config.json");
}

function loadConfig(dataDir) {
  let stored = {};
  try {
    stored = JSON.parse(fs.readFileSync(file(dataDir), "utf8"));
  } catch {
    /* first run */
  }
  const config = {
    ...DEFAULTS,
    ...stored,
    // Generated once so logins survive restarts and updates.
    sessionSecret: stored.sessionSecret || randomBytes(32).toString("hex"),
    // Until the host picks one, nobody else can guess it.
    partyPassword: stored.partyPassword || randomBytes(6).toString("base64url"),
  };
  return saveConfig(dataDir, config);
}

function saveConfig(dataDir, config) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file(dataDir), JSON.stringify(config, null, 2), { mode: 0o600 });
  return config;
}

module.exports = { loadConfig, saveConfig };
