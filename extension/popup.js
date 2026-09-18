/**
 * BrainHQ Chrome Extension - Popup Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  // Navigation & Header Elements
  const tabs = document.querySelectorAll(".pill-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");
  const connectionStatus = document.getElementById("connection-status");
  const btnOpenSidepanel = document.getElementById("btn-open-sidepanel");
  const btnOpenOptions = document.getElementById("btn-open-options");
  const btnThemeToggle = document.getElementById("btn-theme-toggle");

  const clientBrainName = document.getElementById("client-brain-name");
  const statusTooltip = document.getElementById("status-tooltip");

  // Theme Management
  let currentTheme = "light";
  function applyTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", currentTheme);
    document.body.setAttribute("data-theme", currentTheme);
  }

  btnThemeToggle?.addEventListener("click", async () => {
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    await chrome.storage.sync.set({ theme: nextTheme });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.theme) {
      applyTheme(changes.theme.newValue);
    }
    if (area === "sync" && changes.brainName && clientBrainName) {
      clientBrainName.textContent = changes.brainName.newValue || "My Brain";
    }
  });

  // Ask Elements
  const askHero = document.getElementById("ask-hero");
  const askStarters = document.getElementById("ask-starters");
  const chatStreamContainer = document.getElementById("chat-stream-container");
  const chatMessages = document.getElementById("chat-messages");
  const chatInput = document.getElementById("chat-input");
  const btnChatSend = document.getElementById("btn-chat-send");
  const btnResetChat = document.getElementById("btn-reset-chat");
  const btnPromptPage = document.getElementById("btn-prompt-page");
  const btnPromptSummarize = document.getElementById("btn-prompt-summarize");
  const btnPromptConnections = document.getElementById("btn-prompt-connections");

  // Summarize Elements
  const btnSummarizePage = document.getElementById("btn-summarize-page");
  const btnSummarizeSelection = document.getElementById("btn-summarize-selection");
  const summaryResultCard = document.getElementById("summary-result-card");
  const summaryContent = document.getElementById("summary-content");
  const btnCopySummary = document.getElementById("btn-copy-summary");
  const btnSaveSummaryBrain = document.getElementById("btn-save-summary-brain");
  const presetChips = document.querySelectorAll(".preset-chip");
  let activeSummaryFormat = "bullets";

  // Rewrite Elements
  const rewriteInput = document.getElementById("rewrite-input");
  const btnExecuteRewrite = document.getElementById("btn-execute-rewrite");
  const rewriteResultCard = document.getElementById("rewrite-result-card");
  const rewriteContent = document.getElementById("rewrite-content");
  const btnCopyRewrite = document.getElementById("btn-copy-rewrite");
  const toneChips = document.querySelectorAll(".tone-chip");
  let activeRewriteTone = "clearer";

  // Remember / Capture Elements
  const pageFavicon = document.getElementById("page-favicon");
  const pageTitle = document.getElementById("page-title");
  const pageUrl = document.getElementById("page-url");
  const captureText = document.getElementById("capture-text");
  const selectionCount = document.getElementById("selection-count");
  const captureNote = document.getElementById("capture-note");
  const captureTags = document.getElementById("capture-tags");
  const captureType = document.getElementById("capture-type");
  const btnSaveCapture = document.getElementById("btn-save-capture");
  const captureAlert = document.getElementById("capture-alert");
  const recentList = document.getElementById("recent-list");
  const btnClearRecent = document.getElementById("btn-clear-recent");

  let currentTab = null;
  let activePageData = { title: "", url: "", selection: "", description: "" };
  let currentSettings = { brainUrl: "http://localhost:3000", passphrase: "", defaultModel: "gpt-5.5", defaultSaveType: "memory" };

  // 1. Load Settings
  currentSettings = await chrome.storage.sync.get({
    brainUrl: "http://localhost:3000",
    brainName: "My Brain",
    apiKey: "",
    theme: "light",
    passphrase: "",
    defaultModel: "gpt-5.5",
    defaultSaveType: "memory"
  });

  applyTheme(currentSettings.theme || "light");

  if (clientBrainName) {
    clientBrainName.textContent = currentSettings.brainName || "My Brain";
  }

  if (captureType) {
    captureType.value = currentSettings.defaultSaveType || "memory";
  }

  function updateStatusIndicator(status) {
    if (!connectionStatus || !statusTooltip) return;
    
    // Remove previous dot classes
    connectionStatus.classList.remove("dot-green", "dot-red", "dot-yellow");

    if (status === "connected") {
      connectionStatus.classList.add("dot-green");
      statusTooltip.textContent = "Connected";
      connectionStatus.title = "Connected";
    } else if (status === "not-connected") {
      connectionStatus.classList.add("dot-red");
      statusTooltip.textContent = "Not connected";
      connectionStatus.title = "Not connected";
    } else {
      // unavailable / checking / auth-needed
      connectionStatus.classList.add("dot-yellow");
      statusTooltip.textContent = "Unavailable";
      connectionStatus.title = "Unavailable";
    }
  }

  // 2. Tab Navigation
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tabPanels.forEach((p) => p.classList.remove("active"));

      tab.classList.add("active");
      const targetPanel = document.getElementById(`panel-${tab.dataset.tab}`);
      if (targetPanel) targetPanel.classList.add("active");

      if (tab.dataset.tab === "remember") {
        renderRecentList();
      }
    });
  });

  // 3. Header Action Buttons
  btnOpenOptions?.addEventListener("click", () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL("options.html"));
    }
  });

  btnOpenSidepanel?.addEventListener("click", async () => {
    if (currentTab?.id && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ tabId: currentTab.id });
      window.close();
    }
  });

  // 4. Fetch Current Active Tab and Data
  try {
    const queryTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (queryTabs && queryTabs[0]) {
      currentTab = queryTabs[0];
      if (pageTitle) pageTitle.textContent = currentTab.title || "Untitled Tab";
      if (pageUrl) pageUrl.textContent = currentTab.url || "";
      if (currentTab.favIconUrl && pageFavicon) {
        pageFavicon.src = currentTab.favIconUrl;
      }

      // Query content script
      chrome.tabs.sendMessage(currentTab.id, { type: "GET_PAGE_DATA" }, (res) => {
        if (!chrome.runtime.lastError && res) {
          activePageData = res;
          if (res.title && pageTitle) pageTitle.textContent = res.title;
          if (res.url && pageUrl) pageUrl.textContent = res.url;
          if (res.favicon && pageFavicon) pageFavicon.src = res.favicon;
          if (res.selection) {
            if (captureText) {
              captureText.value = res.selection;
              updateSelectionCount();
            }
            if (rewriteInput) {
              rewriteInput.value = res.selection;
            }
          }
        }
      });
    }
  } catch (err) {
    console.error("Tab query error:", err);
  }

  // 5. Update Selection Count
  captureText?.addEventListener("input", updateSelectionCount);
  function updateSelectionCount() {
    if (!captureText || !selectionCount) return;
    const len = captureText.value.length;
    selectionCount.textContent = `${len} char${len === 1 ? "" : "s"}`;
  }

  // Helper: Resolve 2FA / Passphrase Auth Token
  async function resolveAuthToken() {
    if (currentSettings.passphrase) return currentSettings.passphrase;
    if (chrome.cookies) {
      try {
        const url = (currentSettings.brainUrl || "http://localhost:3000").replace(/\/$/, "");
        const cookie = (await chrome.cookies.get({ url, name: "brainhq_client_mfa" })) ||
                       (await chrome.cookies.get({ url, name: "tong_client_auth" }));
        if (cookie?.value) return cookie.value;
      } catch (err) {
        console.warn("Could not read 2FA session cookie:", err);
      }
    }
    return "";
  }

  // 6. Test Brain Connection
  checkConnection();
  async function checkConnection() {
    updateStatusIndicator("unavailable");

    const baseUrl = (currentSettings.brainUrl || "http://localhost:3000").replace(/\/$/, "");
    try {
      const token = await resolveAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        headers["x-brain-passphrase"] = token;
      }

      const res = await fetch(`${baseUrl}/api/client-auth`, { headers });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.authenticated) {
          updateStatusIndicator("connected");
          if (json.brainName && clientBrainName) {
            clientBrainName.textContent = json.brainName;
            chrome.storage.sync.set({ brainName: json.brainName });
          }
        } else {
          // Reachable but unauthorized/passphrase needed -> Unavailable (yellow)
          updateStatusIndicator("unavailable");
        }
      } else {
        // Server returned error (500, 502, etc.) -> Unavailable (yellow)
        updateStatusIndicator("unavailable");
      }
    } catch {
      // Server down / Network offline / Connection refused -> Not connected (red)
      updateStatusIndicator("not-connected");
    }
  }

  // 7. ASK CHAT LOGIC
  btnChatSend?.addEventListener("click", handleSendChat);
  chatInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleSendChat();
  });

  btnResetChat?.addEventListener("click", () => {
    chatMessages.innerHTML = "";
    chatStreamContainer.classList.add("hidden");
    askHero.classList.remove("hidden");
    askStarters.classList.remove("hidden");
  });

  btnPromptPage?.addEventListener("click", () => {
    const title = activePageData.title || currentTab?.title || "this page";
    chatInput.value = `Summarize what's important on "${title}" and how it relates to my Brain.`;
    handleSendChat();
  });

  btnPromptSummarize?.addEventListener("click", () => {
    const sel = captureText?.value.trim() || activePageData.selection;
    if (sel) {
      chatInput.value = `Explain and distill this excerpt: "${sel.slice(0, 160)}..."`;
    } else {
      chatInput.value = `Provide the top 3 key takeaways of this page.`;
    }
    handleSendChat();
  });

  btnPromptConnections?.addEventListener("click", () => {
    const title = activePageData.title || currentTab?.title || "this topic";
    chatInput.value = `What connections in my Second Brain exist regarding "${title}"?`;
    handleSendChat();
  });

  async function handleSendChat() {
    const question = chatInput.value.trim();
    if (!question) return;

    chatInput.value = "";
    
    // Switch from hero to chat stream
    askHero.classList.add("hidden");
    askStarters.classList.add("hidden");
    chatStreamContainer.classList.remove("hidden");

    appendChatMessage("user", question);
    const aiBubble = appendChatMessage("ai", "Synthesizing brain memories & page context...", true);

    const baseUrl = currentSettings.brainUrl.replace(/\/$/, "");
    try {
      const token = await resolveAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        headers["x-brain-passphrase"] = token;
      }
      if (currentSettings.apiKey) {
        headers["x-user-api-key"] = currentSettings.apiKey;
        headers["x-openai-key"] = currentSettings.apiKey;
      }

      const res = await fetch(`${baseUrl}/api/brain/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          question,
          model: currentSettings.defaultModel || "gpt-5.5",
          apiKey: currentSettings.apiKey || undefined,
          context: activePageData.selection ? `Current Page: ${activePageData.title}\nSelection: ${activePageData.selection}` : undefined
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        aiBubble.classList.remove("thinking");
        aiBubble.innerHTML = `<p style="color: var(--error);">Error: ${escapeHtml(err.error || "Query failed")}</p>`;
        return;
      }

      const data = await res.json();
      aiBubble.classList.remove("thinking");
      renderAiResponse(aiBubble, data);
    } catch (err) {
      aiBubble.classList.remove("thinking");
      aiBubble.innerHTML = `<p style="color: var(--error);">Could not connect to Brain: ${escapeHtml(err.message)}</p>`;
    }
  }

  function appendChatMessage(sender, text, isThinking = false) {
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${sender}${isThinking ? " thinking" : ""}`;
    if (sender === "user") {
      bubble.innerHTML = `<p>${escapeHtml(text)}</p>`;
    } else {
      bubble.innerHTML = `
        <div class="bubble-brand-header">
          <span>BrainHQ</span>
        </div>
        <p>${escapeHtml(text)}</p>
      `;
    }
    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return bubble;
  }

  function renderAiResponse(bubble, data) {
    let html = `
      <div class="bubble-brand-header">
        <span>BrainHQ</span>
      </div>
      <p>${escapeHtml(data.answer || "No response received.")}</p>
    `;
    if (data.citations && data.citations.length) {
      html += `<div class="citations-wrap"><strong>Sources:</strong> ${data.citations.map((c) => escapeHtml(c.title || c.source || "Memory")).join(", ")}</div>`;
    }
    bubble.innerHTML = html;
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  // 8. SUMMARIZE TAB LOGIC
  presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      presetChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      activeSummaryFormat = chip.dataset.format;
    });
  });

  btnSummarizePage?.addEventListener("click", () => {
    executeSummary("page");
  });

  btnSummarizeSelection?.addEventListener("click", () => {
    executeSummary("selection");
  });

  async function executeSummary(target) {
    summaryResultCard.classList.remove("hidden");
    summaryContent.textContent = "Analyzing content and generating summary...";

    const contentToSummarize = target === "selection" 
      ? (captureText?.value.trim() || activePageData.selection || "No text currently selected.")
      : `Page Title: ${activePageData.title || currentTab?.title}\nURL: ${activePageData.url || currentTab?.url}`;

    const prompt = `Summarize the following content in format "${activeSummaryFormat}":\n\n${contentToSummarize}`;

    const baseUrl = currentSettings.brainUrl.replace(/\/$/, "");
    try {
      const token = await resolveAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        headers["x-brain-passphrase"] = token;
      }
      if (currentSettings.apiKey) {
        headers["x-user-api-key"] = currentSettings.apiKey;
        headers["x-openai-key"] = currentSettings.apiKey;
      }

      const res = await fetch(`${baseUrl}/api/brain/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          question: prompt,
          model: currentSettings.defaultModel || "gpt-5.5",
          apiKey: currentSettings.apiKey || undefined
        })
      });

      if (res.ok) {
        const json = await res.json();
        summaryContent.textContent = json.answer || "Summary generated.";
      } else {
        summaryContent.textContent = "Failed to generate summary. Please check connection.";
      }
    } catch (err) {
      summaryContent.textContent = `Error: ${err.message}`;
    }
  }

  btnCopySummary?.addEventListener("click", () => {
    if (summaryContent.textContent) {
      navigator.clipboard.writeText(summaryContent.textContent);
      btnCopySummary.textContent = "Copied! ✓";
      setTimeout(() => { btnCopySummary.textContent = "Copy"; }, 1600);
    }
  });

  btnSaveSummaryBrain?.addEventListener("click", async () => {
    if (!summaryContent.textContent) return;
    const title = `Summary: ${activePageData.title || currentTab?.title || "Page Summary"}`;
    const formatted = `### ${title}\n- **Source**: ${activePageData.url || currentTab?.url || ""}\n\n${summaryContent.textContent}`;
    
    chrome.runtime.sendMessage({
      type: "SAVE_CAPTURE",
      content: formatted,
      saveType: "memory",
      title
    }, (res) => {
      if (res && res.success) {
        btnSaveSummaryBrain.textContent = "Saved! ✓";
        setTimeout(() => { btnSaveSummaryBrain.textContent = "Save"; }, 1800);
      }
    });
  });

  // 9. REWRITE TAB LOGIC
  toneChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      toneChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      activeRewriteTone = chip.dataset.tone;
    });
  });

  btnExecuteRewrite?.addEventListener("click", async () => {
    const text = rewriteInput.value.trim();
    if (!text) return;

    rewriteResultCard.classList.remove("hidden");
    rewriteContent.textContent = "Rewriting with Brain AI...";

    const prompt = `Rewrite the following text with tone "${activeRewriteTone}". Keep key details precise and elevate clarity:\n\n${text}`;

    const baseUrl = currentSettings.brainUrl.replace(/\/$/, "");
    try {
      const token = await resolveAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        headers["x-brain-passphrase"] = token;
      }
      if (currentSettings.apiKey) {
        headers["x-user-api-key"] = currentSettings.apiKey;
        headers["x-openai-key"] = currentSettings.apiKey;
      }

      const res = await fetch(`${baseUrl}/api/brain/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          question: prompt,
          model: currentSettings.defaultModel || "gpt-5.5",
          apiKey: currentSettings.apiKey || undefined
        })
      });

      if (res.ok) {
        const json = await res.json();
        rewriteContent.textContent = json.answer || "Rewritten text.";
      } else {
        rewriteContent.textContent = "Rewrite failed. Please check connection.";
      }
    } catch (err) {
      rewriteContent.textContent = `Error: ${err.message}`;
    }
  });

  btnCopyRewrite?.addEventListener("click", () => {
    if (rewriteContent.textContent) {
      navigator.clipboard.writeText(rewriteContent.textContent);
      btnCopyRewrite.textContent = "Copied! ✓";
      setTimeout(() => { btnCopyRewrite.textContent = "Copy"; }, 1600);
    }
  });

  // 10. REMEMBER / CAPTURE LOGIC
  btnSaveCapture?.addEventListener("click", async () => {
    const text = captureText.value.trim();
    const note = captureNote.value.trim();
    const tags = captureTags.value.split(",").map((t) => t.trim()).filter(Boolean);
    const saveType = captureType.value;

    if (!text && !note) {
      showAlert("Please include an excerpt or note.", "error");
      return;
    }

    setSaving(true);
    showAlert("", "");

    const formattedContent = formatCaptureMarkdown({
      title: activePageData.title || currentTab?.title || "Web Clip",
      url: activePageData.url || currentTab?.url || "",
      selection: text,
      notes: note,
      tags
    });

    chrome.runtime.sendMessage(
      {
        type: "SAVE_CAPTURE",
        content: formattedContent,
        saveType,
        title: activePageData.title || currentTab?.title || "Web Clip"
      },
      async (res) => {
        setSaving(false);
        if (res && res.success) {
          showAlert("Remembered to your Second Brain! ✓", "success");
          
          await saveRecentItem({
            title: activePageData.title || currentTab?.title || "Web Clip",
            url: activePageData.url || currentTab?.url || "",
            preview: text || note,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            type: saveType
          });

          if (currentTab?.id) {
            chrome.tabs.sendMessage(currentTab.id, {
              type: "TOAST",
              status: "success",
              message: "Saved to BrainHQ!"
            });
          }

          renderRecentList();
          setTimeout(() => {
            captureNote.value = "";
          }, 1500);
        } else {
          showAlert(res?.error || "Could not save to BrainHQ. Check connection.", "error");
        }
      }
    );
  });

  function setSaving(isSaving) {
    const spinner = btnSaveCapture.querySelector(".btn-spinner");
    const btnText = btnSaveCapture.querySelector(".btn-text");
    if (isSaving) {
      spinner?.classList.remove("hidden");
      if (btnText) btnText.textContent = "Remembering...";
      btnSaveCapture.disabled = true;
    } else {
      spinner?.classList.add("hidden");
      if (btnText) btnText.textContent = "Remember to Brain";
      btnSaveCapture.disabled = false;
    }
  }

  function showAlert(msg, type) {
    if (!msg) {
      captureAlert.className = "status-alert hidden";
      captureAlert.textContent = "";
      return;
    }
    captureAlert.className = `status-alert ${type}`;
    captureAlert.textContent = msg;
    captureAlert.classList.remove("hidden");
  }

  // 11. Recent Captures
  async function saveRecentItem(item) {
    const { recentCaptures = [] } = await chrome.storage.local.get("recentCaptures");
    recentCaptures.unshift(item);
    const capped = recentCaptures.slice(0, 15);
    await chrome.storage.local.set({ recentCaptures: capped });
  }

  async function renderRecentList() {
    if (!recentList) return;
    const { recentCaptures = [] } = await chrome.storage.local.get("recentCaptures");
    if (!recentCaptures.length) {
      recentList.innerHTML = `<div class="empty-state">No recent memories yet.</div>`;
      return;
    }

    recentList.innerHTML = recentCaptures
      .map(
        (item) => `
        <div class="recent-item" data-url="${escapeHtml(item.url)}">
          <div class="recent-item-title">${escapeHtml(item.title)}</div>
          <div class="recent-item-preview">${escapeHtml(item.preview || "")}</div>
          <div class="recent-item-meta">
            <span>${item.type === "document" ? "📑 Doc" : "🧠 Memory"}</span>
            <span>${escapeHtml(item.timestamp || "")}</span>
          </div>
        </div>
      `
      )
      .join("");

    recentList.querySelectorAll(".recent-item").forEach((el) => {
      el.addEventListener("click", () => {
        const url = el.dataset.url;
        if (url) window.open(url, "_blank");
      });
    });
  }

  btnClearRecent?.addEventListener("click", async () => {
    await chrome.storage.local.set({ recentCaptures: [] });
    renderRecentList();
  });

  // Formatting Helper
  function formatCaptureMarkdown({ title, url, selection, notes, tags }) {
    const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);
    let md = `### Web Capture: ${title}\n`;
    md += `- **URL**: ${url}\n`;
    md += `- **Captured**: ${timestamp}\n`;
    if (tags && tags.length) {
      md += `- **Tags**: ${tags.map((t) => (t.startsWith("#") ? t : `#${t}`)).join(" ")}\n`;
    }
    md += `\n`;

    if (selection && selection.trim()) {
      md += `> ${selection.trim().replace(/\n/g, "\n> ")}\n\n`;
    }

    if (notes && notes.trim()) {
      md += `**Notes**:\n${notes.trim()}\n`;
    }

    return md;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
});
