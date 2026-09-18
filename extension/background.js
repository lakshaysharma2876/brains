/**
 * Second Brain Chrome Extension - Background Service Worker
 */

const DEFAULT_SETTINGS = {
  brainUrl: "http://localhost:3000",
  passphrase: "",
  defaultModel: "gpt-5.5",
  defaultSaveType: "memory", // 'memory' | 'document'
  autoTags: true
};

// Initialize settings and context menus on install
chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await chrome.storage.sync.set({ ...DEFAULT_SETTINGS, ...stored });

  setupContextMenus();
});

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "brain-save-selection",
      title: "🧠 Save selection to Brain",
      contexts: ["selection"]
    });

    chrome.contextMenus.create({
      id: "brain-ask-selection",
      title: "💬 Ask Brain about selection",
      contexts: ["selection"]
    });

    chrome.contextMenus.create({
      id: "brain-save-page",
      title: "📑 Save page bookmark to Brain",
      contexts: ["page"]
    });

    chrome.contextMenus.create({
      id: "brain-open-sidepanel",
      title: "🌌 Open Brain Side Panel",
      contexts: ["all"]
    });
  });
}

// Handle Context Menu Actions
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;

  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);

  if (info.menuItemId === "brain-save-selection") {
    const selectedText = info.selectionText || "";
    if (!selectedText.trim()) return;

    try {
      const memoryContent = formatMemory({
        title: tab.title || "Web Clip",
        url: tab.url || "",
        selection: selectedText,
        source: "selection"
      });

      const res = await saveToBrain(settings, memoryContent);
      notifyTab(tab.id, {
        type: "TOAST",
        status: res.success ? "success" : "error",
        message: res.success ? "Selection saved to Brain! 🧠" : `Failed: ${res.error}`
      });
    } catch (err) {
      notifyTab(tab.id, {
        type: "TOAST",
        status: "error",
        message: `Error: ${err.message}`
      });
    }
  } else if (info.menuItemId === "brain-ask-selection") {
    const selectedText = info.selectionText || "";
    await chrome.storage.local.set({ pendingPrompt: selectedText });
    if (chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
  } else if (info.menuItemId === "brain-save-page") {
    try {
      const memoryContent = formatMemory({
        title: tab.title || "Web Page",
        url: tab.url || "",
        selection: "",
        source: "page"
      });

      const res = await saveToBrain(settings, memoryContent);
      notifyTab(tab.id, {
        type: "TOAST",
        status: res.success ? "success" : "error",
        message: res.success ? "Page saved to Brain! 📑" : `Failed: ${res.error}`
      });
    } catch (err) {
      notifyTab(tab.id, {
        type: "TOAST",
        status: "error",
        message: `Error: ${err.message}`
      });
    }
  } else if (info.menuItemId === "brain-open-sidepanel") {
    if (chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
  }
});

// Handle Keyboard Shortcuts
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "open_brain_sidepanel") {
    if (chrome.sidePanel?.open && tab?.id) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
  } else if (command === "quick_save_selection" && tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_DATA" }, async (data) => {
      if (chrome.runtime.lastError || !data) return;
      const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      const content = formatMemory({
        title: data.title || tab.title,
        url: data.url || tab.url,
        selection: data.selection || "",
        source: data.selection ? "selection" : "page"
      });
      const res = await saveToBrain(settings, content);
      notifyTab(tab.id, {
        type: "TOAST",
        status: res.success ? "success" : "error",
        message: res.success ? "Quick captured to Brain! 🧠" : `Failed: ${res.error}`
      });
    });
  }
});

// Handle incoming messages from popup, options, or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "API_REQUEST") {
    handleApiRequest(request)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }));
    return true; // Keep channel open for async response
  }

  if (request.type === "SAVE_CAPTURE") {
    chrome.storage.sync.get(DEFAULT_SETTINGS).then(async (settings) => {
      try {
        const res = await saveToBrain(settings, request.content, request.saveType, request.title);
        sendResponse(res);
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    });
    return true;
  }

  if (request.type === "OPEN_SIDEPANEL") {
    const tabId = sender.tab?.id || request.tabId;
    if (tabId && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId }).then(() => sendResponse({ success: true }));
      return true;
    }
  }
});

// Helper: Format memory into clean structured markdown
function formatMemory({ title, url, selection, source, notes, tags }) {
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

// Helper: Resolve authentication token from settings or active 2FA cookie
async function resolveAuthToken(settings, baseUrl) {
  if (settings?.passphrase) return settings.passphrase;
  if (chrome.cookies) {
    try {
      const url = (baseUrl || settings?.brainUrl || "http://localhost:3000").replace(/\/$/, "");
      const cookie = (await chrome.cookies.get({ url, name: "brainhq_client_mfa" })) ||
                     (await chrome.cookies.get({ url, name: "tong_client_auth" }));
      if (cookie?.value) return cookie.value;
    } catch (e) {
      console.warn("Could not read 2FA session cookie in background worker:", e);
    }
  }
  return "";
}

// Helper: Save payload to Second Brain API
async function saveToBrain(settings, content, saveType = "memory", title = "Web Capture") {
  const baseUrl = (settings.brainUrl || "http://localhost:3000").replace(/\/$/, "");
  const token = await resolveAuthToken(settings, baseUrl);
  const headers = {
    "Content-Type": "application/json"
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
    headers["x-brain-passphrase"] = token;
  }

  if (saveType === "document") {
    const res = await fetch(`${baseUrl}/api/brain/import`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: `${title.replace(/[^a-zA-Z0-9_-]/g, "_") || "clip"}.md`,
        content: content,
        sourceType: "doc"
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return { success: false, error: err.error || "Failed to import document" };
    }
    const data = await res.json();
    return { success: true, data };
  } else {
    // Default: Save as quick durable memory
    const res = await fetch(`${baseUrl}/api/client/memories`, {
      method: "POST",
      headers,
      body: JSON.stringify({ content })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return { success: false, error: err.error || "Failed to save memory" };
    }
    const data = await res.json();
    return { success: true, data };
  }
}

// Helper: Generic API dispatcher
async function handleApiRequest({ url, method = "GET", body, passphrase }) {
  const headers = { "Content-Type": "application/json" };
  const token = passphrase || (await resolveAuthToken(null, url));
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
    headers["x-brain-passphrase"] = token;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return { error: data?.error || res.statusText, status: res.status, data };
  }
  return { ok: true, status: res.status, data };
}

function notifyTab(tabId, message) {
  chrome.tabs.sendMessage(tabId, message).catch(() => {});
}
