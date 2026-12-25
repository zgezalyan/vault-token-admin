const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createId() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

function emptyState() {
  return { version: 1, profiles: [] };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createStore({ filePath, encrypt, decrypt }) {
  if (!filePath) throw new Error('Store file path is required');
  if (typeof encrypt !== 'function' || typeof decrypt !== 'function') {
    throw new Error('Store requires encrypt and decrypt functions');
  }

  function readRaw() {
    if (!fs.existsSync(filePath)) {
      return emptyState();
    }

    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || !Array.isArray(parsed.profiles)) {
      return emptyState();
    }
    return parsed;
  }

  function writeRaw(state) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  }

  function encryptToken(token) {
    return encrypt(token);
  }

  function decryptToken(record) {
    return decrypt(record.tokenCipher);
  }

  function findProfile(state, profileId) {
    const profile = state.profiles.find((item) => item.id === profileId);
    if (!profile) throw new Error('Profile not found');
    return profile;
  }

  function findFolder(profile, folderId) {
    const folder = profile.folders.find((item) => item.id === folderId);
    if (!folder) throw new Error('Folder not found');
    return folder;
  }

  function findToken(folder, tokenId) {
    const token = folder.tokens.find((item) => item.id === tokenId);
    if (!token) throw new Error('Token not found');
    return token;
  }

  function locateToken(state, tokenId) {
    for (const profile of state.profiles) {
      for (const folder of profile.folders) {
        const token = folder.tokens.find((item) => item.id === tokenId);
        if (token) {
          return { profile, folder, token };
        }
      }
    }
    throw new Error('Token not found');
  }

  function publicToken(token) {
    return {
      id: token.id,
      name: token.name,
      properties: token.properties || {},
      lastLookupAt: token.lastLookupAt || null,
      lastRenewAt: token.lastRenewAt || null,
      lastError: token.lastError || null,
      createdAt: token.createdAt,
    };
  }

  function publicState(state) {
    return {
      version: state.version,
      profiles: state.profiles.map((profile) => ({
        id: profile.id,
        name: profile.name,
        address: profile.address,
        skipTlsVerify: Boolean(profile.skipTlsVerify),
        createdAt: profile.createdAt,
        folders: profile.folders.map((folder) => ({
          id: folder.id,
          name: folder.name,
          createdAt: folder.createdAt,
          tokens: folder.tokens.map(publicToken),
        })),
      })),
    };
  }

  function mutate(mutator) {
    const state = readRaw();
    const result = mutator(state);
    writeRaw(state);
    return result;
  }

  return {
    getPublicState() {
      return publicState(readRaw());
    },

    getTokenSecret(tokenId) {
      const { token } = locateToken(readRaw(), tokenId);
      return decryptToken(token);
    },

    getTokenContext(tokenId) {
      const { profile, folder, token } = locateToken(readRaw(), tokenId);
      return {
        profile: {
          id: profile.id,
          name: profile.name,
          address: profile.address,
          skipTlsVerify: Boolean(profile.skipTlsVerify),
        },
        folder: { id: folder.id, name: folder.name },
        token: publicToken(token),
        secret: decryptToken(token),
      };
    },

    createProfile({ name, address, skipTlsVerify }) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Profile name is required');

      return mutate((state) => {
        if (state.profiles.some((profile) => profile.name.toLowerCase() === trimmedName.toLowerCase())) {
          throw new Error('A profile with this name already exists');
        }

        const profile = {
          id: createId(),
          name: trimmedName,
          address,
          skipTlsVerify: Boolean(skipTlsVerify),
          createdAt: nowIso(),
          folders: [
            {
              id: createId(),
              name: 'Default',
              createdAt: nowIso(),
              tokens: [],
            },
          ],
        };
        state.profiles.push(profile);
        return publicState(state);
      });
    },

    updateProfile(profileId, { name, address, skipTlsVerify }) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Profile name is required');

      return mutate((state) => {
        const profile = findProfile(state, profileId);
        if (
          state.profiles.some(
            (item) => item.id !== profileId && item.name.toLowerCase() === trimmedName.toLowerCase()
          )
        ) {
          throw new Error('A profile with this name already exists');
        }
        profile.name = trimmedName;
        profile.address = address;
        profile.skipTlsVerify = Boolean(skipTlsVerify);
        return publicState(state);
      });
    },

    deleteProfile(profileId) {
      return mutate((state) => {
        const index = state.profiles.findIndex((item) => item.id === profileId);
        if (index === -1) throw new Error('Profile not found');
        state.profiles.splice(index, 1);
        return publicState(state);
      });
    },

    createFolder(profileId, name) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Folder name is required');

      return mutate((state) => {
        const profile = findProfile(state, profileId);
        if (profile.folders.some((folder) => folder.name.toLowerCase() === trimmedName.toLowerCase())) {
          throw new Error('A folder with this name already exists in this profile');
        }
        profile.folders.push({
          id: createId(),
          name: trimmedName,
          createdAt: nowIso(),
          tokens: [],
        });
        return publicState(state);
      });
    },

    renameFolder(profileId, folderId, name) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Folder name is required');

      return mutate((state) => {
        const profile = findProfile(state, profileId);
        const folder = findFolder(profile, folderId);
        if (
          profile.folders.some(
            (item) => item.id !== folderId && item.name.toLowerCase() === trimmedName.toLowerCase()
          )
        ) {
          throw new Error('A folder with this name already exists in this profile');
        }
        folder.name = trimmedName;
        return publicState(state);
      });
    },

    deleteFolder(profileId, folderId) {
      return mutate((state) => {
        const profile = findProfile(state, profileId);
        const index = profile.folders.findIndex((item) => item.id === folderId);
        if (index === -1) throw new Error('Folder not found');
        profile.folders.splice(index, 1);
        return publicState(state);
      });
    },

    addToken(profileId, folderId, { name, token, properties }) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Token name is required');
      if (!token) throw new Error('Token is required');

      return mutate((state) => {
        const profile = findProfile(state, profileId);
        const folder = findFolder(profile, folderId);
        if (folder.tokens.some((item) => item.name.toLowerCase() === trimmedName.toLowerCase())) {
          throw new Error('A token with this name already exists in this folder');
        }

        folder.tokens.push({
          id: createId(),
          name: trimmedName,
          tokenCipher: encryptToken(token),
          properties: properties || {},
          lastLookupAt: nowIso(),
          lastRenewAt: null,
          lastError: null,
          createdAt: nowIso(),
        });
        return publicState(state);
      });
    },

    renameToken(tokenId, name) {
      const trimmedName = String(name || '').trim();
      if (!trimmedName) throw new Error('Token name is required');

      return mutate((state) => {
        const { folder, token } = locateToken(state, tokenId);
        if (
          folder.tokens.some(
            (item) => item.id !== tokenId && item.name.toLowerCase() === trimmedName.toLowerCase()
          )
        ) {
          throw new Error('A token with this name already exists in this folder');
        }
        token.name = trimmedName;
        return publicState(state);
      });
    },

    updateTokenLookup(tokenId, properties, errorMessage = null) {
      return mutate((state) => {
        const { token } = locateToken(state, tokenId);
        if (properties) {
          token.properties = properties;
          token.lastLookupAt = nowIso();
          token.lastError = null;
        } else {
          token.lastError = errorMessage;
        }
        return publicState(state);
      });
    },

    markTokenRenewed(tokenId) {
      return mutate((state) => {
        const { token } = locateToken(state, tokenId);
        token.lastRenewAt = nowIso();
        return publicState(state);
      });
    },

    deleteToken(tokenId) {
      return mutate((state) => {
        const { folder } = locateToken(state, tokenId);
        folder.tokens = folder.tokens.filter((item) => item.id !== tokenId);
        return publicState(state);
      });
    },

    exportRawForTests() {
      return clone(readRaw());
    },
  };
}

module.exports = {
  createStore,
};
