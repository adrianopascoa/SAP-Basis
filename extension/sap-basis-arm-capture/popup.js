(() => {
  const { ARM_FIELDS_BY_KEY, ARM_REQUEST_TYPES, DEFAULT_APP_URL } =
    globalThis.SAP_BASIS_ARM_SCHEMA;

  const MAX_HISTORY_ITEMS = 30;

  const captureToggle = document.getElementById('capture-toggle');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const settingsToggle = document.getElementById('settings-toggle');
  const settingsPanel = document.getElementById('settings-panel');
  const appUrlInput = document.getElementById('app-url-input');
  const saveUrlBtn = document.getElementById('save-url-btn');

  const tabFieldsBtn = document.getElementById('tab-fields');
  const tabHistoryBtn = document.getElementById('tab-history');
  const tabFieldCountEl = document.getElementById('tab-field-count');
  const tabHistoryCountEl = document.getElementById('tab-history-count');
  const panelFields = document.getElementById('panel-fields');
  const panelHistory = document.getElementById('panel-history');
  const footerFields = document.getElementById('footer-fields');

  const fieldCountEl = document.getElementById('field-count');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const emptyStateEl = document.getElementById('empty-state');
  const fieldsListEl = document.getElementById('fields-list');

  const historyCountEl = document.getElementById('history-count');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const historyEmptyEl = document.getElementById('history-empty');
  const historyListEl = document.getElementById('history-list');

  const sendArmBtn = document.getElementById('send-arm-btn');
  const typeModal = document.getElementById('type-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const requestTypesListEl = document.getElementById('request-types-list');
  const clearAfterSendCheckbox = document.getElementById('clear-after-send');

  let activeTab = 'fields';
  let state = {
    captureEnabled: false,
    capturedFields: {},
    appBaseUrl: DEFAULT_APP_URL,
    sendHistory: [],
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

  function formatTimestampPtBr(iso) {
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  function switchTab(nextTab) {
    activeTab = nextTab;
    const isFields = nextTab === 'fields';
    tabFieldsBtn.classList.toggle('active', isFields);
    tabFieldsBtn.setAttribute('aria-selected', String(isFields));
    tabHistoryBtn.classList.toggle('active', !isFields);
    tabHistoryBtn.setAttribute('aria-selected', String(!isFields));
    panelFields.classList.toggle('hidden', !isFields);
    panelHistory.classList.toggle('hidden', isFields);
    footerFields.classList.toggle('hidden', !isFields);
  }

  function renderFields() {
    const entries = Object.entries(state.capturedFields).filter(
      ([, val]) => typeof val === 'string' && val.trim() !== ''
    );

    tabFieldCountEl.textContent = String(entries.length);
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

  function renderHistory() {
    const items = Array.isArray(state.sendHistory) ? state.sendHistory : [];
    tabHistoryCountEl.textContent = String(items.length);
    historyCountEl.textContent = String(items.length);
    clearHistoryBtn.classList.toggle('hidden', items.length === 0);
    historyEmptyEl.classList.toggle('hidden', items.length > 0);

    historyListEl.innerHTML = '';

    for (const entry of items) {
      const card = document.createElement('div');
      card.className = 'history-item';

      const fieldsObj =
        entry.fields && typeof entry.fields === 'object' ? entry.fields : {};
      const fieldEntries = Object.entries(fieldsObj).filter(
        ([, val]) => typeof val === 'string' && val.trim() !== ''
      );

      const titleText =
        fieldsObj.chamado ||
        fieldsObj.abertoPor ||
        fieldsObj.nomeCompleto ||
        fieldsObj.usuarioSap ||
        'Envio ARM';

      const head = document.createElement('div');
      head.className = 'history-item-head';

      const titleEl = document.createElement('span');
      titleEl.className = 'history-title';
      titleEl.textContent = titleText;
      head.appendChild(titleEl);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'remove-btn';
      delBtn.title = 'Remover do histórico';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        const nextHistory = state.sendHistory.filter((h) => h.id !== entry.id);
        state.sendHistory = nextHistory;
        chrome.storage.local.set({ sendHistory: nextHistory });
        renderHistory();
      });
      head.appendChild(delBtn);

      card.appendChild(head);

      const meta = document.createElement('div');
      meta.className = 'history-meta';

      const badge = document.createElement('span');
      badge.className = 'history-badge';
      badge.textContent = entry.requestType || 'ARM';
      meta.appendChild(badge);

      const countSpan = document.createElement('span');
      countSpan.textContent = `${fieldEntries.length} campo${fieldEntries.length === 1 ? '' : 's'}`;
      meta.appendChild(countSpan);

      const timeSpan = document.createElement('span');
      timeSpan.textContent = formatTimestampPtBr(entry.sentAt);
      meta.appendChild(timeSpan);

      card.appendChild(meta);

      if (fieldEntries.length > 0) {
        const preview = document.createElement('div');
        preview.className = 'history-preview';
        preview.textContent = fieldEntries
          .slice(0, 3)
          .map(([k, v]) => {
            const lbl = ARM_FIELDS_BY_KEY[k]?.label || k;
            const single = String(v).replace(/\s+/g, ' ').slice(0, 60);
            return `${lbl}: ${single}`;
          })
          .join(' · ');
        card.appendChild(preview);
      }

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn-mini-secondary';
      loadBtn.textContent = 'Carregar';
      loadBtn.addEventListener('click', () => {
        state.capturedFields = { ...fieldsObj };
        chrome.storage.local.set({ capturedFields: state.capturedFields });
        renderFields();
        switchTab('fields');
      });
      actions.appendChild(loadBtn);

      const resendBtn = document.createElement('button');
      resendBtn.type = 'button';
      resendBtn.className = 'btn-mini-primary';
      resendBtn.textContent = 'Reenviar';
      resendBtn.addEventListener('click', () => {
        void sendPayloadToArm(entry.requestType, fieldsObj, false);
      });
      actions.appendChild(resendBtn);

      card.appendChild(actions);
      historyListEl.appendChild(card);
    }
  }

  function render() {
    captureToggle.checked = state.captureEnabled;
    statusDot.classList.toggle('active', state.captureEnabled);
    statusText.textContent = state.captureEnabled
      ? 'Ativa — selecione textos no ServiceNow'
      : 'Desativada';

    appUrlInput.value = state.appBaseUrl;
    renderFields();
    renderHistory();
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
      btn.addEventListener('click', () => {
        void sendPayloadToArm(item.id, { ...state.capturedFields }, clearAfterSendCheckbox.checked);
      });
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

  async function sendPayloadToArm(requestType, fieldsToSend, clearCurrentFields) {
    const cleanFields = {};
    for (const [k, v] of Object.entries(fieldsToSend || {})) {
      if (typeof v === 'string' && v.trim() !== '') {
        cleanFields[k] = v.trim();
      }
    }

    const encoded = encodePayloadBase64Url({
      requestType,
      fields: cleanFields,
      source: 'extensao-servicenow',
    });

    const historyItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sentAt: new Date().toISOString(),
      requestType,
      fields: cleanFields,
    };

    const prevHistory = Array.isArray(state.sendHistory) ? state.sendHistory : [];
    const nextHistory = [historyItem, ...prevHistory].slice(0, MAX_HISTORY_ITEMS);
    state.sendHistory = nextHistory;

    const updates = { sendHistory: nextHistory };
    if (clearCurrentFields) {
      state.capturedFields = {};
      updates.capturedFields = {};
    }
    await chrome.storage.local.set(updates);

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

    window.close();
  }

  tabFieldsBtn.addEventListener('click', () => switchTab('fields'));
  tabHistoryBtn.addEventListener('click', () => switchTab('history'));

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
    renderFields();
  });

  clearHistoryBtn.addEventListener('click', () => {
    state.sendHistory = [];
    chrome.storage.local.set({ sendHistory: [] });
    renderHistory();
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

  chrome.storage.local.get(
    ['captureEnabled', 'capturedFields', 'appBaseUrl', 'sendHistory'],
    (res) => {
      state.captureEnabled = Boolean(res.captureEnabled);
      state.capturedFields =
        res.capturedFields && typeof res.capturedFields === 'object' ? res.capturedFields : {};
      state.appBaseUrl = normalizeBaseUrl(res.appBaseUrl || DEFAULT_APP_URL);
      state.sendHistory = Array.isArray(res.sendHistory) ? res.sendHistory : [];
      renderRequestTypeButtons();
      render();
      switchTab(activeTab);
    }
  );
})();
