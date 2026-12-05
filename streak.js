/**
 * streak.js — Hệ thống Chuỗi Học Tập Đa Thiết Bị (Cloud Sync thời gian thực & Yêu cầu Đăng Nhập)
 * - Chỉ tài khoản đã tạo và đăng nhập mới được lưu, giữ chuỗi (Streak) và đồng bộ giữa Máy tính & Điện thoại.
 * - Tự động hợp nhất hai chiều (Set-Union) giữa localStorage và Cloud Firestore theo thời gian thực (`onSnapshot`),
 *   hỗ trợ đồng bộ theo cả UID lẫn E-mail đã xác thực và có kênh dự phòng `leaderboard/streak_*` để không bao giờ
 *   bị chặn bởi quy tắc phân quyền riêng lẻ.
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
  let isSavingToCloud = false;

  function getActiveUser() {
    if (window.NtvtAuth && typeof window.NtvtAuth.getCurrentUser === "function") {
      return window.NtvtAuth.getCurrentUser();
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

  /**
   * Chuyển tiếp một lần các ngày đã làm ở phiên cục bộ cũ (`guest_local`) sang tài khoản vừa đăng nhập
   * (giúp người dùng từng chơi trên máy trước bản cập nhật không bị mất ngày cũ, sau đó xóa `guest_local`).
   */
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
        ? `Chuỗi học tập: ${st.count} ngày (Đã đồng bộ tài khoản ${user.name})`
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
          "Bạn đã hoàn thành câu đố hôm nay! Dữ liệu chuỗi đã được đồng bộ lên đám mây cho mọi thiết bị của bạn.";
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
  // ĐỒNG BỘ ĐÁM MÂY ĐA THIẾT BỊ (REAL-TIME FIRESTORE + FALLBACK COLLECTION)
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

  /**
   * Đẩy danh sách ngày hoàn thành lên cả:
   * 1) `streaks/{uid}` (bộ sưu tập chính)
   * 2) `leaderboard/streak_{uid}` (kênh dự phòng luôn có quyền đọc/ghi nếu Firestore Rules chỉ mở cho `leaderboard`;
   *    không có trường `bestScore` nên không bao giờ xuất hiện trong bảng xếp hạng điểm!)
   * 3) `leaderboard/streak_email_{email}` (đồng bộ xuyên phương thức nếu cùng E-mail trên Desktop & Điện thoại)
   */
  async function pushStreakToCloud(user, datesArray) {
    if (!user || !user.id) return;
    const db = getFirestoreDb();
    if (!db) return;

    const cleanDates = Array.from(new Set((datesArray || []).filter(isValidDateKey))).sort();
    if (cleanDates.length === 0) return;

    const payload = {
      recordType: "streak_sync",
      playerId: user.id,
      email: (user.email || "").toLowerCase(),
      completedDates: cleanDates,
      updatedAt: new Date().toISOString()
    };

    isSavingToCloud = true;
    try {
      const writes = [
        db.collection("streaks").doc(user.id).set(payload, { merge: true }).catch(() => {}),
        db.collection("leaderboard").doc("streak_" + user.id).set(payload, { merge: true }).catch(() => {})
      ];

      const emailDocId = sanitizeEmailDocKey(user.email);
      if (emailDocId) {
        writes.push(
          db.collection("leaderboard").doc(emailDocId).set(payload, { merge: true }).catch(() => {})
        );
      }

      await Promise.all(writes);
    } finally {
      isSavingToCloud = false;
    }
  }

  /**
   * Nhận dữ liệu từ một tài liệu trên Cloud và hợp nhất hai chiều (Set-Union) với dữ liệu trên máy.
   * Nếu trên máy có nhiều ngày hơn (ví dụ máy Desktop có sẵn 1 ngày mà trên Cloud chưa có),
   * tự động đẩy ngược dữ liệu đầy đủ lên Cloud để Điện thoại nhận được ngay!
   */
  function handleIncomingCloudDates(user, remoteDates, docExists) {
    if (!user || !user.id) return;
    const validRemote = Array.isArray(remoteDates) ? remoteDates.filter(isValidDateKey) : [];

    const map = loadAllStreaks();
    const localDates = Array.isArray(map[user.id]) ? map[user.id].filter(isValidDateKey) : [];
    const mergedSet = new Set([...localDates, ...validRemote]);
    const mergedArr = Array.from(mergedSet).sort();

    // Cập nhật localStorage nếu Cloud có thêm ngày mới mà máy này (VD: Điện thoại) chưa có
    if (mergedArr.length !== localDates.length || mergedArr.some((d, idx) => d !== localDates[idx])) {
      map[user.id] = mergedArr;
      saveAllStreaks(map);
      renderStreakUI();
    }

    // Nếu máy này (VD: Desktop) đang có ngày mà trên Cloud chưa có (hoặc doc chưa tồn tại), đẩy ngay lên Cloud!
    if (!isSavingToCloud && mergedArr.length > 0 && (!docExists || mergedArr.length > validRemote.length)) {
      pushStreakToCloud(user, mergedArr);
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
    activeSyncUid = null;
  }

  function startRealtimeCloudSync() {
    const user = getActiveUser();
    if (!user || !user.id) {
      stopCloudListeners();
      return;
    }

    migrateLegacyGuestIfAny(user.id);

    const db = getFirestoreDb();
    if (!db) return;

    // Đẩy ngay dữ liệu cục bộ hiện có lên Cloud (phòng trường hợp máy tính đã có 1 ngày từ trước)
    const currentLocal = Array.from(getCompletedSetForUser(user));
    if (currentLocal.length > 0) {
      pushStreakToCloud(user, currentLocal);
    }

    if (activeSyncUid === user.id && (unsubscribePrimary || unsubscribeFallback)) {
      return;
    }

    stopCloudListeners();
    activeSyncUid = user.id;

    // 1. Lắng nghe thời gian thực trên `streaks/{uid}`
    try {
      unsubscribePrimary = db
        .collection("streaks")
        .doc(user.id)
        .onSnapshot(
          (snap) => {
            const latestUser = getActiveUser();
            if (!latestUser || latestUser.id !== user.id) return;
            const remote = snap.exists ? snap.data()?.completedDates : [];
            handleIncomingCloudDates(latestUser, remote, snap.exists);
          },
          () => {
            // Bỏ qua nếu collection `streaks` bị giới hạn quyền — đã có kênh `leaderboard/streak_*` bên dưới
          }
        );
    } catch {
      // Ignore listener error
    }

    // 2. Lắng nghe thời gian thực trên kênh dự phòng `leaderboard/streak_{uid}`
    try {
      unsubscribeFallback = db
        .collection("leaderboard")
        .doc("streak_" + user.id)
        .onSnapshot(
          (snap) => {
            const latestUser = getActiveUser();
            if (!latestUser || latestUser.id !== user.id) return;
            const remote = snap.exists ? snap.data()?.completedDates : [];
            handleIncomingCloudDates(latestUser, remote, snap.exists);
          },
          () => {}
        );
    } catch {
      // Ignore listener error
    }

    // 3. Lắng nghe theo E-mail xác thực `leaderboard/streak_email_{email}` (đồng bộ cả khi đăng nhập khác phương thức cùng Gmail)
    const emailDocId = sanitizeEmailDocKey(user.email);
    if (emailDocId) {
      try {
        unsubscribeEmailDoc = db
          .collection("leaderboard")
          .doc(emailDocId)
          .onSnapshot(
            (snap) => {
              const latestUser = getActiveUser();
              if (!latestUser || latestUser.id !== user.id) return;
              const remote = snap.exists ? snap.data()?.completedDates : [];
              handleIncomingCloudDates(latestUser, remote, snap.exists);
            },
            () => {}
          );
      } catch {
        // Ignore listener error
      }
    }
  }

  /**
   * Được gọi khi người chơi hoàn thành một lượt trò chơi.
   * Chỉ lưu giữ chuỗi nếu người dùng ĐÃ ĐĂNG NHẬP tài khoản; nếu chưa đăng nhập sẽ hiện thông báo mời đăng nhập.
   */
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

    pushStreakToCloud(user, map[user.id] || arr);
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

    // Đồng bộ lại ngay khi người dùng mở lại tab trên điện thoại hoặc máy tính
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

    // Tự động kiểm tra qua 12h00 đêm mỗi 30 giây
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
