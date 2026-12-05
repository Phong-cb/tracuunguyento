/**
 * streak.js — Hệ thống Chuỗi Học Tập Đa Thiết Bị (Kiến trúc 4 Tầng v2)
 *
 * Tầng 1 — StorageLayer: Lưu trữ bền vững theo từng `uid` trên localStorage (`tracuunguyento_streak_v1`),
 *          tự động bảo toàn dữ liệu cũ (`guest_local`) khi nâng cấp.
 * Tầng 2 — StreakCalculator: Tính toán số ngày liên tiếp, mốc mở khóa (>= 3 ngày),
 *          tự động tạm tắt (màu xám) sau 00:00 mỗi ngày cho tới khi hoàn thành bài mới.
 * Tầng 3 — CloudSyncEngine: Đồng bộ 2 chiều (Set-Union) qua cả Firebase Firestore SDK (tự giữ Auth Token)
 *          và Firestore HTTPS REST `no-store` (vượt qua cache IndexedDB trên iOS WebView).
 *          Timeout cứng 5 giây, không bao giờ treo ở trạng thái "Đang đồng bộ".
 * Tầng 4 — StreakUIRenderer: Cập nhật đồng nhất Header Pill (Desktop/Mobile), Cuốn lịch vuông,
 *          Mini Pop-up và huy hiệu chẩn đoán trạng thái đồng bộ đám mây.
 */
(function () {
  "use strict";

  const STREAK_KEY = "tracuunguyento_streak_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";
  const USERS_KEY = "tracuunguyento_users_v1";
  const FIREBASE_PROJECT_ID = "tracuunguyento";
  const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const MIN_STREAK_DAYS = 3;
  const NETWORK_TIMEOUT_MS = 5000;

  const initNow = new Date();
  let viewYear = initNow.getFullYear();
  let viewMonth = initNow.getMonth();

  // =========================================================================
  // TẦNG 1: STORAGE LAYER & IDENTITY
  // =========================================================================
  function toDateKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isValidDateKey(str) {
    return typeof str === "string" && /^\d{4}-\d{2}-\d{2}$/.test(str);
  }

  function getFirebaseAuthUser() {
    if (latestFbUser && latestFbUser.uid) return latestFbUser;
    try {
      if (typeof window.firebase !== "undefined" && typeof window.firebase.auth === "function") {
        return window.firebase.auth().currentUser || null;
      }
    } catch {
      // Ignore
    }
    return null;
  }

  function getActiveUser() {
    const fbUser = getFirebaseAuthUser();
    if (window.NtvtAuth && typeof window.NtvtAuth.getCurrentUser === "function") {
      const localUser = window.NtvtAuth.getCurrentUser();
      if (localUser) {
        return {
          ...localUser,
          id: fbUser?.uid || localUser.id,
          email: fbUser?.email || localUser.email || ""
        };
      }
    }
    if (fbUser && fbUser.uid) {
      return {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email || "Người dùng",
        email: fbUser.email || ""
      };
    }
    try {
      const sRaw = localStorage.getItem(SESSION_KEY);
      const uRaw = localStorage.getItem(USERS_KEY);
      const session = sRaw ? JSON.parse(sRaw) : null;
      const users = uRaw ? JSON.parse(uRaw) : [];
      if (session && session.userId && Array.isArray(users)) {
        return users.find((u) => u.id === session.userId) || null;
      }
    } catch {
      // Ignore storage error
    }
    return null;
  }

  function sanitizeEmailDocKey(email) {
    if (!email || typeof email !== "string") return "";
    const clean = email.trim().toLowerCase();
    if (!clean || clean.endsWith(".local") || !clean.includes("@")) return "";
    return "streak_email_" + clean.replace(/[^a-z0-9@._-]/g, "_");
  }

  function loadAllStreaks() {
    try {
      const raw = localStorage.getItem(STREAK_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveAllStreaks(map) {
    try {
      localStorage.setItem(STREAK_KEY, JSON.stringify(map));
    } catch {
      // Ignore quota error
    }
  }

  function migrateLegacyGuestIfAny(userId) {
    if (!userId) return;
    const map = loadAllStreaks();
    const guestDates = Array.isArray(map.guest_local) ? map.guest_local.filter(isValidDateKey) : [];
    if (guestDates.length === 0) return;

    const userDates = Array.isArray(map[userId]) ? map[userId].filter(isValidDateKey) : [];
    map[userId] = Array.from(new Set([...userDates, ...guestDates])).sort();
    delete map.guest_local;
    saveAllStreaks(map);
  }

  function getLocalDatesForUser(user) {
    if (!user || !user.id) return [];
    const map = loadAllStreaks();
    return Array.isArray(map[user.id]) ? map[user.id].filter(isValidDateKey).sort() : [];
  }

  function mergeDatesIntoLocal(userId, incomingDates) {
    if (!userId || !Array.isArray(incomingDates) || incomingDates.length === 0) return false;
    const validIncoming = incomingDates.filter(isValidDateKey);
    const map = loadAllStreaks();
    const localDates = Array.isArray(map[userId]) ? map[userId].filter(isValidDateKey) : [];
    const merged = Array.from(new Set([...localDates, ...validIncoming])).sort();

    if (merged.length !== localDates.length || merged.some((d, i) => d !== localDates[i])) {
      map[userId] = merged;
      saveAllStreaks(map);
      return true;
    }
    return false;
  }

  // =========================================================================
  // TẦNG 2: STREAK CALCULATOR
  // =========================================================================
  function computeStreakState(user) {
    const isLoggedIn = Boolean(user && user.id);
    if (!isLoggedIn) {
      return {
        isLoggedIn: false,
        count: 0,
        completedToday: false,
        isUnlocked: false,
        isLitNow: false,
        completedSet: new Set(),
        todayKey: toDateKey(new Date())
      };
    }

    const set = new Set(getLocalDatesForUser(user));
    const now = new Date();
    const todayKey = toDateKey(now);
    const completedToday = set.has(todayKey);

    let count = 0;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!completedToday) {
      cursor.setDate(cursor.getDate() - 1);
    }

    while (set.has(toDateKey(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const isUnlocked = count >= MIN_STREAK_DAYS;
    // Sau 12h00 đêm (completedToday === false) chuỗi tạm tắt (màu xám) cho đến khi hoàn thành câu đố
    const isLitNow = isUnlocked && completedToday;

    return {
      isLoggedIn: true,
      count,
      completedToday,
      isUnlocked,
      isLitNow,
      completedSet: set,
      todayKey
    };
  }

  // =========================================================================
  // TẦNG 3: CLOUD SYNC ENGINE (THUẦN FIRESTORE SDK GIỐNG GAMES.JS + REALTIME)
  // =========================================================================
  let syncStatusState = "idle"; // "idle" | "syncing" | "synced" | "error"
  let syncStatusDetail = "";
  let isSyncRunning = false;
  let needsResync = false;
  let pollTimerId = null;
  let authVerifyTimerId = null;
  let latestFbUser = null;
  let streakUnsubscribe = null;
  let subscribedUid = null;

  function getFirestoreDb() {
    try {
      if (typeof window.firebase !== "undefined" && typeof window.firebase.firestore === "function") {
        return window.firebase.firestore();
      }
    } catch {
      // Ignore
    }
    return null;
  }

  function formatSyncError(rawErr) {
    const msg = String(rawErr || "");
    if (/permission|insufficient|403/i.test(msg)) {
      return "Chưa mở quyền ghi Firestore Rules";
    }
    if (/timeout|aborted|offline|network/i.test(msg)) {
      return "Mạng chậm / ngoại tuyến (Nhấn thử lại)";
    }
    return msg || "Lỗi đồng bộ Cloud";
  }

  function startStreakRealtimeListener(uid) {
    const db = getFirestoreDb();
    if (!db || !uid) return;
    if (subscribedUid === uid && streakUnsubscribe) return;

    if (streakUnsubscribe) {
      try { streakUnsubscribe(); } catch {}
      streakUnsubscribe = null;
    }
    subscribedUid = uid;

    try {
      streakUnsubscribe = db
        .collection("leaderboard")
        .doc("streak_" + uid)
        .onSnapshot(
          (snap) => {
            if (!snap.exists) return;
            const remoteDates = Array.isArray(snap.data()?.completedDates)
              ? snap.data().completedDates.filter(isValidDateKey)
              : [];
            if (remoteDates.length > 0 && mergeDatesIntoLocal(uid, remoteDates)) {
              renderStreakUI();
            }
          },
          () => {
            // Ignore listener error, active sync handles reporting
          }
        );
    } catch {
      // Ignore
    }
  }

  async function syncCloudNow(extraDates = []) {
    const user = getActiveUser();
    if (!user || !user.id) {
      if (streakUnsubscribe) {
        try { streakUnsubscribe(); } catch {}
        streakUnsubscribe = null;
        subscribedUid = null;
      }
      setSyncBadge("idle");
      return;
    }

    const fbUser = getFirebaseAuthUser();
    if (!fbUser || !fbUser.uid) {
      if (performance.now() < 4000) {
        setSyncBadge("syncing", "⏳ Đang xác thực...");
        if (!authVerifyTimerId) {
          authVerifyTimerId = setTimeout(() => {
            authVerifyTimerId = null;
            syncCloudNow();
          }, 4200);
        }
      } else {
        setSyncBadge("error", "Nhấn để đăng nhập lại đồng bộ");
      }
      return;
    }
    if (authVerifyTimerId) {
      clearTimeout(authVerifyTimerId);
      authVerifyTimerId = null;
    }

    const uid = fbUser.uid;
    const email = (fbUser.email || user.email || "").trim().toLowerCase();
    migrateLegacyGuestIfAny(uid);

    // Nếu có ngày mới truyền vào, lưu ngay vào localStorage trước khi kiểm tra hàng đợi
    const validExtra = (extraDates || []).filter(isValidDateKey);
    if (validExtra.length > 0) {
      mergeDatesIntoLocal(uid, validExtra);
    }

    if (isSyncRunning) {
      needsResync = true;
      return;
    }

    const db = getFirestoreDb();
    if (!db) {
      setSyncBadge("error", "Chưa tải được Firestore SDK");
      return;
    }

    startStreakRealtimeListener(uid);

    isSyncRunning = true;
    try {
      if (syncStatusState !== "synced") {
        setSyncBadge("syncing", "☁️ Đang đồng bộ...");
      }

      const docRef = db.collection("leaderboard").doc("streak_" + uid);
      const emailDocId = sanitizeEmailDocKey(email);
      const emailRef = emailDocId ? db.collection("leaderboard").doc(emailDocId) : null;

      // Bước 1: Đọc trực tiếp từ server (nếu bị kẹt offline thì fallback đọc cache)
      const readDoc = async (ref) => {
        if (!ref) return { exists: false, dates: [] };
        let snap;
        try {
          snap = await ref.get({ source: "server" });
        } catch {
          snap = await ref.get();
        }
        const arr = snap.exists && Array.isArray(snap.data()?.completedDates)
          ? snap.data().completedDates.filter(isValidDateKey)
          : [];
        return { exists: snap.exists, dates: arr };
      };

      const [mainRead, emailRead] = await Promise.all([readDoc(docRef), readDoc(emailRef)]);

      // Bước 2: Hợp nhất hai chiều (Set-Union)
      const localDates = getLocalDatesForUser({ id: uid });
      const mergedDates = Array.from(
        new Set([...localDates, ...mainRead.dates, ...emailRead.dates])
      ).sort();

      if (mergeDatesIntoLocal(uid, mergedDates)) {
        renderStreakUI();
      }

      // Bước 3: Ghi lên Firestore bằng đúng cú pháp đơn giản của games.js
      if (mergedDates.length > 0) {
        const payload = {
          recordType: "streak_sync",
          playerId: String(uid),
          email: email,
          completedDates: mergedDates,
          updatedAt: new Date().toISOString()
        };

        const mainNeedsWrite = !mainRead.exists || mergedDates.some((d) => !mainRead.dates.includes(d));
        const emailNeedsWrite = Boolean(emailRef) && (!emailRead.exists || mergedDates.some((d) => !emailRead.dates.includes(d)));

        const writes = [];
        if (mainNeedsWrite) writes.push(docRef.set(payload, { merge: true }));
        if (emailNeedsWrite) writes.push(emailRef.set(payload, { merge: true }));

        if (writes.length > 0) {
          await Promise.all(writes);
        }
      }

      const nowTime = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      setSyncBadge("synced", `☁️ Đã đồng bộ (${nowTime})`);
      renderStreakUI();
    } catch (err) {
      setSyncBadge("error", formatSyncError(err?.message));
    } finally {
      isSyncRunning = false;
      if (needsResync) {
        needsResync = false;
        syncCloudNow();
      }
    }
  }

  // =========================================================================
  // TẦNG 4: UI RENDERER & EVENTS
  // =========================================================================
  function setSyncBadge(state, detail = "") {
    syncStatusState = state;
    syncStatusDetail = detail;
    const badge = document.getElementById("streakSyncBadge");
    if (!badge) return;

    const user = getActiveUser();
    if (!user || !user.id) {
      badge.hidden = true;
      return;
    }

    badge.hidden = false;
    badge.className = `streak-sync-badge ${state}`;
    if (state === "synced") {
      badge.textContent = detail || "☁️ Đã đồng bộ đa thiết bị";
      badge.title = "Chuỗi đã đồng bộ trên đám mây. Nhấn để đồng bộ tức thì.";
    } else if (state === "syncing") {
      badge.textContent = detail || "☁️ Đang đồng bộ...";
      badge.title = "Đang đồng bộ chuỗi học tập với máy chủ...";
    } else if (state === "error") {
      badge.textContent = detail ? `⚠️ ${detail}` : "⚠️ Lỗi đồng bộ (Nhấn thử lại)";
      badge.title =
        "Nếu báo Chưa mở quyền ghi Firestore Rules: vào Firebase Console -> Firestore Database -> tab Rules -> bật quyền ghi cho request.auth != null.";
    } else {
      badge.hidden = true;
    }
  }

  function promptLoginForStreak() {
    hideMiniPopup();
    if (window.NtvtAuth && typeof window.NtvtAuth.openAuthModal === "function") {
      window.NtvtAuth.openAuthModal("login");
    } else {
      document.getElementById("authOpenBtn")?.click();
    }
  }

  function renderStreakUI() {
    const user = getActiveUser();
    const st = computeStreakState(user);

    // 0. Header Streak Pill
    const hPill = document.getElementById("headerStreakPill");
    const hFlame = document.getElementById("headerStreakFlame");
    const hNum = document.getElementById("headerStreakNum");
    if (hPill) {
      hPill.classList.toggle("lit", st.isLitNow);
      hPill.classList.toggle("gray", !st.isLitNow);
      hPill.title = st.isLoggedIn
        ? `Chuỗi học tập: ${st.count} ngày (${user.name})`
        : "Đăng nhập tài khoản để mở & giữ Chuỗi học tập";
    }
    if (hFlame) {
      hFlame.classList.toggle("lit", st.isLitNow);
      hFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (hNum) {
      hNum.textContent = st.isLoggedIn ? String(st.count) : "🔒";
    }

    // 1. Trigger pill & Corner badge
    const trigFlame = document.getElementById("streakTriggerFlame");
    const trigText = document.getElementById("streakTriggerText");
    const cornerFlame = document.getElementById("streakCornerFlame");
    const cornerCount = document.getElementById("streakCornerCount");
    const lockBanner = document.getElementById("streakAuthLockBanner");

    if (trigFlame) {
      trigFlame.classList.toggle("lit", st.isLitNow);
      trigFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (trigText) {
      trigText.textContent = st.isLoggedIn ? `Chuỗi: ${st.count} ngày` : "Đăng nhập giữ chuỗi";
    }
    if (cornerFlame) {
      cornerFlame.classList.toggle("lit", st.isLitNow);
      cornerFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (cornerCount) {
      cornerCount.textContent = st.isLoggedIn ? `${st.count} ngày liên tiếp` : "Chưa đăng nhập";
    }
    if (lockBanner) {
      lockBanner.hidden = st.isLoggedIn;
    }

    setSyncBadge(syncStatusState, syncStatusDetail);

    // 2. Mini Pop-up
    const popFlame = document.getElementById("streakPopupFlame");
    const popDaysWrap = document.getElementById("streakPopupDaysWrap");
    const popDays = document.getElementById("streakPopupDays");
    const popStatus = document.getElementById("streakPopupStatus");
    const popDesc = document.getElementById("streakPopupDesc");
    const popLoginBtn = document.getElementById("streakPopupLoginBtn");

    if (popFlame) {
      popFlame.classList.toggle("lit", st.isLitNow);
      popFlame.classList.toggle("gray", !st.isLitNow);
      popFlame.textContent = st.isLoggedIn ? "🔥" : "🔒";
    }
    if (popDays) popDays.textContent = String(st.count);
    if (popDaysWrap) popDaysWrap.hidden = !st.isLoggedIn;
    if (popLoginBtn) popLoginBtn.hidden = st.isLoggedIn;

    if (popStatus) {
      if (!st.isLoggedIn) {
        popStatus.textContent = "Yêu cầu đăng nhập tài khoản";
      } else if (st.isLitNow) {
        popStatus.textContent = "Chuỗi đang cháy rực rỡ!";
      } else if (st.isUnlocked && !st.completedToday) {
        popStatus.textContent = "Đã qua 12h00 đêm — Tạm tắt";
      } else {
        popStatus.textContent = `Cần tối thiểu ${MIN_STREAK_DAYS} ngày liên tiếp (${st.count}/${MIN_STREAK_DAYS})`;
      }
    }
    if (popDesc) {
      if (!st.isLoggedIn) {
        popDesc.textContent =
          "Chỉ người dùng đã tạo tài khoản và đăng nhập mới được lưu giữ Chuỗi Học Tập và đồng bộ tự động giữa Máy tính & Điện thoại.";
      } else if (st.isLitNow) {
        popDesc.textContent =
          "Bạn đã hoàn thành câu đố hôm nay! Dữ liệu chuỗi được gộp tự động cho mọi thiết bị của bạn.";
      } else if (st.isUnlocked && !st.completedToday) {
        popDesc.textContent =
          "Hoàn thành 1 lượt câu đố/trò chơi hôm nay để thắp lại ngọn lửa chuỗi trên tài khoản của bạn.";
      } else {
        popDesc.textContent =
          "Hoàn thành ít nhất 1 trò chơi mỗi ngày trong 3 ngày liên tiếp để mở khóa ngọn lửa chuỗi (tự động đồng bộ đa thiết bị).";
      }
    }

    // 3. Square Calendar Grid
    const monthLabel = document.getElementById("streakMonthLabel");
    if (monthLabel) {
      monthLabel.textContent = `THÁNG ${viewMonth + 1} - ${viewYear}`;
    }

    const grid = document.getElementById("streakCalGrid");
    if (!grid) return;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curDay = now.getDate();

    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    let html = "";
    for (let i = 0; i < startOffset; i++) {
      html += `<div class="streak-day-cell empty" aria-hidden="true"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const isLitDay = st.isLoggedIn && st.completedSet.has(key);
      const isPastMonth = viewYear < curYear || (viewYear === curYear && viewMonth < curMonth);
      const isSameMonth = viewYear === curYear && viewMonth === curMonth;
      const isPastMissed = st.isLoggedIn && (isPastMonth || (isSameMonth && day < curDay)) && !isLitDay;
      const isToday = isSameMonth && day === curDay;

      let cls = "streak-day-cell";
      let icon = "";
      if (!st.isLoggedIn) {
        cls += " locked";
        icon = `<span class="streak-day-icon" style="opacity:0.22;">🔒</span>`;
      } else if (isLitDay) {
        cls += " lit";
        icon = `<span class="streak-day-icon" title="Đã thắp chuỗi">🔥</span>`;
      } else if (isPastMissed) {
        cls += " missed";
        icon = `<span class="streak-day-icon" title="Chưa làm câu đố">🕸️</span>`;
      } else if (isToday) {
        cls += " today";
        icon = `<span class="streak-day-icon" title="Hôm nay (Chưa hoàn thành)" style="opacity:0.45;">🔥</span>`;
      } else {
        icon = `<span class="streak-day-icon" style="opacity:0.2;">·</span>`;
      }

      html += `
        <div class="${cls}" title="Ngày ${day}/${viewMonth + 1}/${viewYear}">
          ${icon}
          <span class="streak-day-num">${day}</span>
        </div>
      `;
    }

    grid.innerHTML = html;
  }

  function showMiniPopup() {
    const popup = document.getElementById("streakMiniPopup");
    if (!popup) return;
    renderStreakUI();
    popup.hidden = false;
  }

  function hideMiniPopup() {
    const popup = document.getElementById("streakMiniPopup");
    if (popup) popup.hidden = true;
  }

  function recordTodayCompletion() {
    const user = getActiveUser();
    const fbUser = getFirebaseAuthUser();
    const uid = fbUser?.uid || user?.id;

    if (!uid) {
      renderStreakUI();
      showMiniPopup();
      return;
    }

    const todayKey = toDateKey(new Date());
    mergeDatesIntoLocal(uid, [todayKey]);
    renderStreakUI();
    showMiniPopup();
    syncCloudNow([todayKey]);
  }

  window.ChemLabStreak = {
    recordTodayCompletion,
    renderStreakUI,
    showMiniPopup,
    syncNow: () => syncCloudNow()
  };

  function initStreak() {
    document.getElementById("streakTriggerBtn")?.addEventListener("click", () => {
      syncCloudNow();
      const popup = document.getElementById("streakMiniPopup");
      if (popup?.hidden) showMiniPopup();
      else hideMiniPopup();
    });

    document.getElementById("headerStreakPill")?.addEventListener("click", () => {
      syncCloudNow();
      const popup = document.getElementById("streakMiniPopup");
      if (popup?.hidden) showMiniPopup();
      else hideMiniPopup();
    });

    document.getElementById("closeStreakPopupBtn")?.addEventListener("click", hideMiniPopup);
    document.getElementById("streakPopupLoginBtn")?.addEventListener("click", promptLoginForStreak);
    document.getElementById("streakCalLoginBtn")?.addEventListener("click", promptLoginForStreak);

    document.getElementById("streakSyncBadge")?.addEventListener("click", () => {
      if (!getFirebaseAuthUser()) {
        promptLoginForStreak();
        return;
      }
      syncStatusState = "syncing";
      setSyncBadge("syncing", "☁️ Đang đồng bộ...");
      syncCloudNow();
    });

    document.getElementById("streakPrevMonthBtn")?.addEventListener("click", () => {
      viewMonth -= 1;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear -= 1;
      }
      renderStreakUI();
    });

    document.getElementById("streakNextMonthBtn")?.addEventListener("click", () => {
      viewMonth += 1;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear += 1;
      }
      renderStreakUI();
    });

    window.addEventListener("ntvt-auth-changed", () => {
      renderStreakUI();
      syncCloudNow();
    });

    window.addEventListener("storage", () => {
      renderStreakUI();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        syncCloudNow();
      }
    });
    window.addEventListener("focus", () => {
      syncCloudNow();
    });

    if (typeof window.firebase !== "undefined" && typeof window.firebase.auth === "function") {
      try {
        window.firebase.auth().onAuthStateChanged((fbUser) => {
          latestFbUser = fbUser || null;
          renderStreakUI();
          syncCloudNow();
        });
      } catch {
        // Ignore
      }
    }

    if (pollTimerId) clearInterval(pollTimerId);
    pollTimerId = setInterval(() => {
      if (document.visibilityState === "visible" && getActiveUser()) {
        syncCloudNow();
      }
    }, 15000);

    let lastDayKey = toDateKey(new Date());
    setInterval(() => {
      const currentKey = toDateKey(new Date());
      if (currentKey !== lastDayKey) {
        lastDayKey = currentKey;
        renderStreakUI();
      }
    }, 30000);

    renderStreakUI();
    syncCloudNow();
  }

  document.addEventListener("DOMContentLoaded", initStreak);
})();
