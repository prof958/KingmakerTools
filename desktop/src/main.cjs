// KingmakerTools desktop app: runs the regular Next.js server (with an
// embedded PGlite database) in an Electron utility process and shows it in a
// window. Party members can still join from their browsers when "Host for
// party" is turned on.

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  session,
  shell,
  utilityProcess,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const { createSessionToken, SESSION_COOKIE, SESSION_DURATION } = require("./session.cjs");
const { loadConfig, saveConfig } = require("./config.cjs");
const { lanAddresses, findPort, portIsFree } = require("./net.cjs");

const isDev = !app.isPackaged;

if (!app.requestSingleInstanceLock()) {
  // The embedded database can only be opened by one copy of the app.
  app.quit();
  process.exit(0);
}

const paths = {
  server: isDev
    ? path.join(__dirname, "..", "..", ".desktop-build", "server")
    : path.join(process.resourcesPath, "server"),
  data: app.getPath("userData"),
  get database() {
    return path.join(this.data, "database");
  },
  get logs() {
    return path.join(this.data, "logs");
  },
};

let config;
let server = null; // { child, port, host }
let mainWindow = null;
let settingsWindow = null;
let quitting = false;

// ── Server ────────────────────────────────────────────────────────────

function serverLog() {
  fs.mkdirSync(paths.logs, { recursive: true });
  return fs.createWriteStream(path.join(paths.logs, "server.log"), { flags: "w" });
}

async function startServer() {
  const host = config.hostOnNetwork ? "0.0.0.0" : "127.0.0.1";
  let port;
  if (config.hostOnNetwork) {
    // Party members bookmark this address, so it must not move.
    if (!(await portIsFree(config.port, host))) {
      throw new Error(
        `Port ${config.port} is already in use, so the party server can't start. ` +
          `Close the other program using it (for example a Docker copy of KingmakerTools) ` +
          `or pick another port in Host for party.`
      );
    }
    port = config.port;
  } else {
    port = await findPort(config.port, host);
  }

  const log = serverLog();
  const tail = [];
  const child = utilityProcess.fork(path.join(paths.server, "server.js"), [], {
    cwd: paths.server,
    stdio: "pipe",
    serviceName: "KingmakerTools server",
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
      HOSTNAME: host,
      KT_PGLITE_DIR: paths.database,
      KT_MIGRATIONS_DIR: path.join(paths.server, "prisma", "migrations"),
      SESSION_SECRET: config.sessionSecret,
      APP_PASSWORD: config.partyPassword,
      APP_PASSWORD_HASH: "",
      SECURE_COOKIES: "false",
    },
  });
  const capture = (chunk) => {
    log.write(chunk);
    tail.push(chunk.toString());
    if (tail.length > 40) tail.shift();
  };
  child.stdout.on("data", capture);
  child.stderr.on("data", capture);

  const exited = new Promise((resolve) => child.once("exit", resolve));
  server = { child, port, host, exited };

  exited.then((code) => {
    log.end();
    if (server && server.child === child) server = null;
    if (!quitting && !child.expectedExit) {
      dialog.showErrorBox(
        "KingmakerTools stopped",
        `The app's server exited unexpectedly (code ${code}).\n\n${tail.join("").slice(-1500)}`
      );
      app.quit();
    }
  });

  await Promise.race([
    waitForHttp(port),
    exited.then(() => {
      throw new Error(`The server failed to start.\n\n${tail.join("").slice(-1500)}`);
    }),
  ]);
}

function waitForHttp(port, timeoutMs = 120_000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: "127.0.0.1", port, path: "/login", timeout: 2000 }, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", retry);
      req.on("timeout", () => req.destroy());
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) reject(new Error("The server took too long to start."));
      else setTimeout(attempt, 300);
    };
    attempt();
  });
}

/** Ask the server to close the database cleanly, then make sure it is gone. */
async function stopServer() {
  if (!server) return;
  const { child, exited } = server;
  child.expectedExit = true;
  server = null;
  try {
    child.postMessage({ type: "shutdown" });
  } catch {
    /* already gone */
  }
  const timedOut = await Promise.race([
    exited.then(() => false),
    new Promise((r) => setTimeout(() => r(true), 10_000)),
  ]);
  if (timedOut) child.kill();
}

// ── Windows ───────────────────────────────────────────────────────────

function appUrl(pathname = "/dashboard") {
  return `http://127.0.0.1:${server.port}${pathname}`;
}

/** Sign the desktop user in, so only party members need the password. */
async function signInLocalUser() {
  await session.defaultSession.cookies.set({
    url: appUrl("/"),
    name: SESSION_COOKIE,
    value: createSessionToken(config.sessionSecret),
    httpOnly: true,
    sameSite: "lax",
    expirationDate: Math.floor(Date.now() / 1000) + SESSION_DURATION,
  });
}

function isAppUrl(url) {
  try {
    const u = new URL(url);
    return (u.hostname === "127.0.0.1" || u.hostname === "localhost") && server && u.port === String(server.port);
  } catch {
    return false;
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: "KingmakerTools",
    backgroundColor: "#0a0a0a",
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, "loading.html"));

  // Links to other sites (Archives of Nethys, quick links...) open in the browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url) && !url.startsWith("file:")) {
      event.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

async function loadApp() {
  await signInLocalUser();
  if (mainWindow) await mainWindow.loadURL(appUrl());
}

function openSettings() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 520,
    height: 620,
    resizable: false,
    minimizable: false,
    title: "Host for party",
    parent: mainWindow ?? undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "settings-preload.cjs"),
      contextIsolation: true,
      sandbox: true,
    },
  });
  settingsWindow.loadFile(path.join(__dirname, "settings.html"));
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

function hostingInfo() {
  return {
    hostOnNetwork: config.hostOnNetwork,
    partyPassword: config.partyPassword,
    port: config.port,
    running: server ? { port: server.port, host: server.host } : null,
    addresses: config.hostOnNetwork && server
      ? lanAddresses().map((ip) => `http://${ip}:${server.port}`)
      : [],
  };
}

ipcMain.handle("settings:get", () => hostingInfo());
ipcMain.handle("settings:save", async (_event, input) => {
  const password = String(input.partyPassword ?? "").trim();
  const port = Number(input.port);
  if (input.hostOnNetwork && password.length < 4) {
    return { error: "Pick a party password of at least 4 characters." };
  }
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return { error: "The port must be a number between 1024 and 65535." };
  }
  const previous = { ...config };
  config = saveConfig(paths.data, {
    ...config,
    hostOnNetwork: Boolean(input.hostOnNetwork),
    partyPassword: password || config.partyPassword,
    port,
  });
  try {
    await restartServer();
  } catch (err) {
    config = saveConfig(paths.data, previous);
    await restartServer().catch(() => {});
    return { error: err.message };
  }
  return { ok: true, info: hostingInfo() };
});

async function restartServer() {
  if (mainWindow) await mainWindow.loadFile(path.join(__dirname, "loading.html"));
  await stopServer();
  await startServer();
  await loadApp();
}

// ── Menu ──────────────────────────────────────────────────────────────

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    {
      label: "File",
      submenu: [
        { label: "Host for party…", click: openSettings },
        { type: "separator" },
        { label: "Open data folder", click: () => shell.openPath(paths.data) },
        { label: "Show server log", click: () => shell.openPath(path.join(paths.logs, "server.log")) },
        { label: "Check for updates", click: () => checkForUpdates(true) },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        {
          label: "Dashboard",
          accelerator: "CmdOrCtrl+Shift+H",
          click: () => server && mainWindow?.loadURL(appUrl()),
        },
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ── Updates ───────────────────────────────────────────────────────────

function checkForUpdates(manual = false) {
  if (isDev) {
    if (manual) dialog.showMessageBox({ message: "Updates are only checked in installed builds." });
    return;
  }
  const { autoUpdater } = require("electron-updater");
  autoUpdater.logger = null;
  const check = manual ? autoUpdater.checkForUpdates() : autoUpdater.checkForUpdatesAndNotify();
  Promise.resolve(check)
    .then((result) => {
      if (manual && !result?.isUpdateAvailable) {
        dialog.showMessageBox({ message: "KingmakerTools is up to date." });
      } else if (manual) {
        dialog.showMessageBox({
          message: `Version ${result.updateInfo.version} is downloading. It installs when you quit the app.`,
        });
      }
    })
    .catch((err) => {
      if (manual) dialog.showErrorBox("Update check failed", String(err?.message ?? err));
    });
}

// ── App lifecycle ─────────────────────────────────────────────────────

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  config = loadConfig(paths.data);
  buildMenu();
  createMainWindow();
  try {
    await startServer();
    await loadApp();
  } catch (err) {
    dialog.showErrorBox("KingmakerTools could not start", String(err?.message ?? err));
    quitting = true;
    await stopServer();
    app.exit(1);
    return;
  }
  checkForUpdates(false);
});

app.on("activate", async () => {
  if (!mainWindow && server) {
    createMainWindow();
    await loadApp();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (event) => {
  if (quitting) return;
  quitting = true;
  if (!server) return;
  event.preventDefault();
  stopServer().finally(() => app.quit());
});
