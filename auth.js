/**
 * auth.js — Hệ thống tạo tài khoản, lưu tài khoản, đăng nhập & đăng xuất
 * Hỗ trợ 5 phương thức: Google, Microsoft, GitHub, Facebook và E-mail.
 *
 * Hỗ trợ:
 * 1) Cấu hình OAuth thật (điền clientId vào OAUTH_CONFIG để chuyển hướng tới trang OAuth chính thức).
 * 2) Cửa sổ chọn/đăng nhập theo giao diện chuẩn từng nhà cung cấp (Google, Facebook, Microsoft, GitHub)
 *    khi chưa cấu hình Client ID, giúp người dùng trải nghiệm & lưu tài khoản ngay lập tức.
 */
(function () {
  "use strict";

  const USERS_KEY = "tracuunguyento_users_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";

  // Điền Client ID thật nếu bạn triển khai OAuth production (để trống = dùng cửa sổ chọn tài khoản cục bộ)
  const OAUTH_CONFIG = {
    google: {
      clientId: "",
      authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      scope: "openid email profile"
    },
    facebook: {
      clientId: "",
      authUrl: "https://www.facebook.com/v19.0/dialog/oauth",
      scope: "email,public_profile"
    },
    microsoft: {
      clientId: "",
      authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
      scope: "openid email profile"
    },
    github: {
      clientId: "",
      authUrl: "https://github.com/login/oauth/authorize",
      scope: "read:user user:email"
    }
  };

  const PROVIDERS = {
    email: {
      label: "E-mail",
      color: "linear-gradient(135deg, #0284c7, #4f46e5)",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`
    },
    google: {
      label: "Google",
      color: "linear-gradient(135deg, #EA4335, #FBBC05)",
      svg: `<svg width="28" height="28" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/><path fill="#34A853" d="M3.3 7.5l3.2 2.3C7.4 7.7 9.5 6.1 12 6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 8.2 2.2 4.9 4.4 3.3 7.5z"/><path fill="#FBBC05" d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.8 19.6 8.1 21.8 12 21.8z"/><path fill="#4285F4" d="M21.4 12.2c0-.7-.1-1.3-.2-2H12v3.9h5.4c-.3 1.3-1 2.4-2 3.1l3 2.5c1.8-1.6 3-4.1 3-7.5z"/></svg>`
    },
    microsoft: {
      label: "Microsoft",
      color: "linear-gradient(135deg, #00A4EF, #7FBA00)",
      svg: `<svg width="26" height="26" viewBox="0 0 24 24"><rect x="2" y="2" width="9.5" height="9.5" fill="#F25022"/><rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00"/><rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF"/><rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900"/></svg>`
    },
    github: {
      label: "GitHub",
      color: "linear-gradient(135deg, #334155, #0f172a)",
      svg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="#24292f"><path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.25C22 6.59 17.52 2 12 2z"/></svg>`
    },
    facebook: {
      label: "Facebook",
      color: "linear-gradient(135deg, #1877F2, #3b82f6)",
      svg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="#1877F2"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z"/></svg>`
    }
  };

  let activeAuthTab = "login";
  let activeProvider = null;
  let toastTimer = null;

  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(userId) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      userId,
      loginAt: new Date().toISOString()
    }));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function getCurrentUser() {
    const session = loadSession();
    if (!session || !session.userId) return null;
    const users = loadUsers();
    return users.find((u) => u.id === session.userId) || null;
  }

  async function hashPassword(password) {
    const salted = `ntvt_salt_2026::${password}`;
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== "undefined") {
      try {
        const buf = new TextEncoder().encode(salted);
        const digest = await window.crypto.subtle.digest("SHA-256", buf);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      } catch {
        // Fallback below for non-secure contexts
      }
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < salted.length; i++) {
      const c = salted.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return `fb_${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
  }

  function getInitials(name) {
    const clean = (name || "U").trim();
    if (!clean) return "U";
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
  }

  function formatDateVi(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return iso;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(message) {
    const toast = document.getElementById("authToast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3400);
  }

  function setAlert(boxId, message, isSuccess = false) {
    const box = document.getElementById(boxId);
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      box.classList.remove("success");
      return;
    }
    box.textContent = message;
    box.classList.toggle("success", isSuccess);
    box.hidden = false;
  }

  function updateHeaderUI() {
    const user = getCurrentUser();
    const openBtn = document.getElementById("authOpenBtn");
    const userMenu = document.getElementById("authUserMenu");
    const dropdown = document.getElementById("authDropdown");
    const trigger = document.getElementById("authUserTrigger");

    if (!openBtn || !userMenu) return;

    if (!user) {
      openBtn.hidden = false;
      userMenu.hidden = true;
      if (dropdown) dropdown.hidden = true;
      if (trigger) trigger.setAttribute("aria-expanded", "false");
      return;
    }

    openBtn.hidden = true;
    userMenu.hidden = false;

    const providerInfo = PROVIDERS[user.provider] || PROVIDERS.email;
    const initials = getInitials(user.name);

    const headerAvatar = document.getElementById("authHeaderAvatar");
    const headerName = document.getElementById("authHeaderName");
    const headerProvider = document.getElementById("authHeaderProvider");
    const dropAvatar = document.getElementById("authDropdownAvatar");
    const dropName = document.getElementById("authDropdownName");
    const dropEmail = document.getElementById("authDropdownEmail");
    const dropProvider = document.getElementById("authDropdownProvider");

    if (headerAvatar) {
      headerAvatar.textContent = initials;
      headerAvatar.style.background = providerInfo.color;
    }
    if (headerName) headerName.textContent = user.name;
    if (headerProvider) headerProvider.textContent = providerInfo.label;

    if (dropAvatar) {
      dropAvatar.textContent = initials;
      dropAvatar.style.background = providerInfo.color;
    }
    if (dropName) dropName.textContent = user.name;
    if (dropEmail) dropEmail.textContent = user.email;
    if (dropProvider) dropProvider.textContent = `Đăng nhập qua ${providerInfo.label}`;
  }

  function openAuthModal(defaultTab = "login") {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    closeDropdown();
    showMainAuthView();
    switchAuthTab(defaultTab);
    setAlert("authAlertBox", "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeAuthModal() {
    const modal = document.getElementById("authModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function switchAuthTab(tab) {
    activeAuthTab = tab === "register" ? "register" : "login";
    const tabLogin = document.getElementById("authTabLogin");
    const tabRegister = document.getElementById("authTabRegister");
    const loginForm = document.getElementById("authLoginForm");
    const regForm = document.getElementById("authRegisterForm");

    tabLogin?.classList.toggle("active", activeAuthTab === "login");
    tabRegister?.classList.toggle("active", activeAuthTab === "register");
    tabLogin?.setAttribute("aria-selected", activeAuthTab === "login" ? "true" : "false");
    tabRegister?.setAttribute("aria-selected", activeAuthTab === "register" ? "true" : "false");

    if (loginForm) loginForm.hidden = activeAuthTab !== "login";
    if (regForm) regForm.hidden = activeAuthTab !== "register";
    setAlert("authAlertBox", "");
  }

  function showMainAuthView() {
    activeProvider = null;
    const dialog = document.querySelector("#authModal .auth-dialog");
    if (dialog) {
      dialog.classList.remove("provider-theme-google", "provider-theme-facebook", "provider-theme-microsoft", "provider-theme-github");
    }
    const mainView = document.getElementById("authMainView");
    const providerView = document.getElementById("authProviderView");
    if (mainView) mainView.hidden = false;
    if (providerView) providerView.hidden = true;
    setAlert("authProviderAlertBox", "");
  }

  function completeProviderLogin(providerKey, name, email) {
    const users = loadUsers();
    const now = new Date().toISOString();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(name || "").trim();

    const existingIdx = users.findIndex(
      (u) => u.email.toLowerCase() === cleanEmail && u.provider === providerKey
    );

    let targetId;
    if (existingIdx !== -1) {
      users[existingIdx].name = cleanName;
      users[existingIdx].lastLoginAt = now;
      targetId = users[existingIdx].id;
    } else {
      const newUser = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        email: cleanEmail,
        provider: providerKey,
        passwordHash: null,
        createdAt: now,
        lastLoginAt: now
      };
      users.push(newUser);
      targetId = newUser.id;
    }

    saveUsers(users);
    loginUserById(targetId);
  }

  function buildBrandedProviderPopupHTML(providerKey) {
    const providerUsers = loadUsers().filter((u) => u.provider === providerKey);

    const themes = {
      google: {
        title: "Đăng nhập bằng Google",
        bg: "#f0f4f9",
        cardBg: "#ffffff",
        text: "#1f1f1f",
        sub: "#444746",
        accent: "#0b57d0",
        btnText: "#ffffff",
        border: "#dadce0",
        heading: "Chọn tài khoản",
        subtitle: "để tiếp tục tới <strong>Nguyên Tố Vũ Trụ</strong>",
        emailPlaceholder: "tenban@gmail.com",
        emailLabel: "E-mail Google (@gmail.com)",
        cta: "Tiếp tục với Google"
      },
      facebook: {
        title: "Đăng nhập bằng Facebook",
        bg: "#f0f2f5",
        cardBg: "#ffffff",
        text: "#1c1e21",
        sub: "#606770",
        accent: "#1877f2",
        btnText: "#ffffff",
        border: "#dddfe2",
        heading: "Đăng nhập bằng Facebook",
        subtitle: "Tiếp tục sử dụng <strong>Nguyên Tố Vũ Trụ</strong> bằng tài khoản Facebook",
        emailPlaceholder: "email-facebook@example.com",
        emailLabel: "E-mail tài khoản Facebook",
        cta: "Tiếp tục dưới tên bạn"
      },
      microsoft: {
        title: "Đăng nhập vào tài khoản Microsoft",
        bg: "#f3f3f3",
        cardBg: "#ffffff",
        text: "#1b1b1b",
        sub: "#5e5e5e",
        accent: "#0067b8",
        btnText: "#ffffff",
        border: "#d1d1d1",
        heading: "Chọn tài khoản Microsoft",
        subtitle: "Đăng nhập để tiếp tục tới <strong>Nguyên Tố Vũ Trụ</strong>",
        emailPlaceholder: "tenban@outlook.com",
        emailLabel: "E-mail Microsoft (Outlook / Hotmail / Live)",
        cta: "Tiếp theo"
      },
      github: {
        title: "Sign in to GitHub · Authorize",
        bg: "#0d1117",
        cardBg: "#161b22",
        text: "#f0f6fc",
        sub: "#8b949e",
        accent: "#238636",
        btnText: "#ffffff",
        border: "#30363d",
        heading: "Authorize Nguyên Tố Vũ Trụ",
        subtitle: "Chọn tài khoản GitHub hoặc nhập thông tin để ủy quyền đăng nhập",
        emailPlaceholder: "github-user@example.com",
        emailLabel: "GitHub E-mail",
        cta: "Authorize & Đăng nhập"
      }
    };

    const t = themes[providerKey] || themes.google;
    const p = PROVIDERS[providerKey];
    const accountsHtml = providerUsers
      .map((u) => `
        <button type="button" class="acct-item" data-uid="${escapeHtml(u.id)}">
          <div class="acct-av">${escapeHtml(getInitials(u.name))}</div>
          <div class="acct-meta">
            <strong>${escapeHtml(u.name)}</strong>
            <span>${escapeHtml(u.email)}</span>
          </div>
          <span class="acct-arrow">→</span>
        </button>
      `)
      .join("");

    return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(t.title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { background: ${t.bg}; color: ${t.text}; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 420px; background: ${t.cardBg}; border: 1px solid ${t.border}; border-radius: 16px; padding: 28px 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.12); }
    .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
    .brand-name { font-size: 1.05rem; font-weight: 700; }
    h1 { font-size: 1.32rem; font-weight: 700; margin-bottom: 6px; }
    .sub { font-size: 0.88rem; color: ${t.sub}; margin-bottom: 18px; line-height: 1.45; }
    .acct-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .acct-item { width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; border: 1px solid ${t.border}; background: transparent; color: ${t.text}; cursor: pointer; text-align: left; transition: background 0.15s; }
    .acct-item:hover { background: rgba(128,128,128,0.1); }
    .acct-av { width: 36px; height: 36px; border-radius: 50%; background: ${t.accent}; color: #fff; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .acct-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .acct-meta strong { font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acct-meta span { font-size: 0.78rem; color: ${t.sub}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acct-arrow { font-weight: 700; color: ${t.accent}; }
    .divider { font-size: 0.78rem; color: ${t.sub}; text-align: center; margin: 12px 0; text-transform: uppercase; letter-spacing: 0.04em; }
    .field { margin-bottom: 12px; }
    .field label { display: block; font-size: 0.8rem; font-weight: 600; margin-bottom: 5px; color: ${t.sub}; }
    .field input { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid ${t.border}; background: transparent; color: ${t.text}; font-size: 0.92rem; outline: none; }
    .field input:focus { border-color: ${t.accent}; box-shadow: 0 0 0 2px ${t.accent}33; }
    .err { color: #d93025; font-size: 0.82rem; margin-bottom: 10px; display: none; }
    .submit-btn { width: 100%; border: none; border-radius: 9px; padding: 11px 16px; font-size: 0.94rem; font-weight: 700; background: ${t.accent}; color: ${t.btnText}; cursor: pointer; margin-top: 4px; }
    .submit-btn:hover { filter: brightness(1.06); }
    .cancel-btn { width: 100%; border: none; background: transparent; color: ${t.sub}; font-size: 0.84rem; margin-top: 12px; cursor: pointer; padding: 6px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      ${p.svg}
      <span class="brand-name">${escapeHtml(p.label)}</span>
    </div>
    <h1>${escapeHtml(t.heading)}</h1>
    <p class="sub">${t.subtitle}</p>
    ${providerUsers.length ? `<div class="acct-list">${accountsHtml}</div><div class="divider">hoặc sử dụng tài khoản khác</div>` : ""}
    <div class="err" id="errBox"></div>
    <form id="oauthPopupForm">
      <div class="field">
        <label for="pName">Tên hiển thị của bạn</label>
        <input type="text" id="pName" placeholder="VD: Nguyễn Văn A" required />
      </div>
      <div class="field">
        <label for="pEmail">${escapeHtml(t.emailLabel)}</label>
        <input type="email" id="pEmail" placeholder="${escapeHtml(t.emailPlaceholder)}" required />
      </div>
      <button type="submit" class="submit-btn">${escapeHtml(t.cta)}</button>
    </form>
    <button type="button" class="cancel-btn" onclick="window.close()">Hủy và quay lại</button>
  </div>
  <script>
    document.querySelectorAll('.acct-item').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var uid = btn.getAttribute('data-uid');
        if (window.opener && typeof window.opener.__ntvtSelectSavedUser === 'function') {
          window.opener.__ntvtSelectSavedUser(uid);
        }
        window.close();
      });
    });
    document.getElementById('oauthPopupForm').addEventListener('submit', function(e) {
      e.preventDefault();
      var name = document.getElementById('pName').value.trim();
      var email = document.getElementById('pEmail').value.trim();
      var err = document.getElementById('errBox');
      if (name.length < 2) {
        err.textContent = 'Vui lòng nhập tên hiển thị (ít nhất 2 ký tự).';
        err.style.display = 'block';
        return;
      }
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email)) {
        err.textContent = 'Địa chỉ E-mail không hợp lệ.';
        err.style.display = 'block';
        return;
      }
      if (window.opener && typeof window.opener.__ntvtCompleteOAuth === 'function') {
        window.opener.__ntvtCompleteOAuth('${providerKey}', name, email);
      }
      window.close();
    });
  <\/script>
</body>
</html>`;
  }

  function launchProviderFlow(providerKey) {
    const cfg = OAUTH_CONFIG[providerKey];
    // 1. Nếu đã cấu hình Client ID thật -> chuyển hướng tới trang OAuth chính thức
    if (cfg && cfg.clientId) {
      const redirectUri = encodeURIComponent(window.location.origin + window.location.pathname);
      const url = `${cfg.authUrl}?client_id=${encodeURIComponent(cfg.clientId)}&redirect_uri=${redirectUri}&response_type=token&scope=${encodeURIComponent(cfg.scope)}&state=${encodeURIComponent(providerKey)}`;
      window.location.href = url;
      return;
    }

    // 2. Mở giao diện chọn/đăng nhập chuẩn từng nhà cung cấp (Google, Facebook, Microsoft, GitHub)
    openProviderView(providerKey);
  }

  function openProviderView(providerKey) {
    const provider = PROVIDERS[providerKey];
    if (!provider) return;
    activeProvider = providerKey;

    const dialog = document.querySelector("#authModal .auth-dialog");
    if (dialog) {
      dialog.classList.remove("provider-theme-google", "provider-theme-facebook", "provider-theme-microsoft", "provider-theme-github");
      dialog.classList.add(`provider-theme-${providerKey}`);
    }

    const providerTexts = {
      google: {
        title: "Chọn tài khoản Google",
        desc: "để tiếp tục tới Nguyên Tố Vũ Trụ",
        cta: "Tiếp tục với Google"
      },
      facebook: {
        title: "Đăng nhập bằng Facebook",
        desc: "Tiếp tục sử dụng Nguyên Tố Vũ Trụ bằng tài khoản Facebook của bạn",
        cta: "Tiếp tục với Facebook"
      },
      microsoft: {
        title: "Chọn tài khoản Microsoft",
        desc: "Đăng nhập để tiếp tục tới Nguyên Tố Vũ Trụ",
        cta: "Tiếp theo"
      },
      github: {
        title: "Authorize Nguyên Tố Vũ Trụ",
        desc: "Chọn tài khoản GitHub hoặc nhập thông tin để ủy quyền đăng nhập",
        cta: "Authorize & Đăng nhập"
      }
    };
    const pt = providerTexts[providerKey] || {
      title: `Đăng nhập với ${provider.label}`,
      desc: "Chọn tài khoản đã lưu hoặc liên kết tài khoản mới.",
      cta: `Tiếp tục với ${provider.label}`
    };

    const mainView = document.getElementById("authMainView");
    const providerView = document.getElementById("authProviderView");
    const iconLg = document.getElementById("authProviderIconLg");
    const title = document.getElementById("authProviderTitle");
    const desc = document.getElementById("authProviderDesc");
    const label = document.getElementById("oauthProviderLabel");
    const submitBtn = document.getElementById("oauthSubmitBtn");
    const savedList = document.getElementById("authSavedProviderList");

    if (mainView) mainView.hidden = true;
    if (providerView) providerView.hidden = false;
    if (iconLg) iconLg.innerHTML = provider.svg;
    if (title) title.textContent = pt.title;
    if (desc) desc.textContent = pt.desc;
    if (label) label.textContent = provider.label;
    if (submitBtn) submitBtn.textContent = pt.cta;

    setAlert("authProviderAlertBox", "");
    const form = document.getElementById("authProviderNewForm");
    form?.reset();

    if (savedList) {
      const providerUsers = loadUsers().filter((u) => u.provider === providerKey);
      if (providerUsers.length === 0) {
        savedList.innerHTML = "";
      } else {
        savedList.innerHTML = providerUsers
          .map((u) => `
            <div class="saved-account-card clickable" data-quick-login-id="${escapeHtml(u.id)}">
              <div class="saved-account-left">
                <div class="auth-avatar" style="background:${provider.color}">${escapeHtml(getInitials(u.name))}</div>
                <div class="saved-account-text">
                  <strong>${escapeHtml(u.name)}</strong>
                  <span>${escapeHtml(u.email)}</span>
                </div>
              </div>
              <span class="mini-pill-btn">Chọn tài khoản</span>
            </div>
          `)
          .join("");

        savedList.querySelectorAll("[data-quick-login-id]").forEach((card) => {
          card.addEventListener("click", () => {
            const uid = card.getAttribute("data-quick-login-id");
            loginUserById(uid);
          });
        });
      }
    }
  }

  function loginUserById(userId) {
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) return;

    users[idx].lastLoginAt = new Date().toISOString();
    saveUsers(users);
    saveSession(users[idx].id);
    updateHeaderUI();
    closeAuthModal();
    closeProfileModal();
    showToast(`Đã đăng nhập: ${users[idx].name} (${(PROVIDERS[users[idx].provider] || PROVIDERS.email).label})`);
    window.dispatchEvent(new Event("ntvt-auth-changed"));
  }

  function logout() {
    const user = getCurrentUser();
    clearSession();
    closeDropdown();
    closeProfileModal();
    updateHeaderUI();
    if (user) {
      showToast(`Đã đăng xuất khỏi tài khoản ${user.name}`);
    }
    window.dispatchEvent(new Event("ntvt-auth-changed"));
  }

  function closeDropdown() {
    const dropdown = document.getElementById("authDropdown");
    const trigger = document.getElementById("authUserTrigger");
    if (dropdown) dropdown.hidden = true;
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }

  function openProfileModal() {
    const user = getCurrentUser();
    if (!user) {
      openAuthModal("login");
      return;
    }
    closeDropdown();
    renderProfileModal();
    const modal = document.getElementById("accountProfileModal");
    if (modal) {
      modal.hidden = false;
      document.body.style.overflow = "hidden";
    }
  }

  function closeProfileModal() {
    const modal = document.getElementById("accountProfileModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function renderProfileModal() {
    const current = getCurrentUser();
    if (!current) return;
    const providerInfo = PROVIDERS[current.provider] || PROVIDERS.email;

    const avatar = document.getElementById("profileModalAvatar");
    const infoCard = document.getElementById("profileInfoCard");
    const countEl = document.getElementById("savedAccountsCount");
    const listEl = document.getElementById("savedAccountsList");

    if (avatar) {
      avatar.textContent = getInitials(current.name);
      avatar.style.background = providerInfo.color;
    }

    if (infoCard) {
      infoCard.innerHTML = `
        <div class="profile-stat">
          <span>Tên hiển thị</span>
          <strong>${escapeHtml(current.name)}</strong>
        </div>
        <div class="profile-stat">
          <span>Phương thức</span>
          <strong>${escapeHtml(providerInfo.label)}</strong>
        </div>
        <div class="profile-stat">
          <span>E-mail</span>
          <strong>${escapeHtml(current.email)}</strong>
        </div>
        <div class="profile-stat">
          <span>Đăng nhập gần nhất</span>
          <strong>${escapeHtml(formatDateVi(current.lastLoginAt))}</strong>
        </div>
      `;
    }

    const users = loadUsers();
    if (countEl) countEl.textContent = String(users.length);
    if (listEl) {
      listEl.innerHTML = users
        .map((u) => {
          const p = PROVIDERS[u.provider] || PROVIDERS.email;
          const isCurrent = u.id === current.id;
          return `
            <div class="saved-account-card">
              <div class="saved-account-left">
                <div class="auth-avatar" style="background:${p.color}">${escapeHtml(getInitials(u.name))}</div>
                <div class="saved-account-text">
                  <strong>${escapeHtml(u.name)}</strong>
                  <span>${escapeHtml(u.email)} • ${escapeHtml(p.label)}</span>
                </div>
              </div>
              <div class="saved-account-actions">
                ${
                  isCurrent
                    ? `<span class="mini-pill-btn active-badge">Đang dùng</span>`
                    : `<button type="button" class="mini-pill-btn" data-switch-uid="${escapeHtml(u.id)}">Chuyển</button>`
                }
                <button type="button" class="mini-pill-btn delete" data-delete-uid="${escapeHtml(u.id)}" title="Xóa tài khoản đã lưu">Xóa</button>
              </div>
            </div>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-switch-uid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          loginUserById(btn.getAttribute("data-switch-uid"));
        });
      });

      listEl.querySelectorAll("[data-delete-uid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const uid = btn.getAttribute("data-delete-uid");
          const remaining = loadUsers().filter((u) => u.id !== uid);
          saveUsers(remaining);
          if (uid === current.id) {
            clearSession();
            closeProfileModal();
            updateHeaderUI();
            showToast("Đã xóa tài khoản hiện tại và đăng xuất.");
            window.dispatchEvent(new Event("ntvt-auth-changed"));
          } else {
            renderProfileModal();
            showToast("Đã xóa tài khoản khỏi danh sách lưu.");
          }
        });
      });
    }
  }

  function initAuthEvents() {
    // Expose popup callbacks on window
    window.__ntvtSelectSavedUser = (uid) => loginUserById(uid);
    window.__ntvtCompleteOAuth = (providerKey, name, email) =>
      completeProviderLogin(providerKey, name, email);

    document.getElementById("authOpenBtn")?.addEventListener("click", () => openAuthModal("login"));
    document.getElementById("closeAuthModalBtn")?.addEventListener("click", closeAuthModal);
    document.getElementById("authModal")?.addEventListener("click", (e) => {
      if (e.target.id === "authModal") closeAuthModal();
    });

    document.getElementById("authTabLogin")?.addEventListener("click", () => switchAuthTab("login"));
    document.getElementById("authTabRegister")?.addEventListener("click", () => switchAuthTab("register"));

    // Social provider buttons (Google, Microsoft, GitHub, Facebook)
    document.querySelectorAll(".auth-provider-btn[data-provider]").forEach((btn) => {
      btn.addEventListener("click", () => {
        launchProviderFlow(btn.getAttribute("data-provider"));
      });
    });

    document.getElementById("authBackToMainBtn")?.addEventListener("click", showMainAuthView);

    // Password show/hide toggles
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.getAttribute("data-toggle-pw"));
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
      });
    });

    // Email Register
    document.getElementById("authRegisterForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("regName")?.value.trim() || "";
      const email = (document.getElementById("regEmail")?.value || "").trim().toLowerCase();
      const pw = document.getElementById("regPassword")?.value || "";
      const pwConfirm = document.getElementById("regPasswordConfirm")?.value || "";

      if (name.length < 2) {
        setAlert("authAlertBox", "Vui lòng nhập họ và tên (tối thiểu 2 ký tự).");
        return;
      }
      if (!isValidEmail(email)) {
        setAlert("authAlertBox", "Địa chỉ E-mail không hợp lệ.");
        return;
      }
      if (pw.length < 6) {
        setAlert("authAlertBox", "Mật khẩu phải có ít nhất 6 ký tự.");
        return;
      }
      if (pw !== pwConfirm) {
        setAlert("authAlertBox", "Mật khẩu xác nhận không khớp.");
        return;
      }

      const users = loadUsers();
      const duplicate = users.find((u) => u.email.toLowerCase() === email && u.provider === "email");
      if (duplicate) {
        setAlert("authAlertBox", "E-mail này đã được đăng ký tài khoản. Vui lòng chuyển sang tab Đăng nhập.");
        return;
      }

      const passwordHash = await hashPassword(pw);
      const now = new Date().toISOString();
      const newUser = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        email,
        provider: "email",
        passwordHash,
        createdAt: now,
        lastLoginAt: now
      };

      users.push(newUser);
      saveUsers(users);
      saveSession(newUser.id);
      e.target.reset();
      updateHeaderUI();
      closeAuthModal();
      showToast(`Tạo tài khoản thành công! Chào mừng ${newUser.name}`);
      window.dispatchEvent(new Event("ntvt-auth-changed"));
    });

    // Email Login
    document.getElementById("authLoginForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
      const pw = document.getElementById("loginPassword")?.value || "";

      if (!isValidEmail(email) || !pw) {
        setAlert("authAlertBox", "Vui lòng nhập đầy đủ E-mail và mật khẩu.");
        return;
      }

      const users = loadUsers();
      const account = users.find((u) => u.email.toLowerCase() === email && u.provider === "email");
      if (!account) {
        const socialMatch = users.find((u) => u.email.toLowerCase() === email);
        if (socialMatch) {
          const pName = (PROVIDERS[socialMatch.provider] || PROVIDERS.email).label;
          setAlert("authAlertBox", `E-mail này được liên kết qua ${pName}. Vui lòng chọn nút ${pName} ở trên.`);
        } else {
          setAlert("authAlertBox", "Không tìm thấy tài khoản E-mail này. Hãy chuyển sang tab Tạo tài khoản.");
        }
        return;
      }

      const pwHash = await hashPassword(pw);
      if (account.passwordHash !== pwHash) {
        setAlert("authAlertBox", "Mật khẩu không chính xác. Vui lòng thử lại.");
        return;
      }

      e.target.reset();
      loginUserById(account.id);
    });

    // Fallback in-modal OAuth form
    document.getElementById("authProviderNewForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!activeProvider) return;
      const name = document.getElementById("oauthDisplayName")?.value.trim() || "";
      const email = (document.getElementById("oauthEmail")?.value || "").trim().toLowerCase();

      if (name.length < 2) {
        setAlert("authProviderAlertBox", "Vui lòng nhập tên hiển thị của bạn.");
        return;
      }
      if (!isValidEmail(email)) {
        setAlert("authProviderAlertBox", "Vui lòng nhập địa chỉ E-mail hợp lệ cho tài khoản này.");
        return;
      }

      completeProviderLogin(activeProvider, name, email);
    });

    // Header user dropdown
    const trigger = document.getElementById("authUserTrigger");
    const dropdown = document.getElementById("authDropdown");
    trigger?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!dropdown) return;
      const isOpen = !dropdown.hidden;
      dropdown.hidden = isOpen;
      trigger.setAttribute("aria-expanded", isOpen ? "false" : "true");
    });

    document.addEventListener("click", (e) => {
      const menu = document.getElementById("authUserMenu");
      if (menu && !menu.contains(e.target)) {
        closeDropdown();
      }
    });

    document.getElementById("openProfileModalBtn")?.addEventListener("click", openProfileModal);
    document.getElementById("closeProfileModalBtn")?.addEventListener("click", closeProfileModal);
    document.getElementById("accountProfileModal")?.addEventListener("click", (e) => {
      if (e.target.id === "accountProfileModal") closeProfileModal();
    });

    document.getElementById("profileAddAnotherBtn")?.addEventListener("click", () => {
      closeProfileModal();
      openAuthModal("login");
    });

    document.getElementById("authLogoutBtn")?.addEventListener("click", logout);
    document.getElementById("profileLogoutBtn")?.addEventListener("click", logout);

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDropdown();
        closeAuthModal();
        closeProfileModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAuthEvents();
    updateHeaderUI();
  });
})();
