/**
 * games.js — Game Giáo Dục Hóa Học (Game 1: Lật Thẻ Bài Nguyên Tố) & Bảng Xếp Hạng
 */
(function () {
  "use strict";

  const LEADERBOARD_KEY = "tracuunguyento_leaderboard_v1";
  const BEST_SCORES_KEY = "tracuunguyento_best_scores_v1";
  const USERS_KEY = "tracuunguyento_users_v1";
  const SESSION_KEY = "tracuunguyento_session_v1";

  const LEVELS = {
    easy: { key: "easy", label: "Dễ", pairs: 6, timeLimit: 90, timeText: "1 phút 30 giây" },
    medium: { key: "medium", label: "Trung bình", pairs: 10, timeLimit: 150, timeText: "2 phút 30 giây" },
    hard: { key: "hard", label: "Khó", pairs: 15, timeLimit: 180, timeText: "3 phút" }
  };

  let currentLevel = "easy";
  let currentLbGame = "memory";
  let currentLbFilter = "all";
  let remoteLeaderboardEntries = [];
  let isFirestoreLive = false;
  let fbDb = null;
  let lbUnsubscribe = null;
  let lbFiveMinTimer = null;
  let cards = [];
  let flippedIndices = [];
  let isLocked = false;
  let isPlaying = false;
  let score = 0;
  let matchedPairs = 0;
  let remainingSeconds = LEVELS.easy.timeLimit;
  let timerInterval = null;

  // =========================================================
  // WEB AUDIO API SOUND & BACKGROUND MUSIC ENGINE
  // =========================================================
  let audioCtx = null;
  let soundEnabled = true;
  let bgMusicTimer = null;
  let bgStep = 0;

  function ensureAudioCtx() {
    if (!soundEnabled) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.12, delay = 0) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playCorrectSound() {
    playTone(523.25, 0.12, "triangle", 0.16, 0);     // C5
    playTone(659.25, 0.14, "triangle", 0.16, 0.08);  // E5
    playTone(783.99, 0.22, "triangle", 0.18, 0.16);  // G5
  }

  function playFailSound() {
    playTone(240, 0.14, "sawtooth", 0.09, 0);
    playTone(175, 0.22, "sawtooth", 0.09, 0.11);
  }

  function playCelebrationSound() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone(f, 0.22, "triangle", 0.18, i * 0.09);
    });
    // Victory chord
    playTone(523.25, 0.55, "sine", 0.12, 0.38);
    playTone(659.25, 0.55, "sine", 0.12, 0.38);
    playTone(783.99, 0.55, "sine", 0.12, 0.38);
    playTone(1046.5, 0.65, "triangle", 0.16, 0.38);
  }

  function startBgMusic() {
    stopBgMusic();
    if (!soundEnabled) return;
    ensureAudioCtx();
    // Cheerful educational pentatonic loop
    const melody = [523.25, 659.25, 587.33, 783.99, 659.25, 880.0, 783.99, 659.25];
    const bass = [130.81, 130.81, 146.83, 196.0, 130.81, 164.81, 196.0, 130.81];
    bgStep = 0;

    bgMusicTimer = setInterval(() => {
      if (!isPlaying || !soundEnabled) return;
      const idx = bgStep % melody.length;
      playTone(melody[idx], 0.22, "sine", 0.045, 0);
      if (idx % 2 === 0) {
        playTone(bass[idx], 0.35, "triangle", 0.035, 0);
      }
      bgStep += 1;
    }, 380);
  }

  function stopBgMusic() {
    if (bgMusicTimer) {
      clearInterval(bgMusicTimer);
      bgMusicTimer = null;
    }
  }

  window.ChemLabAudio = {
    playCorrect: playCorrectSound,
    playFail: playFailSound,
    playCelebration: playCelebrationSound,
    isEnabled: () => soundEnabled,
    toggle: () => {
      soundEnabled = !soundEnabled;
      const btn = document.getElementById("gameSoundToggleBtn");
      if (btn) {
        btn.classList.toggle("active", soundEnabled);
        btn.textContent = soundEnabled ? "🔊 Âm thanh: Bật" : "🔇 Âm thanh: Tắt";
      }
      if (!soundEnabled) stopBgMusic();
      return soundEnabled;
    }
  };

  function getActiveAccount() {
    try {
      const sRaw = localStorage.getItem(SESSION_KEY);
      const uRaw = localStorage.getItem(USERS_KEY);
      const session = sRaw ? JSON.parse(sRaw) : null;
      const users = uRaw ? JSON.parse(uRaw) : [];
      if (session && session.userId && Array.isArray(users)) {
        const found = users.find((u) => u.id === session.userId);
        if (found) return found;
      }
    } catch {
      // Ignore storage parse error
    }
    return null;
  }

  function getPlayerIdentity() {
    const acc = getActiveAccount();
    if (acc) {
      return {
        playerId: acc.id,
        playerName: acc.name,
        playerAvatar: acc.photoURL || "",
        provider: acc.provider || "email",
        isGuest: false
      };
    }
    return {
      playerId: "guest_local",
      playerName: "Khách",
      playerAvatar: "",
      provider: "guest",
      isGuest: true
    };
  }

  function loadBestScores() {
    try {
      const raw = localStorage.getItem(BEST_SCORES_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveBestScores(map) {
    localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(map));
  }

  function getPlayerBestForLevel(playerId, levelKey) {
    const map = loadBestScores();
    return Number(map[playerId]?.[levelKey] || 0);
  }

  function updatePlayerBest(player, levelKey, newScore) {
    const map = loadBestScores();
    if (!map[player.playerId]) map[player.playerId] = {};
    const prev = Number(map[player.playerId][levelKey] || 0);
    if (newScore > prev) {
      map[player.playerId][levelKey] = newScore;
      saveBestScores(map);
      return true;
    }
    return false;
  }

  function loadLeaderboard() {
    try {
      const raw = localStorage.getItem(LEADERBOARD_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLeaderboard(entries) {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
  }

  function setLeaderboardBadge(live, reason = "") {
    const badge = document.getElementById("lbLiveBadge");
    if (!badge) return;
    if (live) {
      badge.textContent = "● Trực tiếp";
      badge.classList.remove("local");
      badge.title = "Đang đồng bộ liên tục theo thời gian thực & mỗi 5 phút giữa tất cả người chơi";
    } else {
      badge.textContent = "Cục bộ";
      badge.classList.add("local");
      badge.title = reason || "Đang dùng bảng xếp hạng cục bộ (Bật Cloud Firestore để đồng bộ nhiều người chơi)";
    }
  }

  function mergeLeaderboardSources() {
    const localEntries = loadLeaderboard();
    if (!isFirestoreLive || remoteLeaderboardEntries.length === 0) {
      return localEntries;
    }
    const merged = new Map();
    localEntries.forEach((e) => {
      const g = e.game || "memory";
      merged.set(`${g}_${e.playerId}_${e.level}`, { ...e, game: g });
    });
    remoteLeaderboardEntries.forEach((e) => {
      const g = e.game || "memory";
      const k = `${g}_${e.playerId}_${e.level}`;
      const existing = merged.get(k);
      if (!existing || e.bestScore >= existing.bestScore) {
        merged.set(k, { ...e, game: g });
      }
    });
    return Array.from(merged.values());
  }

  function initFirestoreLeaderboard() {
    if (typeof window.firebase === "undefined" || typeof window.firebase.firestore !== "function") {
      setLeaderboardBadge(false);
      return;
    }
    try {
      fbDb = window.firebase.firestore();
    } catch {
      setLeaderboardBadge(false);
      return;
    }

    const subscribe = () => {
      if (!fbDb) return;
      if (lbUnsubscribe) {
        lbUnsubscribe();
        lbUnsubscribe = null;
      }
      lbUnsubscribe = fbDb
        .collection("leaderboard")
        .orderBy("bestScore", "desc")
        .limit(100)
        .onSnapshot(
          (snap) => {
            const list = [];
            snap.forEach((doc) => {
              const d = doc.data();
              if (d && typeof d.bestScore === "number") {
                list.push(d);
              }
            });
            remoteLeaderboardEntries = list;
            isFirestoreLive = true;
            setLeaderboardBadge(true);
            renderLeaderboard();
          },
          () => {
            isFirestoreLive = false;
            setLeaderboardBadge(false, "Cần bật Cloud Firestore (Test mode) trong Firebase Console để đồng bộ công khai");
          }
        );
    };

    subscribe();

    // Dự phòng làm mới định kỳ mỗi 5 phút
    if (lbFiveMinTimer) clearInterval(lbFiveMinTimer);
    lbFiveMinTimer = setInterval(() => {
      if (!fbDb) return;
      fbDb
        .collection("leaderboard")
        .orderBy("bestScore", "desc")
        .limit(100)
        .get()
        .then((snap) => {
          const list = [];
          snap.forEach((doc) => {
            const d = doc.data();
            if (d && typeof d.bestScore === "number") list.push(d);
          });
          remoteLeaderboardEntries = list;
          isFirestoreLive = true;
          setLeaderboardBadge(true);
          renderLeaderboard();
        })
        .catch(() => {});
    }, 5 * 60 * 1000);
  }

  function submitGameScore(gameKey, levelKey, totalScore, extraMeta = {}) {
    if (!totalScore || totalScore <= 0) return;
    const player = getPlayerIdentity();
    const entries = loadLeaderboard();
    const idx = entries.findIndex(
      (e) => (e.game || "memory") === gameKey && e.playerId === player.playerId && e.level === levelKey
    );

    const record = {
      game: gameKey,
      playerId: player.playerId,
      playerName: player.playerName,
      playerAvatar: player.playerAvatar || "",
      provider: player.provider,
      level: levelKey,
      bestScore: totalScore,
      matchScore: extraMeta.matchScore ?? totalScore,
      timeBonus: extraMeta.timeBonus ?? 0,
      timeRemaining: extraMeta.timeRemaining ?? 0,
      metaText: extraMeta.metaText || "",
      updatedAt: new Date().toISOString()
    };

    if (idx !== -1) {
      if (totalScore >= entries[idx].bestScore) {
        entries[idx] = record;
      } else {
        entries[idx].playerName = player.playerName;
        entries[idx].playerAvatar = player.playerAvatar || entries[idx].playerAvatar || "";
      }
    } else {
      entries.push(record);
    }

    entries.sort((a, b) => b.bestScore - a.bestScore || (b.timeRemaining || 0) - (a.timeRemaining || 0));
    saveLeaderboard(entries);
    renderLeaderboard();

    if (fbDb) {
      const docId = gameKey === "memory"
        ? `${player.playerId}_${levelKey}`
        : `${gameKey}_${player.playerId}_${levelKey}`;
      const docRef = fbDb.collection("leaderboard").doc(docId);
      docRef
        .get()
        .then((snap) => {
          const prevBest = snap.exists ? Number(snap.data()?.bestScore || 0) : 0;
          if (totalScore >= prevBest) {
            return docRef.set(record, { merge: true });
          }
          return null;
        })
        .catch(() => {});
    }
  }

  window.ChemLabLeaderboard = {
    submitScore: submitGameScore
  };

  function upsertLeaderboardEntry(player, levelKey, totalScore, matchScore, timeBonus, timeRemaining) {
    submitGameScore("memory", levelKey, totalScore, { matchScore, timeBonus, timeRemaining });
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getEligibleElements(count) {
    const all = Array.isArray(window.ELEMENTS_DATA) ? window.ELEMENTS_DATA : [];
    const withGoodImages = all.filter(
      (el) =>
        el &&
        el.image_url &&
        !String(el.image_url).includes("Promethium.jpg") &&
        el.number <= 96
    );
    return shuffleArray(withGoodImages).slice(0, count);
  }

  function updatePlayerChip() {
    const chip = document.getElementById("gamesPlayerChip");
    if (!chip) return;
    const p = getPlayerIdentity();
    if (p.isGuest) {
      chip.innerHTML = `<span>Người chơi: <strong>Khách</strong></span>`;
    } else {
      chip.innerHTML = `<span>Người chơi: <strong>${escapeHtml(p.playerName)}</strong></span>`;
    }
  }

  function updateHUD() {
    const lvl = LEVELS[currentLevel];
    const p = getPlayerIdentity();
    const scoreEl = document.getElementById("gameScoreVal");
    const pairsEl = document.getElementById("gamePairsVal");
    const timerEl = document.getElementById("gameTimerVal");
    const timerBox = document.getElementById("gameTimerBox");
    const bestEl = document.getElementById("gameBestScoreVal");

    if (scoreEl) scoreEl.textContent = String(score);
    if (pairsEl) pairsEl.textContent = `${matchedPairs} / ${lvl.pairs}`;
    if (timerEl) timerEl.textContent = formatMMSS(remainingSeconds);
    if (timerBox) timerBox.classList.toggle("timer-warn", isPlaying && remainingSeconds <= 15);
    if (bestEl) bestEl.textContent = String(getPlayerBestForLevel(p.playerId, currentLevel));
  }

  function renderLeaderboard() {
    const listEl = document.getElementById("leaderboardList");
    if (!listEl) return;

    const currentPlayer = getPlayerIdentity();
    const allEntries = mergeLeaderboardSources().filter(
      (e) => (e.game || "memory") === currentLbGame
    );
    const filtered = (
      currentLbFilter === "all"
        ? allEntries
        : allEntries.filter((e) => e.level === currentLbFilter)
    )
      .slice()
      .sort((a, b) => b.bestScore - a.bestScore || (b.timeRemaining || 0) - (a.timeRemaining || 0))
      .slice(0, 30);

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="lb-empty">Chưa có điểm nào được ghi nhận ở mục này. Hãy hoàn thành 1 ván để lên bảng xếp hạng!</div>`;
      return;
    }

    const providerLabels = {
      email: "E-mail",
      google: "Google",
      github: "GitHub",
      facebook: "Facebook",
      guest: "Khách"
    };

    const modeLabels = {
      easy: "Dễ",
      medium: "Trung bình",
      hard: "Khó",
      all: "Hỗn hợp",
      basic: "Vô cơ cơ bản",
      redox: "Oxi hóa - Khử",
      mixed: "Hỗn hợp",
      solubility: "Kết tủa & Độ tan",
      elements: "118 Nguyên tố"
    };

    listEl.innerHTML = filtered
      .map((entry, idx) => {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? `top-${rank}` : "";
        const isMe = entry.playerId === currentPlayer.playerId;
        const lvlLabel = modeLabels[entry.level] || entry.level;
        const pLabel = providerLabels[entry.provider] || entry.provider;
        const subExtra = entry.metaText
          ? entry.metaText
          : `+${entry.timeBonus || 0}đ thưởng`;
        const avatarHtml = typeof window.renderNtvtAvatarHtml === "function"
          ? window.renderNtvtAvatarHtml(entry.playerName, entry.playerAvatar, "lb-avatar")
          : `<div class="lb-avatar">${escapeHtml((entry.playerName || "U").slice(0, 2).toUpperCase())}</div>`;
        return `
          <div class="lb-row ${rankClass} ${isMe ? "is-me" : ""}">
            <div class="lb-left">
              <span class="lb-rank">#${rank}</span>
              ${avatarHtml}
              <div class="lb-info">
                <strong>${escapeHtml(entry.playerName)}${isMe ? " (Bạn)" : ""}</strong>
                <small>${escapeHtml(lvlLabel)} • ${escapeHtml(pLabel)} • ${escapeHtml(subExtra)}</small>
              </div>
            </div>
            <div class="lb-score">${entry.bestScore} đ</div>
          </div>
        `;
      })
      .join("");
  }

  function renderStartOverlay(customTitle, customBodyHtml) {
    const overlay = document.getElementById("memoryStartOverlay");
    if (!overlay) return;
    const lvl = LEVELS[currentLevel];
    const titleEl = overlay.querySelector("h3");
    const bodyEl = document.getElementById("memoryRuleSummary");
    const btnEl = document.getElementById("memoryOverlayStartBtn");

    if (titleEl) titleEl.textContent = customTitle || "Sẵn sàng thử thách trí nhớ Hóa học?";
    if (bodyEl) {
      bodyEl.innerHTML =
        customBodyHtml ||
        `Cấp độ <strong>${lvl.label}</strong>: ${lvl.pairs} cặp thẻ (Tên nguyên tố ↔ Hình ảnh). Thời gian: <strong>${lvl.timeText}</strong>. Ghép đúng +30 điểm và xóa thẻ, hoàn thành sớm cộng +10 điểm mỗi giây dư.`;
    }
    if (btnEl) btnEl.textContent = customTitle ? "Chơi lại ngay" : "Bắt đầu ngay";
    overlay.hidden = false;
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startGame() {
    stopTimer();
    const lvl = LEVELS[currentLevel];
    const chosen = getEligibleElements(lvl.pairs);

    const deck = [];
    chosen.forEach((el) => {
      deck.push({
        uid: `${el.number}_name`,
        number: el.number,
        symbol: el.symbol,
        name_vi: el.name_vi || el.name_en,
        name_en: el.name_en,
        type: "name",
        matched: false
      });
      deck.push({
        uid: `${el.number}_image`,
        number: el.number,
        symbol: el.symbol,
        name_vi: el.name_vi || el.name_en,
        image_url: el.image_url,
        type: "image",
        matched: false
      });
    });

    cards = shuffleArray(deck);
    flippedIndices = [];
    isLocked = false;
    isPlaying = true;
    score = 0;
    matchedPairs = 0;
    remainingSeconds = lvl.timeLimit;

    const overlay = document.getElementById("memoryStartOverlay");
    const startBtn = document.getElementById("gameStartBtn");
    const restartBtn = document.getElementById("gameRestartBtn");
    if (overlay) overlay.hidden = true;
    if (startBtn) startBtn.hidden = true;
    if (restartBtn) restartBtn.hidden = false;

    renderCards();
    updateHUD();
    startBgMusic();
    document.getElementById("memoryGameArena")?.scrollIntoView({ behavior: "smooth", block: "nearest" });

    timerInterval = setInterval(() => {
      if (!isPlaying) return;
      remainingSeconds -= 1;
      updateHUD();
      if (remainingSeconds <= 0) {
        finishGame(false);
      }
    }, 1000);
  }

  function renderCards() {
    const grid = document.getElementById("memoryGrid");
    if (!grid) return;

    grid.className = `memory-grid level-${currentLevel}`;
    grid.innerHTML = cards
      .map((card, idx) => {
        const frontContent =
          card.type === "name"
            ? `
              <div class="memory-card-face memory-card-front type-name">
                <span class="el-sym">${escapeHtml(card.symbol)}</span>
                <span class="el-name">${escapeHtml(card.name_vi)}</span>
                <span class="el-sub">${escapeHtml(card.name_en)}</span>
              </div>
            `
            : `
              <div class="memory-card-face memory-card-front type-image">
                <img src="${escapeHtml(card.image_url)}" alt="Mẫu nguyên tố" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
                <div style="display:none; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; background:rgba(30,41,59,0.95); color:#7dd3fc; font-weight:700; font-size:0.85rem; padding:8px; text-align:center;">
                  <span>Mẫu #${card.number}</span>
                </div>
                <span class="memory-card-tag">Hình ảnh mẫu vật</span>
              </div>
            `;

        return `
          <button type="button" class="memory-card" data-card-idx="${idx}" aria-label="Thẻ bài ${idx + 1}">
            <div class="memory-card-inner">
              <div class="memory-card-face memory-card-back">
                <span>?</span>
                <small>Hóa học</small>
              </div>
              ${frontContent}
            </div>
          </button>
        `;
      })
      .join("");

    grid.querySelectorAll(".memory-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-card-idx"));
        handleCardClick(idx);
      });
    });
  }

  function handleCardClick(idx) {
    if (!isPlaying || isLocked) return;
    const card = cards[idx];
    if (!card || card.matched) return;
    if (flippedIndices.includes(idx)) return;

    const cardEl = document.querySelector(`.memory-card[data-card-idx="${idx}"]`);
    if (!cardEl) return;

    cardEl.classList.add("flipped");
    flippedIndices.push(idx);

    if (flippedIndices.length < 2) return;

    isLocked = true;
    const [i1, i2] = flippedIndices;
    const c1 = cards[i1];
    const c2 = cards[i2];
    const el1 = document.querySelector(`.memory-card[data-card-idx="${i1}"]`);
    const el2 = document.querySelector(`.memory-card[data-card-idx="${i2}"]`);

    const isMatch = c1.number === c2.number && c1.type !== c2.type;
    if (isMatch) {
      playCorrectSound();
      score += 30;
      matchedPairs += 1;
      c1.matched = true;
      c2.matched = true;
      updateHUD();

      setTimeout(() => {
        el1?.classList.add("matched");
        el2?.classList.add("matched");
        flippedIndices = [];
        isLocked = false;

        if (matchedPairs >= LEVELS[currentLevel].pairs) {
          finishGame(true);
        }
      }, 360);
    } else {
      playFailSound();
      el1?.classList.add("wrong");
      el2?.classList.add("wrong");
      setTimeout(() => {
        el1?.classList.remove("flipped", "wrong");
        el2?.classList.remove("flipped", "wrong");
        flippedIndices = [];
        isLocked = false;
      }, 720);
    }
  }

  function finishGame(completedInTime) {
    isPlaying = false;
    stopTimer();
    stopBgMusic();
    if (completedInTime) {
      playCelebrationSound();
    } else {
      playFailSound();
    }

    const lvl = LEVELS[currentLevel];
    const matchScore = score;
    const timeBonus = completedInTime ? Math.max(0, remainingSeconds) * 10 : 0;
    const totalScore = matchScore + timeBonus;
    score = totalScore;

    const player = getPlayerIdentity();
    const isNewBest = totalScore > 0 ? updatePlayerBest(player, currentLevel, totalScore) : false;

    if (totalScore > 0) {
      upsertLeaderboardEntry(player, currentLevel, totalScore, matchScore, timeBonus, completedInTime ? remainingSeconds : 0);
    }
    if (completedInTime) {
      window.ChemLabStreak?.recordTodayCompletion();
    }

    updateHUD();
    renderLeaderboard();

    const startBtn = document.getElementById("gameStartBtn");
    const restartBtn = document.getElementById("gameRestartBtn");
    if (startBtn) startBtn.hidden = false;
    if (restartBtn) restartBtn.hidden = true;

    const title = completedInTime
      ? (isNewBest ? "🎉 Kỷ lục mới! Hoàn thành xuất sắc!" : "✅ Hoàn thành màn chơi!")
      : "⏰ Hết giờ!";

    const summary = completedInTime
      ? `Cấp độ <strong>${lvl.label}</strong>: Ghép đúng ${matchedPairs}/${lvl.pairs} cặp (<strong>${matchScore} đ</strong>) + Thưởng ${remainingSeconds} giây dư × 10 = <strong>+${timeBonus} đ</strong>.<br/>Tổng điểm: <strong style="color:#fcd34d;font-size:1.05rem;">${totalScore} điểm</strong>`
      : `Bạn đã ghép được ${matchedPairs}/${lvl.pairs} cặp thẻ.<br/>Tổng điểm đạt được: <strong style="color:#fcd34d;">${totalScore} điểm</strong>`;

    renderStartOverlay(title, summary);
  }

  function selectLevel(levelKey) {
    if (!LEVELS[levelKey]) return;
    stopTimer();
    stopBgMusic();
    isPlaying = false;
    currentLevel = levelKey;
    score = 0;
    matchedPairs = 0;
    remainingSeconds = LEVELS[levelKey].timeLimit;

    document.querySelectorAll(".game-lvl-btn[data-level]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-level") === levelKey);
    });

    const startBtn = document.getElementById("gameStartBtn");
    const restartBtn = document.getElementById("gameRestartBtn");
    if (startBtn) startBtn.hidden = false;
    if (restartBtn) restartBtn.hidden = true;

    const grid = document.getElementById("memoryGrid");
    if (grid) {
      grid.className = `memory-grid level-${levelKey}`;
      grid.innerHTML = "";
    }

    updateHUD();
    renderStartOverlay();
  }

  function switchActiveGame(target) {
    const arenas = {
      memory: document.getElementById("memoryGameArena"),
      balance: document.getElementById("balanceGameArena"),
      quiz: document.getElementById("quizGameArena")
    };
    Object.entries(arenas).forEach(([key, el]) => {
      if (el) el.hidden = key !== target;
    });
    document.querySelectorAll(".game-hub-card[data-game-target]").forEach((card) => {
      card.classList.toggle("active", card.getAttribute("data-game-target") === target);
    });
    if (target !== "memory") {
      stopBgMusic();
    }
    setLeaderboardGame(target);
  }

  function setLeaderboardGame(gameKey) {
    if (!gameKey) return;
    currentLbGame = gameKey;
    currentLbFilter = "all";

    document.querySelectorAll(".lb-game-tab[data-lb-game]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-lb-game") === gameKey);
    });

    const filterTabs = document.getElementById("lbFilterTabs");
    if (filterTabs) {
      const subFilters = {
        memory: [
          { k: "all", label: "Tất cả" },
          { k: "easy", label: "Dễ" },
          { k: "medium", label: "Vừa" },
          { k: "hard", label: "Khó" }
        ],
        balance: [
          { k: "all", label: "Tất cả" },
          { k: "basic", label: "Vô cơ" },
          { k: "redox", label: "Oxi hóa" }
        ],
        quiz: [
          { k: "all", label: "Tất cả" },
          { k: "mixed", label: "Hỗn hợp" },
          { k: "solubility", label: "Kết tủa" },
          { k: "elements", label: "118 NT" }
        ]
      }[gameKey] || [{ k: "all", label: "Tất cả" }];

      filterTabs.style.gridTemplateColumns = `repeat(${subFilters.length}, 1fr)`;
      filterTabs.innerHTML = subFilters
        .map((f, i) => `<button type="button" class="lb-tab ${i === 0 ? "active" : ""}" data-lb-level="${f.k}">${f.label}</button>`)
        .join("");

      filterTabs.querySelectorAll(".lb-tab[data-lb-level]").forEach((btn) => {
        btn.addEventListener("click", () => {
          currentLbFilter = btn.getAttribute("data-lb-level") || "all";
          filterTabs.querySelectorAll(".lb-tab[data-lb-level]").forEach((b) => {
            b.classList.toggle("active", b === btn);
          });
          renderLeaderboard();
        });
      });
    }

    renderLeaderboard();
  }

  function initGames() {
    document.querySelectorAll(".game-hub-card[data-game-target]").forEach((card) => {
      card.addEventListener("click", () => {
        switchActiveGame(card.getAttribute("data-game-target"));
      });
    });

    document.querySelectorAll(".game-lvl-btn[data-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectLevel(btn.getAttribute("data-level"));
      });
    });

    document.getElementById("gameStartBtn")?.addEventListener("click", startGame);
    document.getElementById("gameRestartBtn")?.addEventListener("click", startGame);
    document.getElementById("memoryOverlayStartBtn")?.addEventListener("click", startGame);

    const soundBtn = document.getElementById("gameSoundToggleBtn");
    soundBtn?.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      soundBtn.classList.toggle("active", soundEnabled);
      soundBtn.textContent = soundEnabled ? "🔊 Âm thanh: Bật" : "🔇 Âm thanh: Tắt";
      if (!soundEnabled) {
        stopBgMusic();
      } else if (isPlaying) {
        startBgMusic();
      }
    });

    document.querySelectorAll(".lb-game-tab[data-lb-game]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setLeaderboardGame(btn.getAttribute("data-lb-game"));
      });
    });

    document.querySelectorAll(".lb-tab[data-lb-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentLbFilter = btn.getAttribute("data-lb-level") || "all";
        document.querySelectorAll(".lb-tab[data-lb-level]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderLeaderboard();
      });
    });

    // Refresh player chip, best score & Firestore connection whenever auth state changes
    window.addEventListener("ntvt-auth-changed", () => {
      updatePlayerChip();
      updateHUD();
      if (!isFirestoreLive) {
        initFirestoreLeaderboard();
      } else {
        renderLeaderboard();
      }
    });

    window.addEventListener("storage", () => {
      updatePlayerChip();
      updateHUD();
      renderLeaderboard();
    });

    document.addEventListener("click", (e) => {
      if (e.target.closest("#authLogoutBtn, #profileLogoutBtn, #authLoginForm button[type='submit'], #authRegisterForm button[type='submit'], #authProviderNewForm button[type='submit'], [data-quick-login-id], [data-switch-uid]")) {
        setTimeout(() => {
          updatePlayerChip();
          updateHUD();
        }, 80);
      }
    });

    updatePlayerChip();
    updateHUD();
    renderLeaderboard();
    renderStartOverlay();
    initFirestoreLeaderboard();
  }

  document.addEventListener("DOMContentLoaded", initGames);
})();
