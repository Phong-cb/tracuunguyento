/**
 * game_quiz.js — Game 3: Đoán Ký Hiệu & Độ Tan (Phản xạ nhanh + Mô phỏng Ống nghiệm)
 */
(function () {
  "use strict";

  const SOLUBILITY_BANK = [
    {
      q: "Cho dung dịch AgNO₃ tác dụng với dung dịch NaCl thu được hiện tượng gì?",
      options: ["Kết tủa trắng AgCl", "Kết tủa vàng đậm AgI", "Dung dịch trong suốt", "Kết tủa xanh lam"],
      correct: 0,
      liq: "rgba(226, 232, 240, 0.28)",
      ppt: "#f8fafc",
      bubble: false,
      exp: "Ag⁺ kết hợp với Cl⁻ tạo kết tủa trắng AgCl không tan trong axit mạnh."
    },
    {
      q: "Trộn dung dịch BaCl₂ với dung dịch Na₂SO₄ tạo ra chất nào sau đây?",
      options: ["Kết tủa trắng BaSO₄", "Dung dịch không màu, không kết tủa", "Kết tủa đỏ nâu", "Khí mùi hắc"],
      correct: 0,
      liq: "rgba(226, 232, 240, 0.25)",
      ppt: "#ffffff",
      bubble: false,
      exp: "BaSO₄ là kết tủa trắng bền vững, không tan trong nước và axit."
    },
    {
      q: "Nhỏ dung dịch NaOH vào dung dịch CuSO₄ sẽ xuất hiện hiện tượng nào?",
      options: ["Kết tủa xanh lam Cu(OH)₂", "Kết tủa nâu đỏ Fe(OH)₃", "Kết tủa trắng CuSO₄", "Dung dịch chuyển tím"],
      correct: 0,
      liq: "rgba(56, 189, 248, 0.35)",
      ppt: "#0284c7",
      bubble: false,
      exp: "Ion Cu²⁺ kết hợp với OH⁻ tạo kết tủa Cu(OH)₂ có màu xanh lam đặc trưng."
    },
    {
      q: "Cho dung dịch FeCl₃ phản ứng với dung dịch NaOH tạo kết tủa màu gì?",
      options: ["Màu nâu đỏ Fe(OH)₃", "Màu trắng xanh Fe(OH)₂", "Màu đen", "Không tạo kết tủa"],
      correct: 0,
      liq: "rgba(245, 158, 11, 0.25)",
      ppt: "#9a3412",
      bubble: false,
      exp: "Muối sắt(III) tác dụng với kiềm tạo kết tủa keo màu nâu đỏ Fe(OH)₃."
    },
    {
      q: "Cho dung dịch Pb(NO₃)₂ tác dụng với dung dịch KI tạo kết tủa gì?",
      options: ["Kết tủa vàng tươi PbI₂", "Kết tủa trắng PbCl₂", "Kết tủa đen PbS", "Không phản ứng"],
      correct: 0,
      liq: "rgba(250, 204, 21, 0.2)",
      ppt: "#eab308",
      bubble: false,
      exp: "Pb²⁺ + 2I⁻ → PbI₂↓ có màu vàng tươi rất đặc trưng."
    },
    {
      q: "Trộn dung dịch NaNO₃ với dung dịch KCl ở nhiệt độ thường sẽ thu được gì?",
      options: ["Dung dịch trong suốt (cả 2 đều tan)", "Kết tủa trắng KNO₃", "Kết tủa trắng NaCl", "Khí Cl₂ thoát ra"],
      correct: 0,
      liq: "rgba(186, 230, 253, 0.28)",
      ppt: "transparent",
      bubble: false,
      exp: "Tất cả muối nitrat (NO₃⁻) và muối của Na⁺, K⁺ đều tan tốt trong nước nên không có kết tủa."
    },
    {
      q: "Cho dung dịch FeSO₄ tác dụng với dung dịch NaOH (trong điều kiện không có không khí):",
      options: ["Kết tủa trắng xanh Fe(OH)₂", "Kết tủa nâu đỏ Fe(OH)₃", "Kết tủa vàng", "Tan hoàn toàn"],
      correct: 0,
      liq: "rgba(167, 243, 208, 0.24)",
      ppt: "#a7f3d0",
      bubble: false,
      exp: "Fe²⁺ + 2OH⁻ → Fe(OH)₂↓ có màu trắng hơi xanh."
    },
    {
      q: "Nhỏ dung dịch AgNO₃ vào dung dịch KI tạo ra kết tủa màu gì?",
      options: ["Vàng đậm AgI", "Trắng AgCl", "Xanh lam", "Đỏ gạch"],
      correct: 0,
      liq: "rgba(253, 224, 71, 0.2)",
      ppt: "#ca8a04",
      bubble: false,
      exp: "AgI kết tủa màu vàng đậm, AgBr vàng nhạt, còn AgCl màu trắng."
    },
    {
      q: "Sục khí CO₂ vào dung dịch nước vôi trong Ca(OH)₂ dư thấy hiện tượng gì?",
      options: ["Vẩn đục kết tủa trắng CaCO₃", "Dung dịch hóa xanh", "Sủi bọt khí màu nâu", "Không hiện tượng"],
      correct: 0,
      liq: "rgba(241, 245, 249, 0.3)",
      ppt: "#f8fafc",
      bubble: false,
      exp: "CO₂ + Ca(OH)₂ → CaCO₃↓ (kết tủa trắng) + H₂O."
    },
    {
      q: "Cho dung dịch Na₂CO₃ tác dụng với dung dịch HCl dư có hiện tượng gì?",
      options: ["Sủi bọt khí không màu CO₂", "Kết tủa trắng NaCl", "Kết tủa vàng", "Không phản ứng"],
      correct: 0,
      liq: "rgba(186, 230, 253, 0.3)",
      ppt: "transparent",
      bubble: true,
      exp: "Axit mạnh đẩy axit yếu H₂CO₃ phân hủy thành H₂O và khí CO₂↑ sủi bọt."
    },
    {
      q: "Cho dung dịch CuCl₂ tác dụng với dung dịch Na₂S thu được kết tủa màu gì?",
      options: ["Kết tủa đen CuS", "Kết tủa trắng CuS", "Kết tủa xanh", "Không kết tủa"],
      correct: 0,
      liq: "rgba(148, 163, 184, 0.2)",
      ppt: "#0f172a",
      bubble: false,
      exp: "CuS là kết tủa màu đen, không tan ngay cả trong dung dịch HCl loãng."
    },
    {
      q: "Nhỏ dung dịch Ba(OH)₂ vào dung dịch H₂SO₄ loãng thu được:",
      options: ["Kết tủa trắng BaSO₄", "Chỉ có nước, dung dịch trong suốt", "Kết tủa vàng", "Sủi bọt khí H₂"],
      correct: 0,
      liq: "rgba(226, 232, 240, 0.28)",
      ppt: "#ffffff",
      bubble: false,
      exp: "Phản ứng vừa tạo H₂O vừa tạo kết tủa trắng BaSO₄ không tan."
    },
    {
      q: "Cho dung dịch MgCl₂ tác dụng với dung dịch KOH tạo kết tủa nào?",
      options: ["Kết tủa trắng Mg(OH)₂", "Kết tủa nâu đỏ", "Kết tủa đen", "Không kết tủa"],
      correct: 0,
      liq: "rgba(226, 232, 240, 0.25)",
      ppt: "#f1f5f9",
      bubble: false,
      exp: "Mg(OH)₂ là bazơ không tan có màu trắng."
    },
    {
      q: "Chất nào sau đây TAN TỐT trong nước ở 25°C?",
      options: ["K₂CO₃", "CaCO₃", "BaSO₄", "AgCl"],
      correct: 0,
      liq: "rgba(186, 230, 253, 0.3)",
      ppt: "transparent",
      bubble: false,
      exp: "Tất cả các muối của kim loại kiềm (Na⁺, K⁺) đều tan tốt trong nước."
    }
  ];

  let mode = "mixed";
  let questions = [];
  let qIdx = 0;
  let score = 0;
  let correctCount = 0;
  let wrongList = [];
  let timeLeft = 15;
  let timer = null;
  let isActive = false;
  let isPaused = false;
  let answered = false;

  function shuffle(arr) {
    const c = arr.slice();
    for (let i = c.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
  }

  function buildElementQuestion() {
    const all = Array.isArray(window.ELEMENTS_DATA) ? window.ELEMENTS_DATA : [];
    if (all.length < 4) return null;
    const pool = shuffle(all);
    const target = pool[0];
    const distractors = pool.slice(1, 4);
    const askSymbol = Math.random() < 0.5;

    if (askSymbol) {
      const opts = shuffle([target, ...distractors]).map((e) => e.symbol);
      const correct = opts.indexOf(target.symbol);
      return {
        tag: "118 Nguyên tố • Ký hiệu",
        q: `Ký hiệu hóa học của nguyên tố ${target.name_vi || target.name_en} (số hiệu Z = ${target.number}) là gì?`,
        options: opts,
        correct,
        liq: "rgba(56, 189, 248, 0.32)",
        ppt: "transparent",
        bubble: true,
        exp: `Nguyên tố số hiệu Z = ${target.number} là ${target.name_vi || target.name_en}, ký hiệu ${target.symbol}.`
      };
    }

    const opts = shuffle([target, ...distractors]).map((e) => `${e.name_vi || e.name_en} (Z=${e.number})`);
    const targetLabel = `${target.name_vi || target.name_en} (Z=${target.number})`;
    const correct = opts.indexOf(targetLabel);
    return {
      tag: "118 Nguyên tố • Tên gọi",
      q: `Ký hiệu "${target.symbol}" tương ứng với nguyên tố nào trong bảng tuần hoàn?`,
      options: opts,
      correct,
      liq: "rgba(168, 85, 247, 0.3)",
      ppt: "transparent",
      bubble: true,
      exp: `Ký hiệu ${target.symbol} là của ${target.name_vi || target.name_en} (số hiệu nguyên tử Z = ${target.number}).`
    };
  }

  function buildDeck() {
    const total = 12;
    const solPool = shuffle(SOLUBILITY_BANK).map((s) => ({
      tag: "Kết tủa & Độ tan",
      ...s
    }));

    if (mode === "solubility") {
      return solPool.slice(0, total);
    }
    if (mode === "elements") {
      const list = [];
      for (let i = 0; i < total; i++) {
        const q = buildElementQuestion();
        if (q) list.push(q);
      }
      return list;
    }

    // Mixed: 6 solubility + 6 elements
    const mixed = solPool.slice(0, 6);
    for (let i = 0; i < 6; i++) {
      const q = buildElementQuestion();
      if (q) mixed.push(q);
    }
    return shuffle(mixed);
  }

  function updateSoundBtn() {
    const btn = document.getElementById("quizSoundBtn");
    if (!btn || !window.ChemLabAudio) return;
    const on = window.ChemLabAudio.isEnabled();
    btn.classList.toggle("active", on);
    btn.textContent = on ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
  }

  function updateHUD() {
    const s = document.getElementById("quizScoreVal");
    const p = document.getElementById("quizProgressVal");
    const a = document.getElementById("quizAccVal");
    const t = document.getElementById("quizTimerVal");
    const tb = document.getElementById("quizTimerBox");
    const done = qIdx + (answered ? 1 : 0);
    const acc = done > 0 ? Math.round((correctCount / done) * 100) : 100;

    if (s) s.textContent = String(score);
    if (p) p.textContent = `${Math.min(qIdx + (isActive ? 1 : 0), questions.length || 12)} / ${questions.length || 12}`;
    if (a) a.textContent = `${acc}%`;
    if (t) t.textContent = `00:${String(Math.max(0, timeLeft)).padStart(2, "0")}`;
    if (tb) tb.classList.toggle("timer-warn", isActive && timeLeft <= 5);
  }

  function setTubeVisual(liqColor, pptColor, bubble, stateClass, label) {
    const box = document.getElementById("quizTubeBox");
    const liq = document.getElementById("quizTubeLiquid");
    const ppt = document.getElementById("quizTubePrecipitate");
    const lbl = document.getElementById("quizTubeLabel");
    if (box) {
      box.classList.remove("success", "error", "bubbling");
      if (stateClass) box.classList.add(stateClass);
      if (bubble) box.classList.add("bubbling");
    }
    if (liq && liqColor) liq.setAttribute("fill", liqColor);
    if (ppt && pptColor) ppt.setAttribute("fill", pptColor);
    if (lbl && label) lbl.textContent = label;
  }

  function renderQuestion() {
    const item = questions[qIdx];
    const qBox = document.getElementById("quizQuestionBox");
    const optGrid = document.getElementById("quizOptionsGrid");
    const fb = document.getElementById("quizFeedback");
    const sum = document.getElementById("quizSummaryBox");

    if (!item || !qBox || !optGrid) return;
    answered = false;
    if (fb) fb.hidden = true;
    if (sum) sum.hidden = true;

    setTubeVisual("rgba(56, 189, 248, 0.25)", "transparent", false, "", "Chờ phản ứng");

    qBox.innerHTML = `
      <span class="quiz-q-tag">${item.tag} • Câu ${qIdx + 1}/${questions.length}</span>
      <div class="quiz-q-title">${item.q}</div>
    `;

    optGrid.innerHTML = item.options
      .map((opt, idx) => `<button type="button" class="quiz-opt-btn" data-opt-idx="${idx}">${opt}</button>`)
      .join("");

    optGrid.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (answered || isPaused || !isActive) return;
        selectOption(Number(btn.getAttribute("data-opt-idx")));
      });
    });

    startTimer();
    updateHUD();
  }

  function startTimer() {
    clearInterval(timer);
    timeLeft = 15;
    updateHUD();
    timer = setInterval(() => {
      if (!isActive || isPaused || answered) return;
      timeLeft -= 1;
      updateHUD();
      if (timeLeft <= 0) {
        clearInterval(timer);
        selectOption(-1);
      }
    }, 1000);
  }

  function selectOption(chosenIdx) {
    answered = true;
    clearInterval(timer);
    const item = questions[qIdx];
    const isCorrect = chosenIdx === item.correct;
    const buttons = document.querySelectorAll("#quizOptionsGrid .quiz-opt-btn");
    const fb = document.getElementById("quizFeedback");

    buttons.forEach((b, idx) => {
      b.disabled = true;
      if (idx === item.correct) b.classList.add("correct");
      else if (idx === chosenIdx) b.classList.add("wrong");
    });

    if (isCorrect) {
      correctCount += 1;
      const gained = 20 + Math.max(0, timeLeft) * 2;
      score += gained;
      window.ChemLabAudio?.playCorrect();
      setTubeVisual(item.liq, item.ppt, item.bubble, "success", item.ppt !== "transparent" ? "Có kết tủa!" : "Chính xác!");
      if (fb) {
        fb.textContent = `Chính xác! +${gained} điểm. ${item.exp}`;
        fb.className = "lab-feedback ok";
        fb.hidden = false;
      }
    } else {
      window.ChemLabAudio?.playFail();
      wrongList.push({
        q: item.q,
        right: item.options[item.correct],
        exp: item.exp
      });
      setTubeVisual("rgba(244, 63, 94, 0.25)", "transparent", false, "error", chosenIdx === -1 ? "Hết giờ!" : "Sai rồi!");
      if (fb) {
        fb.textContent = `${chosenIdx === -1 ? "Hết giờ!" : "Chưa đúng!"} Đáp án: ${item.options[item.correct]}. ${item.exp}`;
        fb.className = "lab-feedback err";
        fb.hidden = false;
      }
    }

    updateHUD();
    setTimeout(() => {
      if (!isActive) return;
      if (qIdx + 1 < questions.length) {
        qIdx += 1;
        renderQuestion();
      } else {
        finishQuiz();
      }
    }, 1500);
  }

  function finishQuiz() {
    isActive = false;
    clearInterval(timer);
    window.ChemLabAudio?.playCelebration();
    const acc = questions.length ? Math.round((correctCount / questions.length) * 100) : 0;
    window.ChemLabLeaderboard?.submitScore("quiz", mode, score, {
      metaText: `Chính xác ${acc}%`
    });

    const qBox = document.getElementById("quizQuestionBox");
    const optGrid = document.getElementById("quizOptionsGrid");
    const fb = document.getElementById("quizFeedback");
    const sum = document.getElementById("quizSummaryBox");
    const pauseBtn = document.getElementById("quizPauseBtn");

    if (qBox) qBox.innerHTML = `<p class="lab-placeholder">Đã hoàn thành lượt thi phản xạ!</p>`;
    if (optGrid) optGrid.innerHTML = "";
    if (fb) fb.hidden = true;
    if (pauseBtn) pauseBtn.hidden = true;

    if (sum) {
      const reviewHtml = wrongList.length
        ? `<div class="quiz-review-list">${wrongList.map((w) => `<div class="quiz-review-item"><strong>${w.q}</strong><br/><span style="color:#6ee7b7;">Đáp án đúng: ${w.right}</span><br/><span>${w.exp}</span></div>`).join("")}</div>`
        : `<p style="color:#6ee7b7; margin-top:8px;">Tuyệt vời! Bạn không làm sai câu nào trong lượt này.</p>`;

      sum.innerHTML = `
        <h3>🎯 Kết quả: ${score} điểm • Độ chính xác: ${acc}% (${correctCount}/${questions.length})</h3>
        ${wrongList.length ? `<p style="font-size:0.84rem; color:#cbd5e1;">Các câu cần ôn lại (${wrongList.length}):</p>` : ""}
        ${reviewHtml}
      `;
      sum.hidden = false;
    }
    updateHUD();
  }

  function startQuiz() {
    questions = buildDeck();
    qIdx = 0;
    score = 0;
    correctCount = 0;
    wrongList = [];
    isPaused = false;
    isActive = true;

    const pauseBtn = document.getElementById("quizPauseBtn");
    const startBtn = document.getElementById("quizStartBtn");
    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.textContent = "⏸ Tạm dừng";
    }
    if (startBtn) startBtn.textContent = "Chơi lại";

    renderQuestion();
  }

  function initQuizGame() {
    document.querySelectorAll(".quiz-mode-btn[data-quiz-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-quiz-mode") || "mixed";
        document.querySelectorAll(".quiz-mode-btn[data-quiz-mode]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        if (isActive) startQuiz();
      });
    });

    document.getElementById("quizStartBtn")?.addEventListener("click", startQuiz);
    document.getElementById("quizPauseBtn")?.addEventListener("click", () => {
      if (!isActive) return;
      isPaused = !isPaused;
      const btn = document.getElementById("quizPauseBtn");
      if (btn) btn.textContent = isPaused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
    });

    document.getElementById("quizSoundBtn")?.addEventListener("click", () => {
      window.ChemLabAudio?.toggle();
      updateSoundBtn();
    });

    updateSoundBtn();
    updateHUD();
  }

  document.addEventListener("DOMContentLoaded", initQuizGame);
})();
