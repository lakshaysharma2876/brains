/**
 * BrainHQ Chrome Extension - Side Panel Logic
 */

document.addEventListener("DOMContentLoaded", async () => {
  const clientBrainName = document.getElementById("sidepanel-client-brain-name");
  const sidepanelStatusDot = document.getElementById("sidepanel-status-dot");
  const sidepanelStatusTooltip = document.getElementById("sidepanel-status-tooltip");
  const modelSelector = document.getElementById("model-selector");
  const btnOpenSettings = document.getElementById("btn-open-settings");
  const btnThemeToggle = document.getElementById("btn-theme-toggle");
  const currentTabName = document.getElementById("current-tab-name");
  const btnClipPage = document.getElementById("btn-clip-page");
  const sidepanelMessages = document.getElementById("sidepanel-messages");
  const sidepanelInput = document.getElementById("sidepanel-input");
  const btnSidepanelSend = document.getElementById("btn-sidepanel-send");

  const chipAnalyzePage = document.getElementById("chip-analyze-page");
  const chipFindConnections = document.getElementById("chip-find-connections");
  const chipSaveInsights = document.getElementById("chip-save-insights");

  let currentTab = null;
  let activePageData = { title: "", url: "", selection: "", description: "" };
  let currentSettings = { brainUrl: "http://localhost:3000", brainName: "My Brain", theme: "light", passphrase: "", defaultModel: "gpt-5.5" };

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

  function updateStatusIndicator(status) {
    if (!sidepanelStatusDot || !sidepanelStatusTooltip) return;
    
    sidepanelStatusDot.classList.remove("dot-green", "dot-red", "dot-yellow");

    if (status === "connected") {
      sidepanelStatusDot.classList.add("dot-green");
      sidepanelStatusTooltip.textContent = "Connected";
      sidepanelStatusDot.title = "Connected";
    } else if (status === "not-connected") {
      sidepanelStatusDot.classList.add("dot-red");
      sidepanelStatusTooltip.textContent = "Not connected";
      sidepanelStatusDot.title = "Not connected";
    } else {
      sidepanelStatusDot.classList.add("dot-yellow");
      sidepanelStatusTooltip.textContent = "Unavailable";
      sidepanelStatusDot.title = "Unavailable";
    }
  }

  // 1. Load Settings
  currentSettings = await chrome.storage.sync.get({
    brainUrl: "http://localhost:3000",
    brainName: "My Brain",
    apiKey: "",
    theme: "light",
    passphrase: "",
    defaultModel: "gpt-5.5"
  });

  applyTheme(currentSettings.theme || "light");

  if (clientBrainName) {
    clientBrainName.textContent = currentSettings.brainName || "My Brain";
  }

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
          updateStatusIndicator("unavailable");
        }
      } else {
        updateStatusIndicator("unavailable");
      }
    } catch {
      updateStatusIndicator("not-connected");
    }
  }

  if (modelSelector) {
    modelSelector.value = currentSettings.defaultModel || "gpt-5.5";
    modelSelector.addEventListener("change", async () => {
      currentSettings.defaultModel = modelSelector.value;
      await chrome.storage.sync.set({ defaultModel: modelSelector.value });
    });
  }

  btnOpenSettings?.addEventListener("click", () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL("options.html"));
    }
  });

  // 2. Active Tab Tracking
  async function refreshActiveTab() {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs && tabs[0]) {
        currentTab = tabs[0];
        currentTabName.textContent = currentTab.title ? `Reading: ${currentTab.title}` : "Reading: Web Page";

        chrome.tabs.sendMessage(currentTab.id, { type: "GET_PAGE_DATA" }, (res) => {
          if (!chrome.runtime.lastError && res) {
            activePageData = res;
            if (res.title) currentTabName.textContent = `Reading: ${res.title}`;
          }
        });
      }
    } catch (err) {
      console.error("Tab fetch error:", err);
    }
  }

  await refreshActiveTab();

  chrome.tabs.onActivated.addListener(refreshActiveTab);
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === "complete" && tabId === currentTab?.id) {
      refreshActiveTab();
    }
  });

  // 3. Check for Pending Context Prompt (e.g. from right-click "Ask Brain")
  const { pendingPrompt } = await chrome.storage.local.get("pendingPrompt");
  if (pendingPrompt) {
    await chrome.storage.local.remove("pendingPrompt");
    sidepanelInput.value = `Explain and contextualize this selection: "${pendingPrompt}"`;
    handleSend();
  }

  // 4. Quick Clip Page Button
  btnClipPage?.addEventListener("click", async () => {
    btnClipPage.disabled = true;
    btnClipPage.textContent = "Remembering...";

    const content = `### Web Page Bookmark: ${activePageData.title || currentTab?.title || "Page"}\n` +
                    `- **URL**: ${activePageData.url || currentTab?.url || ""}\n` +
                    `- **Description**: ${activePageData.description || "N/A"}\n` +
                    `- **Date**: ${new Date().toISOString()}\n`;

    chrome.runtime.sendMessage(
      {
        type: "SAVE_CAPTURE",
        content,
        saveType: "memory",
        title: activePageData.title || currentTab?.title || "Web Page"
      },
      (res) => {
        btnClipPage.disabled = false;
        if (res && res.success) {
          btnClipPage.textContent = "✓ Remembered";
          setTimeout(() => {
            btnClipPage.textContent = "Remember";
          }, 2000);

          if (currentTab?.id) {
            chrome.tabs.sendMessage(currentTab.id, {
              type: "TOAST",
              status: "success",
              message: "Page remembered to BrainHQ! 🧠"
            });
          }
        } else {
          btnClipPage.textContent = "Error";
          setTimeout(() => {
            btnClipPage.textContent = "Remember";
          }, 2000);
        }
      }
    );
  });

  // 5. Quick Chips
  chipAnalyzePage?.addEventListener("click", () => {
    const title = activePageData.title || currentTab?.title || "this webpage";
    sidepanelInput.value = `Analyze "${title}" (${activePageData.url || currentTab?.url}) and summarize key concepts relevant to my second brain.`;
    handleSend();
  });

  chipFindConnections?.addEventListener("click", () => {
    const title = activePageData.title || currentTab?.title || "this topic";
    sidepanelInput.value = `What connections, nodes, or existing notes in my Brain relate to "${title}"?`;
    handleSend();
  });

  chipSaveInsights?.addEventListener("click", () => {
    sidepanelInput.value = `Extract 3 core takeaways and actionable insights from this page so I can save them to my memory.`;
    handleSend();
  });

  // 6. Chat Send
  btnSidepanelSend?.addEventListener("click", handleSend);
  sidepanelInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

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

  // 7. Submit Query to Brain
  async function handleSend() {
    const question = sidepanelInput.value.trim();
    if (!question) return;

    sidepanelInput.value = "";
    appendMessage("user", question);

    const aiBubble = appendMessage("ai", "Synthesizing answer from your Second Brain...", true);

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
          model: modelSelector?.value || currentSettings.defaultModel || "gpt-5.5",
          apiKey: currentSettings.apiKey || undefined,
          context: activePageData.selection ? `Current Page: ${activePageData.title}\nSelection: ${activePageData.selection}` : undefined
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        aiBubble.innerHTML = `
          <div class="bubble-header"><span class="sender-name">Error</span></div>
          <p style="color: var(--error);">${escapeHtml(err.error || "Query failed")}</p>
        `;
        return;
      }

      const data = await res.json();
      renderAiResponse(aiBubble, data);
    } catch (err) {
      aiBubble.innerHTML = `
        <div class="bubble-header"><span class="sender-name">Connection Error</span></div>
        <p style="color: var(--error);">Could not reach BrainHQ: ${escapeHtml(err.message)}</p>
      `;
    }
  }

  function appendMessage(sender, text, isThinking = false) {
    const bubble = document.createElement("div");
    bubble.className = `message-bubble ${sender}`;

    if (sender === "user") {
      bubble.innerHTML = `<p>${escapeHtml(text)}</p>`;
    } else {
      bubble.innerHTML = `
        <div class="bubble-header">
          <span class="sender-name">BrainHQ</span>
        </div>
        <p>${escapeHtml(text)}</p>
      `;
    }

    sidepanelMessages.appendChild(bubble);
    sidepanelMessages.scrollTop = sidepanelMessages.scrollHeight;
    return bubble;
  }

  function renderAiResponse(bubble, data) {
    let citationsHtml = "";
    if (data.citations && data.citations.length) {
      citationsHtml = `
        <div class="citations-panel">
          <div class="citations-title">Sources & Citations</div>
          <div>${data.citations.map((c) => `<span class="citation-tag">${escapeHtml(c.title || c.source || "Memory")}</span>`).join("")}</div>
        </div>
      `;
    }

    bubble.innerHTML = `
      <div class="bubble-header">
        <span class="sender-name">BrainHQ</span>
      </div>
      <p>${escapeHtml(data.answer || "No answer generated.")}</p>
      ${citationsHtml}
    `;
    sidepanelMessages.scrollTop = sidepanelMessages.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
});
