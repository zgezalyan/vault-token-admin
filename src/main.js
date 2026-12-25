const { app, BrowserWindow, clipboard, ipcMain, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { createStore } = require('./store');
const { lookupSelf, renewSelf, normalizeVaultAddress } = require('./vault');

const APP_ID = 'com.vaulttokenadmin.app';

let mainWindow;
let store;

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(process.resourcesPath, 'icon.png'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function encryptSecret(plainText) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS encryption is unavailable, so tokens cannot be stored safely');
  }
  return safeStorage.encryptString(plainText).toString('base64');
}

function decryptSecret(cipherText) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS encryption is unavailable, so stored tokens cannot be read');
  }
  return safeStorage.decryptString(Buffer.from(cipherText, 'base64'));
}

function wrap(handler) {
  return async (_event, payload) => {
    try {
      const data = await handler(payload);
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: error.message || 'Unexpected error' };
    }
  };
}

function registerIpc() {
  ipcMain.handle('state:get', wrap(() => store.getPublicState()));

  ipcMain.handle(
    'profile:create',
    wrap((payload) => {
      const address = normalizeVaultAddress(payload.address);
      return store.createProfile({
        name: payload.name,
        address,
        skipTlsVerify: payload.skipTlsVerify,
      });
    })
  );

  ipcMain.handle(
    'profile:update',
    wrap((payload) => {
      const address = normalizeVaultAddress(payload.address);
      return store.updateProfile(payload.profileId, {
        name: payload.name,
        address,
        skipTlsVerify: payload.skipTlsVerify,
      });
    })
  );

  ipcMain.handle('profile:delete', wrap((profileId) => store.deleteProfile(profileId)));

  ipcMain.handle(
    'folder:create',
    wrap((payload) => store.createFolder(payload.profileId, payload.name))
  );

  ipcMain.handle(
    'folder:rename',
    wrap((payload) => store.renameFolder(payload.profileId, payload.folderId, payload.name))
  );

  ipcMain.handle(
    'folder:delete',
    wrap((payload) => store.deleteFolder(payload.profileId, payload.folderId))
  );

  ipcMain.handle(
    'token:add',
    wrap(async (payload) => {
      const state = store.getPublicState();
      const profile = state.profiles.find((item) => item.id === payload.profileId);
      if (!profile) throw new Error('Profile not found');

      const properties = await lookupSelf({
        address: profile.address,
        skipTlsVerify: profile.skipTlsVerify,
        token: payload.token,
      });

      return store.addToken(payload.profileId, payload.folderId, {
        name: payload.name,
        token: payload.token,
        properties,
      });
    })
  );

  ipcMain.handle(
    'token:rename',
    wrap((payload) => store.renameToken(payload.tokenId, payload.name))
  );

  ipcMain.handle('token:delete', wrap((tokenId) => store.deleteToken(tokenId)));

  ipcMain.handle(
    'token:reveal',
    wrap((tokenId) => ({ token: store.getTokenSecret(tokenId) }))
  );

  ipcMain.handle(
    'token:copy',
    wrap((tokenId) => {
      clipboard.writeText(store.getTokenSecret(tokenId));
      return true;
    })
  );

  ipcMain.handle(
    'token:lookup',
    wrap(async (tokenId) => {
      const context = store.getTokenContext(tokenId);
      try {
        const properties = await lookupSelf({
          address: context.profile.address,
          skipTlsVerify: context.profile.skipTlsVerify,
          token: context.secret,
        });
        return store.updateTokenLookup(tokenId, properties);
      } catch (error) {
        store.updateTokenLookup(tokenId, null, error.message);
        throw error;
      }
    })
  );

  ipcMain.handle(
    'token:renew',
    wrap(async (tokenId) => {
      const context = store.getTokenContext(tokenId);
      await renewSelf({
        address: context.profile.address,
        skipTlsVerify: context.profile.skipTlsVerify,
        token: context.secret,
      });
      store.markTokenRenewed(tokenId);

      const properties = await lookupSelf({
        address: context.profile.address,
        skipTlsVerify: context.profile.skipTlsVerify,
        token: context.secret,
      });
      return store.updateTokenLookup(tokenId, properties);
    })
  );
}

function createWindow() {
  const icon = resolveIconPath();
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: '#10161c',
    title: 'Vault Token Admin',
    autoHideMenuBar: true,
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.setAppUserModelId(APP_ID);

app.whenReady().then(() => {
  store = createStore({
    filePath: path.join(app.getPath('userData'), 'vault-token-admin.json'),
    encrypt: encryptSecret,
    decrypt: decryptSecret,
  });

  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
