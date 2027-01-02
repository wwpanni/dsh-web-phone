'use strict';

(() => {
  const desktop = window.desktop;

  const byId = (id) => document.getElementById(id);
  const ui = {
    titlebar: byId('titlebar'),
    titlebarDrag: byId('titlebar-drag'),
    appMenuBtn: byId('app-menu-btn'),
    appMenuDot: byId('app-menu-dot'),
    refreshBtn: byId('refresh-btn'),
    winMin: byId('win-min'),
    winMax: byId('win-max'),
    winClose: byId('win-close'),
    setupView: byId('setup-view'),
    setupForm: byId('setup-form'),
    setupUrl: byId('setup-url'),
    setupName: byId('setup-name'),
    setupPassword: byId('setup-password'),
    setupError: byId('setup-error'),
    setupSubmit: byId('setup-submit'),
    browserView: byId('browser-view'),
    loadingBar: byId('loading-bar'),
    webLoading: byId('web-loading'),
    webview: byId('dsh-web'),
    webError: byId('web-error'),
    webErrorText: byId('web-error-text'),
    webErrorRetry: byId('web-error-retry'),
    webErrorLogin: byId('web-error-login'),
    modalRoot: byId('modal-root'),
    toastRoot: byId('toast-root'),
  };

  let state = {
    addresses: [],
    selectedId: null,
    theme: 'system',
    hasSecret: {},
    usernames: {},
    secureStorage: false,
  };
  let appInfo = { version: '0.0.0', repoUrl: 'https://github.com/wwpanni/dsh-web-phone' };
  let currentModal = null;
  let hasUpdate = false;
  let mountedAddressId = null;
  let mountedUrl = null;
  let setupBusy = false;

  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [rawKey, value] of Object.entries(props || {})) {
      const key = rawKey;
      if (value === undefined || value === null) continue;
      if (key === 'class') {
        node.className = value;
      } else if (key === 'text') {
        node.textContent = String(value);
      } else if (key === 'style') {
        if (typeof value === 'string') node.setAttribute('style', value);
        else Object.assign(node.style, value);
      } else if (key === 'dataset') {
        Object.assign(node.dataset, value);
      } else if (key === 'value') {
        node.value = String(value);
      } else if (key === 'html') {
        node.innerHTML = String(value);
      } else if (key.startsWith('on') && typeof value === 'function') {
        const eventName = key.slice(2).toLowerCase();
        node.addEventListener(eventName, (event) => {
          try {
            const result = value(event);
            if (result && typeof result.catch === 'function') result.catch(handleUiError);
          } catch (error) {
            handleUiError(error);
          }
        });
      } else if (value === true) {
        node.setAttribute(key, '');
      } else if (value === false) {
        // Skip false boolean attributes.
      } else {
        node.setAttribute(key, String(value));
      }
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function formatError(error) {
    let message = error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error ?? '未知错误');
    message = message.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^Error:\s*/i, '');
    return message || '未知错误';
  }

  function handleUiError(error) {
    console.error(error);
    showToast(formatError(error), true);
  }

  function showToast(message, isError = false, isSuccess = false, duration = 2400) {
    const node = el('div', {
      class: `toast${isError ? ' error' : ''}${isSuccess ? ' success' : ''}`,
      text: message,
    });
    ui.toastRoot.append(node);
    requestAnimationFrame(() => node.classList.add('show'));
    setTimeout(() => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 220);
    }, duration);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function formatTime(timestamp) {
    if (!timestamp) return '';
    try {
      return new Date(timestamp).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  function applyTheme() {
    const mode = state?.theme || 'system';
    const scheme = mode === 'dark' || (mode === 'system' && systemDark.matches) ? 'dark' : 'light';
    document.documentElement.dataset.theme = scheme;
  }

  systemDark.addEventListener('change', () => {
    if ((state?.theme || 'system') === 'system') applyTheme();
  });

  function currentAddress() {
    if (!state) return null;
    return state.addresses.find((item) => item.id === state.selectedId) || null;
  }

  function setState(next) {
    if (!next) return;
    state = next;
    applyTheme();
    render();
  }

  function setHasUpdate(info) {
    hasUpdate = !!info;
    ui.appMenuDot.hidden = !hasUpdate;
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.idleText) button.dataset.idleText = button.textContent || '';
      button.disabled = true;
      button.textContent = busyText;
    } else {
      button.disabled = false;
      if (button.dataset.idleText) {
        button.textContent = button.dataset.idleText;
        delete button.dataset.idleText;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Main view
  // ---------------------------------------------------------------------------

  function hideWebError() {
    ui.webError.hidden = true;
  }

  function showWebError(message) {
    ui.webErrorText.textContent = message;
    ui.webError.hidden = false;
  }

  function describeLoadError(event) {
    const hints = {
      '-7': '连接超时',
      '-100': '页面无法访问',
      '-102': '连接被拒绝',
      '-105': '无法解析地址',
      '-106': '网络不可用',
      '-118': '连接超时',
      '-201': '服务器证书无效',
      '-202': '服务器证书无效',
      '-501': '证书验证失败',
    };
    const hint = hints[String(event.errorCode)] || event.errorDescription || '未知错误';
    const detail = event.errorDescription ? `（${event.errorDescription}）` : '';
    const url = event.validatedURL ? `\n${event.validatedURL}` : '';
    return `${hint}${detail}${url}`;
  }

  function render() {
    const current = currentAddress();
    if (!current) {
      ui.setupView.hidden = false;
      ui.browserView.hidden = true;
      ui.refreshBtn.disabled = true;
      document.title = 'DSH';
      mountedAddressId = null;
      mountedUrl = null;
      return;
    }

    ui.setupView.hidden = true;
    ui.browserView.hidden = false;
    ui.refreshBtn.disabled = false;
    document.title = current.name ? `${current.name} - DSH` : 'DSH';

    const previousId = mountedAddressId;
    const previousUrl = mountedUrl;
    if (previousId !== current.id || previousUrl !== current.url) {
      mountedAddressId = current.id;
      mountedUrl = current.url;
      hideWebError();
      ui.webLoading.hidden = false;
      if (previousUrl === current.url) {
        ui.webview.reload();
      } else {
        ui.webview.src = current.url;
      }
    }
  }

  function reloadCurrent() {
    if (!currentAddress()) {
      showToast('还没有连接 DSH');
      return;
    }
    hideWebError();
    ui.webview.reload();
  }

  async function handleSetupSubmit(event) {
    event.preventDefault();
    if (setupBusy) return;
    ui.setupError.hidden = true;
    const url = ui.setupUrl.value.trim();
    if (!url) {
      ui.setupError.textContent = '请输入 DSH Web 地址';
      ui.setupError.hidden = false;
      ui.setupUrl.focus();
      return;
    }
    setupBusy = true;
    setButtonBusy(ui.setupSubmit, true, '连接中…');
    try {
      const next = await desktop.addAddress({
        url,
        name: ui.setupName.value,
        password: ui.setupPassword.value,
      });
      ui.setupPassword.value = '';
      setState(next);
      showToast('已保存并连接');
    } catch (error) {
      ui.setupError.textContent = formatError(error);
      ui.setupError.hidden = false;
    } finally {
      setupBusy = false;
      setButtonBusy(ui.setupSubmit, false);
    }
  }

  // ---------------------------------------------------------------------------
  // Modal infrastructure
  // ---------------------------------------------------------------------------

  function closeModal() {
    if (currentModal) currentModal.close();
  }

  function openModal({ title, subtitle, width = 560, body, onClose, allowOutsideClose = true }) {
    closeModal();
    const node = el('div', { class: 'modal-backdrop' });
    const panel = el('div', { class: 'modal-panel', role: 'dialog', 'aria-modal': 'true' });
    if (width) panel.style.width = `min(${width}px, 100%)`;
    const header = el(
      'div',
      { class: 'modal-header' },
      el(
        'div',
        { class: 'modal-titles' },
        el('h2', { class: 'modal-title', text: title }),
        subtitle ? el('p', { class: 'modal-subtitle', text: subtitle }) : null,
      ),
    );
    let closed = false;
    const modal = { node, panel, body: null, close: null };
    const close = () => {
      if (closed) return;
      closed = true;
      if (currentModal === modal) currentModal = null;
      try {
        onClose?.();
      } catch (error) {
        console.error(error);
      }
      document.removeEventListener('keydown', keyHandler);
      node.remove();
    };
    modal.close = close;

    header.append(
      el('button', { class: 'modal-close', type: 'button', 'aria-label': '关闭', title: '关闭', onclick: close }, '×'),
    );
    const bodyWrap = el('div', { class: 'modal-body' }, body);
    modal.body = bodyWrap;
    panel.append(header, bodyWrap);
    node.append(panel);
    ui.modalRoot.append(node);
    currentModal = modal;

    const keyHandler = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener('keydown', keyHandler);
    if (allowOutsideClose) {
      node.addEventListener('mousedown', (event) => {
        if (event.target === node) close();
      });
    }

    requestAnimationFrame(() => {
      const focusTarget =
        panel.querySelector('[data-autofocus]') ||
        panel.querySelector('input:not([type="hidden"]):not([disabled]), textarea, select');
      if (focusTarget) {
        try {
          focusTarget.focus();
          if (focusTarget.select && focusTarget.type !== 'password') focusTarget.select();
        } catch {
          // Focus is a convenience.
        }
      } else {
        try {
          panel.tabIndex = -1;
          panel.focus();
        } catch {
          // Focus is a convenience.
        }
      }
    });

    return modal;
  }

  function passwordField({ id, label, placeholder, autocomplete = 'off' }) {
    const input = el('input', {
      id,
      type: 'password',
      placeholder,
      autocomplete,
      spellcheck: 'false',
    });
    const toggle = el(
      'button',
      {
        class: 'eye-button',
        type: 'button',
        'data-password-toggle': id,
        'aria-label': '显示密码',
      },
      '显示',
    );
    return el(
      'div',
      { class: 'field' },
      el('label', { for: id, text: label }),
      el('div', { class: 'password-wrap' }, input, toggle),
    );
  }

  // ---------------------------------------------------------------------------
  // 登录管理
  // ---------------------------------------------------------------------------

  function openLoginManager(options = {}) {
    let addFormVisible = !!options.add || !currentAddress();
    const body = el('div');

    const modal = openModal({
      title: '登录管理',
      subtitle: '管理 DSH 连接、自动登录密码与退出登录',
      width: 580,
      body,
      onClose: () => undefined,
    });

    function renderManager() {
      body.replaceChildren();
      const current = currentAddress();

      body.append(el('div', { class: 'section-label', text: '连接' }));
      const list = el('div', { class: 'address-list' });
      if (state.addresses.length === 0) {
        list.append(el('div', { class: 'empty-state', text: '还没有保存 DSH 地址' }));
      }
      for (const item of state.addresses) {
        const active = item.id === state.selectedId;
        const selectButton = el(
          'button',
          {
            class: 'address-select',
            type: 'button',
            title: active ? '当前连接' : '切换到这个地址',
            onclick: async () => {
              if (item.id === state.selectedId) {
                closeModal();
                return;
              }
              const next = await desktop.selectAddress(item.id);
              closeModal();
              setState(next);
              showToast(`已切换到 ${item.name}`);
            },
          },
          el('span', { class: 'radio' }),
          el(
            'span',
            { class: 'address-text' },
            el(
              'span',
              { class: 'address-name' },
              item.name,
              active ? el('span', { class: 'badge-current', text: '当前' }) : null,
            ),
            el('span', { class: 'address-url', text: item.url }),
          ),
        );
        const removeButton = el(
          'button',
          {
            class: 'icon-text-btn',
            type: 'button',
            title: '删除连接',
            onclick: async () => {
              const confirmed = await desktop.confirm({
                message: `删除连接「${item.name}」？`,
                detail: '会同时清除本机保存的这个地址的自动登录密码。',
                confirmLabel: '删除',
                danger: true,
              });
              if (!confirmed) return;
              const next = await desktop.removeAddress(item.id);
              setState(next);
              if (!currentAddress()) {
                closeModal();
                showToast('连接已删除');
                return;
              }
              renderManager();
              showToast('连接已删除');
            },
          },
          '删除',
        );
        list.append(el('div', { class: `address-row${active ? ' active' : ''}` }, selectButton, removeButton));
      }
      body.append(list);

      body.append(
        el(
          'button',
          {
            class: 'btn btn-secondary add-address-toggle',
            type: 'button',
            onclick: () => {
              addFormVisible = !addFormVisible;
              renderManager();
            },
          },
          addFormVisible ? '收起添加' : '＋ 添加 DSH 地址',
        ),
      );

      if (addFormVisible) {
        const urlInput = el('input', {
          id: 'add-url',
          type: 'url',
          placeholder: 'https://your-dsh.example.com',
          autocomplete: 'off',
          spellcheck: 'false',
          'data-autofocus': !current ? '' : undefined,
        });
        const nameInput = el('input', {
          id: 'add-name',
          type: 'text',
          placeholder: '名称（可选）',
          autocomplete: 'off',
          spellcheck: 'false',
        });
        const password = passwordField({
          id: 'add-password',
          label: '登录密码 / 登录令牌（可选）',
          placeholder: '登录密码或粘贴登录令牌 / 登录链接',
        });
        const errorNode = el('p', { class: 'form-error', hidden: true });
        const submitButton = el('button', { class: 'btn btn-primary', type: 'submit' }, '保存并连接');
        const cancelButton = el(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: () => {
              addFormVisible = false;
              renderManager();
            },
          },
          '取消',
        );
        const form = el(
          'form',
          {
            class: 'add-form',
            onsubmit: async (event) => {
              event.preventDefault();
              errorNode.hidden = true;
              const url = urlInput.value.trim();
              if (!url) {
                errorNode.textContent = '请输入 DSH Web 地址';
                errorNode.hidden = false;
                urlInput.focus();
                return;
              }
              setButtonBusy(submitButton, true, '连接中…');
              try {
                const next = await desktop.addAddress({
                  url,
                  name: nameInput.value,
                  password: password.value,
                });
                closeModal();
                setState(next);
                showToast('已保存并连接');
              } catch (error) {
                errorNode.textContent = formatError(error);
                errorNode.hidden = false;
                setButtonBusy(submitButton, false);
              }
            },
          },
          el('div', { class: 'field' }, el('label', { for: 'add-url', text: 'DSH Web 地址' }), urlInput),
          el('div', { class: 'field' }, el('label', { for: 'add-name', text: '名称（可选）' }), nameInput),
          password,
          errorNode,
          el('div', { class: 'form-actions' }, submitButton, cancelButton),
        );
        body.append(form);
      }

      if (current) {
        body.append(el('div', { class: 'section-label', text: '自动登录' }));
        const saved = !!state.hasSecret[current.id];
        body.append(
          el(
            'div',
            { class: 'login-status' },
            el('span', { class: `status-dot${saved ? ' on' : ''}` }),
            saved ? '已保存（仅本机）· 登录过期时自动登录' : '未保存 · 登录过期时需要手动登录',
          ),
        );

        const usernameInput = el('input', {
          id: 'login-username',
          type: 'text',
          placeholder: '网页登录页有账号输入框时填写',
          autocomplete: 'off',
          spellcheck: 'false',
          value: state.usernames?.[current.id] || '',
        });
        const password = passwordField({
          id: 'login-password',
          label: `登录密码 / 登录令牌${saved ? '（已保存，输入新值可替换）' : ''}`,
          placeholder: saved ? '已保存 • 输入新密码以替换' : '输入密码或粘贴登录令牌 / 登录链接',
        });
        const errorNode = el('p', { class: 'form-error', hidden: true });
        const saveButton = el('button', { class: 'btn btn-primary', type: 'submit' }, '保存');
        const clearButton = saved
          ? el(
              'button',
              {
                class: 'btn btn-ghost',
                type: 'button',
                onclick: async () => {
                  const confirmed = await desktop.confirm({
                    message: '清除登录密码？',
                    detail: '会删除本机保存的登录密码，之后登录过期需要手动登录。',
                    confirmLabel: '清除',
                    danger: true,
                  });
                  if (!confirmed) return;
                  const next = await desktop.clearLogin(current.id);
                  setState(next);
                  renderManager();
                  showToast('已清除登录密码');
                },
              },
              '清除',
            )
          : null;
        const form = el(
          'form',
          {
            class: 'login-form',
            onsubmit: async (event) => {
              event.preventDefault();
              errorNode.hidden = true;
              const passwordInput = document.getElementById('login-password');
              const passwordValue = passwordInput ? passwordInput.value.trim() : '';
              if (!saved && !passwordValue) {
                errorNode.textContent = '请输入登录密码或登录令牌';
                errorNode.hidden = false;
                if (passwordInput) passwordInput.focus();
                return;
              }
              setButtonBusy(saveButton, true, '保存中…');
              try {
                const next = await desktop.saveLogin({
                  addressId: current.id,
                  password: passwordValue || null,
                  username: usernameInput.value,
                });
                setState(next);
                renderManager();
                showToast('登录密码已保存');
              } catch (error) {
                errorNode.textContent = formatError(error);
                errorNode.hidden = false;
                setButtonBusy(saveButton, false);
              }
            },
          },
          el('div', { class: 'field' }, el('label', { for: 'login-username', text: '账号（可选）' }), usernameInput),
          password,
          errorNode,
          el('div', { class: 'form-actions' }, saveButton, clearButton),
        );
        body.append(form);
        body.append(
          el(
            'p',
            { class: 'notice' },
            '密码只保存在本机，不会上传到云端或同步；保存后只在当前这个 DSH 地址的登录页自动填写并提交。若 DSH 要求登录令牌，可粘贴带 ?token= 的登录链接。',
          ),
        );

        body.append(
          el(
            'div',
            { class: 'logout-row' },
            el(
              'button',
              {
                class: 'btn btn-danger',
                type: 'button',
                onclick: async () => {
                  const confirmed = await desktop.confirm({
                    message: '退出登录？',
                    detail: '会退出当前 DSH 地址的登录状态，并清除本机保存的自动登录密码；已保存的地址不会删除。',
                    confirmLabel: '退出登录',
                    danger: true,
                  });
                  if (!confirmed) return;
                  const next = await desktop.logout();
                  closeModal();
                  setState(next);
                  reloadCurrent();
                  showToast('已退出登录');
                },
              },
              '退出登录',
            ),
          ),
        );
      }
    }

    renderManager();
    return modal;
  }

  // ---------------------------------------------------------------------------
  // 更新
  // ---------------------------------------------------------------------------

  function openUpdateModal() {
    let stage = 'checking';
    let info = null;
    let error = null;
    let errorKind = 'check';
    let progress = null;
    let attempt = null;
    let source = 'github';
    let destroyed = false;

    const body = el('div', { class: 'update-body' });
    const modal = openModal({
      title: '更新',
      subtitle: '检查并安装 DSH Web Phone 桌面版更新',
      width: 560,
      body,
      onClose: () => {
        destroyed = true;
        offProgress();
        offAttempt();
        if (stage === 'downloading') {
          void desktop.update.cancel().catch(() => undefined);
        }
      },
    });

    const offProgress = desktop.update.onProgress((payload) => {
      if (destroyed || stage !== 'downloading') return;
      progress = payload;
      render();
    });
    const offAttempt = desktop.update.onAttempt((payload) => {
      if (destroyed || stage !== 'downloading') return;
      attempt = payload;
      render();
    });

    async function installNow() {
      try {
        await desktop.update.install();
      } catch (err) {
        stage = 'error';
        error = formatError(err);
        errorKind = 'install';
        render();
      }
    }

    function progressBar(percent) {
      const value = Math.max(0, Math.min(1, Number(percent) || 0));
      return el(
        'div',
        { class: 'progress' },
        el('span', { class: 'progress-fill', style: { width: `${Math.round(value * 100)}%` } }),
      );
    }

    function render() {
      body.replaceChildren();
      if (stage === 'checking') {
        body.append(el('div', { class: 'update-checking' }, el('span', { class: 'spinner' }), '正在检查更新…'));
        return;
      }
      if (stage === 'latest') {
        body.append(
          el('div', { class: 'update-version', text: '已是最新版本' }),
          el('p', { class: 'update-info', text: `当前版本 v${appInfo.version}` }),
          el(
            'div',
            { class: 'update-actions' },
            el('button', { class: 'btn btn-secondary', type: 'button', onclick: () => void checkNow() }, '重新检查'),
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => closeModal() }, '关闭'),
          ),
        );
        return;
      }
      if (stage === 'available' && info) {
        body.append(
          el('div', { class: 'update-version', text: `发现新版本 v${info.version || info.tag}` }),
          el('div', { class: 'update-notes', text: info.notes || '暂无更新说明。' }),
          el(
            'p',
            { class: 'update-info' },
            `安装包大小：${formatBytes(info.exe.size)} · 当前版本 v${appInfo.version}`,
          ),
          el(
            'div',
            { class: 'update-actions' },
            el('button', { class: 'btn btn-primary', type: 'button', onclick: () => void startDownload('github') }, 'GitHub 下载'),
            el('button', { class: 'btn btn-secondary', type: 'button', onclick: () => void startDownload('cn') }, '国内源下载'),
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => void desktop.openExternal(info.pageUrl) }, '查看发布页'),
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => closeModal() }, '稍后'),
          ),
        );
        return;
      }
      if (stage === 'downloading' && info) {
        const percent = progress?.percent ?? 0;
        const total = progress?.total ?? info.exe.size;
        const received = progress?.received ?? 0;
        body.append(
          el('div', { class: 'update-version', text: `正在下载 v${info.version || info.tag}…` }),
          progressBar(percent),
          el(
            'p',
            { class: 'update-info' },
            progress
              ? `${Math.round(percent * 100)}% · ${formatBytes(received)}${total ? ` / ${formatBytes(total)}` : ''}`
              : '准备下载…',
          ),
          attempt && attempt.total > 1
            ? el('p', { class: 'update-info', text: `线路 ${attempt.attempt}/${attempt.total}` })
            : null,
          el(
            'div',
            { class: 'update-actions' },
            el(
              'button',
              {
                class: 'btn btn-secondary',
                type: 'button',
                onclick: () => {
                  void desktop.update.cancel().catch(() => undefined);
                },
              },
              '取消下载',
            ),
          ),
        );
        return;
      }
      if (stage === 'downloaded' && info) {
        body.append(
          el('div', { class: 'update-version', text: '更新已下载' }),
          el(
            'p',
            { class: 'update-info' },
            `v${info.version || info.tag} 更新已下载。点击后会自动完成更新并重新打开应用（${
              info.target === 'portable' ? '便携版将原位替换自身程序' : '安装版将静默更新，无需重新安装'
            }）。`,
          ),
          el(
            'div',
            { class: 'update-actions' },
            el(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onclick: () => void installNow(),
              },
              '立即更新并重启',
            ),
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => closeModal() }, '稍后'),
          ),
        );
        return;
      }
      if (stage === 'error') {
        body.append(
          el('div', { class: 'update-version', text: '更新失败' }),
          el('p', { class: 'form-error', text: error || '未知错误' }),
          el(
            'div',
            { class: 'update-actions' },
            el(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onclick: () => {
                  if (errorKind === 'download') void startDownload(source);
                  else if (errorKind === 'install') void installNow();
                  else void checkNow();
                },
              },
              errorKind === 'download' ? '重试下载' : errorKind === 'install' ? '重试更新' : '重新检查',
            ),
            info
              ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => void desktop.openExternal(info.pageUrl) }, '查看发布页')
              : null,
            el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => closeModal() }, '关闭'),
          ),
        );
      }
    }

    async function checkNow() {
      stage = 'checking';
      error = null;
      errorKind = 'check';
      render();
      try {
        const result = await desktop.update.check();
        if (destroyed) return;
        info = result;
        if (result) {
          stage = 'available';
          setHasUpdate(result);
        } else {
          stage = 'latest';
          setHasUpdate(null);
        }
      } catch (err) {
        if (destroyed) return;
        stage = 'error';
        error = formatError(err);
        errorKind = 'check';
      }
      render();
    }

    async function startDownload(nextSource) {
      if (stage === 'downloading') return;
      source = nextSource;
      stage = 'downloading';
      progress = null;
      attempt = null;
      error = null;
      render();
      try {
        const result = await desktop.update.download(source);
        if (destroyed) return;
        if (result?.cancelled) {
          stage = 'available';
          progress = null;
          attempt = null;
          render();
          return;
        }
        stage = 'downloaded';
        progress = { percent: 1 };
        render();
      } catch (err) {
        if (destroyed) return;
        stage = 'error';
        error = formatError(err);
        errorKind = 'download';
        render();
      }
    }

    void checkNow();
    return modal;
  }

  // ---------------------------------------------------------------------------
  // 下载记录
  // ---------------------------------------------------------------------------

  function openDownloadsModal() {
    let list = [];
    let loaded = false;
    let error = null;
    const body = el('div');
    let unsubscribe = () => undefined;

    const modal = openModal({
      title: '下载记录',
      subtitle: '查看在 DSH 网页中下载的文件',
      width: 620,
      body,
      onClose: () => unsubscribe(),
    });

    unsubscribe = desktop.downloads.onChanged((next) => {
      list = Array.isArray(next) ? next : [];
      loaded = true;
      renderList();
    });

    function renderList() {
      body.replaceChildren();
      if (!loaded) {
        body.append(el('div', { class: 'update-checking' }, el('span', { class: 'spinner' }), '正在读取下载记录…'));
        return;
      }
      if (error) {
        body.append(el('p', { class: 'form-error', text: error }));
      }
      const toolbar = el(
        'div',
        { class: 'downloads-toolbar' },
        el('span', { text: `共 ${list.length} 条记录` }),
        list.length > 0
          ? el(
              'button',
              {
                class: 'btn btn-ghost btn-sm',
                type: 'button',
                onclick: async () => {
                  const confirmed = await desktop.confirm({
                    message: '清空下载记录？',
                    detail: '只会清除记录，不会删除已下载的文件。',
                    confirmLabel: '清空',
                  });
                  if (!confirmed) return;
                  await desktop.downloads.clear();
                },
              },
              '清空记录',
            )
          : null,
      );
      body.append(toolbar);

      if (list.length === 0) {
        body.append(
          el(
            'div',
            { class: 'empty-state' },
            '暂无下载记录',
            el('br'),
            '在 DSH 网页中下载的文件会显示在这里',
          ),
        );
        return;
      }

      const labels = {
        progressing: '下载中',
        completed: '已完成',
        cancelled: '已取消',
        interrupted: '已中断',
      };

      for (const entry of list) {
        const received = Number(entry.receivedBytes) || 0;
        const total = Number(entry.totalBytes) || 0;
        const percent = total > 0 ? Math.min(1, received / total) : 0;
        const info = el(
          'div',
          { class: 'download-info' },
          el('div', { class: 'download-name', text: entry.filename || 'download' }),
          el(
            'div',
            { class: 'download-meta' },
            [
              entry.state === 'progressing'
                ? `${labels[entry.state]} · ${formatBytes(received)}${total ? ` / ${formatBytes(total)}` : ''}`
                : `${labels[entry.state] || entry.state} · ${formatBytes(total || received)}`,
              formatTime(entry.startedAt),
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        );
        if (entry.state === 'progressing') {
          info.append(
            el(
              'div',
              { class: 'progress' },
              el('span', { class: 'progress-fill', style: { width: `${Math.round(percent * 100)}%` } }),
            ),
          );
        }
        const actions = el('div', { class: 'download-actions' });
        if (entry.state === 'completed') {
          actions.append(
            el(
              'button',
              {
                class: 'btn btn-ghost btn-sm',
                type: 'button',
                onclick: () => desktop.downloads.open(entry.id),
              },
              '打开',
            ),
            el(
              'button',
              {
                class: 'btn btn-ghost btn-sm',
                type: 'button',
                onclick: () => desktop.downloads.reveal(entry.id),
              },
              '文件夹',
            ),
          );
        }
        actions.append(
          el(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              title: '删除这条记录（不删除文件）',
              onclick: () => desktop.downloads.remove(entry.id),
            },
            '删除',
          ),
        );
        body.append(el('div', { class: 'download-row' }, info, actions));
      }
    }

    renderList();
    void (async () => {
      try {
        list = await desktop.downloads.list();
        loaded = true;
      } catch (err) {
        error = formatError(err);
        loaded = true;
      }
      renderList();
    })();
    return modal;
  }

  // ---------------------------------------------------------------------------
  // 关于
  // ---------------------------------------------------------------------------

  function openAboutModal() {
    const body = el(
      'div',
      { class: 'about' },
      el('img', { class: 'about-logo', src: '../assets/icon.png', alt: '', draggable: 'false' }),
      el('h2', { class: 'about-name', text: 'DSH Web Phone' }),
      el('p', { class: 'about-version', text: `桌面版 v${appInfo.version}` }),
      el(
        'p',
        { class: 'about-desc' },
        '把 DeepSeek Harness Web 端装进 Windows 桌面外壳。输入你自己的 DSH Web 地址（局域网、公网或 Lucky 等反向代理），登录后就能在桌面使用 DSH。',
      ),
      el(
        'div',
        { class: 'about-actions' },
        el(
          'button',
          {
            class: 'btn btn-secondary',
            type: 'button',
            onclick: () => desktop.openExternal(appInfo.repoUrl),
          },
          'GitHub 仓库',
        ),
        el(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onclick: () => {
              closeModal();
              openUpdateModal();
            },
          },
          '检查更新',
        ),
        el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => closeModal() }, '关闭'),
      ),
    );
    openModal({ title: '关于', subtitle: 'DSH Web Phone 桌面版', width: 440, body });
  }

  // ---------------------------------------------------------------------------
  // Global event wiring
  // ---------------------------------------------------------------------------

  function bindEvents() {
    ui.setupForm.addEventListener('submit', handleSetupSubmit);
    for (const input of [ui.setupUrl, ui.setupName, ui.setupPassword]) {
      input.addEventListener('input', () => {
        ui.setupError.hidden = true;
      });
    }

    ui.appMenuBtn.addEventListener('click', async () => {
      try {
        const rect = ui.appMenuBtn.getBoundingClientRect();
        await desktop.popupAppMenu(rect.left, rect.bottom);
      } catch (error) {
        handleUiError(error);
      }
    });
    ui.refreshBtn.addEventListener('click', reloadCurrent);

    ui.winMin.addEventListener('click', () => desktop.windowControls.minimize());
    ui.winMax.addEventListener('click', () => desktop.windowControls.toggleMaximize());
    ui.winClose.addEventListener('click', () => desktop.windowControls.close());
    ui.titlebarDrag.addEventListener('dblclick', () => desktop.windowControls.toggleMaximize());

    ui.webErrorRetry.addEventListener('click', reloadCurrent);
    ui.webErrorLogin.addEventListener('click', () => openLoginManager());

    desktop.downloads.onCompleted((entry) => {
      if (!entry) return;
      const name = entry.filename ? String(entry.filename) : '文件';
      showToast(`下载成功：${name}`, false, true, 4500);
    });

    ui.webview.addEventListener('did-start-loading', () => {
      ui.loadingBar.hidden = false;
      ui.webLoading.hidden = false;
      hideWebError();
    });
    ui.webview.addEventListener('did-stop-loading', () => {
      ui.loadingBar.hidden = true;
      ui.webLoading.hidden = true;
    });
    ui.webview.addEventListener('did-fail-load', (event) => {
      if (event.isMainFrame === false) return;
      if (event.errorCode === -3) return;
      ui.loadingBar.hidden = true;
      ui.webLoading.hidden = true;
      showWebError(describeLoadError(event));
    });

    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-password-toggle]') : null;
      if (!target) return;
      const input = document.getElementById(target.dataset.passwordToggle || '');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      target.textContent = show ? '隐藏' : '显示';
      target.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    });

    desktop.windowControls.onMaximizedChange((maximized) => {
      document.body.classList.toggle('is-maximized', !!maximized);
      ui.winMax.setAttribute('aria-label', maximized ? '还原' : '最大化');
      ui.winMax.title = maximized ? '还原' : '最大化';
    });

    desktop.onThemeChanged((mode) => {
      state.theme = mode === 'light' || mode === 'dark' ? mode : 'system';
      applyTheme();
    });

    const commands = {
      'open-login': () => openLoginManager(),
      'open-update': () => openUpdateModal(),
      'open-downloads': () => openDownloadsModal(),
      'open-about': () => openAboutModal(),
    };
    desktop.onCommand((command) => {
      try {
        if (commands[command]) commands[command]();
      } catch (error) {
        handleUiError(error);
      }
    });
  }

  async function checkSilentUpdate() {
    try {
      const info = await desktop.update.check();
      if (info) setHasUpdate(info);
    } catch {
      // Silent update check failures do not interrupt the app.
    }
  }

  async function init() {
    bindEvents();
    try {
      const [info, initial, maximized] = await Promise.all([
        desktop.appInfo(),
        desktop.getState(),
        desktop.windowControls.isMaximized(),
      ]);
      appInfo = { ...appInfo, ...info };
      state = initial;
      document.body.classList.toggle('is-maximized', !!maximized);
      ui.winMax.setAttribute('aria-label', maximized ? '还原' : '最大化');
      ui.winMax.title = maximized ? '还原' : '最大化';
      applyTheme();
      render();
      if (!currentAddress()) {
        setTimeout(() => {
          try {
            ui.setupUrl.focus();
          } catch {
            // Ignore focus failures.
          }
        }, 80);
      }
      setTimeout(() => {
        void checkSilentUpdate();
      }, 1800);
    } catch (error) {
      console.error(error);
      ui.setupView.hidden = false;
      ui.setupError.textContent = formatError(error);
      ui.setupError.hidden = false;
    }
  }

  void init();
})();
