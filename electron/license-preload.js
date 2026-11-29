'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('licenseApi', {
  info: () => ipcRenderer.invoke('license.info'),
  copy: () => ipcRenderer.invoke('license.copy'),
  verify: (text) => ipcRenderer.invoke('license.verify', text),
  importFile: () => ipcRenderer.invoke('license.import'),
  close: () => ipcRenderer.invoke('license.close'),
});
