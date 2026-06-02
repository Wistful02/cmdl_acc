const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");

const isDev = !app.isPackaged;
let mainWindow;

function dataPath() {
  return path.join(app.getPath("userData"), "accounts.json");
}

async function ensureDataFile() {
  const file = dataPath();
  try {
    await fs.access(file);
  } catch {
    const now = new Date().toISOString();
    const initialData = {
      version: 1,
      activeAccountId: "cash",
      accounts: [
        {
          id: "cash",
          name: "Cash",
          startingBalance: 0,
          createdAt: now,
          entries: []
        }
      ]
    };
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(initialData, null, 2), "utf8");
  }
}

async function readData() {
  await ensureDataFile();
  const raw = await fs.readFile(dataPath(), "utf8");
  return JSON.parse(raw);
}

async function writeData(data) {
  await fs.mkdir(path.dirname(dataPath()), { recursive: true });
  await fs.writeFile(dataPath(), JSON.stringify(data, null, 2), "utf8");
  return data;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: "CMDL Accounting",
    icon: path.join(__dirname, "../build/icon.png"),
    backgroundColor: "#f6f2ea",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("data:load", readData);
ipcMain.handle("data:save", (_event, data) => writeData(data));

ipcMain.handle("data:export", async (_event, payload) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: "Export account data",
    defaultPath: "cmdl-accounting-export.json",
    filters: [
      { name: "JSON", extensions: ["json"] },
      { name: "CSV", extensions: ["csv"] }
    ]
  });
  if (canceled || !filePath) return { canceled: true };

  const extension = path.extname(filePath).toLowerCase();
  const content = extension === ".csv" ? payload.csv : JSON.stringify(payload.json, null, 2);
  await fs.writeFile(filePath, content, "utf8");
  return { canceled: false, filePath };
});

ipcMain.handle("data:import", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: "Import account data",
    properties: ["openFile"],
    filters: [
      { name: "Data files", extensions: ["json", "csv"] },
      { name: "All files", extensions: ["*"] }
    ]
  });
  if (canceled || !filePaths[0]) return { canceled: true };

  const filePath = filePaths[0];
  const raw = await fs.readFile(filePath, "utf8");
  return { canceled: false, filePath, raw };
});
