const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cmdlApi", {
  loadData: () => ipcRenderer.invoke("data:load"),
  saveData: (data) => ipcRenderer.invoke("data:save", data),
  exportData: (payload) => ipcRenderer.invoke("data:export", payload),
  importData: () => ipcRenderer.invoke("data:import")
});
