const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

const state = {
  data: { profiles: [] },
  profileId: null,
  folderId: null,
  tokenId: null,
  revealedToken: null,
  busy: false,
};

const els = {
  profileList: document.getElementById('profile-list'),
  folderList: document.getElementById('folder-list'),
  tokenList: document.getElementById('token-list'),
  tokenDetails: document.getElementById('token-details'),
  tokensTitle: document.getElementById('tokens-title'),
  tokensSubtitle: document.getElementById('tokens-subtitle'),
  newProfileBtn: document.getElementById('new-profile-btn'),
  editProfileBtn: document.getElementById('edit-profile-btn'),
  deleteProfileBtn: document.getElementById('delete-profile-btn'),
  newFolderBtn: document.getElementById('new-folder-btn'),
  renameFolderBtn: document.getElementById('rename-folder-btn'),
  deleteFolderBtn: document.getElementById('delete-folder-btn'),
  newTokenBtn: document.getElementById('new-token-btn'),
  banner: document.getElementById('banner'),
  modalRoot: document.getElementById('modal-root'),
  modalTitle: document.getElementById('modal-title'),
  modalForm: document.getElementById('modal-form'),
};

function classifyExpiry(expireTime, now = Date.now()) {
  if (expireTime == null || expireTime === '') {
    return { status: 'healthy', label: 'Never expires' };
  }
  const timestamp = Date.parse(expireTime);
  if (Number.isNaN(timestamp)) {
    return { status: 'unknown', label: 'Unknown expiry' };
  }
  const remainingMs = timestamp - now;
  if (remainingMs <= 0) return { status: 'expired', label: formatRemaining(remainingMs) };
  if (remainingMs < TWO_WEEKS_MS) return { status: 'soon', label: formatRemaining(remainingMs) };
  return { status: 'healthy', label: formatRemaining(remainingMs) };
}

function formatRemaining(remainingMs) {
  const totalMinutes = Math.floor(Math.abs(remainingMs) / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (remainingMs <= 0) {
    if (days > 0) return `Expired ${days}d ago`;
    if (hours > 0) return `Expired ${hours}h ago`;
    return `Expired ${Math.max(minutes, 1)}m ago`;
  }
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(minutes, 1)}m left`;
}

function formatDurationSeconds(seconds) {
  if (seconds == null || seconds === '') return '—';
  const value = Number(seconds);
  if (!Number.isFinite(value)) return String(seconds);
  if (value <= 0) return '0s';
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  return parts.join(' ') || `${Math.floor(value)}s`;
}

function formatDate(value) {
  if (value == null || value === '') return '—';
  if (typeof value === 'number') {
    return new Date(value * 1000).toLocaleString();
  }
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return String(value);
  return new Date(timestamp).toLocaleString();
}

function currentProfile() {
  return state.data.profiles.find((profile) => profile.id === state.profileId) || null;
}

function currentFolder() {
  const profile = currentProfile();
  return profile ? profile.folders.find((folder) => folder.id === state.folderId) || null : null;
}

function currentToken() {
  const folder = currentFolder();
  return folder ? folder.tokens.find((token) => token.id === state.tokenId) || null : null;
}

function showBanner(message, kind = 'ok') {
  els.banner.textContent = message;
  els.banner.className = `banner ${kind}`;
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => {
    els.banner.className = 'banner hidden';
  }, 4200);
}

async function call(method, payload) {
  const result = await window.vaultAdmin[method](payload);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

function ensureSelection() {
  const profiles = state.data.profiles;
  if (!profiles.length) {
    state.profileId = null;
    state.folderId = null;
    state.tokenId = null;
    return;
  }

  if (!profiles.some((profile) => profile.id === state.profileId)) {
    state.profileId = profiles[0].id;
  }

  const profile = currentProfile();
  if (!profile.folders.some((folder) => folder.id === state.folderId)) {
    state.folderId = profile.folders[0] ? profile.folders[0].id : null;
  }

  const folder = currentFolder();
  if (!folder || !folder.tokens.some((token) => token.id === state.tokenId)) {
    state.tokenId = folder && folder.tokens[0] ? folder.tokens[0].id : null;
  }
}

function renderProfiles() {
  if (!state.data.profiles.length) {
    els.profileList.innerHTML = '<div class="empty">Create a profile with a name and Vault address.</div>';
    return;
  }

  els.profileList.innerHTML = state.data.profiles
    .map((profile) => {
      const tokenCount = profile.folders.reduce((sum, folder) => sum + folder.tokens.length, 0);
      return `
        <button class="item ${profile.id === state.profileId ? 'active' : ''}" data-profile-id="${profile.id}">
          <div class="item-title">${escapeHtml(profile.name)}</div>
          <div class="item-meta">${escapeHtml(profile.address)}</div>
          <div class="item-meta">${profile.folders.length} folders · ${tokenCount} tokens</div>
        </button>
      `;
    })
    .join('');
}

function renderFolders() {
  const profile = currentProfile();
  const folder = currentFolder();
  els.newFolderBtn.disabled = !profile;
  els.editProfileBtn.disabled = !profile;
  els.deleteProfileBtn.disabled = !profile;
  els.renameFolderBtn.disabled = !folder;
  els.deleteFolderBtn.disabled = !folder;

  if (!profile) {
    els.folderList.innerHTML = '<div class="empty">Select a profile.</div>';
    return;
  }

  if (!profile.folders.length) {
    els.folderList.innerHTML = '<div class="empty">Create a folder to store tokens.</div>';
    return;
  }

  els.folderList.innerHTML = profile.folders
    .map(
      (folder) => `
        <button class="item ${folder.id === state.folderId ? 'active' : ''}" data-folder-id="${folder.id}">
          <div class="item-title">${escapeHtml(folder.name)}</div>
          <div class="item-meta">${folder.tokens.length} tokens</div>
        </button>
      `
    )
    .join('');
}

function renderTokens() {
  const folder = currentFolder();
  els.newTokenBtn.disabled = !folder;

  if (!folder) {
    els.tokensTitle.textContent = 'Tokens';
    els.tokensSubtitle.textContent = 'Select a folder to view tokens';
    els.tokenList.innerHTML = '<div class="empty">Tokens live inside folders.</div>';
    return;
  }

  els.tokensTitle.textContent = folder.name;
  els.tokensSubtitle.textContent = `${folder.tokens.length} stored token${folder.tokens.length === 1 ? '' : 's'}`;

  if (!folder.tokens.length) {
    els.tokenList.innerHTML = '<div class="empty">Add a token. The app will call lookup-self and save its properties.</div>';
    return;
  }

  els.tokenList.innerHTML = folder.tokens
    .map((token) => {
      const expiry = classifyExpiry(token.properties && token.properties.expire_time);
      return `
        <button class="token-card ${expiry.status} ${token.id === state.tokenId ? 'active' : ''}" data-token-id="${token.id}">
          <span class="swatch"></span>
          <span>
            <div class="token-name">${escapeHtml(token.name)}</div>
            <div class="token-meta">${escapeHtml((token.properties && token.properties.display_name) || 'No display name')}</div>
          </span>
          <span class="badge ${expiry.status}">${escapeHtml(expiry.label)}</span>
        </button>
      `;
    })
    .join('');
}

function renderDetails() {
  const token = currentToken();
  if (!token) {
    els.tokenDetails.className = 'details-empty';
    els.tokenDetails.textContent = 'Select a token to inspect its properties.';
    return;
  }

  const props = token.properties || {};
  const expiry = classifyExpiry(props.expire_time);
  const policies = Array.isArray(props.policies) ? props.policies.join(', ') : '—';
  const identityPolicies = Array.isArray(props.identity_policies) ? props.identity_policies.join(', ') : '—';
  const meta = props.meta && typeof props.meta === 'object' ? JSON.stringify(props.meta) : '—';
  const revealed = state.revealedToken && state.revealedToken.id === token.id ? state.revealedToken.value : null;

  els.tokenDetails.className = 'details-body';
  els.tokenDetails.innerHTML = `
    <div class="hero ${expiry.status}">
      <div class="muted">expire_time</div>
      <div class="expire">${escapeHtml(props.expire_time ? formatDate(props.expire_time) : 'Never expires')}</div>
      <div>${escapeHtml(expiry.label)}</div>
    </div>
    <div class="detail-actions">
      <button class="btn" id="lookup-btn">Update properties</button>
      <button class="btn primary" id="renew-btn">Renew token</button>
    </div>
    ${token.lastError ? `<div class="error-text">${escapeHtml(token.lastError)}</div>` : ''}
    <dl class="kv">
      <dt>Shown name</dt><dd>${escapeHtml(token.name)}</dd>
      <dt>Display name</dt><dd>${escapeHtml(props.display_name || '—')}</dd>
      <dt>TTL</dt><dd>${escapeHtml(formatDurationSeconds(props.ttl))}</dd>
      <dt>Renewable</dt><dd>${props.renewable == null ? '—' : props.renewable ? 'Yes' : 'No'}</dd>
      <dt>Policies</dt><dd>${escapeHtml(policies)}</dd>
      <dt>Identity policies</dt><dd>${escapeHtml(identityPolicies)}</dd>
      <dt>Accessor</dt><dd>${escapeHtml(props.accessor || '—')}</dd>
      <dt>Path</dt><dd>${escapeHtml(props.path || '—')}</dd>
      <dt>Type</dt><dd>${escapeHtml(props.type || '—')}</dd>
      <dt>Orphan</dt><dd>${props.orphan == null ? '—' : props.orphan ? 'Yes' : 'No'}</dd>
      <dt>Uses left</dt><dd>${props.num_uses == null ? '—' : props.num_uses === 0 ? 'Unlimited' : String(props.num_uses)}</dd>
      <dt>Issued</dt><dd>${escapeHtml(formatDate(props.issue_time || props.creation_time))}</dd>
      <dt>Period</dt><dd>${escapeHtml(formatDurationSeconds(props.period))}</dd>
      <dt>Meta</dt><dd>${escapeHtml(meta)}</dd>
      <dt>Last lookup</dt><dd>${escapeHtml(formatDate(token.lastLookupAt))}</dd>
      <dt>Last renew</dt><dd>${escapeHtml(formatDate(token.lastRenewAt))}</dd>
    </dl>
    <div>
      <div class="muted" style="margin-bottom:6px;">Token</div>
      <div class="secret-row">
        <code>${revealed ? escapeHtml(revealed) : '••••••••••••••••'}</code>
        <button class="btn" id="toggle-secret-btn">${revealed ? 'Hide' : 'Show'}</button>
        <button class="btn" id="copy-secret-btn">Copy</button>
      </div>
    </div>
    <div class="detail-actions">
      <button class="btn ghost" id="rename-token-btn">Rename</button>
      <button class="btn danger" id="delete-token-btn">Delete token</button>
    </div>
  `;
}

function render() {
  ensureSelection();
  renderProfiles();
  renderFolders();
  renderTokens();
  renderDetails();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function openModal({ title, fields, submitLabel, onSubmit }) {
  els.modalTitle.textContent = title;
  els.modalForm.innerHTML = `
    ${fields
      .map((field) => {
        if (field.type === 'checkbox') {
          return `<label class="checkbox"><input type="checkbox" name="${field.name}" ${field.value ? 'checked' : ''}/> ${escapeHtml(field.label)}</label>`;
        }
        return `<label>${escapeHtml(field.label)}<input type="${field.type || 'text'}" name="${field.name}" value="${escapeHtml(field.value || '')}" ${field.required ? 'required' : ''} autocomplete="off" /></label>`;
      })
      .join('')}
    <div class="modal-actions">
      <button type="button" class="btn ghost" data-close-modal>Cancel</button>
      <button type="submit" class="btn primary">${escapeHtml(submitLabel)}</button>
    </div>
  `;
  els.modalRoot.classList.remove('hidden');
  const firstInput = els.modalForm.querySelector('input');
  if (firstInput) firstInput.focus();

  els.modalForm.onsubmit = async (event) => {
    event.preventDefault();
    const formData = new FormData(els.modalForm);
    const values = {};
    for (const field of fields) {
      values[field.name] = field.type === 'checkbox' ? formData.get(field.name) === 'on' : String(formData.get(field.name) || '');
    }
    try {
      await onSubmit(values);
      closeModal();
    } catch (error) {
      showBanner(error.message, 'error');
    }
  };
}

function closeModal() {
  els.modalRoot.classList.add('hidden');
  els.modalForm.innerHTML = '';
}

async function refresh() {
  state.data = await call('getState');
  render();
}

async function withBusy(work) {
  if (state.busy) return;
  state.busy = true;
  try {
    await work();
  } catch (error) {
    showBanner(error.message, 'error');
    await refresh();
  } finally {
    state.busy = false;
  }
}

els.newProfileBtn.addEventListener('click', () => {
  openModal({
    title: 'New profile',
    submitLabel: 'Create profile',
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'address', label: 'Vault address', required: true },
      { name: 'skipTlsVerify', label: 'Skip TLS certificate verification', type: 'checkbox' },
    ],
    onSubmit: async (values) => {
      state.data = await call('createProfile', values);
      state.profileId = state.data.profiles[state.data.profiles.length - 1].id;
      render();
      showBanner('Profile created');
    },
  });
});

els.editProfileBtn.addEventListener('click', () => {
  const profile = currentProfile();
  if (!profile) return;
  openModal({
    title: 'Edit profile',
    submitLabel: 'Save profile',
    fields: [
      { name: 'name', label: 'Name', required: true, value: profile.name },
      { name: 'address', label: 'Vault address', required: true, value: profile.address },
      { name: 'skipTlsVerify', label: 'Skip TLS certificate verification', type: 'checkbox', value: profile.skipTlsVerify },
    ],
    onSubmit: async (values) => {
      state.data = await call('updateProfile', { profileId: profile.id, ...values });
      render();
      showBanner('Profile updated');
    },
  });
});

els.deleteProfileBtn.addEventListener('click', async () => {
  const profile = currentProfile();
  if (!profile) return;
  if (!confirm(`Delete profile "${profile.name}" and all of its folders and tokens?`)) return;
  await withBusy(async () => {
    state.data = await call('deleteProfile', profile.id);
    state.profileId = null;
    state.folderId = null;
    state.tokenId = null;
    state.revealedToken = null;
    render();
    showBanner('Profile deleted');
  });
});

els.newFolderBtn.addEventListener('click', () => {
  const profile = currentProfile();
  if (!profile) return;
  openModal({
    title: 'New folder',
    submitLabel: 'Create folder',
    fields: [{ name: 'name', label: 'Folder name', required: true }],
    onSubmit: async (values) => {
      state.data = await call('createFolder', { profileId: profile.id, name: values.name });
      const updated = currentProfile();
      state.folderId = updated.folders[updated.folders.length - 1].id;
      render();
      showBanner('Folder created');
    },
  });
});

els.newTokenBtn.addEventListener('click', () => {
  const profile = currentProfile();
  const folder = currentFolder();
  if (!profile || !folder) return;
  openModal({
    title: 'Add token',
    submitLabel: 'Lookup and save',
    fields: [
      { name: 'name', label: 'Shown name', required: true },
      { name: 'token', label: 'Token', type: 'password', required: true },
    ],
    onSubmit: async (values) => {
      state.data = await call('addToken', {
        profileId: profile.id,
        folderId: folder.id,
        name: values.name,
        token: values.token,
      });
      const updatedFolder = currentFolder();
      state.tokenId = updatedFolder.tokens[updatedFolder.tokens.length - 1].id;
      state.revealedToken = null;
      render();
      showBanner('Token saved after lookup-self');
    },
  });
});

els.profileList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-profile-id]');
  if (!button) return;
  state.profileId = button.dataset.profileId;
  state.folderId = null;
  state.tokenId = null;
  state.revealedToken = null;
  render();
});

els.folderList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-folder-id]');
  if (!button) return;
  state.folderId = button.dataset.folderId;
  state.tokenId = null;
  state.revealedToken = null;
  render();
});

els.renameFolderBtn.addEventListener('click', () => {
  const profile = currentProfile();
  const folder = currentFolder();
  if (!profile || !folder) return;
  openModal({
    title: `Rename folder`,
    submitLabel: 'Rename folder',
    fields: [{ name: 'name', label: 'Folder name', required: true, value: folder.name }],
    onSubmit: async (values) => {
      state.data = await call('renameFolder', {
        profileId: profile.id,
        folderId: folder.id,
        name: values.name,
      });
      render();
    },
  });
});

els.deleteFolderBtn.addEventListener('click', async () => {
  const profile = currentProfile();
  const folder = currentFolder();
  if (!profile || !folder) return;
  if (!confirm(`Delete folder "${folder.name}" and its tokens?`)) return;
  await withBusy(async () => {
    state.data = await call('deleteFolder', { profileId: profile.id, folderId: folder.id });
    state.folderId = null;
    state.tokenId = null;
    state.revealedToken = null;
    render();
    showBanner('Folder deleted');
  });
});

els.tokenList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-token-id]');
  if (!button) return;
  state.tokenId = button.dataset.tokenId;
  state.revealedToken = null;
  render();
});

els.tokenDetails.addEventListener('click', async (event) => {
  const token = currentToken();
  if (!token) return;

  if (event.target.id === 'toggle-secret-btn') {
    if (state.revealedToken && state.revealedToken.id === token.id) {
      state.revealedToken = null;
      renderDetails();
      return;
    }
    await withBusy(async () => {
      const result = await call('revealToken', token.id);
      state.revealedToken = { id: token.id, value: result.token };
      renderDetails();
    });
  }

  if (event.target.id === 'copy-secret-btn') {
    await withBusy(async () => {
      await call('copyToken', token.id);
      showBanner('Token copied');
    });
  }

  if (event.target.id === 'lookup-btn') {
    await withBusy(async () => {
      state.data = await call('lookupToken', token.id);
      render();
      showBanner('Token properties updated');
    });
  }

  if (event.target.id === 'renew-btn') {
    await withBusy(async () => {
      state.data = await call('renewToken', token.id);
      render();
      showBanner('Token renewed');
    });
  }

  if (event.target.id === 'rename-token-btn') {
    openModal({
      title: 'Rename token',
      submitLabel: 'Save name',
      fields: [{ name: 'name', label: 'Shown name', required: true, value: token.name }],
      onSubmit: async (values) => {
        state.data = await call('renameToken', { tokenId: token.id, name: values.name });
        render();
      },
    });
  }

  if (event.target.id === 'delete-token-btn') {
    if (!confirm(`Delete token "${token.name}" from this folder?`)) return;
    await withBusy(async () => {
      state.data = await call('deleteToken', token.id);
      state.tokenId = null;
      state.revealedToken = null;
      render();
      showBanner('Token deleted');
    });
  }
});

document.addEventListener('click', (event) => {
  if (event.target.matches('[data-close-modal]')) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModal();
});

setInterval(() => {
  if (state.data.profiles.length) renderTokens();
  if (currentToken()) renderDetails();
}, 60000);

refresh().catch((error) => showBanner(error.message, 'error'));
