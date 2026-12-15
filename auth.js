/**
 * auth.js — Hệ thống tạo tài khoản, lưu tài khoản, đăng nhập & đăng xuất chính thức
 * Tích hợp Firebase Authentication cho 4 phương thức: Google, Facebook, GitHub và E-mail.
 */
(function () {
  "use strict";

  const USERS_KEY = "tracuunguyento_users_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";
  const RECOVERY_WORKER_URL = "https://chem-chatbot-proxy.tanphongngao.workers.dev";

  const firebaseConfig = {
    apiKey: "AIzaSyDX4Scnng3RgLCsWZKju9nLMOVyTdXLO_U",
    authDomain: "tracuunguyento.firebaseapp.com",
    projectId: "tracuunguyento",
    storageBucket: "tracuunguyento.firebasestorage.app",
    messagingSenderId: "246802916199",
    appId: "1:246802916199:web:be6c40fe5d7bb6c6f3c5c2",
    measurementId: "G-L4LPN3FZ28"
  };

  let fbAuth = null;
  if (typeof window.firebase !== "undefined") {
    try {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(firebaseConfig);
      }
      fbAuth = window.firebase.auth();
    } catch (err) {
      console.error("Firebase init error:", err);
    }
  }

  const PROVIDERS = {
    email: {
      label: "E-mail",
      color: "linear-gradient(135deg, #0284c7, #4f46e5)"
    },
    google: {
      label: "Google",
      color: "linear-gradient(135deg, #EA4335, #FBBC05)"
    },
    github: {
      label: "GitHub",
      color: "linear-gradient(135deg, #334155, #0f172a)"
    },
    facebook: {
      label: "Facebook",
      color: "linear-gradient(135deg, #1877F2, #3b82f6)"
    }
  };

  let activeAuthTab = "login";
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

  function mapFirebaseProvider(fbUser) {
    const pid = fbUser?.providerData?.[0]?.providerId || "password";
    if (pid.includes("google")) return "google";
    if (pid.includes("facebook")) return "facebook";
    if (pid.includes("github")) return "github";
    return "email";
  }

  function syncFirebaseUserToLocal(fbUser) {
    if (!fbUser) return null;
    const provider = mapFirebaseProvider(fbUser);
    const email = fbUser.email || `${fbUser.uid}@${provider}.local`;
    const defaultName = fbUser.displayName || email.split("@")[0] || "Người dùng";
    const now = new Date().toISOString();

    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === fbUser.uid);
    const prev = idx !== -1 ? users[idx] : null;
    const record = {
      id: fbUser.uid,
      name: prev?.customName ? prev.name : defaultName,
      customName: Boolean(prev?.customName),
      email,
      provider,
      photoURL: prev?.customAvatar ? prev.photoURL : (prev?.photoURL || fbUser.photoURL || ""),
      customAvatar: Boolean(prev?.customAvatar),
      recoveryEmail: prev?.recoveryEmail || "",
      createdAt: prev ? prev.createdAt : now,
      lastLoginAt: now
    };

    if (idx !== -1) {
      users[idx] = record;
    } else {
      users.push(record);
    }

    saveUsers(users);
    saveSession(record.id);
    return record;
  }

  function applyAvatarToEl(el, name, photoURL, fallbackBg) {
    if (!el) return;
    const url = String(photoURL || "").trim();
    if (url.startsWith("preset:")) {
      const parts = url.slice(7).split("|");
      el.innerHTML = escapeHtml(parts[0] || "⚛️");
      el.style.background = parts[1] || fallbackBg || "#0284c7";
      return;
    }
    if (url.startsWith("data:image") || url.startsWith("http")) {
      el.innerHTML = `<img src="${escapeHtml(url)}" alt="" />`;
      el.style.background = "transparent";
      return;
    }
    el.textContent = getInitials(name);
    el.style.background = fallbackBg || "linear-gradient(135deg, #0284c7, #8b5cf6)";
  }

  window.renderNtvtAvatarHtml = function (name, photoURL, extraClass = "lb-avatar", fallbackBg = "") {
    const url = String(photoURL || "").trim();
    if (url.startsWith("preset:")) {
      const parts = url.slice(7).split("|");
      return `<div class="${extraClass}" style="background:${escapeHtml(parts[1] || fallbackBg || "#0284c7")}">${escapeHtml(parts[0] || "⚛️")}</div>`;
    }
    if (url.startsWith("data:image") || url.startsWith("http")) {
      return `<div class="${extraClass}" style="background:transparent"><img src="${escapeHtml(url)}" alt="" /></div>`;
    }
    const bg = fallbackBg || "linear-gradient(135deg, #0284c7, #8b5cf6)";
    return `<div class="${extraClass}" style="background:${bg}">${escapeHtml(getInitials(name))}</div>`;
  };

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

  function translateFirebaseError(err) {
    const code = err?.code || "";
    switch (code) {
      case "auth/popup-closed-by-user":
        return "Bạn đã đóng cửa sổ đăng nhập trước khi hoàn tất.";
      case "auth/popup-blocked":
        return "Trình duyệt đang chặn cửa sổ bật lên (popup). Vui lòng cho phép popup cho trang web này.";
      case "auth/operation-not-allowed":
        return "Phương thức đăng nhập này chưa được bật trong Firebase Console (Authentication → Sign-in method).";
      case "auth/unauthorized-domain":
        return `Tên miền hiện tại (${window.location.hostname}) chưa được thêm vào Authorized domains trong Firebase Console.`;
      case "auth/account-exists-with-different-credential":
        return "E-mail này đã được đăng ký bằng phương thức đăng nhập khác.";
      case "auth/email-already-in-use":
        return "E-mail này đã được đăng ký tài khoản. Vui lòng chuyển sang tab Đăng nhập.";
      case "auth/invalid-email":
        return "Địa chỉ E-mail không hợp lệ.";
      case "auth/weak-password":
        return "Mật khẩu quá yếu (tối thiểu 6 ký tự).";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "E-mail hoặc mật khẩu không chính xác.";
      default:
        return err?.message || "Đăng nhập thất bại. Vui lòng thử lại.";
    }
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
      applyAvatarToEl(headerAvatar, user.name, user.photoURL, providerInfo.color);
    }
    if (headerName) headerName.textContent = user.name;
    if (headerProvider) headerProvider.textContent = providerInfo.label;

    if (dropAvatar) {
      applyAvatarToEl(dropAvatar, user.name, user.photoURL, providerInfo.color);
    }
    if (dropName) dropName.textContent = user.name;
    if (dropEmail) dropEmail.textContent = user.email;
    if (dropProvider) dropProvider.textContent = `Đăng nhập qua ${providerInfo.label}`;
  }

  function closeNavDrawerIfOpen() {
    const drawer = document.getElementById("navDrawer");
    const backdrop = document.getElementById("navDrawerBackdrop");
    const hBtn = document.getElementById("hamburgerMenuBtn");
    if (drawer) drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (hBtn) hBtn.setAttribute("aria-expanded", "false");
  }

  function openAuthModal(defaultTab = "login") {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    closeDropdown();
    closeNavDrawerIfOpen();
    showMainAuthFromForgot();
    switchAuthTab(defaultTab);
    setAlert("authAlertBox", "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function showMainAuthFromForgot() {
    const mainView = document.getElementById("authMainView");
    const forgotView = document.getElementById("authForgotView");
    if (mainView) mainView.hidden = false;
    if (forgotView) forgotView.hidden = true;
    setAlert("forgotAlertBox", "");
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

  async function loginWithFirebaseProvider(providerKey) {
    if (!fbAuth || typeof window.firebase === "undefined") {
      setAlert("authAlertBox", "Không thể kết nối Firebase SDK. Vui lòng kiểm tra kết nối mạng.");
      return;
    }

    let provider;
    if (providerKey === "google") {
      provider = new window.firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
    } else if (providerKey === "facebook") {
      provider = new window.firebase.auth.FacebookAuthProvider();
    } else if (providerKey === "github") {
      provider = new window.firebase.auth.GithubAuthProvider();
    } else {
      return;
    }

    setAlert("authAlertBox", "");
    try {
      const result = await fbAuth.signInWithPopup(provider);
      const user = syncFirebaseUserToLocal(result.user);
      updateHeaderUI();
      closeAuthModal();
      closeProfileModal();
      if (user) {
        showToast(`Đã đăng nhập: ${user.name} (${(PROVIDERS[user.provider] || PROVIDERS.email).label})`);
      }
      window.dispatchEvent(new Event("ntvt-auth-changed"));
    } catch (err) {
      setAlert("authAlertBox", translateFirebaseError(err));
    }
  }

  async function logout() {
    const user = getCurrentUser();
    if (fbAuth) {
      try {
        await fbAuth.signOut();
      } catch {
        // Ignore signOut error
      }
    }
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

  function updateRecoveryBadgeUI(recoveryEmail, isVerified) {
    const badge = document.getElementById("profileRecoveryStatusBadge");
    if (!badge) return;
    const hasEmail = Boolean(String(recoveryEmail || "").trim());
    badge.classList.remove("verified", "unverified");
    if (hasEmail && isVerified) {
      badge.classList.add("verified");
      badge.textContent = "Đã xác thực ✓";
    } else if (hasEmail) {
      badge.classList.add("unverified");
      badge.textContent = "Chưa xác thực";
    } else {
      badge.textContent = "Chưa thiết lập";
    }
  }

  async function syncRecoveryStatusFromWorker() {
    const current = getCurrentUser();
    if (!current || !fbAuth?.currentUser) return;
    try {
      const idToken = await fbAuth.currentUser.getIdToken();
      const res = await fetch(`${RECOVERY_WORKER_URL}/api/recovery/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return;

      const users = loadUsers();
      const idx = users.findIndex((u) => u.id === current.id);
      const serverRec = (data.recoveryEmail || "").trim().toLowerCase();
      const serverVerified = Boolean(data.recoveryEmailVerified);

      if (idx !== -1 && (serverRec || serverVerified)) {
        users[idx].recoveryEmail = serverRec;
        users[idx].recoveryEmailVerified = serverVerified;
        saveUsers(users);
        const recInput = document.getElementById("profileEditRecoveryEmail");
        if (recInput && serverRec) recInput.value = serverRec;
        updateRecoveryBadgeUI(serverRec, serverVerified);
      }
    } catch {
      // Bỏ qua nếu mạng tạm mất
    }
  }

  function openProfileModal() {
    const user = getCurrentUser();
    if (!user) {
      openAuthModal("login");
      return;
    }
    closeDropdown();
    closeNavDrawerIfOpen();
    renderProfileModal();
    syncRecoveryStatusFromWorker();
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

  let draftAvatarURL = "";

  function renderProfileModal() {
    const current = getCurrentUser();
    if (!current) return;
    const providerInfo = PROVIDERS[current.provider] || PROVIDERS.email;
    draftAvatarURL = current.photoURL || "";

    const avatar = document.getElementById("profileModalAvatar");
    const infoCard = document.getElementById("profileInfoCard");
    const countEl = document.getElementById("savedAccountsCount");
    const listEl = document.getElementById("savedAccountsList");
    const nameInput = document.getElementById("profileEditName");
    const recInput = document.getElementById("profileEditRecoveryEmail");

    if (avatar) {
      applyAvatarToEl(avatar, current.name, draftAvatarURL, providerInfo.color);
    }
    if (nameInput) {
      nameInput.value = current.name;
    }
    if (recInput) {
      recInput.value = current.recoveryEmail || "";
    }
    updateRecoveryBadgeUI(current.recoveryEmail, Boolean(current.recoveryEmailVerified));
    const recOtpBox = document.getElementById("profileRecoveryOtpBox");
    if (recOtpBox) recOtpBox.hidden = true;
    document.querySelectorAll(".avatar-preset-btn[data-avatar-preset]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-avatar-preset") === draftAvatarURL);
    });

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
                ${window.renderNtvtAvatarHtml(u.name, u.photoURL, "auth-avatar", p.color)}
                <div class="saved-account-text">
                  <strong>${escapeHtml(u.name)}</strong>
                  <span>${escapeHtml(u.email)} • ${escapeHtml(p.label)}</span>
                </div>
              </div>
              <div class="saved-account-actions">
                ${isCurrent ? `<span class="mini-pill-btn active-badge">Đang dùng</span>` : ""}
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  function initAuthEvents() {
    document.getElementById("authOpenBtn")?.addEventListener("click", () => openAuthModal("login"));
    document.getElementById("closeAuthModalBtn")?.addEventListener("click", closeAuthModal);
    document.getElementById("authModal")?.addEventListener("click", (e) => {
      if (e.target.id === "authModal") closeAuthModal();
    });

    document.getElementById("authTabLogin")?.addEventListener("click", () => switchAuthTab("login"));
    document.getElementById("authTabRegister")?.addEventListener("click", () => switchAuthTab("register"));

    // Social provider buttons (Google, Facebook, GitHub) via Firebase Auth
    document.querySelectorAll(".auth-provider-btn[data-provider]").forEach((btn) => {
      btn.addEventListener("click", () => {
        loginWithFirebaseProvider(btn.getAttribute("data-provider"));
      });
    });

    // Password show/hide toggles
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.getAttribute("data-toggle-pw"));
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
      });
    });

    // Email Register (Firebase)
    document.getElementById("authRegisterForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!fbAuth) {
        setAlert("authAlertBox", "Firebase chưa sẵn sàng. Vui lòng thử lại.");
        return;
      }

      const name = document.getElementById("regName")?.value.trim() || "";
      const email = (document.getElementById("regEmail")?.value || "").trim().toLowerCase();
      const recoveryEmail = (document.getElementById("regRecoveryEmail")?.value || "").trim().toLowerCase();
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
      if (recoveryEmail && !isValidEmail(recoveryEmail)) {
        setAlert("authAlertBox", "E-mail khôi phục không hợp lệ (hoặc hãy để trống để bỏ qua).");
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

      setAlert("authAlertBox", "");
      try {
        const cred = await fbAuth.createUserWithEmailAndPassword(email, pw);
        if (cred.user) {
          await cred.user.updateProfile({ displayName: name });
          const user = syncFirebaseUserToLocal(cred.user);
          if (user && recoveryEmail) {
            const users = loadUsers();
            const uIdx = users.findIndex((u) => u.id === user.id);
            if (uIdx !== -1) {
              users[uIdx].recoveryEmail = recoveryEmail;
              saveUsers(users);
            }
          }
          if (typeof window.firebase !== "undefined" && typeof window.firebase.firestore === "function") {
            try {
              await window.firebase.firestore().collection("users").doc(cred.user.uid).set({
                uid: cred.user.uid,
                email,
                recoveryEmail: recoveryEmail || "",
                updatedAt: new Date().toISOString()
              }, { merge: true });
            } catch {
              // Ignore Firestore write error
            }
          }
          e.target.reset();
          updateHeaderUI();
          closeAuthModal();
          showToast(`Tạo tài khoản thành công! Chào mừng ${user ? user.name : name}`);
          window.dispatchEvent(new Event("ntvt-auth-changed"));
        }
      } catch (err) {
        setAlert("authAlertBox", translateFirebaseError(err));
      }
    });

    // Email Login (Firebase)
    document.getElementById("authLoginForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!fbAuth) {
        setAlert("authAlertBox", "Firebase chưa sẵn sàng. Vui lòng thử lại.");
        return;
      }

      const email = (document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
      const pw = document.getElementById("loginPassword")?.value || "";

      if (!isValidEmail(email) || !pw) {
        setAlert("authAlertBox", "Vui lòng nhập đầy đủ E-mail và mật khẩu.");
        return;
      }

      setAlert("authAlertBox", "");
      try {
        const cred = await fbAuth.signInWithEmailAndPassword(email, pw);
        const user = syncFirebaseUserToLocal(cred.user);
        e.target.reset();
        updateHeaderUI();
        closeAuthModal();
        if (user) {
          showToast(`Đã đăng nhập: ${user.name}`);
        }
        window.dispatchEvent(new Event("ntvt-auth-changed"));
      } catch (err) {
        setAlert("authAlertBox", translateFirebaseError(err));
      }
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

    // Chọn Avatar có sẵn
    document.querySelectorAll(".avatar-preset-btn[data-avatar-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        draftAvatarURL = btn.getAttribute("data-avatar-preset") || "";
        document.querySelectorAll(".avatar-preset-btn[data-avatar-preset]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        const current = getCurrentUser();
        const avatarEl = document.getElementById("profileModalAvatar");
        if (current && avatarEl) {
          const pInfo = PROVIDERS[current.provider] || PROVIDERS.email;
          applyAvatarToEl(avatarEl, document.getElementById("profileEditName")?.value || current.name, draftAvatarURL, pInfo.color);
        }
      });
    });

    // Tải ảnh Avatar từ thiết bị (nén nhỏ 96x96)
    document.getElementById("profileAvatarFile")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 96;
          canvas.height = 96;
          const ctx = canvas.getContext("2d");
          const size = Math.min(img.width, img.height);
          const sx = (img.width - size) / 2;
          const sy = (img.height - size) / 2;
          ctx.drawImage(img, sx, sy, size, size, 0, 0, 96, 96);
          draftAvatarURL = canvas.toDataURL("image/jpeg", 0.78);
          document.querySelectorAll(".avatar-preset-btn[data-avatar-preset]").forEach((b) => b.classList.remove("active"));
          const current = getCurrentUser();
          const avatarEl = document.getElementById("profileModalAvatar");
          if (current && avatarEl) {
            applyAvatarToEl(avatarEl, current.name, draftAvatarURL, "");
          }
        };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });

    // Lưu đổi tên hiển thị & Avatar + đồng bộ lên Bảng Xếp Hạng
    document.getElementById("profileEditForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const current = getCurrentUser();
      if (!current) return;
      const newName = (document.getElementById("profileEditName")?.value || "").trim();
      const newRecovery = (document.getElementById("profileEditRecoveryEmail")?.value || "").trim().toLowerCase();
      if (newName.length < 2) {
        showToast("Tên hiển thị phải có ít nhất 2 ký tự.");
        return;
      }
      if (newRecovery && !isValidEmail(newRecovery)) {
        showToast("E-mail khôi phục không hợp lệ.");
        return;
      }

      const users = loadUsers();
      const idx = users.findIndex((u) => u.id === current.id);
      if (idx !== -1) {
        const prevRec = (users[idx].recoveryEmail || "").trim().toLowerCase();
        users[idx].name = newName;
        users[idx].customName = true;
        users[idx].photoURL = draftAvatarURL;
        users[idx].customAvatar = true;
        users[idx].recoveryEmail = newRecovery;
        if (newRecovery !== prevRec) {
          users[idx].recoveryEmailVerified = false;
        }
        saveUsers(users);
      }

      if (typeof window.firebase !== "undefined" && typeof window.firebase.firestore === "function") {
        try {
          await window.firebase.firestore().collection("users").doc(current.id).set({
            uid: current.id,
            email: current.email,
            recoveryEmail: newRecovery,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } catch {
          // Ignore Firestore user doc error
        }
      }

      if (fbAuth && fbAuth.currentUser) {
        try {
          await fbAuth.currentUser.updateProfile({ displayName: newName });
        } catch {
          // Ignore Firebase profile error
        }
      }

      // Cập nhật tên & avatar trong bảng xếp hạng cục bộ + Cloud Firestore
      try {
        const lbKey = "tracuunguyento_leaderboard_v1";
        const lbRaw = localStorage.getItem(lbKey);
        const lbList = lbRaw ? JSON.parse(lbRaw) : [];
        if (Array.isArray(lbList)) {
          let changed = false;
          lbList.forEach((entry) => {
            if (entry.playerId === current.id) {
              entry.playerName = newName;
              entry.playerAvatar = draftAvatarURL;
              changed = true;
            }
          });
          if (changed) localStorage.setItem(lbKey, JSON.stringify(lbList));
        }

        if (typeof window.firebase !== "undefined" && typeof window.firebase.firestore === "function") {
          const db = window.firebase.firestore();
          const snap = await db.collection("leaderboard").where("playerId", "==", current.id).get();
          const updates = [];
          snap.forEach((doc) => {
            updates.push(doc.ref.set({ playerName: newName, playerAvatar: draftAvatarURL }, { merge: true }));
          });
          await Promise.all(updates);
        }
      } catch {
        // Ignore leaderboard sync error
      }

      updateHeaderUI();
      renderProfileModal();
      window.dispatchEvent(new Event("ntvt-auth-changed"));
      showToast("Đã cập nhật tên hiển thị và Avatar!");
    });

    document.getElementById("profileAddAnotherBtn")?.addEventListener("click", () => {
      closeProfileModal();
      openAuthModal("login");
    });

    document.getElementById("authLogoutBtn")?.addEventListener("click", logout);
    document.getElementById("profileLogoutBtn")?.addEventListener("click", logout);

    // =========================================================
    // XÁC THỰC E-MAIL DỰ PHÒNG TRONG HỒ SƠ (GỬI OTP QUA GOOGLE APPS SCRIPT)
    // =========================================================
    let backupChallengeToken = "";

    document.getElementById("profileEditRecoveryEmail")?.addEventListener("input", (e) => {
      const current = getCurrentUser();
      const val = String(e.target.value || "").trim().toLowerCase();
      const matchedVerified = Boolean(current?.recoveryEmailVerified && val && val === (current.recoveryEmail || "").toLowerCase());
      updateRecoveryBadgeUI(val, matchedVerified);
      const otpBox = document.getElementById("profileRecoveryOtpBox");
      if (otpBox && !matchedVerified) otpBox.hidden = true;
    });

    document.getElementById("sendRecoveryVerifyBtn")?.addEventListener("click", async () => {
      const current = getCurrentUser();
      if (!current || !fbAuth?.currentUser) {
        showToast("Vui lòng đăng nhập lại để xác thực E-mail dự phòng.");
        return;
      }
      const recEmail = (document.getElementById("profileEditRecoveryEmail")?.value || "").trim().toLowerCase();
      if (!isValidEmail(recEmail)) {
        showToast("Vui lòng nhập đúng định dạng E-mail dự phòng.");
        return;
      }
      const btn = document.getElementById("sendRecoveryVerifyBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Đang gửi..."; }
      try {
        const idToken = await fbAuth.currentUser.getIdToken();
        const res = await fetch(`${RECOVERY_WORKER_URL}/api/recovery/send-verify-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, recoveryEmail: recEmail })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Không thể gửi mã xác nhận tới E-mail dự phòng.");
        }
        backupChallengeToken = data.challengeToken;
        const otpBox = document.getElementById("profileRecoveryOtpBox");
        const otpHint = document.getElementById("profileRecoveryOtpHint");
        const otpInput = document.getElementById("profileRecoveryOtpInput");
        if (otpHint) otpHint.textContent = `Đã gửi mã OTP 6 số tới ${recEmail}. Hãy kiểm tra hộp thư (kể cả Spam):`;
        if (otpInput) otpInput.value = "";
        if (otpBox) otpBox.hidden = false;
        showToast(`Đã gửi mã OTP xác nhận tới ${recEmail}`);
      } catch (err) {
        showToast(err.message || "Lỗi gửi OTP xác nhận.");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Gửi mã xác nhận"; }
      }
    });

    document.getElementById("confirmRecoveryOtpBtn")?.addEventListener("click", async () => {
      const current = getCurrentUser();
      if (!current || !fbAuth?.currentUser) return;
      const otp = (document.getElementById("profileRecoveryOtpInput")?.value || "").trim();
      if (!/^\d{6}$/.test(otp)) {
        showToast("Mã OTP phải gồm đúng 6 chữ số.");
        return;
      }
      const btn = document.getElementById("confirmRecoveryOtpBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Đang xác nhận..."; }
      try {
        const idToken = await fbAuth.currentUser.getIdToken();
        const res = await fetch(`${RECOVERY_WORKER_URL}/api/recovery/confirm-verify-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken, challengeToken: backupChallengeToken, otp })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Mã OTP không chính xác hoặc đã hết hạn.");
        }

        const users = loadUsers();
        const idx = users.findIndex((u) => u.id === current.id);
        if (idx !== -1) {
          users[idx].recoveryEmail = data.recoveryEmail;
          users[idx].recoveryEmailVerified = true;
          saveUsers(users);
        }
        const recInput = document.getElementById("profileEditRecoveryEmail");
        if (recInput) recInput.value = data.recoveryEmail;
        updateRecoveryBadgeUI(data.recoveryEmail, true);
        const otpBox = document.getElementById("profileRecoveryOtpBox");
        if (otpBox) otpBox.hidden = true;
        showToast("Xác nhận E-mail dự phòng thành công!");
      } catch (err) {
        showToast(err.message || "Xác nhận OTP thất bại.");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Xác nhận OTP"; }
      }
    });

    // =========================================================
    // QUÊN MẬT KHẨU (3 BƯỚC OTP QUA E-MAIL DỰ PHÒNG + APPS SCRIPT)
    // =========================================================
    let forgotChallengeToken = "";
    let forgotResetToken = "";
    let forgotAccountEmailVal = "";
    let forgotRecoveryEmailVal = "";
    let forgotResendTimer = null;
    let forgotExpiryTimer = null;

    function setForgotStep(step) {
      const f1 = document.getElementById("forgotStep1Form");
      const f2 = document.getElementById("forgotStep2Form");
      const f3 = document.getElementById("forgotStep3Form");
      if (f1) f1.hidden = step !== 1;
      if (f2) f2.hidden = step !== 2;
      if (f3) f3.hidden = step !== 3;
      document.querySelectorAll(".forgot-step-pill[data-fstep]").forEach((p) => {
        const s = Number(p.getAttribute("data-fstep"));
        p.classList.toggle("active", s === step);
        p.classList.toggle("done", s < step);
      });
      setAlert("forgotAlertBox", "");
    }

    function startForgotTimers() {
      clearInterval(forgotResendTimer);
      clearInterval(forgotExpiryTimer);
      const resendBtn = document.getElementById("forgotResendBtn");
      const expEl = document.getElementById("forgotOtpExpiryText");

      let resendLeft = 60;
      if (resendBtn) {
        resendBtn.disabled = true;
        resendBtn.textContent = `Gửi lại (${resendLeft}s)`;
      }
      forgotResendTimer = setInterval(() => {
        resendLeft -= 1;
        if (resendLeft <= 0) {
          clearInterval(forgotResendTimer);
          if (resendBtn) { resendBtn.disabled = false; resendBtn.textContent = "Gửi lại mã xác thực"; }
        } else if (resendBtn) {
          resendBtn.textContent = `Gửi lại (${resendLeft}s)`;
        }
      }, 1000);

      let expLeft = 300;
      const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
      if (expEl) expEl.textContent = `Mã có hiệu lực trong ${fmt(expLeft)}`;
      forgotExpiryTimer = setInterval(() => {
        expLeft -= 1;
        if (expLeft <= 0) {
          clearInterval(forgotExpiryTimer);
          if (expEl) expEl.textContent = "Mã OTP đã hết hạn. Vui lòng gửi lại.";
        } else if (expEl) {
          expEl.textContent = `Mã có hiệu lực trong ${fmt(expLeft)}`;
        }
      }, 1000);
    }

    document.getElementById("openForgotBtn")?.addEventListener("click", () => {
      const mainView = document.getElementById("authMainView");
      const forgotView = document.getElementById("authForgotView");
      const loginEmailVal = (document.getElementById("loginEmail")?.value || "").trim();
      const forgotEmailInput = document.getElementById("forgotAccountEmail");
      if (forgotEmailInput && loginEmailVal) forgotEmailInput.value = loginEmailVal;
      if (mainView) mainView.hidden = true;
      if (forgotView) forgotView.hidden = false;
      setForgotStep(1);
    });

    document.getElementById("forgotBackToLoginBtn")?.addEventListener("click", () => {
      clearInterval(forgotResendTimer);
      clearInterval(forgotExpiryTimer);
      showMainAuthFromForgot();
      switchAuthTab("login");
    });

    async function requestForgotOtp(accountEmail, recoveryEmail) {
      const res = await fetch(`${RECOVERY_WORKER_URL}/api/forgot/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountEmail, recoveryEmail })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        throw new Error((data && data.error) || "E-mail dự phòng không khớp hoặc chưa được xác nhận.");
      }
      return data;
    }

    document.getElementById("forgotStep1Form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const accEmail = (document.getElementById("forgotAccountEmail")?.value || "").trim().toLowerCase();
      const recEmail = (document.getElementById("forgotRecoveryEmail")?.value || "").trim().toLowerCase();
      if (!isValidEmail(accEmail) || !isValidEmail(recEmail)) {
        setAlert("forgotAlertBox", "Vui lòng nhập đúng định dạng cả E-mail tài khoản và E-mail dự phòng.");
        return;
      }
      const btn = document.getElementById("forgotStep1Btn");
      if (btn) { btn.disabled = true; btn.textContent = "Đang gửi mã OTP..."; }
      try {
        const data = await requestForgotOtp(accEmail, recEmail);
        forgotAccountEmailVal = accEmail;
        forgotRecoveryEmailVal = recEmail;
        forgotChallengeToken = data.challengeToken;
        setForgotStep(2);
        startForgotTimers();
        setAlert("forgotAlertBox", `Đã gửi mã OTP 6 số tới E-mail dự phòng ${recEmail}. Hãy kiểm tra hộp thư (kể cả Spam).`, true);
      } catch (err) {
        setAlert("forgotAlertBox", err.message || "Không thể gửi mã OTP.");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Kiểm tra & Gửi mã OTP"; }
      }
    });

    document.getElementById("forgotFallbackFirebaseBtn")?.addEventListener("click", async () => {
      if (!fbAuth) return;
      const accEmail = (document.getElementById("forgotAccountEmail")?.value || "").trim().toLowerCase();
      if (!isValidEmail(accEmail)) {
        setAlert("forgotAlertBox", "Hãy nhập E-mail đăng nhập của tài khoản vào ô trên trước.");
        return;
      }
      const btn = document.getElementById("forgotFallbackFirebaseBtn");
      if (btn) btn.disabled = true;
      try {
        fbAuth.languageCode = "vi";
        await fbAuth.sendPasswordResetEmail(accEmail);
        setAlert(
          "forgotAlertBox",
          `Đã gửi liên kết đặt lại mật khẩu trực tiếp từ Firebase tới ${accEmail}. Hãy kiểm tra hộp thư (kể cả Spam).`,
          true
        );
      } catch (err) {
        setAlert("forgotAlertBox", translateFirebaseError(err));
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById("forgotResendBtn")?.addEventListener("click", async () => {
      if (!forgotAccountEmailVal || !forgotRecoveryEmailVal) return;
      const btn = document.getElementById("forgotResendBtn");
      if (btn) btn.disabled = true;
      try {
        const data = await requestForgotOtp(forgotAccountEmailVal, forgotRecoveryEmailVal);
        forgotChallengeToken = data.challengeToken;
        startForgotTimers();
        setAlert("forgotAlertBox", `Đã gửi lại mã OTP mới tới ${forgotRecoveryEmailVal}.`, true);
      } catch (err) {
        setAlert("forgotAlertBox", err.message || "Gửi lại mã thất bại.");
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById("forgotStep2Form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const otp = (document.getElementById("forgotOtpInput")?.value || "").trim();
      if (!/^\d{6}$/.test(otp)) {
        setAlert("forgotAlertBox", "Mã OTP phải gồm đúng 6 chữ số.");
        return;
      }
      const btn = document.getElementById("forgotStep2Btn");
      if (btn) { btn.disabled = true; btn.textContent = "Đang xác thực..."; }
      try {
        const res = await fetch(`${RECOVERY_WORKER_URL}/api/forgot/verify-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeToken: forgotChallengeToken, otp })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          throw new Error((data && data.error) || "Mã OTP không chính xác hoặc đã hết hạn.");
        }
        forgotResetToken = data.resetToken;
        clearInterval(forgotResendTimer);
        clearInterval(forgotExpiryTimer);
        setForgotStep(3);
      } catch (err) {
        setAlert("forgotAlertBox", err.message || "Xác thực OTP thất bại.");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Xác nhận mã OTP"; }
      }
    });

    document.getElementById("forgotStep3Form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newPw = document.getElementById("forgotNewPassword")?.value || "";
      const confirmPw = document.getElementById("forgotConfirmPassword")?.value || "";
      if (newPw.length < 6) {
        setAlert("forgotAlertBox", "Mật khẩu mới phải có ít nhất 6 ký tự.");
        return;
      }
      if (newPw !== confirmPw) {
        setAlert("forgotAlertBox", "Mật khẩu xác thực không khớp.");
        return;
      }
      const btn = document.getElementById("forgotStep3Btn");
      if (btn) { btn.disabled = true; btn.textContent = "Đang cập nhật..."; }
      try {
        const res = await fetch(`${RECOVERY_WORKER_URL}/api/forgot/reset-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resetToken: forgotResetToken, newPassword: newPw })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          throw new Error((data && data.error) || "Không thể đổi mật khẩu.");
        }
        e.target.reset();
        showMainAuthFromForgot();
        switchAuthTab("login");
        const loginEmailEl = document.getElementById("loginEmail");
        if (loginEmailEl && forgotAccountEmailVal) loginEmailEl.value = forgotAccountEmailVal;
        setAlert("authAlertBox", "Đổi mật khẩu thành công! Hãy đăng nhập bằng mật khẩu mới.", true);
        showToast("Đổi mật khẩu thành công!");
      } catch (err) {
        setAlert("forgotAlertBox", err.message || "Đổi mật khẩu thất bại.");
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Đổi mật khẩu & Hoàn tất"; }
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDropdown();
        closeNavDrawerIfOpen();
        closeAuthModal();
        closeProfileModal();
      }
    });

    if (fbAuth) {
      fbAuth.onAuthStateChanged((fbUser) => {
        if (fbUser) {
          syncFirebaseUserToLocal(fbUser);
        } else {
          clearSession();
        }
        updateHeaderUI();
        window.dispatchEvent(new Event("ntvt-auth-changed"));
      });
    }
  }

  window.NtvtAuth = {
    getCurrentUser,
    isLoggedIn: function () {
      return Boolean(getCurrentUser());
    },
    openAuthModal
  };

  document.addEventListener("DOMContentLoaded", () => {
    initAuthEvents();
    updateHeaderUI();
  });
})();
