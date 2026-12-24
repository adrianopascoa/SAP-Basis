(() => {
  const { ARM_FIELDS_BY_KEY, ARM_REQUEST_TYPES, DEFAULT_APP_URL } =
    globalThis.SAP_BASIS_ARM_SCHEMA;

  const captureToggle = document.getElementById('capture-toggle');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const settingsToggle = document.getElementById('settings-toggle');
  const settingsPanel = document.getElementById('settings-panel');
  const appUrlInput = document.getElementById('app-url-input');
  const saveUrlBtn = document.getElementById('save-url-btn');
  const fieldCountEl = document.getElementById('field-count');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const emptyStateEl = document.getElementById('empty-state');
  const fieldsListEl = document.getElementById('fields-list');
  const sendArmBtn = document.getElementById('send-arm-btn');
  const typeModal = document.getElementById('type-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const requestTypesListEl = document.getElementById('request-types-list');
  const clearAfterSendCheckbox = document.getElementById('clear-after-send');

  let state = {
    captureEnabled: false,
    capturedFields: {},
    appBaseUrl: DEFAULT_APP_URL,
  };

  function encodePayloadBase64Url(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function normalizeBaseUrl(raw) {
    const cleaned = String(raw || '').trim().replace(/\/+$/, '');
    if (!cleaned) return DEFAULT_APP_URL;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return DEFAULT_APP_URL;
      }
      return parsed.origin;
    } catch {
      return DEFAULT_APP_URL;
    }
  }

  function render() {
    captureToggle.checked = state.captureEnabled;
    statusDot.classList.toggle('active', state.captureEnabled);
    statusText.textContent = state.captureEnabled
      ? 'Ativa — selecione textos no ServiceNow'
      : 'Desativada';

    appUrlInput.value = state.appBaseUrl;

    const entries = Object.entries(state.capturedFields).filter(
      ([, val]) => typeof val === 'string' && val.trim() !== ''
    );

    fieldCountEl.textContent = String(entries.length);
    clearAllBtn.classList.toggle('hidden', entries.length === 0);
    emptyStateEl.classList.toggle('hidden', entries.length > 0);
    sendArmBtn.disabled = entries.length === 0;

    fieldsListEl.innerHTML = '';

    for (const [key, value] of entries) {
      const meta = ARM_FIELDS_BY_KEY[key] || { label: key, multiline: false };
      const item = document.createElement('div');
      item.className = 'field-item';

      const head = document.createElement('div');
      head.className = 'field-item-head';

      const label = document.createElement('span');
      label.className = 'field-label';
      label.textContent = meta.label;
      head.appendChild(label);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove-btn';
      removeBtn.title = `Remover ${meta.label}`;
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        const next = { ...state.capturedFields };
        delete next[key];
        state.capturedFields = next;
        chrome.storage.local.set({ capturedFields: next });
        render();
      });
      head.appendChild(removeBtn);

      item.appendChild(head);

      const input = meta.multiline
        ? document.createElement('textarea')
        : document.createElement('input');
      input.className = 'field-input';
      if (meta.multiline) {
        input.rows = 2;
      } else {
        input.type = 'text';
      }
      input.value = value;
      input.addEventListener('change', (e) => {
        const nextVal = e.target.value.trim();
        const next = { ...state.capturedFields };
        if (nextVal) {
          next[key] = nextVal;
        } else {
          delete next[key];
        }
        state.capturedFields = next;
        chrome.storage.local.set({ capturedFields: next });
        render();
      });

      item.appendChild(input);
      fieldsListEl.appendChild(item);
    }
  }

  function renderRequestTypeButtons() {
    requestTypesListEl.innerHTML = '';
    for (const item of ARM_REQUEST_TYPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'type-btn';

      const name = document.createElement('span');
      name.className = 'type-name';
      name.textContent = item.id;

      const desc = document.createElement('span');
      desc.className = 'type-desc';
      desc.textContent = item.desc;

      btn.appendChild(name);
      btn.appendChild(desc);
      btn.addEventListener('click', () => handleSendToArm(item.id));
      requestTypesListEl.appendChild(btn);
    }
  }

  async function findExistingBasisTab(configuredOrigin) {
    const allTabs = await chrome.tabs.query({});
    const byOrigin = allTabs.find(
      (t) => typeof t.url === 'string' && t.url.startsWith(configuredOrigin)
    );
    if (byOrigin) return byOrigin;

    const byTitle = allTabs.find(
      (t) =>
        t.title === 'BASIS' &&
        typeof t.url === 'string' &&
        (t.url.startsWith('http://') || t.url.startsWith('https://'))
    );
    return byTitle || null;
  }

  async function handleSendToArm(requestType) {
    const encoded = encodePayloadBase64Url({
      requestType,
      fields: state.capturedFields,
      source: 'extensao-servicenow',
    });

    const configuredOrigin = normalizeBaseUrl(state.appBaseUrl);
    const existingTab = await findExistingBasisTab(configuredOrigin);

    let targetOrigin = configuredOrigin;
    if (existingTab && typeof existingTab.url === 'string') {
      try {
        targetOrigin = new URL(existingTab.url).origin;
      } catch {
        targetOrigin = configuredOrigin;
      }
    }

    const targetUrl = `${targetOrigin}/#/arm-grc?armImport=${encoded}`;

    if (existingTab && typeof existingTab.id === 'number') {
      await chrome.tabs.update(existingTab.id, { url: targetUrl, active: true });
      if (typeof existingTab.windowId === 'number') {
        await chrome.windows.update(existingTab.windowId, { focused: true });
      }
    } else {
      await chrome.tabs.create({ url: targetUrl, active: true });
    }

    if (clearAfterSendCheckbox.checked) {
      state.capturedFields = {};
      await chrome.storage.local.set({ capturedFields: {} });
    }

    window.close();
  }

  captureToggle.addEventListener('change', () => {
    state.captureEnabled = captureToggle.checked;
    chrome.storage.local.set({ captureEnabled: state.captureEnabled });
    render();
  });

  settingsToggle.addEventListener('click', () => {
    settingsPanel.classList.toggle('hidden');
  });

  saveUrlBtn.addEventListener('click', () => {
    const normalized = normalizeBaseUrl(appUrlInput.value);
    state.appBaseUrl = normalized;
    chrome.storage.local.set({ appBaseUrl: normalized });
    settingsPanel.classList.add('hidden');
    render();
  });

  clearAllBtn.addEventListener('click', () => {
    state.capturedFields = {};
    chrome.storage.local.set({ capturedFields: {} });
    render();
  });

  sendArmBtn.addEventListener('click', () => {
    typeModal.classList.remove('hidden');
  });

  closeModalBtn.addEventListener('click', () => {
    typeModal.classList.add('hidden');
  });

  typeModal.addEventListener('click', (e) => {
    if (e.target === typeModal) {
      typeModal.classList.add('hidden');
    }
  });

  chrome.storage.local.get(['captureEnabled', 'capturedFields', 'appBaseUrl'], (res) => {
    state.captureEnabled = Boolean(res.captureEnabled);
    state.capturedFields =
      res.capturedFields && typeof res.capturedFields === 'object' ? res.capturedFields : {};
    state.appBaseUrl = normalizeBaseUrl(res.appBaseUrl || DEFAULT_APP_URL);
    renderRequestTypeButtons();
    render();
  });
})();
