'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companyApi', {
  info: () => ipcRenderer.invoke('company.info'),
  pickFolder: (start) => ipcRenderer.invoke('company.pickFolder', start),
  validate: (dir) => ipcRenderer.invoke('company.validate', dir),
  submit: (data) => ipcRenderer.invoke('company.submit', data),
  cancel: () => ipcRenderer.invoke('company.cancel'),
});
