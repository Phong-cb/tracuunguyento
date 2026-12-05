/**
 * streak.js — Hệ thống Chuỗi Học Tập Đa Thiết Bị (Đồng bộ Đám mây Nguyên tử & Yêu cầu Đăng Nhập)
 *
 * Cơ chế đồng bộ chuẩn xác giữa Desktop & Điện thoại (kể cả iOS In-App Browser):
 * 1. Đợi `firebase.auth().currentUser` khôi phục xong JWT token rồi mới mở kết nối Firestore
 *    (tránh lỗi `permission-denied` lúc 0ms làm chết listener `onSnapshot`).
 * 2. Sử dụng `firebase.firestore.FieldValue.arrayUnion(...dates)` để gộp nguyên tử trên máy chủ Google:
 *    Máy tính có ngày [4/12] + Điện thoại có ngày [5/12] -> tự động gộp thành [4/12, 5/12] (2 ngày liên tiếp),
 *    TUYỆT ĐỐI KHÔNG bao giờ để thiết bị này ghi đè làm mất ngày của thiết bị kia.
 * 3. Kết hợp cả `.get()` chủ động + `.onSnapshot()` thời gian thực + hiển thị huy hiệu trạng thái đồng bộ rõ ràng.
 */
(function () {
  "use strict";

  const STREAK_KEY = "tracuunguyento_streak_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";
  const USERS_KEY = "tracuunguyento_users_v1";
  const MIN_STREAK_DAYS = 3;

  const initNow = new Date();
  let viewYear = initNow.getFullYear();
  let viewMonth = initNow.getMonth();

  let activeSyncUid = null;
  let unsubscribePrimary = null;
  let unsubscribeFallback = null;
  let unsubscribeEmailDoc = null;
  let isPrimaryAlive = false;
  let isFallbackAlive = false;
  let syncStatusState = "idle"; // "idle" | "syncing" | "synced" | "error"
  let syncStatusDetail = "";

  function getFirebaseAuthUser() {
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
    if (window.NtvtAuth && typeof window.NtvtAuth.getCurrentUser === "function") {
      const u = window.NtvtAuth.getCurrentUser();
      if (u) return u;
    }
    const fbUser = getFirebaseAuthUser();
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

  function toDateKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isValidDateKey(str) {
    return typeof str === "string" && /^\d{4}-\d{2}-\d{2}$/.test(str);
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
    const merged = Array.from(new Set([...userDates, ...guestDates])).sort();
    map[userId] = merged;
    delete map.guest_local;
    saveAllStreaks(map);
  }

  function getCompletedSetForUser(user) {
    if (!user || !user.id) return new Set();
    const map = loadAllStreaks();
    const arr = Array.isArray(map[user.id]) ? map[user.id].filter(isValidDateKey) : [];
    return new Set(arr);
  }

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

    const set = getCompletedSetForUser(user);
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
      badge.textContent = "☁️ Đã đồng bộ đa thiết bị";
      badge.title = "Chuỗi học tập của bạn đã được đồng bộ thời gian thực trên Cloud Firestore.";
    } else if (state === "syncing") {
      badge.textContent = "☁️ Đang đồng bộ...";
      badge.title = "Đang kết nối và gộp dữ liệu chuỗi trên đám mây...";
    } else if (state === "error") {
      badge.textContent = "⚠️ Cần bật Firestore Database";
      badge.title =
        detail ||
        "Vào Firebase Console (dự án tracuunguyento) -> Firestore Database -> Create database & mở Rules cho phép người dùng đăng nhập đọc/ghi.";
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

    // 0. Compact Header Streak Pill (Desktop & Mobile)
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

    // 1. Trigger pill & Corner badge trong tab Trò Chơi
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

    // 2. Mini Pop-up content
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
    if (popDays) {
      popDays.textContent = String(st.count);
    }
    if (popDaysWrap) {
      popDaysWrap.hidden = !st.isLoggedIn;
    }
    if (popLoginBtn) {
      popLoginBtn.hidden = st.isLoggedIn;
    }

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

    // 3. Calendar grid (theo viewYear, viewMonth)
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

  // =========================================================================
  // ĐỒNG BỘ ĐÁM MÂY NGUYÊN TỬ (ATOMIC ARRAY-UNION + ACTIVE PULL + REALTIME)
  // =========================================================================
  function getFirestoreDb() {
    if (typeof window.firebase === "undefined" || typeof window.firebase.firestore !== "function") {
      return null;
    }
    try {
      return window.firebase.firestore();
    } catch {
      return null;
    }
  }

  function getDocRefsForUser(db, user) {
    const refs = [
      { name: "primary", ref: db.collection("streaks").doc(user.id) },
      { name: "fallback", ref: db.collection("leaderboard").doc("streak_" + user.id) }
    ];
    const emailDocId = sanitizeEmailDocKey(user.email);
    if (emailDocId) {
      refs.push({ name: "email", ref: db.collection("leaderboard").doc(emailDocId) });
    }
    return refs;
  }

  /**
   * Ghi ngày lên Cloud bằng `FieldValue.arrayUnion(...cleanDates)`:
   * Gộp nguyên tử trên server Firestore — KHÔNG BAO GIỜ ghi đè làm mất ngày của thiết bị khác!
   */
  async function pushStreakToCloudAtomic(user, datesArray) {
    if (!user || !user.id) return false;
    const fbUser = getFirebaseAuthUser();
    if (!fbUser || fbUser.uid !== user.id) return false; // Chờ Firebase Auth sẵn sàng token

    const db = getFirestoreDb();
    if (!db) return false;

    const cleanDates = Array.from(new Set((datesArray || []).filter(isValidDateKey))).sort();
    if (cleanDates.length === 0) return true;

    const hasArrayUnion =
      window.firebase?.firestore?.FieldValue &&
      typeof window.firebase.firestore.FieldValue.arrayUnion === "function";

    const completedField = hasArrayUnion
      ? window.firebase.firestore.FieldValue.arrayUnion(...cleanDates)
      : cleanDates;

    const payload = {
      recordType: "streak_sync",
      playerId: user.id,
      email: (user.email || fbUser.email || "").toLowerCase(),
      completedDates: completedField,
      updatedAt: new Date().toISOString()
    };

    const refs = getDocRefsForUser(db, user);
    let anySuccess = false;
    let lastErr = null;

    await Promise.all(
      refs.map(async (item) => {
        try {
          await item.ref.set(payload, { merge: true });
          anySuccess = true;
        } catch (err) {
          lastErr = err;
        }
      })
    );

    if (anySuccess) {
      setSyncBadge("synced");
    } else if (lastErr) {
      setSyncBadge("error", lastErr?.message || "");
    }
    return anySuccess;
  }

  function mergeDatesIntoLocal(userId, incomingDates) {
    if (!userId || !Array.isArray(incomingDates) || incomingDates.length === 0) return [];
    const validIncoming = incomingDates.filter(isValidDateKey);
    const map = loadAllStreaks();
    const localDates = Array.isArray(map[userId]) ? map[userId].filter(isValidDateKey) : [];
    const merged = Array.from(new Set([...localDates, ...validIncoming])).sort();

    if (merged.length !== localDates.length || merged.some((d, i) => d !== localDates[i])) {
      map[userId] = merged;
      saveAllStreaks(map);
      renderStreakUI();
    }
    return merged;
  }

  /**
   * Kéo chủ động `.get()` từ tất cả tài liệu Cloud của người dùng (rất quan trọng cho iOS WebView),
   * gộp với dữ liệu cục bộ trên máy rồi đẩy ngược phần hợp nhất nguyên tử lên Cloud.
   */
  async function performActivePullAndMerge() {
    const user = getActiveUser();
    const fbUser = getFirebaseAuthUser();
    if (!user || !user.id) {
      setSyncBadge("idle");
      return;
    }

    migrateLegacyGuestIfAny(user.id);

    // Nếu Firebase Auth chưa khôi phục xong token từ IndexedDB, đợi sự kiện `onAuthStateChanged`
    if (!fbUser || fbUser.uid !== user.id) {
      setSyncBadge("syncing");
      return;
    }

    const db = getFirestoreDb();
    if (!db) return;

    if (syncStatusState !== "synced") {
      setSyncBadge("syncing");
    }

    const refs = getDocRefsForUser(db, user);
    const collectedCloudDates = new Set();
    let anyReadSuccess = false;
    let lastReadErr = null;

    await Promise.all(
      refs.map(async (item) => {
        try {
          const snap = await item.ref.get();
          anyReadSuccess = true;
          if (snap.exists) {
            const arr = snap.data()?.completedDates;
            if (Array.isArray(arr)) {
              arr.filter(isValidDateKey).forEach((d) => collectedCloudDates.add(d));
            }
          }
        } catch (err) {
          lastReadErr = err;
        }
      })
    );

    if (!anyReadSuccess) {
      setSyncBadge("error", lastReadErr?.message || "");
      return;
    }

    const cloudArr = Array.from(collectedCloudDates);
    if (cloudArr.length > 0) {
      mergeDatesIntoLocal(user.id, cloudArr);
    }

    // Kiểm tra xem máy hiện tại có ngày nào mà Cloud chưa có đủ không -> đẩy nguyên tử lên Cloud
    const allLocalNow = Array.from(getCompletedSetForUser(user));
    const missingOnCloud = allLocalNow.some((d) => !collectedCloudDates.has(d));
    if (allLocalNow.length > 0 && (missingOnCloud || collectedCloudDates.size < allLocalNow.length)) {
      await pushStreakToCloudAtomic(user, allLocalNow);
    } else {
      setSyncBadge("synced");
    }
  }

  function stopCloudListeners() {
    if (unsubscribePrimary) {
      try { unsubscribePrimary(); } catch {}
      unsubscribePrimary = null;
    }
    if (unsubscribeFallback) {
      try { unsubscribeFallback(); } catch {}
      unsubscribeFallback = null;
    }
    if (unsubscribeEmailDoc) {
      try { unsubscribeEmailDoc(); } catch {}
      unsubscribeEmailDoc = null;
    }
    isPrimaryAlive = false;
    isFallbackAlive = false;
    activeSyncUid = null;
  }

  function startRealtimeCloudSync() {
    const user = getActiveUser();
    const fbUser = getFirebaseAuthUser();

    if (!user || !user.id) {
      stopCloudListeners();
      setSyncBadge("idle");
      return;
    }

    migrateLegacyGuestIfAny(user.id);

    // Chưa có token Firebase Auth -> chờ `ntvt-auth-changed` từ `fbAuth.onAuthStateChanged`!
    if (!fbUser || fbUser.uid !== user.id) {
      setSyncBadge("syncing");
      return;
    }

    // Luôn thực hiện 1 lượt kéo + gộp chủ động để đảm bảo khớp ngay trên cả iOS/Mobile
    performActivePullAndMerge();

    if (activeSyncUid === user.id && (isPrimaryAlive || isFallbackAlive)) {
      return;
    }

    stopCloudListeners();
    activeSyncUid = user.id;

    const db = getFirestoreDb();
    if (!db) return;

    const handleSnapshot = (snap) => {
      const latestUser = getActiveUser();
      if (!latestUser || latestUser.id !== user.id) return;
      setSyncBadge("synced");
      if (!snap.exists) {
        const localArr = Array.from(getCompletedSetForUser(latestUser));
        if (localArr.length > 0) {
          pushStreakToCloudAtomic(latestUser, localArr);
        }
        return;
      }
      const remoteDates = Array.isArray(snap.data()?.completedDates) ? snap.data().completedDates : [];
      if (remoteDates.length > 0) {
        mergeDatesIntoLocal(latestUser.id, remoteDates);
      }
      const localAfter = Array.from(getCompletedSetForUser(latestUser));
      if (localAfter.some((d) => !remoteDates.includes(d))) {
        pushStreakToCloudAtomic(latestUser, localAfter);
      }
    };

    // 1. Lắng nghe `streaks/{uid}`
    try {
      isPrimaryAlive = true;
      unsubscribePrimary = db
        .collection("streaks")
        .doc(user.id)
        .onSnapshot(handleSnapshot, (err) => {
          isPrimaryAlive = false;
          unsubscribePrimary = null;
          if (!isFallbackAlive) {
            setSyncBadge("error", err?.message || "");
          }
        });
    } catch {
      isPrimaryAlive = false;
    }

    // 2. Lắng nghe kênh dự phòng `leaderboard/streak_{uid}`
    try {
      isFallbackAlive = true;
      unsubscribeFallback = db
        .collection("leaderboard")
        .doc("streak_" + user.id)
        .onSnapshot(handleSnapshot, (err) => {
          isFallbackAlive = false;
          unsubscribeFallback = null;
          if (!isPrimaryAlive) {
            setSyncBadge("error", err?.message || "");
          }
        });
    } catch {
      isFallbackAlive = false;
    }

    // 3. Lắng nghe theo E-mail xác thực `leaderboard/streak_email_{email}`
    const emailDocId = sanitizeEmailDocKey(user.email || fbUser.email);
    if (emailDocId) {
      try {
        unsubscribeEmailDoc = db
          .collection("leaderboard")
          .doc(emailDocId)
          .onSnapshot(handleSnapshot, () => {
            unsubscribeEmailDoc = null;
          });
      } catch {
        unsubscribeEmailDoc = null;
      }
    }
  }

  function recordTodayCompletion() {
    const user = getActiveUser();
    if (!user || !user.id) {
      renderStreakUI();
      showMiniPopup();
      return;
    }

    const map = loadAllStreaks();
    const arr = Array.isArray(map[user.id]) ? map[user.id].filter(isValidDateKey) : [];
    const todayKey = toDateKey(new Date());
    if (!arr.includes(todayKey)) {
      arr.push(todayKey);
      arr.sort();
      map[user.id] = arr;
      saveAllStreaks(map);
    }

    pushStreakToCloudAtomic(user, map[user.id] || arr);
    renderStreakUI();
    showMiniPopup();
  }

  window.ChemLabStreak = {
    recordTodayCompletion,
    renderStreakUI,
    showMiniPopup,
    syncNow: startRealtimeCloudSync
  };

  function initStreak() {
    document.getElementById("streakTriggerBtn")?.addEventListener("click", () => {
      const popup = document.getElementById("streakMiniPopup");
      if (popup?.hidden) showMiniPopup();
      else hideMiniPopup();
    });

    document.getElementById("headerStreakPill")?.addEventListener("click", () => {
      const popup = document.getElementById("streakMiniPopup");
      if (popup?.hidden) showMiniPopup();
      else hideMiniPopup();
    });

    document.getElementById("closeStreakPopupBtn")?.addEventListener("click", hideMiniPopup);
    document.getElementById("streakPopupLoginBtn")?.addEventListener("click", promptLoginForStreak);
    document.getElementById("streakCalLoginBtn")?.addEventListener("click", promptLoginForStreak);

    // Nhấn vào huy hiệu đồng bộ để chủ động làm mới đồng bộ ngay lập tức
    document.getElementById("streakSyncBadge")?.addEventListener("click", () => {
      startRealtimeCloudSync();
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
      startRealtimeCloudSync();
      renderStreakUI();
    });

    window.addEventListener("storage", () => {
      renderStreakUI();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        startRealtimeCloudSync();
        renderStreakUI();
      }
    });
    window.addEventListener("focus", () => {
      startRealtimeCloudSync();
      renderStreakUI();
    });

    // Cũng gắn trực tiếp vào Firebase Auth nếu có để bắt ngay khoảnh khắc token sẵn sàng
    if (typeof window.firebase !== "undefined" && typeof window.firebase.auth === "function") {
      try {
        window.firebase.auth().onAuthStateChanged(() => {
          startRealtimeCloudSync();
          renderStreakUI();
        });
      } catch {
        // Ignore
      }
    }

    let lastDayKey = toDateKey(new Date());
    setInterval(() => {
      const currentKey = toDateKey(new Date());
      if (currentKey !== lastDayKey) {
        lastDayKey = currentKey;
        renderStreakUI();
      }
    }, 30000);

    startRealtimeCloudSync();
    renderStreakUI();
  }

  document.addEventListener("DOMContentLoaded", initStreak);
})();
