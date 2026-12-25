const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vaultAdmin', {
  getState: () => ipcRenderer.invoke('state:get'),
  createProfile: (payload) => ipcRenderer.invoke('profile:create', payload),
  updateProfile: (payload) => ipcRenderer.invoke('profile:update', payload),
  deleteProfile: (profileId) => ipcRenderer.invoke('profile:delete', profileId),
  createFolder: (payload) => ipcRenderer.invoke('folder:create', payload),
  renameFolder: (payload) => ipcRenderer.invoke('folder:rename', payload),
  deleteFolder: (payload) => ipcRenderer.invoke('folder:delete', payload),
  addToken: (payload) => ipcRenderer.invoke('token:add', payload),
  renameToken: (payload) => ipcRenderer.invoke('token:rename', payload),
  deleteToken: (tokenId) => ipcRenderer.invoke('token:delete', tokenId),
  revealToken: (tokenId) => ipcRenderer.invoke('token:reveal', tokenId),
  lookupToken: (tokenId) => ipcRenderer.invoke('token:lookup', tokenId),
  renewToken: (tokenId) => ipcRenderer.invoke('token:renew', tokenId),
  copyToken: (tokenId) => ipcRenderer.invoke('token:copy', tokenId),
});
