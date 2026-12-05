/**
 * Chatbot AI Hóa Học — Frontend Tĩnh Bảo Mật (chatbot.js)
 * Dự án: Nguyên Tố Vũ Trụ (tracuunguyento)
 *
 * Nguyên tắc bảo mật:
 * - TUYỆT ĐỐI KHÔNG chứa API key của Gemini / OpenAI hay bất kỳ nhà cung cấp LLM nào.
 * - Chỉ gửi HTTP POST tới endpoint Cloudflare Worker Proxy (`WORKER_ENDPOINT`).
 * - Hỗ trợ lưu lịch sử ngắn gọn trong phiên (`sessionStorage`), gợi ý câu hỏi nhanh,
 *   Enter để gửi / Shift+Enter xuống dòng, hủy yêu cầu đang chờ và hiển thị công thức
 *   Hóa học + Toán học chuẩn đẹp bằng KaTeX + mhchem kèm bộ định dạng dự phòng an toàn.
 */
(function () {
  "use strict";

  // =========================================================================
  // 1. CẤU HÌNH ENDPOINT CLOUDFLARE WORKER (THAY URL WORKER CỦA BẠN VÀO ĐÂY)
  // =========================================================================
  // Khi test local với `npx wrangler dev`: đổi thành "http://127.0.0.1:8787/api/chat"
  // Khi đã deploy lên Cloudflare: đổi thành "https://tracuunguyento-chem-ai.<ten-ban>.workers.dev/api/chat"
  const DEFAULT_WORKER_URL = "https://chem-chatbot-proxy.tanphongngao.workers.dev";

  const SESSION_STORAGE_KEY = "tracuunguyento_chem_chat_session_v1";
  const MAX_SESSION_MESSAGES = 16; // Tối đa 16 tin nhắn gần nhất lưu trong phiên
  const MAX_INPUT_CHARS = 2500;
  const REQUEST_TIMEOUT_MS = 50000;

  // Chặn tuyệt đối nếu ai đó vô tình cấu hình thẳng URL của nhà cung cấp LLM vào frontend
  const FORBIDDEN_DIRECT_LLM_HOSTS = [
    "generativelanguage.googleapis.com",
    "aiplatform.googleapis.com",
    "api.openai.com",
    "api.anthropic.com",
  ];

  // Các câu hỏi mẫu Hóa học đa dạng để học sinh bấm thử ngay
  const QUICK_PROMPTS = [
    {
      label: "⚖️ Cân bằng Oxi hóa - Khử",
      prompt:
        "Cân bằng phương trình hóa học sau theo phương pháp thăng bằng electron và chỉ rõ chất khử, chất oxi hóa: Fe3O4 + HNO3 loãng -> Fe(NO3)3 + NO + H2O",
    },
    {
      label: "🧮 Bài toán Mol & Nồng độ",
      prompt:
        "Hòa tan hoàn toàn 5,6 gam Fe vào 200 mL dung dịch HCl 1,5M. Tính thể tích khí H2 thoát ra (ở đkc 25°C, 1 bar) và nồng độ mol các chất trong dung dịch sau phản ứng (coi thể tích dung dịch thay đổi không đáng kể).",
    },
    {
      label: "🧪 Nhận biết & Kết tủa",
      prompt:
        "Trình bày phương pháp hóa học nhận biết 4 dung dịch không màu mất nhãn: NaCl, Na2SO4, Ba(NO3)2 và H2SO4. Viết các phương trình hóa học kèm dấu kết tủa/khí.",
    },
    {
      label: "⚛️ Cấu hình e bất thường",
      prompt:
        "Viết cấu hình electron đầy đủ của Cr (Z = 24) và Cu (Z = 29). Giải thích tại sao electron lại chuyển từ phân lớp 4s sang 3d?",
    },
    {
      label: "🌡️ Hiện tượng thực tế",
      prompt:
        "Giải thích bằng phương trình hóa học hiện tượng tạo thạch nhũ trong hang động đá vôi và cặn trắng dưới đáy ấm đun nước lâu ngày.",
    },
  ];

  const WELCOME_MESSAGE =
    "Xin chào! Mình là **Trợ Lý AI Hóa Học** của phòng thí nghiệm **Nguyên Tố Vũ Trụ**.\n\n" +
    "Mình có thể hỗ trợ bạn giải thích từng bước:\n" +
    "- **Cân bằng phương trình** (vô cơ, hữu cơ, thăng bằng electron $\\ce{Fe^{2+} -> Fe^{3+} + 1e}$)\n" +
    "- **Giải bài tập tính toán** (số mol, nồng độ $C_M$, $C\\%$, bảo toàn khối lượng, bảo toàn e, hiệu suất)\n" +
    "- **Bảng tuần hoàn, độ tan - kết tủa** ($\\ce{BaSO4 v}$, $\\ce{AgCl v}$) & **nhận biết hóa chất**\n\n" +
    "Bạn hãy chọn một gợi ý bên dưới hoặc nhập đề bài Hóa học bất kỳ nhé!";

  // =========================================================================
  // 2. TIỆN ÍCH BẢO MẬT & LỊCH SỬ PHIÊN (SESSION STORAGE)
  // =========================================================================
  function getWorkerUrl(rootEl) {
    if (typeof window.CHEM_AI_WORKER_URL === "string" && window.CHEM_AI_WORKER_URL.trim()) {
      return window.CHEM_AI_WORKER_URL.trim();
    }
    const attrUrl = rootEl && rootEl.getAttribute("data-worker-url");
    if (attrUrl && attrUrl.trim()) {
      return attrUrl.trim();
    }
    return DEFAULT_WORKER_URL;
  }

  function validateWorkerEndpoint(urlStr) {
    if (!urlStr || urlStr.includes("YOUR-SUBDOMAIN")) {
      return {
        valid: false,
        reason:
          "Chưa cấu hình URL Cloudflare Worker. Hãy triển khai `worker.js` lên Cloudflare (hoặc chạy `npx wrangler dev`) rồi điền URL Worker vào biến `DEFAULT_WORKER_URL` trong `chatbot.js`.",
      };
    }
    let parsed;
    try {
      parsed = new URL(urlStr, window.location.origin);
    } catch {
      return { valid: false, reason: "Địa chỉ URL Cloudflare Worker không hợp lệ." };
    }

    const host = parsed.hostname.toLowerCase();
    if (FORBIDDEN_DIRECT_LLM_HOSTS.some((bad) => host === bad || host.endsWith("." + bad))) {
      return {
        valid: false,
        reason:
          "Cảnh báo bảo mật: Không được gọi trực tiếp tới API của nhà cung cấp LLM từ trình duyệt! Vui lòng trỏ URL về Cloudflare Worker proxy của bạn.",
      };
    }
    return { valid: true, url: parsed.toString() };
  }

  function getLoggedInUser() {
    if (window.NtvtAuth && typeof window.NtvtAuth.getCurrentUser === "function") {
      return window.NtvtAuth.getCurrentUser();
    }
    try {
      const sRaw = localStorage.getItem("tracuunguyento_session_v1");
      const uRaw = localStorage.getItem("tracuunguyento_users_v1");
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

  function loadSessionHistory(userId) {
    if (!userId) return [];
    try {
      const raw = sessionStorage.getItem(`${SESSION_STORAGE_KEY}_${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (m) =>
            m &&
            (m.role === "user" || m.role === "model") &&
            typeof m.content === "string" &&
            m.content.trim()
        )
        .slice(-MAX_SESSION_MESSAGES);
    } catch {
      return [];
    }
  }

  function saveSessionHistory(userId, messages) {
    if (!userId) return;
    try {
      const trimmed = messages.slice(-MAX_SESSION_MESSAGES);
      sessionStorage.setItem(`${SESSION_STORAGE_KEY}_${userId}`, JSON.stringify(trimmed));
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage ở chế độ riêng tư nghiêm ngặt
    }
  }

  // =========================================================================
  // 3. BỘ KẾT XUẤT MARKDOWN + CÔNG THỨC HÓA HỌC & TOÁN HỌC (KaTeX + mhchem)
  // =========================================================================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Định dạng nhẹ các công thức hóa học viết thường ngoài khối LaTeX
   * (ví dụ người dùng gõ `Fe3O4 + HNO3 -> Fe(NO3)3 + NO + H2O`, `SO4^2-`, `Cu2+`)
   * mà không làm hỏng các từ tiếng Việt hay số liệu thông thường.
   */
  function formatPlainChemistryText(escapedText) {
    let out = escapedText;

    // Mũi tên cân bằng & phản ứng
    out = out.replace(/&lt;=&gt;|&lt;-&gt;/g, " ⇌ ");
    out = out.replace(/--&gt;|-&gt;/g, " → ");

    // Điện tích ion kiểu SO4^2-, Fe^3+, Cu^2+
    out = out.replace(
      /\b([A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d*)\^(\d*[+-])/g,
      "$1<sup>$2</sup>"
    );

    // Công thức hóa học phổ biến có chữ cái Nguyên tố + chỉ số dưới (VD: H2SO4, Fe3O4, Ca(OH)2, Al2(SO4)3)
    out = out.replace(
      /\b((?:[A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d+){2,}|(?:H|O|N|F|Cl|Br|I|P|S)\d+)\b/g,
      function (match) {
        // Bỏ qua nếu chỉ là chữ viết tắt như A3, A4, H1, H2 (tiêu đề), MP3, 3D...
        if (/^(?:A[0-9]|B[0-9]|MP[0-9]|V[0-9]|T[2-7])$/.test(match)) return match;
        const formatted = match.replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
        return '<span class="chem-formula-inline">' + formatted + "</span>";
      }
    );

    return out;
  }

  /**
   * Chuyển Markdown sang HTML an toàn, bảo toàn nguyên vẹn các khối Code và LaTeX ($...$, $$...$$)
   * để KaTeX + mhchem xử lý chính xác chỉ số dưới `_` và số mũ `^`.
   */
  function renderChemistryMarkdown(rawText) {
    const placeholders = [];
    const stash = (htmlSnippet) => {
      const token = `\u0000CHEMTOKEN_${placeholders.length}\u0000`;
      placeholders.push(htmlSnippet);
      return token;
    };

    let text = String(rawText || "").replace(/\r\n/g, "\n");

    // 1. Tách khối code ```...``` trước tiên
    text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const safeLang = escapeHtml(lang || "");
      return stash(`<pre><code data-lang="${safeLang}">${escapeHtml(code.trimEnd())}</code></pre>`);
    });

    // 2. Tách code nội dòng `...`
    text = text.replace(/`([^`\n]+)`/g, (_, code) => {
      return stash(`<code>${escapeHtml(code)}</code>`);
    });

    // 3. Tách khối toán/hóa riêng dòng $$...$$ và \[...\] (giữ nguyên cho KaTeX)
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      return stash(`$$${escapeHtml(expr)}$$`);
    });
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
      return stash(`\\[${escapeHtml(expr)}\\]`);
    });

    // 4. Tách biểu thức toán/hóa nội dòng $...$ và \(...\)
    text = text.replace(/\$([^\$\n]+?)\$/g, (_, expr) => {
      return stash(`$${escapeHtml(expr)}$`);
    });
    text = text.replace(/\\\((.+?)\\\)/g, (_, expr) => {
      return stash(`\\(${escapeHtml(expr)}\\)`);
    });

    // 5. Escape toàn bộ phần văn bản còn lại để chống XSS tuyệt đối
    text = escapeHtml(text);

    // 6. Định dạng công thức hóa học dạng thường (nếu có) trên phần văn bản ngoài LaTeX
    text = formatPlainChemistryText(text);

    // 7. Xử lý in đậm / in nghiêng
    text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");

    // 8. Phân tách theo dòng để dựng Bảng (Table), Danh sách (List), Tiêu đề, Đoạn văn
    const lines = text.split("\n");
    const htmlBlocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Bảng Markdown (rất hữu ích cho bài toán Nhận biết các dung dịch mất nhãn)
      if (
        trimmed.startsWith("|") &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        const parseCells = (rowStr) =>
          rowStr
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim());

        const headers = parseCells(trimmed);
        i += 2; // Bỏ qua dòng tiêu đề & dòng gạch ngang phân cách
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parseCells(lines[i]));
          i++;
        }

        const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
          .join("")}</tbody>`;
        htmlBlocks.push(`<div class="chem-table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      // Tiêu đề ### hoặc ##
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const tag = headingMatch[1].length <= 2 ? "h3" : "h4";
        htmlBlocks.push(`<${tag}>${headingMatch[2]}</${tag}>`);
        i++;
        continue;
      }

      // Trích dẫn / ghi chú >
      if (trimmed.startsWith("&gt;")) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith("&gt;")) {
          quoteLines.push(lines[i].trim().replace(/^&gt;\s?/, ""));
          i++;
        }
        htmlBlocks.push(`<blockquote>${quoteLines.join("<br>")}</blockquote>`);
        continue;
      }

      // Danh sách không thứ tự (- hoặc *)
      if (/^[-•]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-•]\s+/.test(lines[i].trim())) {
          items.push(`<li>${lines[i].trim().replace(/^[-•]\s+/, "")}</li>`);
          i++;
        }
        htmlBlocks.push(`<ul>${items.join("")}</ul>`);
        continue;
      }

      // Danh sách có thứ tự (1. 2. ...)
      if (/^\d+[.)]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          items.push(`<li>${lines[i].trim().replace(/^\d+[.)]\s+/, "")}</li>`);
          i++;
        }
        htmlBlocks.push(`<ol>${items.join("")}</ol>`);
        continue;
      }

      // Đoạn văn thường (gộp các dòng liên tiếp)
      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s+|[-•]\s+|\d+[.)]\s+|&gt;|\|)/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      htmlBlocks.push(`<p>${paraLines.join("<br>")}</p>`);
    }

    let finalHtml = htmlBlocks.join("");

    // 9. Khôi phục các khối Code & LaTeX đã tách
    finalHtml = finalHtml.replace(/\u0000CHEMTOKEN_(\d+)\u0000/g, (_, idx) => {
      return placeholders[Number(idx)] || "";
    });

    return finalHtml;
  }

  function typesetMathInBubble(element) {
    if (!element) return;
    if (typeof window.renderMathInElement === "function") {
      try {
        window.renderMathInElement(element, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "\\[", right: "\\]", display: true },
            { left: "$", right: "$", display: false },
            { left: "\\(", right: "\\)", display: false },
          ],
          throwOnError: false,
          strict: false,
        });
      } catch (err) {
        console.warn("KaTeX render fallback:", err);
      }
    }
  }

  // =========================================================================
  // 4. KHỞI TẠO GIAO DIỆN & ĐIỀU KHIỂN SỰ KIỆN CHATBOT
  // =========================================================================
  function initChemistryChatbot() {
    const root = document.getElementById("chemChatbotRoot");
    if (!root) return;

    const fabBtn = document.getElementById("chemChatFab");
    const panel = document.getElementById("chemChatPanel");
    const closeBtn = document.getElementById("chemChatCloseBtn");
    const expandBtn = document.getElementById("chemChatExpandBtn");
    const clearBtn = document.getElementById("chemChatClearBtn");
    const authGateBox = document.getElementById("chemChatAuthGate");
    const loginGateBtn = document.getElementById("chemChatLoginBtn");
    const registerGateBtn = document.getElementById("chemChatRegisterBtn");
    const messagesBox = document.getElementById("chemChatMessages");
    const quickPromptsBox = document.getElementById("chemQuickPrompts");
    const errorBanner = document.getElementById("chemChatError");
    const errorText = document.getElementById("chemChatErrorText");
    const errorCloseBtn = document.getElementById("chemChatErrorClose");
    const form = document.getElementById("chemChatForm");
    const textarea = document.getElementById("chemChatInput");
    const sendBtn = document.getElementById("chemChatSendBtn");
    const charCounter = document.getElementById("chemChatCharCount");
    const drawerOpenBtn = document.getElementById("drawerOpenChemChatBtn");

    let activeUserId = getLoggedInUser()?.id || null;
    let history = loadSessionHistory(activeUserId);
    let activeAbortController = null;
    let thinkingRowEl = null;
    let reopenAfterAuth = false;

    function triggerOpenAuthModal(tab) {
      reopenAfterAuth = true;
      closeChatPanel();
      if (window.NtvtAuth && typeof window.NtvtAuth.openAuthModal === "function") {
        window.NtvtAuth.openAuthModal(tab);
      } else {
        document.getElementById("authOpenBtn")?.click();
      }
    }

    function syncChatbotAuthState() {
      const user = getLoggedInUser();
      const loggedIn = Boolean(user && user.id);

      if (!loggedIn) {
        if (activeAbortController) {
          activeAbortController.abort("LOGOUT");
          activeAbortController = null;
          setLoadingState(false);
        }
        activeUserId = null;
        history = [];
        hideError();
        if (authGateBox) authGateBox.hidden = false;
        if (messagesBox) messagesBox.hidden = true;
        if (quickPromptsBox) quickPromptsBox.hidden = true;
        if (form) form.hidden = true;
        if (clearBtn) clearBtn.hidden = true;
        if (textarea) textarea.disabled = true;
        if (sendBtn) sendBtn.disabled = true;
        return;
      }

      if (authGateBox) authGateBox.hidden = true;
      if (messagesBox) messagesBox.hidden = false;
      if (quickPromptsBox) quickPromptsBox.hidden = false;
      if (form) form.hidden = false;
      if (clearBtn) clearBtn.hidden = false;
      if (textarea) textarea.disabled = false;
      if (sendBtn) sendBtn.disabled = false;

      if (activeUserId !== user.id) {
        activeUserId = user.id;
        history = loadSessionHistory(activeUserId);
        renderAllMessages();
      }

      if (reopenAfterAuth) {
        reopenAfterAuth = false;
        panel.hidden = false;
        fabBtn.hidden = true;
        typesetMathInBubble(messagesBox);
        scrollToBottom();
      }
    }

    function showError(msg) {
      if (!errorBanner || !errorText) return;
      errorText.textContent = msg;
      errorBanner.hidden = false;
    }

    function hideError() {
      if (!errorBanner) return;
      errorBanner.hidden = true;
    }

    function scrollToBottom() {
      if (!messagesBox) return;
      requestAnimationFrame(() => {
        messagesBox.scrollTop = messagesBox.scrollHeight;
      });
    }

    function appendMessageToDOM(role, content) {
      const row = document.createElement("div");
      row.className = `chem-msg-row ${role === "user" ? "user" : "bot"}`;

      const badge = document.createElement("div");
      badge.className = "chem-msg-badge";
      badge.setAttribute("aria-hidden", "true");
      badge.textContent = role === "user" ? "Bạn" : "⚗️";

      const bubble = document.createElement("div");
      bubble.className = "chem-msg-bubble";
      bubble.innerHTML = renderChemistryMarkdown(content);

      row.appendChild(badge);
      row.appendChild(bubble);
      messagesBox.appendChild(row);

      typesetMathInBubble(bubble);
      scrollToBottom();
      return row;
    }

    function renderAllMessages() {
      messagesBox.innerHTML = "";
      appendMessageToDOM("model", WELCOME_MESSAGE);
      for (const item of history) {
        appendMessageToDOM(item.role, item.content);
      }
    }

    function renderQuickPrompts() {
      if (!quickPromptsBox) return;
      quickPromptsBox.innerHTML = "";
      for (const item of QUICK_PROMPTS) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chem-prompt-chip";
        chip.textContent = item.label;
        chip.title = item.prompt;
        chip.addEventListener("click", () => {
          if (activeAbortController) return;
          textarea.value = item.prompt;
          autoResizeInput();
          submitQuestion(item.prompt);
        });
        quickPromptsBox.appendChild(chip);
      }
    }

    function showThinkingIndicator() {
      removeThinkingIndicator();
      const row = document.createElement("div");
      row.className = "chem-msg-row bot";
      row.innerHTML = `
        <div class="chem-msg-badge" aria-hidden="true">⚗️</div>
        <div class="chem-msg-bubble">
          <div class="chem-thinking-bubble">
            <div class="chem-thinking-dots"><span></span><span></span><span></span></div>
            <span>Đang phân tích bản chất phản ứng &amp; tính toán...</span>
          </div>
        </div>
      `;
      messagesBox.appendChild(row);
      thinkingRowEl = row;
      scrollToBottom();
    }

    function removeThinkingIndicator() {
      if (thinkingRowEl && thinkingRowEl.parentNode) {
        thinkingRowEl.parentNode.removeChild(thinkingRowEl);
      }
      thinkingRowEl = null;
    }

    function setLoadingState(isLoading) {
      if (isLoading) {
        sendBtn.classList.add("is-stop");
        sendBtn.innerHTML = `<span>Dừng</span>`;
        sendBtn.title = "Hủy yêu cầu đang gửi";
      } else {
        sendBtn.classList.remove("is-stop");
        sendBtn.innerHTML = `
          <span>Gửi</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        `;
        sendBtn.title = "Gửi câu hỏi (Enter)";
      }
    }

    function autoResizeInput() {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 132) + "px";
      const len = textarea.value.length;
      if (charCounter) {
        charCounter.textContent = `${len}/${MAX_INPUT_CHARS}`;
        charCounter.style.color = len > MAX_INPUT_CHARS ? "#fda4af" : "#64748b";
      }
    }

    function openChatPanel() {
      syncChatbotAuthState();
      panel.hidden = false;
      fabBtn.hidden = true;
      // Đóng menu ngăn kéo trái nếu đang mở
      const navDrawer = document.getElementById("navDrawer");
      const navBackdrop = document.getElementById("navDrawerBackdrop");
      if (navDrawer && !navDrawer.hidden) {
        navDrawer.hidden = true;
        if (navBackdrop) navBackdrop.hidden = true;
      }
      if (getLoggedInUser()) {
        typesetMathInBubble(messagesBox);
        scrollToBottom();
        setTimeout(() => textarea.focus(), 80);
      }
    }

    function closeChatPanel() {
      panel.hidden = true;
      fabBtn.hidden = false;
    }

    async function submitQuestion(rawQuestion) {
      const currentUser = getLoggedInUser();
      if (!currentUser || !currentUser.id) {
        syncChatbotAuthState();
        return;
      }

      const question = String(rawQuestion ?? textarea.value).trim();
      hideError();

      if (!question) {
        textarea.focus();
        return;
      }

      if (question.length > MAX_INPUT_CHARS) {
        showError(
          `Đề bài hiện dài ${question.length} ký tự (vượt mức tối đa ${MAX_INPUT_CHARS} ký tự). Bạn vui lòng rút gọn hoặc chia thành từng câu nhỏ nhé!`
        );
        return;
      }

      const endpointCheck = validateWorkerEndpoint(getWorkerUrl(root));
      if (!endpointCheck.valid) {
        showError(endpointCheck.reason);
        return;
      }

      if (!navigator.onLine) {
        showError("Thiết bị đang ngoại tuyến (mất kết nối Internet). Vui lòng kiểm tra mạng và thử lại.");
        return;
      }

      // Hiển thị câu hỏi của người dùng ngay lập tức
      textarea.value = "";
      autoResizeInput();
      appendMessageToDOM("user", question);

      // Sao lưu lịch sử trước lượt mới để gửi ngữ cảnh lên Worker
      const contextHistory = history.slice(-10);

      activeAbortController = new AbortController();
      const timeoutId = setTimeout(() => {
        if (activeAbortController) activeAbortController.abort("TIMEOUT");
      }, REQUEST_TIMEOUT_MS);

      setLoadingState(true);
      showThinkingIndicator();

      try {
        const response = await fetch(endpointCheck.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: question,
            history: contextHistory,
          }),
          signal: activeAbortController.signal,
        });

        clearTimeout(timeoutId);
        removeThinkingIndicator();

        const data = await response.json().catch(() => null);

        if (!response.ok || !data || data.ok === false) {
          const serverMsg =
            (data && data.error) ||
            (response.status === 429
              ? "Bạn đang gửi yêu cầu quá nhanh hoặc hệ thống tạm quá tải. Hãy đợi vài giây rồi thử lại nhé!"
              : `Máy chủ Worker trả về mã lỗi HTTP ${response.status}. Vui lòng thử lại sau.`);
          showError(serverMsg);
          return;
        }

        const reply = String(data.reply || "").trim();
        if (!reply) {
          showError("AI chưa phản hồi nội dung. Bạn hãy thử diễn đạt cụ thể hơn đề bài Hóa học nhé!");
          return;
        }

        appendMessageToDOM("model", reply);

        // Lưu cặp hỏi - đáp vào sessionStorage của riêng tài khoản đang đăng nhập
        history.push({ role: "user", content: question });
        history.push({ role: "model", content: reply });
        history = history.slice(-MAX_SESSION_MESSAGES);
        saveSessionHistory(currentUser.id, history);
      } catch (err) {
        clearTimeout(timeoutId);
        removeThinkingIndicator();

        if (err && err.name === "AbortError") {
          if (activeAbortController && activeAbortController.signal.reason === "TIMEOUT") {
            showError("Quá thời gian chờ phản hồi từ máy chủ. Bạn hãy thử gửi lại hoặc rút gọn câu hỏi nhé.");
          }
          return;
        }

        showError(
          "Không thể kết nối tới Cloudflare Worker. Hãy kiểm tra kết nối mạng, cấu hình CORS hoặc chắc chắn Worker đã được deploy."
        );
      } finally {
        activeAbortController = null;
        setLoadingState(false);
      }
    }

    // Gắn sự kiện các nút điều khiển
    fabBtn.addEventListener("click", openChatPanel);
    closeBtn.addEventListener("click", closeChatPanel);

    if (drawerOpenBtn) {
      drawerOpenBtn.addEventListener("click", openChatPanel);
    }

    if (expandBtn) {
      expandBtn.addEventListener("click", () => {
        const expanded = panel.classList.toggle("is-expanded");
        expandBtn.setAttribute(
          "aria-label",
          expanded ? "Thu gọn cửa sổ chat" : "Mở rộng cửa sổ chat"
        );
        expandBtn.title = expanded ? "Thu gọn cửa sổ" : "Mở rộng khung đọc lời giải";
        scrollToBottom();
      });
    }

    clearBtn.addEventListener("click", () => {
      if (activeAbortController) {
        activeAbortController.abort();
        activeAbortController = null;
        setLoadingState(false);
      }
      history = [];
      if (activeUserId) saveSessionHistory(activeUserId, []);
      hideError();
      renderAllMessages();
      textarea.focus();
    });

    if (loginGateBtn) {
      loginGateBtn.addEventListener("click", () => triggerOpenAuthModal("login"));
    }
    if (registerGateBtn) {
      registerGateBtn.addEventListener("click", () => triggerOpenAuthModal("register"));
    }

    window.addEventListener("ntvt-auth-changed", syncChatbotAuthState);
    window.addEventListener("storage", syncChatbotAuthState);

    if (errorCloseBtn) {
      errorCloseBtn.addEventListener("click", hideError);
    }

    textarea.addEventListener("input", autoResizeInput);

    // Enter để gửi, Shift + Enter để xuống dòng (bỏ qua khi đang gõ bộ gõ tiếng Việt IME composing)
    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!activeAbortController) {
          submitQuestion();
        }
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (activeAbortController) {
        activeAbortController.abort("USER_CANCEL");
        return;
      }
      submitQuestion();
    });

    // Render lần đầu & kiểm tra trạng thái đăng nhập
    renderQuickPrompts();
    renderAllMessages();
    autoResizeInput();
    syncChatbotAuthState();

    window.addEventListener("load", () => {
      typesetMathInBubble(messagesBox);
    });

    // Cho phép các thành phần khác trên web mở nhanh trợ lý Hóa học với câu hỏi điền sẵn
    window.ChemAIChatbot = {
      open: openChatPanel,
      close: closeChatPanel,
      ask: function (prefillPrompt, autoSend = false) {
        openChatPanel();
        if (typeof prefillPrompt === "string" && prefillPrompt.trim()) {
          textarea.value = prefillPrompt.trim();
          autoResizeInput();
          if (autoSend && !activeAbortController) {
            submitQuestion(prefillPrompt.trim());
          }
        }
      },
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initChemistryChatbot);
  } else {
    initChemistryChatbot();
  }
})();
