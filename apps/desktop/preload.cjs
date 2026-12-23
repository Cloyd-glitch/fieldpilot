const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('fieldpilotDesktop', {
  saveReceipt: () => ipcRenderer.invoke('fieldpilot:save-receipt'),
});
