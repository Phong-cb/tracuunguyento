/**
 * streak.js — Hệ thống Chuỗi Học Tập Đa Thiết Bị (Direct HTTPS REST Sync + Atomic Merge + Auth Gate)
 *
 * Khắc phục triệt để lỗi lệch dữ liệu trên iOS In-App WebView (Google App, Zalo, Safari, Chrome Mobile):
 * - Sử dụng trực tiếp giao thức HTTPS REST API của Cloud Firestore (`fetch` với `cache: "no-store"`
 *   và header `Authorization: Bearer <Firebase_ID_Token>`) kết hợp `appendMissingElements` nguyên tử.
 * - Vượt qua hoàn toàn lỗi kẹt bộ nhớ đệm IndexedDB cục bộ và lỗi nghẽn luồng WebChannel trên iPhone.
 * - Chỉ hiển thị huy hiệu xanh `☁️ Đã đồng bộ đa thiết bị` khi CẢ ĐỌC VÀ GHI lên máy chủ đều trả về HTTP 200 OK.
 */
(function () {
  "use strict";

  const STREAK_KEY = "tracuunguyento_streak_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";
  const USERS_KEY = "tracuunguyento_users_v1";
  const FIREBASE_PROJECT_ID = "tracuunguyento";
  const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const MIN_STREAK_DAYS = 3;

  const initNow = new Date();
  let viewYear = initNow.getFullYear();
  let viewMonth = initNow.getMonth();

  let syncStatusState = "idle"; // "idle" | "syncing" | "synced" | "error"
  let syncStatusDetail = "";
  let syncInFlightPromise = null;
  let pollIntervalId = null;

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
      badge.textContent = "☁️ Đã đồng bộ đa thiết bị (Nhấn để làm mới)";
      badge.title = "Chuỗi học tập đang khớp trực tiếp với máy chủ đám mây. Nhấn để đồng bộ tức thì.";
    } else if (state === "syncing") {
      badge.textContent = "☁️ Đang đồng bộ máy chủ...";
      badge.title = "Đang tải và hợp nhất chuỗi từ máy chủ đám mây...";
    } else if (state === "error") {
      badge.textContent = "⚠️ Lỗi quyền đồng bộ (Nhấn thử lại)";
      badge.title =
        detail ||
        "Không thể đọc/ghi dữ liệu chuỗi trên Firestore. Hãy kiểm tra tab Rules trong Firebase Console.";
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
  // TRỰC TIẾP HTTPS REST NO-CACHE TỚI CLOUD FIRESTORE (CHỐNG KẸT CACHE iOS)
  // =========================================================================
  function buildCloudDocPaths(uid, email) {
    const paths = [
      `streaks/${encodeURIComponent(uid)}`,
      `leaderboard/${encodeURIComponent("streak_" + uid)}`
    ];
    const emailKey = sanitizeEmailDocKey(email);
    if (emailKey) {
      paths.push(`leaderboard/${encodeURIComponent(emailKey)}`);
    }
    return paths;
  }

  async function restFetchDatesFromPath(relPath, idToken) {
    const url = `${FIRESTORE_REST_BASE}/${relPath}`;
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });

    if (res.status === 404) {
      const errBody = await res.json().catch(() => null);
      const errMsg = errBody?.error?.message || "";
      if (/does not exist|datastore\/setup/i.test(errMsg)) {
        return {
          ok: false,
          exists: false,
          dates: [],
          error: "Chưa tạo Firestore Database trên Firebase Console."
        };
      }
      return { ok: true, exists: false, dates: [] };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      return {
        ok: false,
        exists: false,
        dates: [],
        error: errBody?.error?.message || `HTTP ${res.status}`
      };
    }

    const doc = await res.json();
    const rawValues = doc?.fields?.completedDates?.arrayValue?.values;
    const dates = Array.isArray(rawValues)
      ? rawValues.map((v) => v?.stringValue).filter(isValidDateKey)
      : [];

    return { ok: true, exists: true, dates };
  }

  async function restAppendDatesToPath(relPath, datesArray, uid, email, idToken) {
    const cleanDates = Array.from(new Set((datesArray || []).filter(isValidDateKey))).sort();
    if (cleanDates.length === 0) return { ok: true };

    const decodedRelPath = relPath
      .split("/")
      .map((seg) => decodeURIComponent(seg))
      .join("/");

    const docFullName = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${decodedRelPath}`;
    const commitUrl = `${FIRESTORE_REST_BASE}:commit`;

    const body = {
      writes: [
        {
          update: {
            name: docFullName,
            fields: {
              recordType: { stringValue: "streak_sync" },
              playerId: { stringValue: String(uid) },
              email: { stringValue: String(email || "").toLowerCase() }
            }
          },
          updateMask: {
            fieldPaths: ["recordType", "playerId", "email"]
          },
          updateTransforms: [
            {
              fieldPath: "completedDates",
              appendMissingElements: {
                values: cleanDates.map((d) => ({ stringValue: d }))
              }
            },
            {
              fieldPath: "updatedAt",
              setToServerValue: "REQUEST_TIME"
            }
          ]
        }
      ]
    };

    const res = await fetch(commitUrl, {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      return {
        ok: false,
        error: errBody?.error?.message || `HTTP ${res.status}`
      };
    }
    return { ok: true };
  }

  /**
   * Chu trình đồng bộ hoàn chỉnh 2 chiều qua HTTPS REST (không bao giờ dùng cache cũ):
   * 1. Lấy JWT token tươi từ `firebase.auth().currentUser.getIdToken()`.
   * 2. Đọc trực tiếp từ cả 3 đường dẫn (`streaks/{uid}`, `leaderboard/streak_{uid}`, `leaderboard/streak_email_{email}`).
   * 3. Hợp nhất (Set-Union) tất cả các ngày từ máy chủ và từ `localStorage` của máy hiện tại.
   * 4. Nếu bất kỳ tài liệu nào trên máy chủ còn thiếu ngày sau khi hợp nhất -> ghi nguyên tử `appendMissingElements` lên tất cả tài liệu!
   * 5. Chỉ bật huy hiệu xanh `☁️ Đã đồng bộ` khi đọc VÀ ghi đều thành công thật sự trên máy chủ.
   */
  async function syncCloudNow(extraDatesToInclude = []) {
    if (syncInFlightPromise) {
      return syncInFlightPromise;
    }

    syncInFlightPromise = (async () => {
      try {
        const user = getActiveUser();
        if (!user || !user.id) {
          setSyncBadge("idle");
          return;
        }

        const fbUser = getFirebaseAuthUser();
        if (!fbUser || !fbUser.uid) {
          setSyncBadge("syncing");
          return;
        }

        // Luôn ưu tiên UID thật từ Firebase Auth để đồng nhất 100% giữa Desktop & Mobile
        const canonicalUid = fbUser.uid;
        const canonicalEmail = (fbUser.email || user.email || "").trim().toLowerCase();

        migrateLegacyGuestIfAny(canonicalUid);

        // Nếu trong localStorage trước đó từng lưu dưới user.id khác với fbUser.uid, gộp luôn sang canonicalUid
        const mapBefore = loadAllStreaks();
        if (user.id !== canonicalUid && Array.isArray(mapBefore[user.id])) {
          const prevArr = mapBefore[user.id].filter(isValidDateKey);
          const curArr = Array.isArray(mapBefore[canonicalUid]) ? mapBefore[canonicalUid].filter(isValidDateKey) : [];
          mapBefore[canonicalUid] = Array.from(new Set([...curArr, ...prevArr])).sort();
          saveAllStreaks(mapBefore);
        }

        if (syncStatusState !== "synced" && syncStatusState !== "error") {
          setSyncBadge("syncing");
        }

        const idToken = await fbUser.getIdToken(false);
        const paths = buildCloudDocPaths(canonicalUid, canonicalEmail);

        // Bước 1: Đọc tươi từ máy chủ (cache: "no-store")
        const readResults = await Promise.all(
          paths.map((p) => restFetchDatesFromPath(p, idToken).catch((e) => ({ ok: false, dates: [], error: e?.message })))
        );

        const anyReadOk = readResults.some((r) => r.ok);
        if (!anyReadOk) {
          const firstErr = readResults.find((r) => r.error)?.error || "";
          setSyncBadge("error", firstErr);
          return;
        }

        const cloudUnionSet = new Set();
        readResults.forEach((r) => {
          if (r.ok && Array.isArray(r.dates)) {
            r.dates.forEach((d) => cloudUnionSet.add(d));
          }
        });

        // Bước 2: Gộp với dữ liệu trên máy hiện tại + ngày vừa hoàn thành (nếu có)
        const map = loadAllStreaks();
        const localDates = Array.isArray(map[canonicalUid]) ? map[canonicalUid].filter(isValidDateKey) : [];
        const mergedArr = Array.from(
          new Set([...localDates, ...Array.from(cloudUnionSet), ...(extraDatesToInclude || []).filter(isValidDateKey)])
        ).sort();

        // Lưu kết quả đã hợp nhất vào cả `canonicalUid` và `user.id` trong localStorage
        const localChanged =
          mergedArr.length !== localDates.length || mergedArr.some((d, idx) => d !== localDates[idx]);
        if (localChanged || user.id !== canonicalUid) {
          map[canonicalUid] = mergedArr;
          if (user.id) map[user.id] = mergedArr;
          saveAllStreaks(map);
          renderStreakUI();
        }

        // Bước 3: Kiểm tra xem có đường dẫn nào trên máy chủ chưa chứa đủ tất cả các ngày trong `mergedArr` không
        if (mergedArr.length > 0) {
          const pathsNeedingUpdate = paths.filter((_, idx) => {
            const r = readResults[idx];
            if (!r || !r.ok) return true; // Thử ghi lên cả các đường dẫn có quyền ghi
            if (!r.exists) return true;
            return mergedArr.some((d) => !r.dates.includes(d));
          });

          if (pathsNeedingUpdate.length > 0) {
            const writeResults = await Promise.all(
              pathsNeedingUpdate.map((p) =>
                restAppendDatesToPath(p, mergedArr, canonicalUid, canonicalEmail, idToken).catch((e) => ({
                  ok: false,
                  error: e?.message
                }))
              )
            );
            const anyWriteOk = writeResults.some((w) => w.ok);
            if (!anyWriteOk) {
              const firstWriteErr = writeResults.find((w) => w.error)?.error || "";
              setSyncBadge("error", `Chưa ghi được lên Cloud: ${firstWriteErr}`);
              return;
            }
          }
        }

        setSyncBadge("synced");
        renderStreakUI();
      } catch (err) {
        setSyncBadge("error", err?.message || "");
      } finally {
        syncInFlightPromise = null;
      }
    })();

    return syncInFlightPromise;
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
    const map = loadAllStreaks();
    const arr = Array.isArray(map[uid]) ? map[uid].filter(isValidDateKey) : [];
    if (!arr.includes(todayKey)) {
      arr.push(todayKey);
      arr.sort();
      map[uid] = arr;
      if (user?.id && user.id !== uid) {
        map[user.id] = arr;
      }
      saveAllStreaks(map);
    }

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
      syncStatusState = "syncing";
      setSyncBadge("syncing");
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
        window.firebase.auth().onAuthStateChanged(() => {
          renderStreakUI();
          syncCloudNow();
        });
      } catch {
        // Ignore
      }
    }

    // Tự động đồng bộ nhẹ mỗi 12 giây khi trang đang hiển thị (giúp iOS WebView tự cập nhật mà không cần tải lại trang)
    if (pollIntervalId) clearInterval(pollIntervalId);
    pollIntervalId = setInterval(() => {
      if (document.visibilityState === "visible" && getFirebaseAuthUser()) {
        syncCloudNow();
      }
    }, 12000);

    // Kiểm tra qua 12h00 đêm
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
