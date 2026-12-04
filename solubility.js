/**
 * solubility.js — Hệ thống Bảng Tính Tan Hóa Học (Axit, Bazơ, Muối trong nước ở 25°C)
 */
(function () {
  "use strict";

  const CATIONS = [
    { id: "H", symbol: "H⁺", base: "H", val: 1, name: "Hiđro / Axit" },
    { id: "Li", symbol: "Li⁺", base: "Li", val: 1, name: "Liti" },
    { id: "Na", symbol: "Na⁺", base: "Na", val: 1, name: "Natri" },
    { id: "K", symbol: "K⁺", base: "K", val: 1, name: "Kali" },
    { id: "NH4", symbol: "NH₄⁺", base: "NH4", val: 1, poly: true, name: "Amoni" },
    { id: "Mg", symbol: "Mg²⁺", base: "Mg", val: 2, name: "Magie" },
    { id: "Ca", symbol: "Ca²⁺", base: "Ca", val: 2, name: "Canxi" },
    { id: "Sr", symbol: "Sr²⁺", base: "Sr", val: 2, name: "Stronti" },
    { id: "Ba", symbol: "Ba²⁺", base: "Ba", val: 2, name: "Bari" },
    { id: "Al", symbol: "Al³⁺", base: "Al", val: 3, name: "Nhôm" },
    { id: "Cr", symbol: "Cr³⁺", base: "Cr", val: 3, name: "Crom (III)" },
    { id: "Mn", symbol: "Mn²⁺", base: "Mn", val: 2, name: "Mangan (II)" },
    { id: "Fe2", symbol: "Fe²⁺", base: "Fe", val: 2, name: "Sắt (II)" },
    { id: "Fe3", symbol: "Fe³⁺", base: "Fe", val: 3, name: "Sắt (III)" },
    { id: "Co", symbol: "Co²⁺", base: "Co", val: 2, name: "Coban (II)" },
    { id: "Ni", symbol: "Ni²⁺", base: "Ni", val: 2, name: "Niken (II)" },
    { id: "Cu", symbol: "Cu²⁺", base: "Cu", val: 2, name: "Đồng (II)" },
    { id: "Ag", symbol: "Ag⁺", base: "Ag", val: 1, name: "Bạc (I)" },
    { id: "Zn", symbol: "Zn²⁺", base: "Zn", val: 2, name: "Kẽm" },
    { id: "Hg", symbol: "Hg²⁺", base: "Hg", val: 2, name: "Thủy ngân (II)" },
    { id: "Pb", symbol: "Pb²⁺", base: "Pb", val: 2, name: "Chì (II)" }
  ];

  const ANIONS = [
    { id: "OH", symbol: "OH⁻", base: "OH", val: 1, poly: true, name: "hiđroxit" },
    { id: "F", symbol: "F⁻", base: "F", val: 1, poly: false, name: "florua" },
    { id: "Cl", symbol: "Cl⁻", base: "Cl", val: 1, poly: false, name: "clorua" },
    { id: "Br", symbol: "Br⁻", base: "Br", val: 1, poly: false, name: "bromua" },
    { id: "I", symbol: "I⁻", base: "I", val: 1, poly: false, name: "iotua" },
    { id: "S", symbol: "S²⁻", base: "S", val: 2, poly: false, name: "sunfua" },
    { id: "SO3", symbol: "SO₃²⁻", base: "SO3", val: 2, poly: true, name: "sunfit" },
    { id: "SO4", symbol: "SO₄²⁻", base: "SO4", val: 2, poly: true, name: "sunfat" },
    { id: "CO3", symbol: "CO₃²⁻", base: "CO3", val: 2, poly: true, name: "cacbonat" },
    { id: "SiO3", symbol: "SiO₃²⁻", base: "SiO3", val: 2, poly: true, name: "silicat" },
    { id: "PO4", symbol: "PO₄³⁻", base: "PO4", val: 3, poly: true, name: "photphat" },
    { id: "NO3", symbol: "NO₃⁻", base: "NO3", val: 1, poly: true, name: "nitrat" },
    { id: "CH3COO", symbol: "CH₃COO⁻", base: "CH3COO", val: 1, poly: true, name: "axetat" }
  ];

  // T = Tan tốt, I = Ít tan, K = Không tan (Kết tủa), B = Không tồn tại / Bị thủy phân
  const MATRIX = {
    H:   ["T", "T", "T", "T", "T", "T", "T", "T", "T", "K", "T", "T", "T"],
    Li:  ["T", "I", "T", "T", "T", "T", "T", "T", "I", "K", "I", "T", "T"],
    Na:  ["T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T"],
    K:   ["T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T", "T"],
    NH4: ["T", "T", "T", "T", "T", "T", "T", "T", "T", "B", "T", "T", "T"],
    Mg:  ["K", "K", "T", "T", "T", "B", "I", "T", "K", "K", "K", "T", "T"],
    Ca:  ["I", "K", "T", "T", "T", "B", "K", "I", "K", "K", "K", "T", "T"],
    Sr:  ["I", "K", "T", "T", "T", "T", "K", "K", "K", "K", "K", "T", "T"],
    Ba:  ["T", "I", "T", "T", "T", "T", "K", "K", "K", "K", "K", "T", "T"],
    Al:  ["K", "I", "T", "T", "T", "B", "B", "T", "B", "K", "K", "T", "T"],
    Cr:  ["K", "K", "T", "T", "T", "B", "B", "T", "B", "K", "K", "T", "T"],
    Mn:  ["K", "I", "T", "T", "T", "K", "K", "T", "K", "K", "K", "T", "T"],
    Fe2: ["K", "I", "T", "T", "T", "K", "K", "T", "K", "K", "K", "T", "T"],
    Fe3: ["K", "I", "T", "T", "B", "B", "B", "T", "B", "K", "K", "T", "B"],
    Co:  ["K", "I", "T", "T", "T", "K", "K", "T", "K", "K", "K", "T", "T"],
    Ni:  ["K", "I", "T", "T", "T", "K", "K", "T", "K", "K", "K", "T", "T"],
    Cu:  ["K", "I", "T", "T", "B", "K", "B", "T", "B", "K", "K", "T", "T"],
    Ag:  ["B", "T", "K", "K", "K", "K", "K", "I", "K", "K", "K", "T", "I"],
    Zn:  ["K", "I", "T", "T", "T", "K", "K", "T", "K", "K", "K", "T", "T"],
    Hg:  ["B", "B", "T", "I", "K", "K", "K", "B", "K", "K", "K", "T", "T"],
    Pb:  ["K", "K", "I", "I", "K", "K", "K", "K", "K", "K", "K", "T", "T"]
  };

  const STATUS_INFO = {
    T: {
      code: "T",
      label: "Tan tốt trong nước",
      desc: "Chất điện li / hòa tan tốt trong nước ở 25°C, tạo dung dịch đồng nhất."
    },
    I: {
      code: "I",
      label: "Ít tan",
      desc: "Độ tan nhỏ trong nước ở nhiệt độ thường; dễ tạo vẩn đục hoặc kết tủa ở nồng độ cao."
    },
    K: {
      code: "K",
      label: "Không tan (Kết tủa)",
      desc: "Hầu như không tan trong nước ở 25°C, thường tách ra dưới dạng kết tủa."
    },
    B: {
      code: "—",
      label: "Không tồn tại / Bị thủy phân",
      desc: "Hợp chất không bền trong nước hoặc bị thủy phân hoàn toàn ngay khi hình thành."
    }
  };

  const SUBSCRIPTS = {
    "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
    "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉"
  };

  function toSubscript(str) {
    return String(str).replace(/[0-9]/g, (d) => SUBSCRIPTS[d] || d);
  }

  function gcd(a, b) {
    return b === 0 ? a : gcd(b, a % b);
  }

  function buildFormula(cation, anion) {
    if (cation.id === "H" && anion.id === "OH") return "H₂O";
    if (cation.id === "H" && anion.id === "CH3COO") return "CH₃COOH";
    if (anion.id === "CH3COO") {
      const cPart = cation.val > 1 ? `(${toSubscript(cation.base)})` : toSubscript(cation.base);
      if (cation.val === 1) return `CH₃COO${toSubscript(cation.base)}`;
      return `(CH₃COO)${toSubscript(cation.val)}${cPart.replace(/^\(|\)$/g, "")}`;
    }

    const d = gcd(cation.val, anion.val);
    const cCount = anion.val / d;
    const aCount = cation.val / d;

    const cBase = toSubscript(cation.base);
    const aBase = toSubscript(anion.base);

    const cStr = cCount === 1
      ? cBase
      : (cation.poly ? `(${cBase})${toSubscript(cCount)}` : `${cBase}${toSubscript(cCount)}`);

    const aStr = aCount === 1
      ? aBase
      : (anion.poly ? `(${aBase})${toSubscript(aCount)}` : `${aBase}${toSubscript(aCount)}`);

    return `${cStr}${aStr}`;
  }

  function buildPlainFormula(cation, anion) {
    return buildFormula(cation, anion)
      .replace(/₀/g, "0").replace(/₁/g, "1").replace(/₂/g, "2")
      .replace(/₃/g, "3").replace(/₄/g, "4").replace(/₅/g, "5")
      .replace(/₆/g, "6").replace(/₇/g, "7").replace(/₈/g, "8").replace(/₉/g, "9");
  }

  function buildCompoundName(cation, anion) {
    if (cation.id === "H" && anion.id === "OH") return "Nước (H₂O)";
    if (cation.id === "H") {
      const acidNames = {
        F: "Axit flohiđric",
        Cl: "Axit clohiđric",
        Br: "Axit bromhiđric",
        I: "Axit iothiđric",
        S: "Axit sunfuhiđric",
        SO3: "Axit sunfurơ",
        SO4: "Axit sunfuric",
        CO3: "Axit cacbonic (không bền)",
        SiO3: "Axit silixic (kết tủa keo)",
        PO4: "Axit photphoric",
        NO3: "Axit nitric",
        CH3COO: "Axit axetic"
      };
      return acidNames[anion.id] || `Axit của ${anion.name}`;
    }
    return `${cation.name} ${anion.name}`;
  }

  let currentFilter = "all";
  let currentSearch = "";
  let selectedCellKey = null;

  function renderSolubilityTable() {
    const wrap = document.getElementById("solTableWrap");
    if (!wrap) return;

    const q = currentSearch.trim().toLowerCase();

    let html = `<table class="sol-table"><thead><tr><th>Cation \\ Anion</th>`;
    ANIONS.forEach((a) => {
      html += `<th title="${a.name}">${a.symbol}</th>`;
    });
    html += `</tr></thead><tbody>`;

    CATIONS.forEach((c) => {
      const rowStatuses = MATRIX[c.id];
      html += `<tr><th title="${c.name}">${c.symbol}</th>`;
      ANIONS.forEach((a, colIdx) => {
        const status = rowStatuses[colIdx];
        const formula = buildFormula(c, a);
        const plain = buildPlainFormula(c, a).toLowerCase();
        const cname = buildCompoundName(c, a).toLowerCase();

        const matchesFilter = currentFilter === "all" || status === currentFilter;
        const matchesSearch =
          !q ||
          plain.includes(q) ||
          cname.includes(q) ||
          c.base.toLowerCase().includes(q) ||
          a.base.toLowerCase().includes(q);

        const dimmed = !matchesFilter || !matchesSearch;
        const key = `${c.id}_${a.id}`;
        const isSel = selectedCellKey === key;
        const displayCode = status === "B" ? "—" : status;

        html += `<td class="sol-cell sol-${status} ${dimmed ? "dimmed" : ""} ${isSel ? "selected" : ""}" data-c="${c.id}" data-a="${a.id}" title="${formula} (${STATUS_INFO[status].label})">${displayCode}</td>`;
      });
      html += `</tr>`;
    });

    html += `</tbody></table>`;
    wrap.innerHTML = html;

    wrap.querySelectorAll(".sol-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        const cid = cell.getAttribute("data-c");
        const aid = cell.getAttribute("data-a");
        selectedCellKey = `${cid}_${aid}`;
        wrap.querySelectorAll(".sol-cell.selected").forEach((s) => s.classList.remove("selected"));
        cell.classList.add("selected");
        renderDetail(cid, aid);
      });
    });
  }

  function renderDetail(cid, aid) {
    const panel = document.getElementById("solDetailPanel");
    if (!panel) return;
    const c = CATIONS.find((x) => x.id === cid);
    const a = ANIONS.find((x) => x.id === aid);
    if (!c || !a) return;

    const colIdx = ANIONS.findIndex((x) => x.id === aid);
    const status = MATRIX[cid][colIdx];
    const info = STATUS_INFO[status];
    const formula = buildFormula(c, a);
    const compoundName = buildCompoundName(c, a);

    panel.innerHTML = `
      <div class="sol-formula-hero">${formula}</div>
      <div class="sol-detail-name">${compoundName}</div>
      <div class="sol-leg-item">
        <span class="sol-badge sol-${status}">${info.code}</span>
        <strong>${info.label}</strong>
      </div>
      <div class="sol-detail-note">
        <div><strong>Cation:</strong> ${c.symbol} (${c.name})</div>
        <div><strong>Anion:</strong> ${a.symbol} (${a.name})</div>
        <p style="margin-top:8px;">${info.desc}</p>
      </div>
    `;
  }

  function initSolubility() {
    const searchInput = document.getElementById("solSearchInput");
    searchInput?.addEventListener("input", () => {
      currentSearch = searchInput.value;
      renderSolubilityTable();
    });

    document.querySelectorAll("[data-sol-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentFilter = btn.getAttribute("data-sol-filter") || "all";
        document.querySelectorAll("[data-sol-filter]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderSolubilityTable();
      });
    });

    renderSolubilityTable();
  }

  document.addEventListener("DOMContentLoaded", initSolubility);
})();
