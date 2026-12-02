'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vcApi', {
  invoke: (channel, args) => ipcRenderer.invoke('api', channel, args),
  openFile: (opts) => ipcRenderer.invoke('dialog.openFile', opts || {}),
  saveExport: (info) => ipcRenderer.invoke('dialog.saveExport', info),
  showItem: (p) => ipcRenderer.invoke('shell.showItem', p),
  companyChange: () => ipcRenderer.invoke('company.change'),
  storageInfo: () => ipcRenderer.invoke('storage.info'),
  pickFolder: () => ipcRenderer.invoke('dialog.pickFolder'),
  changeStorage: (o) => ipcRenderer.invoke('storage.change', o),
  license: {
    renew: (password) => ipcRenderer.invoke('license.renew', { password }),
    onNotice: (listener) => ipcRenderer.on('license.notice', (_event, notice) => listener(notice)),
  },   // cấp lại/cập nhật giấy phép (kênh riêng, không qua 'api')
  installAdmin: { recover: () => ipcRenderer.invoke('install-admin.recover') },
  recover: {   // phục hồi mật khẩu quản trị bằng giấy phép HAK (kênh riêng, không qua 'api')
    start: () => ipcRenderer.invoke('recover.start'),
    verify: (text) => ipcRenderer.invoke('recover.verify', text),
    importFile: () => ipcRenderer.invoke('recover.import'),
    reset: (args) => ipcRenderer.invoke('recover.reset', args),
    cancel: () => ipcRenderer.invoke('recover.cancel'),
  },
  isElectron: true,
});
