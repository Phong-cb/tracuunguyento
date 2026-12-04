/**
 * streak.js — Hệ thống Chuỗi Học Tập (Lịch tháng, icon lửa/mạng nhện, reset sau 12h00 đêm & Mini Pop-up)
 */
(function () {
  "use strict";

  const STREAK_KEY = "tracuunguyento_streak_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";
  const MIN_STREAK_DAYS = 3;

  const initNow = new Date();
  let viewYear = initNow.getFullYear();
  let viewMonth = initNow.getMonth();

  function getPlayerId() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.userId ? parsed.userId : "guest_local";
    } catch {
      return "guest_local";
    }
  }

  function toDateKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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
    localStorage.setItem(STREAK_KEY, JSON.stringify(map));
  }

  function getCompletedSet(playerId) {
    const map = loadAllStreaks();
    const arr = Array.isArray(map[playerId]) ? map[playerId] : [];
    return new Set(arr);
  }

  function computeStreakState(playerId) {
    const set = getCompletedSet(playerId);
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
      count,
      completedToday,
      isUnlocked,
      isLitNow,
      completedSet: set,
      todayKey
    };
  }

  function renderStreakUI() {
    const playerId = getPlayerId();
    const st = computeStreakState(playerId);

    // 0. Compact Header Streak Pill (Desktop & Mobile)
    const hPill = document.getElementById("headerStreakPill");
    const hFlame = document.getElementById("headerStreakFlame");
    const hNum = document.getElementById("headerStreakNum");
    if (hPill) {
      hPill.classList.toggle("lit", st.isLitNow);
      hPill.classList.toggle("gray", !st.isLitNow);
    }
    if (hFlame) {
      hFlame.classList.toggle("lit", st.isLitNow);
      hFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (hNum) {
      hNum.textContent = String(st.count);
    }

    // 1. Trigger pill & Corner badge
    const trigFlame = document.getElementById("streakTriggerFlame");
    const trigText = document.getElementById("streakTriggerText");
    const cornerFlame = document.getElementById("streakCornerFlame");
    const cornerCount = document.getElementById("streakCornerCount");

    if (trigFlame) {
      trigFlame.classList.toggle("lit", st.isLitNow);
      trigFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (trigText) {
      trigText.textContent = `Chuỗi: ${st.count} ngày`;
    }
    if (cornerFlame) {
      cornerFlame.classList.toggle("lit", st.isLitNow);
      cornerFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (cornerCount) {
      cornerCount.textContent = `${st.count} ngày liên tiếp`;
    }

    // 2. Mini Pop-up content
    const popFlame = document.getElementById("streakPopupFlame");
    const popDays = document.getElementById("streakPopupDays");
    const popStatus = document.getElementById("streakPopupStatus");
    const popDesc = document.getElementById("streakPopupDesc");

    if (popFlame) {
      popFlame.classList.toggle("lit", st.isLitNow);
      popFlame.classList.toggle("gray", !st.isLitNow);
    }
    if (popDays) {
      popDays.textContent = String(st.count);
    }
    if (popStatus) {
      if (st.isLitNow) {
        popStatus.textContent = "Chuỗi đang cháy rực rỡ!";
      } else if (st.isUnlocked && !st.completedToday) {
        popStatus.textContent = "Đã qua 12h00 đêm — Tạm tắt";
      } else {
        popStatus.textContent = `Cần tối thiểu ${MIN_STREAK_DAYS} ngày liên tiếp (${st.count}/${MIN_STREAK_DAYS})`;
      }
    }
    if (popDesc) {
      if (st.isLitNow) {
        popDesc.textContent = "Bạn đã hoàn thành câu đố hôm nay! Tiếp tục duy trì chuỗi vào ngày mai nhé.";
      } else if (st.isUnlocked && !st.completedToday) {
        popDesc.textContent = "Hoàn thành 1 lượt câu đố/trò chơi hôm nay để thắp lại ngọn lửa chuỗi của bạn.";
      } else {
        popDesc.textContent = "Hoàn thành ít nhất 1 trò chơi mỗi ngày trong 3 ngày liên tiếp để mở khóa ngọn lửa chuỗi.";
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
    // Monday = 0 .. Sunday = 6
    const startOffset = (firstDay.getDay() + 6) % 7;

    let html = "";
    for (let i = 0; i < startOffset; i++) {
      html += `<div class="streak-day-cell empty" aria-hidden="true"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const isLitDay = st.completedSet.has(key);
      const isPastMonth = viewYear < curYear || (viewYear === curYear && viewMonth < curMonth);
      const isSameMonth = viewYear === curYear && viewMonth === curMonth;
      const isPastMissed = (isPastMonth || (isSameMonth && day < curDay)) && !isLitDay;
      const isToday = isSameMonth && day === curDay;

      let cls = "streak-day-cell";
      let icon = "";
      if (isLitDay) {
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

  function saveStreakToFirestore(playerId, datesArray) {
    if (!playerId || playerId === "guest_local") return;
    if (typeof window.firebase === "undefined" || typeof window.firebase.firestore !== "function") return;
    try {
      const db = window.firebase.firestore();
      db.collection("streaks")
        .doc(playerId)
        .set(
          {
            playerId,
            completedDates: datesArray,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        )
        .catch(() => {});
    } catch {
      // Ignore Firestore error
    }
  }

  function syncStreakFromFirestore() {
    const playerId = getPlayerId();
    if (!playerId || playerId === "guest_local") return;
    if (typeof window.firebase === "undefined" || typeof window.firebase.firestore !== "function") return;
    try {
      const db = window.firebase.firestore();
      db.collection("streaks")
        .doc(playerId)
        .get()
        .then((snap) => {
          if (!snap.exists) return;
          const remoteDates = Array.isArray(snap.data()?.completedDates) ? snap.data().completedDates : [];
          if (remoteDates.length === 0) return;

          const map = loadAllStreaks();
          const localDates = Array.isArray(map[playerId]) ? map[playerId] : [];
          const mergedSet = new Set([...localDates, ...remoteDates]);
          const mergedArr = Array.from(mergedSet).sort();

          if (mergedArr.length !== localDates.length) {
            map[playerId] = mergedArr;
            saveAllStreaks(map);
            renderStreakUI();
          }
          if (mergedArr.length > remoteDates.length) {
            saveStreakToFirestore(playerId, mergedArr);
          }
        })
        .catch(() => {});
    } catch {
      // Ignore Firestore error
    }
  }

  function recordTodayCompletion() {
    const playerId = getPlayerId();
    const map = loadAllStreaks();
    const arr = Array.isArray(map[playerId]) ? map[playerId] : [];
    const todayKey = toDateKey(new Date());
    if (!arr.includes(todayKey)) {
      arr.push(todayKey);
      map[playerId] = arr;
      saveAllStreaks(map);
    }
    saveStreakToFirestore(playerId, map[playerId] || arr);
    renderStreakUI();
    showMiniPopup();
  }

  window.ChemLabStreak = {
    recordTodayCompletion,
    renderStreakUI,
    showMiniPopup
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
      syncStreakFromFirestore();
    });
    window.addEventListener("storage", renderStreakUI);

    // Tự động kiểm tra qua 12h00 đêm mỗi 30 giây
    let lastDayKey = toDateKey(new Date());
    setInterval(() => {
      const currentKey = toDateKey(new Date());
      if (currentKey !== lastDayKey) {
        lastDayKey = currentKey;
        renderStreakUI();
      }
    }, 30000);

    renderStreakUI();
    syncStreakFromFirestore();
  }

  document.addEventListener("DOMContentLoaded", initStreak);
})();
