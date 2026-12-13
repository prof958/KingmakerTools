const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kt", {
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (settings) => ipcRenderer.invoke("settings:save", settings),
});
