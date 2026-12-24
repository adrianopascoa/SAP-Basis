(() => {
  const schema = globalThis.SAP_BASIS_ARM_SCHEMA;
  if (!schema) return;

  const { ARM_FIELD_GROUPS, ARM_FIELDS_BY_KEY } = schema;

  let captureEnabled = false;
  let capturedFields = {};
  let pickerHost = null;
  let statusHost = null;
  let toastTimer = null;

  function loadInitialState() {
    try {
      chrome.storage.local.get(['captureEnabled', 'capturedFields'], (res) => {
        if (chrome.runtime.lastError) return;
        captureEnabled = Boolean(res.captureEnabled);
        capturedFields =
          res.capturedFields && typeof res.capturedFields === 'object' ? res.capturedFields : {};
        renderTopStatusPill();
      });
    } catch {
      // Ignore extension context reload errors
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.captureEnabled) {
      captureEnabled = Boolean(changes.captureEnabled.newValue);
      if (!captureEnabled) closePicker();
    }
    if (changes.capturedFields) {
      capturedFields =
        changes.capturedFields.newValue && typeof changes.capturedFields.newValue === 'object'
          ? changes.capturedFields.newValue
          : {};
    }
    renderTopStatusPill();
  });

  function getSelectedTextAndRect(event) {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
      typeof active.selectionStart === 'number' &&
      typeof active.selectionEnd === 'number' &&
      active.selectionStart !== active.selectionEnd
    ) {
      const text = String(active.value || '')
        .slice(active.selectionStart, active.selectionEnd)
        .trim();
      if (text) {
        const rect = active.getBoundingClientRect();
        return {
          text,
          x: event && typeof event.clientX === 'number' ? event.clientX : rect.left + 20,
          y: event && typeof event.clientY === 'number' ? event.clientY : rect.bottom + 8,
        };
      }
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return null;
    const text = sel.toString().trim();
    if (!text) return null;

    let x = event && typeof event.clientX === 'number' ? event.clientX : 120;
    let y = event && typeof event.clientY === 'number' ? event.clientY : 120;
    try {
      if (sel.rangeCount > 0) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0)) {
          x = rect.left;
          y = rect.bottom + 8;
        }
      }
    } catch {
      // Fallback to pointer coords
    }
    return { text, x, y };
  }

  function closePicker() {
    if (pickerHost) {
      pickerHost.remove();
      pickerHost = null;
    }
  }

  function showToast(message) {
    const existing = document.getElementById('sap-basis-arm-toast-host');
    if (existing) existing.remove();
    if (toastTimer) clearTimeout(toastTimer);

    const host = document.createElement('div');
    host.id = 'sap-basis-arm-toast-host';
    host.style.cssText =
      'position:fixed;bottom:20px;right:20px;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .toast {
          font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
          background: #003865;
          color: #ffffff;
          border: 1px solid #0F62FE;
          border-radius: 10px;
          padding: 10px 14px;
          font-size: 12.5px;
          font-weight: 600;
          box-shadow: 0 10px 28px rgba(0, 20, 45, 0.35);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: #22c55e;
          flex-shrink: 0;
        }
      </style>
      <div class="toast"><span class="dot"></span><span></span></div>
    `;
    shadow.querySelector('.toast span:last-child').textContent = message;
    document.documentElement.appendChild(host);

    toastTimer = setTimeout(() => {
      host.remove();
    }, 2200);
  }

  function saveFieldValue(fieldKey, text, appendMode) {
    const current = { ...capturedFields };
    const prevVal = typeof current[fieldKey] === 'string' ? current[fieldKey].trim() : '';
    const nextVal = appendMode && prevVal ? `${prevVal}\n${text}` : text;
    current[fieldKey] = nextVal;

    chrome.storage.local.set({ capturedFields: current }, () => {
      if (chrome.runtime.lastError) return;
      capturedFields = current;
      const meta = ARM_FIELDS_BY_KEY[fieldKey];
      const label = meta ? meta.label : fieldKey;
      showToast(appendMode && prevVal ? `Adicionado em "${label}"` : `Salvo em "${label}"`);
      closePicker();
      renderTopStatusPill();
    });
  }

  function openPicker(selectedText, clientX, clientY) {
    closePicker();

    const host = document.createElement('div');
    host.id = 'sap-basis-arm-picker-host';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });

    const pickerWidth = 310;
    const pickerMaxHeight = 400;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(12, Math.min(clientX, vw - pickerWidth - 12));
    const top = Math.max(12, Math.min(clientY, vh - pickerMaxHeight - 12));

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; }
        .card {
          pointer-events: auto;
          position: fixed;
          left: ${left}px;
          top: ${top}px;
          width: ${pickerWidth}px;
          max-height: ${pickerMaxHeight}px;
          display: flex;
          flex-direction: column;
          background: #ffffff;
          color: #1e293b;
          border: 1px solid #cbd5e1;
          border-radius: 12px;
          box-shadow: 0 18px 42px rgba(15, 23, 42, 0.28);
          font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
          overflow: hidden;
        }
        .header {
          background: #003865;
          color: #ffffff;
          padding: 9px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .title {
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.01em;
        }
        .close-btn {
          background: transparent;
          border: none;
          color: #cbd5e1;
          cursor: pointer;
          font-size: 16px;
          line-height: 1;
          padding: 2px 4px;
          border-radius: 4px;
        }
        .close-btn:hover { background: rgba(255,255,255,0.14); color: #fff; }
        .preview {
          padding: 8px 12px;
          background: #f1f5f9;
          border-bottom: 1px solid #e2e8f0;
          font-size: 11.5px;
          color: #334155;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .preview strong { color: #003865; }
        .search-wrap {
          padding: 8px 10px 6px;
          border-bottom: 1px solid #f1f5f9;
        }
        .search {
          width: 100%;
          padding: 6px 9px;
          font-size: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 7px;
          outline: none;
          color: #1e293b;
          background: #f8fafc;
        }
        .search:focus { border-color: #0F62FE; background: #fff; }
        .list {
          overflow-y: auto;
          padding: 6px 8px 10px;
          flex: 1;
        }
        .group-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #64748b;
          padding: 7px 6px 4px;
        }
        .row {
          display: flex;
          align-items: center;
          gap: 4px;
          margin-bottom: 2px;
        }
        .field-btn {
          flex: 1;
          text-align: left;
          background: #ffffff;
          border: 1px solid transparent;
          border-radius: 7px;
          padding: 6px 8px;
          font-size: 12px;
          font-weight: 500;
          color: #1e293b;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .field-btn:hover {
          background: #eff6ff;
          border-color: #bfdbfe;
          color: #003865;
        }
        .filled-badge {
          font-size: 10px;
          font-weight: 700;
          color: #15803d;
          background: #dcfce7;
          padding: 1px 6px;
          border-radius: 999px;
          flex-shrink: 0;
        }
        .append-btn {
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          color: #0F62FE;
          border-radius: 6px;
          padding: 5px 7px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
        }
        .append-btn:hover { background: #0F62FE; color: #fff; }
        .empty {
          text-align: center;
          font-size: 11.5px;
          color: #64748b;
          padding: 14px 8px;
        }
      </style>
      <div class="card" role="dialog" aria-label="Guardar texto em campo da ARM">
        <div class="header">
          <span class="title">Guardar no campo da ARM</span>
          <button type="button" class="close-btn" aria-label="Fechar">×</button>
        </div>
        <div class="preview" title=""><strong>Texto:</strong> <span class="preview-val"></span></div>
        <div class="search-wrap">
          <input type="text" class="search" placeholder="Filtrar campo (ex.: Solicitante, Chamado, Perfil)..." />
        </div>
        <div class="list"></div>
      </div>
    `;

    const previewEl = shadow.querySelector('.preview');
    previewEl.title = selectedText;
    shadow.querySelector('.preview-val').textContent = selectedText;
    shadow.querySelector('.close-btn').addEventListener('click', closePicker);

    const searchInput = shadow.querySelector('.search');
    const listEl = shadow.querySelector('.list');

    function renderList(filterText) {
      const q = (filterText || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

      listEl.innerHTML = '';
      let totalRendered = 0;

      for (const grp of ARM_FIELD_GROUPS) {
        const matching = grp.fields.filter((f) => {
          if (!q) return true;
          const hay = `${f.label} ${grp.group}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          return hay.includes(q);
        });

        if (matching.length === 0) continue;
        totalRendered += matching.length;

        const grpTitle = document.createElement('div');
        grpTitle.className = 'group-title';
        grpTitle.textContent = grp.group;
        listEl.appendChild(grpTitle);

        for (const f of matching) {
          const row = document.createElement('div');
          row.className = 'row';

          const isFilled = Boolean(capturedFields[f.key]);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'field-btn';

          const lbl = document.createElement('span');
          lbl.textContent = f.label;
          btn.appendChild(lbl);

          if (isFilled) {
            const badge = document.createElement('span');
            badge.className = 'filled-badge';
            badge.textContent = 'Salvo';
            btn.appendChild(badge);
          }

          btn.addEventListener('click', () => saveFieldValue(f.key, selectedText, false));
          row.appendChild(btn);

          if (f.multiline && isFilled) {
            const appendBtn = document.createElement('button');
            appendBtn.type = 'button';
            appendBtn.className = 'append-btn';
            appendBtn.title = `Adicionar nova linha em "${f.label}"`;
            appendBtn.textContent = '+';
            appendBtn.addEventListener('click', () => saveFieldValue(f.key, selectedText, true));
            row.appendChild(appendBtn);
          }

          listEl.appendChild(row);
        }
      }

      if (totalRendered === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'Nenhum campo encontrado.';
        listEl.appendChild(empty);
      }
    }

    renderList('');
    searchInput.addEventListener('input', (e) => renderList(e.target.value));

    document.documentElement.appendChild(host);
    pickerHost = host;
  }

  function renderTopStatusPill() {
    if (window.top !== window) return;

    if (!captureEnabled) {
      if (statusHost) {
        statusHost.remove();
        statusHost = null;
      }
      return;
    }

    const count = Object.keys(capturedFields).length;

    if (!statusHost) {
      statusHost = document.createElement('div');
      statusHost.id = 'sap-basis-arm-status-host';
      statusHost.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:2147483646;';
      const shadow = statusHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          .pill {
            font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background: rgba(0, 56, 101, 0.94);
            color: #f8fafc;
            border: 1px solid rgba(96, 165, 250, 0.45);
            border-radius: 999px;
            padding: 6px 12px;
            font-size: 11.5px;
            font-weight: 600;
            box-shadow: 0 8px 24px rgba(0, 20, 45, 0.28);
          }
          .dot {
            width: 8px;
            height: 8px;
            border-radius: 999px;
            background: #22c55e;
          }
          .stop {
            background: rgba(255, 255, 255, 0.14);
            border: none;
            color: #ffffff;
            font-size: 10.5px;
            font-weight: 600;
            padding: 2px 8px;
            border-radius: 999px;
            cursor: pointer;
          }
          .stop:hover { background: rgba(239, 68, 68, 0.85); }
        </style>
        <div class="pill">
          <span class="dot"></span>
          <span class="label"></span>
          <button type="button" class="stop">Desativar</button>
        </div>
      `;
      shadow.querySelector('.stop').addEventListener('click', () => {
        chrome.storage.local.set({ captureEnabled: false });
      });
      document.documentElement.appendChild(statusHost);
    }

    const labelEl = statusHost.shadowRoot.querySelector('.label');
    if (labelEl) {
      labelEl.textContent =
        count > 0
          ? `Captura ARM ativa · ${count} campo${count === 1 ? '' : 's'}`
          : 'Captura ARM ativa · Selecione um texto';
    }
  }

  document.addEventListener('mouseup', (event) => {
    if (!captureEnabled) return;
    if (pickerHost && event.composedPath().includes(pickerHost)) return;
    if (statusHost && event.composedPath().includes(statusHost)) return;

    setTimeout(() => {
      const info = getSelectedTextAndRect(event);
      if (!info) {
        closePicker();
        return;
      }
      openPicker(info.text, info.x, info.y);
    }, 20);
  });

  document.addEventListener('mousedown', (event) => {
    if (!pickerHost) return;
    if (event.composedPath().includes(pickerHost)) return;
    closePicker();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePicker();
    }
  });

  loadInitialState();
})();
