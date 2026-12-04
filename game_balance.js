/**
 * game_balance.js — Game 2: Cân Bằng Phương Trình Hóa Học (Vô cơ & Oxi hóa - Khử)
 */
(function () {
  "use strict";

  const EQUATIONS = [
    // 15 phương trình vô cơ cơ bản
    {
      id: "b1", level: "basic",
      reactants: [{ f: "H₂", a: { H: 2 } }, { f: "O₂", a: { O: 2 } }],
      products: [{ f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [2, 1, 2], color: "#38bdf8",
      exp: "Cần 2 phân tử H₂ tác dụng với 1 phân tử O₂ để tạo thành 2 phân tử H₂O."
    },
    {
      id: "b2", level: "basic",
      reactants: [{ f: "Fe", a: { Fe: 1 } }, { f: "Cl₂", a: { Cl: 2 } }],
      products: [{ f: "FeCl₃", a: { Fe: 1, Cl: 3 } }],
      ans: [2, 3, 2], color: "#f59e0b",
      exp: "Sắt tác dụng với clo tạo muối sắt(III), bội chung nhỏ nhất của Cl (2 và 3) là 6."
    },
    {
      id: "b3", level: "basic",
      reactants: [{ f: "Al", a: { Al: 1 } }, { f: "O₂", a: { O: 2 } }],
      products: [{ f: "Al₂O₃", a: { Al: 2, O: 3 } }],
      ans: [4, 3, 2], color: "#e2e8f0",
      exp: "4 nguyên tử Al kết hợp với 3 phân tử O₂ tạo 2 phân tử Al₂O₃."
    },
    {
      id: "b4", level: "basic",
      reactants: [{ f: "Na", a: { Na: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      products: [{ f: "NaOH", a: { Na: 1, O: 1, H: 1 } }, { f: "H₂", a: { H: 2 } }],
      ans: [2, 2, 2, 1], color: "#a855f7",
      exp: "2Na + 2H₂O → 2NaOH + H₂↑ giúp cân bằng cả số nguyên tử H và Na ở hai vế."
    },
    {
      id: "b5", level: "basic",
      reactants: [{ f: "Fe", a: { Fe: 1 } }, { f: "HCl", a: { H: 1, Cl: 1 } }],
      products: [{ f: "FeCl₂", a: { Fe: 1, Cl: 2 } }, { f: "H₂", a: { H: 2 } }],
      ans: [1, 2, 1, 1], color: "#34d399",
      exp: "1Fe + 2HCl → 1FeCl₂ + 1H₂↑ vì mỗi FeCl₂ cần 2 nguyên tử Cl."
    },
    {
      id: "b6", level: "basic",
      reactants: [{ f: "Al", a: { Al: 1 } }, { f: "HCl", a: { H: 1, Cl: 1 } }],
      products: [{ f: "AlCl₃", a: { Al: 1, Cl: 3 } }, { f: "H₂", a: { H: 2 } }],
      ans: [2, 6, 2, 3], color: "#94a3b8",
      exp: "Bội chung của 3 nguyên tử Cl và 2 nguyên tử H là 6, nên hệ số của HCl là 6."
    },
    {
      id: "b7", level: "basic",
      reactants: [{ f: "BaCl₂", a: { Ba: 1, Cl: 2 } }, { f: "H₂SO₄", a: { H: 2, S: 1, O: 4 } }],
      products: [{ f: "BaSO₄", a: { Ba: 1, S: 1, O: 4 } }, { f: "HCl", a: { H: 1, Cl: 1 } }],
      ans: [1, 1, 1, 2], color: "#f8fafc",
      exp: "1BaCl₂ + 1H₂SO₄ → 1BaSO₄↓ + 2HCl tạo kết tủa trắng BaSO₄."
    },
    {
      id: "b8", level: "basic",
      reactants: [{ f: "Fe(OH)₃", a: { Fe: 1, O: 3, H: 3 } }],
      products: [{ f: "Fe₂O₃", a: { Fe: 2, O: 3 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [2, 1, 3], color: "#ef4444",
      exp: "Nhiệt phân 2Fe(OH)₃ tạo 1Fe₂O₃ màu đỏ nâu và 3H₂O."
    },
    {
      id: "b9", level: "basic",
      reactants: [{ f: "Ca(OH)₂", a: { Ca: 1, O: 2, H: 2 } }, { f: "H₃PO₄", a: { H: 3, P: 1, O: 4 } }],
      products: [{ f: "Ca₃(PO₄)₂", a: { Ca: 3, P: 2, O: 8 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [3, 2, 1, 6], color: "#f1f5f9",
      exp: "Cân bằng Ca (3) và nhóm PO₄ (2) trước sẽ ra ngay 6 phân tử H₂O."
    },
    {
      id: "b10", level: "basic",
      reactants: [{ f: "Fe₂O₃", a: { Fe: 2, O: 3 } }, { f: "CO", a: { C: 1, O: 1 } }],
      products: [{ f: "Fe", a: { Fe: 1 } }, { f: "CO₂", a: { C: 1, O: 2 } }],
      ans: [1, 3, 2, 3], color: "#fb923c",
      exp: "3 phân tử CO lấy 3 nguyên tử O trong Fe₂O₃ tạo ra 2Fe và 3CO₂."
    },
    {
      id: "b11", level: "basic",
      reactants: [{ f: "P", a: { P: 1 } }, { f: "O₂", a: { O: 2 } }],
      products: [{ f: "P₂O₅", a: { P: 2, O: 5 } }],
      ans: [4, 5, 2], color: "#fef08a",
      exp: "Bội chung của 2 và 5 nguyên tử O là 10, tương ứng 5O₂ và 2P₂O₅."
    },
    {
      id: "b12", level: "basic",
      reactants: [{ f: "N₂", a: { N: 2 } }, { f: "H₂", a: { H: 2 } }],
      products: [{ f: "NH₃", a: { N: 1, H: 3 } }],
      ans: [1, 3, 2], color: "#60a5fa",
      exp: "1 phân tử N₂ kết hợp với 3 phân tử H₂ tạo thành 2 phân tử NH₃."
    },
    {
      id: "b13", level: "basic",
      reactants: [{ f: "KClO₃", a: { K: 1, Cl: 1, O: 3 } }],
      products: [{ f: "KCl", a: { K: 1, Cl: 1 } }, { f: "O₂", a: { O: 2 } }],
      ans: [2, 2, 3], color: "#7dd3fc",
      exp: "Nhiệt phân 2KClO₃ giải phóng 3O₂ và tạo 2KCl."
    },
    {
      id: "b14", level: "basic",
      reactants: [{ f: "Cu(OH)₂", a: { Cu: 1, O: 2, H: 2 } }, { f: "H₂SO₄", a: { H: 2, S: 1, O: 4 } }],
      products: [{ f: "CuSO₄", a: { Cu: 1, S: 1, O: 4 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [1, 1, 1, 2], color: "#0284c7",
      exp: "1Cu(OH)₂ + 1H₂SO₄ → 1CuSO₄ (xanh lam) + 2H₂O."
    },
    {
      id: "b15", level: "basic",
      reactants: [{ f: "AgNO₃", a: { Ag: 1, N: 1, O: 3 } }, { f: "FeCl₂", a: { Fe: 1, Cl: 2 } }],
      products: [{ f: "Fe(NO₃)₂", a: { Fe: 1, N: 2, O: 6 } }, { f: "AgCl", a: { Ag: 1, Cl: 1 } }],
      ans: [2, 1, 1, 2], color: "#f8fafc",
      exp: "2AgNO₃ + 1FeCl₂ → 1Fe(NO₃)₂ + 2AgCl↓ trắng."
    },

    // 10 phương trình oxi hóa - khử
    {
      id: "r1", level: "redox",
      reactants: [{ f: "Cu", a: { Cu: 1 } }, { f: "HNO₃", a: { H: 1, N: 1, O: 3 } }],
      products: [{ f: "Cu(NO₃)₂", a: { Cu: 1, N: 2, O: 6 } }, { f: "NO", a: { N: 1, O: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [3, 8, 3, 2, 4], color: "#0ea5e9",
      exp: "Cu nhường 2e, N⁺⁵ nhận 3e về N⁺² (NO) nên tỉ lệ Cu : NO là 3 : 2."
    },
    {
      id: "r2", level: "redox",
      reactants: [{ f: "Cu", a: { Cu: 1 } }, { f: "HNO₃", a: { H: 1, N: 1, O: 3 } }],
      products: [{ f: "Cu(NO₃)₂", a: { Cu: 1, N: 2, O: 6 } }, { f: "NO₂", a: { N: 1, O: 2 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [1, 4, 1, 2, 2], color: "#ea580c",
      exp: "Cu nhường 2e, N⁺⁵ nhận 1e về N⁺⁴ (NO₂) nên 1Cu tạo 2NO₂."
    },
    {
      id: "r3", level: "redox",
      reactants: [{ f: "Fe", a: { Fe: 1 } }, { f: "HNO₃", a: { H: 1, N: 1, O: 3 } }],
      products: [{ f: "Fe(NO₃)₃", a: { Fe: 1, N: 3, O: 9 } }, { f: "NO", a: { N: 1, O: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [1, 4, 1, 1, 2], color: "#eab308",
      exp: "Fe nhường 3e lên Fe³⁺, N⁺⁵ nhận 3e về NO nên tỉ lệ Fe : NO là 1 : 1."
    },
    {
      id: "r4", level: "redox",
      reactants: [{ f: "Cu", a: { Cu: 1 } }, { f: "H₂SO₄", a: { H: 2, S: 1, O: 4 } }],
      products: [{ f: "CuSO₄", a: { Cu: 1, S: 1, O: 4 } }, { f: "SO₂", a: { S: 1, O: 2 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [1, 2, 1, 1, 2], color: "#38bdf8",
      exp: "Cu nhường 2e và S⁺⁶ nhận 2e về SO₂ nên cần 2 phân tử H₂SO₄ đặc."
    },
    {
      id: "r5", level: "redox",
      reactants: [{ f: "MnO₂", a: { Mn: 1, O: 2 } }, { f: "HCl", a: { H: 1, Cl: 1 } }],
      products: [{ f: "MnCl₂", a: { Mn: 1, Cl: 2 } }, { f: "Cl₂", a: { Cl: 2 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [1, 4, 1, 1, 2], color: "#a3e635",
      exp: "Mn⁺⁴ nhận 2e về Mn²⁺, 2Cl⁻¹ nhường 2e thành Cl₂; 2HCl còn lại tạo muối."
    },
    {
      id: "r6", level: "redox",
      reactants: [{ f: "Fe₃O₄", a: { Fe: 3, O: 4 } }, { f: "CO", a: { C: 1, O: 1 } }],
      products: [{ f: "Fe", a: { Fe: 1 } }, { f: "CO₂", a: { C: 1, O: 2 } }],
      ans: [1, 4, 3, 4], color: "#f97316",
      exp: "4CO lấy toàn bộ 4 nguyên tử O trong Fe₃O₄ để tạo 3Fe và 4CO₂."
    },
    {
      id: "r7", level: "redox",
      reactants: [{ f: "Zn", a: { Zn: 1 } }, { f: "H₂SO₄", a: { H: 2, S: 1, O: 4 } }],
      products: [{ f: "ZnSO₄", a: { Zn: 1, S: 1, O: 4 } }, { f: "H₂S", a: { H: 2, S: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [4, 5, 4, 1, 4], color: "#cbd5e1",
      exp: "Zn nhường 2e, S⁺⁶ nhận 8e xuống S⁻² (H₂S) nên tỉ lệ Zn : H₂S là 4 : 1."
    },
    {
      id: "r8", level: "redox",
      reactants: [{ f: "FeO", a: { Fe: 1, O: 1 } }, { f: "HNO₃", a: { H: 1, N: 1, O: 3 } }],
      products: [{ f: "Fe(NO₃)₃", a: { Fe: 1, N: 3, O: 9 } }, { f: "NO", a: { N: 1, O: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [3, 10, 3, 1, 5], color: "#f59e0b",
      exp: "Fe⁺² nhường 1e lên Fe³⁺, N⁺⁵ nhận 3e về NO nên tỉ lệ FeO : NO là 3 : 1."
    },
    {
      id: "r9", level: "redox",
      reactants: [{ f: "Al", a: { Al: 1 } }, { f: "Fe₃O₄", a: { Fe: 3, O: 4 } }],
      products: [{ f: "Al₂O₃", a: { Al: 2, O: 3 } }, { f: "Fe", a: { Fe: 1 } }],
      ans: [8, 3, 4, 9], color: "#ef4444",
      exp: "Phản ứng nhiệt nhôm: bội chung của 3O (Al₂O₃) và 4O (Fe₃O₄) là 12O."
    },
    {
      id: "r10", level: "redox",
      reactants: [{ f: "Mg", a: { Mg: 1 } }, { f: "HNO₃", a: { H: 1, N: 1, O: 3 } }],
      products: [{ f: "Mg(NO₃)₂", a: { Mg: 1, N: 2, O: 6 } }, { f: "N₂O", a: { N: 2, O: 1 } }, { f: "H₂O", a: { H: 2, O: 1 } }],
      ans: [4, 10, 4, 1, 5], color: "#e2e8f0",
      exp: "Mg nhường 2e, 2N⁺⁵ nhận 8e về N₂O nên tỉ lệ Mg : N₂O là 4 : 1."
    }
  ];

  let mode = "all";
  let deck = [];
  let qIndex = 0;
  let score = 0;
  let combo = 0;
  let timeLeft = 45;
  let timer = null;
  let isPaused = false;
  let isActive = false;
  let answered = false;
  let coeffs = [];

  function shuffle(arr) {
    const c = arr.slice();
    for (let i = c.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
  }

  function updateSoundBtn() {
    const btn = document.getElementById("balSoundBtn");
    if (!btn || !window.ChemLabAudio) return;
    const on = window.ChemLabAudio.isEnabled();
    btn.classList.toggle("active", on);
    btn.textContent = on ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
  }

  function updateHUD() {
    const s = document.getElementById("balScoreVal");
    const p = document.getElementById("balProgressVal");
    const c = document.getElementById("balComboVal");
    const t = document.getElementById("balTimerVal");
    const tb = document.getElementById("balTimerBox");
    if (s) s.textContent = String(score);
    if (p) p.textContent = `${Math.min(qIndex + (isActive ? 1 : 0), deck.length)} / ${deck.length || 10}`;
    if (c) c.textContent = `x${combo}`;
    if (t) t.textContent = `00:${String(Math.max(0, timeLeft)).padStart(2, "0")}`;
    if (tb) tb.classList.toggle("timer-warn", isActive && timeLeft <= 10);
  }

  function setFlaskState(stateClass, color, badgeText) {
    const box = document.getElementById("balFlaskBox");
    const liq = document.getElementById("balFlaskLiquid");
    const badge = document.getElementById("balStatusBadge");
    if (box) {
      box.classList.remove("success", "error", "bubbling");
      if (stateClass) box.classList.add(stateClass);
    }
    if (liq && color) liq.setAttribute("fill", color);
    if (badge && badgeText) badge.textContent = badgeText;
  }

  function renderAtomTracker(eq) {
    const tracker = document.getElementById("balAtomTracker");
    if (!tracker || !eq) return;

    const leftCounts = {};
    const rightCounts = {};
    const allAtoms = new Set();

    eq.reactants.forEach((term, idx) => {
      const k = coeffs[idx] || 1;
      Object.entries(term.a).forEach(([el, cnt]) => {
        allAtoms.add(el);
        leftCounts[el] = (leftCounts[el] || 0) + cnt * k;
      });
    });

    const offset = eq.reactants.length;
    eq.products.forEach((term, idx) => {
      const k = coeffs[offset + idx] || 1;
      Object.entries(term.a).forEach(([el, cnt]) => {
        allAtoms.add(el);
        rightCounts[el] = (rightCounts[el] || 0) + cnt * k;
      });
    });

    tracker.innerHTML = Array.from(allAtoms)
      .map((el) => {
        const l = leftCounts[el] || 0;
        const r = rightCounts[el] || 0;
        const ok = l === r;
        return `<span class="atom-pill ${ok ? "balanced" : ""}">${el}: ${l} ${ok ? "=" : "≠"} ${r}</span>`;
      })
      .join("");
  }

  function renderEquation() {
    const eq = deck[qIndex];
    const box = document.getElementById("balEquationBox");
    const fb = document.getElementById("balFeedback");
    const controls = document.getElementById("balControlsRow");
    const checkBtn = document.getElementById("balCheckBtn");
    const nextBtn = document.getElementById("balNextBtn");

    if (!eq || !box) return;
    answered = false;
    const totalTerms = eq.reactants.length + eq.products.length;
    coeffs = new Array(totalTerms).fill(1);

    if (fb) fb.hidden = true;
    if (controls) controls.hidden = false;
    if (checkBtn) checkBtn.hidden = false;
    if (nextBtn) nextBtn.hidden = true;

    setFlaskState("", "rgba(56, 189, 248, 0.35)", "Đang pha chế");

    const termHtml = (term, idx) => `
      <div class="bal-term">
        <div class="bal-coeff-group">
          <button type="button" class="bal-step-btn" data-step="-1" data-idx="${idx}" aria-label="Giảm hệ số">−</button>
          <input type="text" inputmode="numeric" maxlength="2" class="bal-coeff-input" data-idx="${idx}" value="1" aria-label="Hệ số ${term.f}" />
          <button type="button" class="bal-step-btn" data-step="1" data-idx="${idx}" aria-label="Tăng hệ số">+</button>
        </div>
        <span class="bal-formula">${term.f}</span>
      </div>
    `;

    const leftHtml = eq.reactants.map((t, i) => termHtml(t, i)).join(`<span class="bal-op">+</span>`);
    const rightHtml = eq.products
      .map((t, i) => termHtml(t, eq.reactants.length + i))
      .join(`<span class="bal-op">+</span>`);

    const lvlLabel = eq.level === "redox" ? "Oxi hóa - Khử" : "Vô cơ cơ bản";
    box.innerHTML = `
      <span class="bal-level-tag">${lvlLabel} • Câu ${qIndex + 1}/${deck.length}</span>
      <div class="bal-eq-row">${leftHtml}<span class="bal-op">→</span>${rightHtml}</div>
    `;

    box.querySelectorAll(".bal-step-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (answered || isPaused) return;
        const idx = Number(btn.getAttribute("data-idx"));
        const delta = Number(btn.getAttribute("data-step"));
        const nextVal = Math.max(1, Math.min(20, (coeffs[idx] || 1) + delta));
        coeffs[idx] = nextVal;
        const inp = box.querySelector(`.bal-coeff-input[data-idx="${idx}"]`);
        if (inp) inp.value = String(nextVal);
        renderAtomTracker(eq);
      });
    });

    box.querySelectorAll(".bal-coeff-input").forEach((inp) => {
      inp.addEventListener("input", () => {
        if (answered || isPaused) return;
        const idx = Number(inp.getAttribute("data-idx"));
        const cleaned = inp.value.replace(/[^0-9]/g, "");
        const num = Math.max(1, Math.min(20, Number(cleaned) || 1));
        coeffs[idx] = num;
        if (cleaned !== "") inp.value = String(num);
        renderAtomTracker(eq);
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          checkAnswer();
        }
      });
    });

    renderAtomTracker(eq);
    startQuestionTimer();
    updateHUD();
  }

  function startQuestionTimer() {
    clearInterval(timer);
    timeLeft = 45;
    updateHUD();
    timer = setInterval(() => {
      if (!isActive || isPaused || answered) return;
      timeLeft -= 1;
      updateHUD();
      if (timeLeft <= 0) {
        clearInterval(timer);
        handleTimeout();
      }
    }, 1000);
  }

  function handleTimeout() {
    answered = true;
    combo = 0;
    const eq = deck[qIndex];
    window.ChemLabAudio?.playFail();
    setFlaskState("error", "rgba(244, 63, 94, 0.45)", "Hết giờ!");
    showFeedback(false, `Hết giờ! Đáp án chuẩn: ${eq.ans.join(" : ")}. ${eq.exp}`);
    updateHUD();
  }

  function checkAnswer() {
    if (!isActive || isPaused || answered) return;
    const eq = deck[qIndex];
    if (!eq) return;

    const isCorrect = eq.ans.every((val, i) => Number(coeffs[i]) === val);
    answered = true;
    clearInterval(timer);

    if (isCorrect) {
      combo += 1;
      const gained = 30 + combo * 5 + Math.max(0, timeLeft);
      score += gained;
      window.ChemLabAudio?.playCorrect();
      setFlaskState("success", eq.color, "Phản ứng chuẩn!");
      document.getElementById("balFlaskBox")?.classList.add("bubbling");
      showFeedback(true, `Chính xác! +${gained} điểm (Combo x${combo}). ${eq.exp}`);
    } else {
      combo = 0;
      window.ChemLabAudio?.playFail();
      setFlaskState("error", "rgba(244, 63, 94, 0.45)", "Chưa cân bằng");
      showFeedback(false, `Chưa đúng! Hệ số chuẩn là ${eq.ans.join(" : ")}. ${eq.exp}`);
    }
    updateHUD();
  }

  function showFeedback(ok, text) {
    const fb = document.getElementById("balFeedback");
    const checkBtn = document.getElementById("balCheckBtn");
    const nextBtn = document.getElementById("balNextBtn");
    if (fb) {
      fb.textContent = text;
      fb.className = `lab-feedback ${ok ? "ok" : "err"}`;
      fb.hidden = false;
    }
    if (checkBtn) checkBtn.hidden = true;
    if (nextBtn) {
      nextBtn.textContent = qIndex + 1 < deck.length ? "Câu tiếp theo →" : "Xem tổng kết";
      nextBtn.hidden = false;
    }
  }

  function nextQuestion() {
    if (qIndex + 1 < deck.length) {
      qIndex += 1;
      renderEquation();
    } else {
      finishSession();
    }
  }

  function finishSession() {
    isActive = false;
    clearInterval(timer);
    window.ChemLabAudio?.playCelebration();
    window.ChemLabLeaderboard?.submitScore("balance", mode, score, {
      metaText: `${deck.length} phương trình`
    });
    setFlaskState("success", "#10b981", "Hoàn thành!");
    const box = document.getElementById("balEquationBox");
    const tracker = document.getElementById("balAtomTracker");
    const controls = document.getElementById("balControlsRow");
    const pauseBtn = document.getElementById("balPauseBtn");
    const startBtn = document.getElementById("balStartBtn");

    if (tracker) tracker.innerHTML = "";
    if (controls) controls.hidden = true;
    if (pauseBtn) pauseBtn.hidden = true;
    if (startBtn) {
      startBtn.textContent = "Chơi lại";
      startBtn.hidden = false;
    }
    if (box) {
      box.innerHTML = `
        <div style="text-align:center; padding:14px;">
          <h3 style="color:#fff; margin-bottom:8px;">🎉 Hoàn thành phòng thí nghiệm Cân Bằng Phương Trình!</h3>
          <p style="color:#cbd5e1;">Tổng điểm đạt được: <strong style="color:#fcd34d; font-size:1.2rem;">${score} điểm</strong></p>
        </div>
      `;
    }
    updateHUD();
  }

  function startSession() {
    const pool = mode === "all" ? EQUATIONS : EQUATIONS.filter((e) => e.level === mode);
    deck = shuffle(pool).slice(0, 10);
    qIndex = 0;
    score = 0;
    combo = 0;
    isPaused = false;
    isActive = true;

    const pauseBtn = document.getElementById("balPauseBtn");
    const startBtn = document.getElementById("balStartBtn");
    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.textContent = "⏸ Tạm dừng";
    }
    if (startBtn) {
      startBtn.textContent = "Chơi lại";
      startBtn.hidden = false;
    }

    renderEquation();
  }

  function initBalanceGame() {
    document.querySelectorAll(".bal-mode-btn[data-bal-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-bal-mode") || "all";
        document.querySelectorAll(".bal-mode-btn[data-bal-mode]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        if (isActive) startSession();
      });
    });

    document.getElementById("balStartBtn")?.addEventListener("click", startSession);
    document.getElementById("balCheckBtn")?.addEventListener("click", checkAnswer);
    document.getElementById("balNextBtn")?.addEventListener("click", nextQuestion);

    document.getElementById("balPauseBtn")?.addEventListener("click", () => {
      if (!isActive) return;
      isPaused = !isPaused;
      const btn = document.getElementById("balPauseBtn");
      if (btn) btn.textContent = isPaused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
    });

    document.getElementById("balSoundBtn")?.addEventListener("click", () => {
      window.ChemLabAudio?.toggle();
      updateSoundBtn();
    });

    updateSoundBtn();
    updateHUD();
  }

  document.addEventListener("DOMContentLoaded", initBalanceGame);
})();
