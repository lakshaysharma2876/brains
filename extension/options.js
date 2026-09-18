/**
 * Second Brain Chrome Extension - Options Page Logic
 */

document.addEventListener("DOMContentLoaded", async () => {
  const brainUrlInput = document.getElementById("brain-url");
  const brainNameInput = document.getElementById("brain-name");
  const passphraseInput = document.getElementById("passphrase");
  const apiKeyInput = document.getElementById("api-key");
  const btnToggleKey = document.getElementById("btn-toggle-key");
  const btnSyncKey = document.getElementById("btn-sync-key");
  const apiKeyStatus = document.getElementById("api-key-status");
  const defaultModelSelect = document.getElementById("default-model");
  const defaultSaveTypeSelect = document.getElementById("default-save-type");
  const btnTestConnection = document.getElementById("btn-test-connection");
  const testResult = document.getElementById("test-result");
  const btnSaveSettings = document.getElementById("btn-save-settings");
  const saveStatus = document.getElementById("save-status");
  const btnThemeToggle = document.getElementById("btn-theme-toggle");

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
  });

  // Load existing settings
  const settings = await chrome.storage.sync.get({
    brainUrl: "http://localhost:3000",
    brainName: "My Brain",
    apiKey: "",
    theme: "light",
    passphrase: "",
    defaultModel: "gpt-5.5",
    defaultSaveType: "memory"
  });

  applyTheme(settings.theme || "light");

  brainUrlInput.value = settings.brainUrl;
  if (brainNameInput) brainNameInput.value = settings.brainName || "My Brain";
  if (apiKeyInput) apiKeyInput.value = settings.apiKey || "";
  passphraseInput.value = settings.passphrase;
  defaultModelSelect.value = settings.defaultModel;
  defaultSaveTypeSelect.value = settings.defaultSaveType;

  // Toggle API Key Visibility
  btnToggleKey?.addEventListener("click", () => {
    if (apiKeyInput.type === "password") {
      apiKeyInput.type = "text";
      btnToggleKey.textContent = "🙈 Hide";
    } else {
      apiKeyInput.type = "password";
      btnToggleKey.textContent = "👁️ Show";
    }
  });

  const btnDetectToken = document.getElementById("btn-detect-token");

  // Helper to read 2FA session cookie from active browser session
  async function detectSessionCookie(url) {
    if (!chrome.cookies) return null;
    try {
      const formattedUrl = url.replace(/\/$/, "");
      const cookie = (await chrome.cookies.get({ url: formattedUrl, name: "brainhq_client_mfa" })) ||
                     (await chrome.cookies.get({ url: formattedUrl, name: "tong_client_auth" }));
      return cookie?.value || null;
    } catch (err) {
      console.warn("Could not read session cookies:", err);
      return null;
    }
  }

  // Auto-detect 2FA token
  btnDetectToken?.addEventListener("click", async () => {
    const url = brainUrlInput.value.trim().replace(/\/$/, "");
    if (!url) {
      showTestResult("Please enter your Brain Instance URL first.", "error");
      return;
    }
    const token = await detectSessionCookie(url);
    if (token) {
      passphraseInput.value = token;
      showTestResult("✓ 2FA session token detected from browser!", "success");
    } else {
      showTestResult("No 2FA session cookie found. Make sure you unlocked your Brain at " + url + " in this browser.", "error");
    }
  });

  // Test Connection
  btnTestConnection?.addEventListener("click", async () => {
    const url = brainUrlInput.value.trim().replace(/\/$/, "");
    let pass = passphraseInput.value.trim();

    if (!url) {
      showTestResult("Please enter a valid URL.", "error");
      return;
    }

    // If no pass entered, attempt auto-detect from active 2FA cookie
    if (!pass) {
      const detected = await detectSessionCookie(url);
      if (detected) {
        pass = detected;
        passphraseInput.value = detected;
      }
    }

    showTestResult("Testing connection...", "checking");

    const startTime = Date.now();
    try {
      const headers = { "Content-Type": "application/json" };
      if (pass) {
        headers["Authorization"] = `Bearer ${pass}`;
        headers["x-brain-passphrase"] = pass;
      }

      const res = await fetch(`${url}/api/client-auth`, { headers });
      const latency = Date.now() - startTime;

      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.authenticated) {
          showTestResult(`✓ Connected & Authenticated (${latency}ms)`, "success");
          if (json.brainName && brainNameInput && (!brainNameInput.value || brainNameInput.value === "My Brain" || brainNameInput.value === "Second Brain")) {
            brainNameInput.value = json.brainName;
          }
        } else {
          showTestResult(`✓ Reachable (${latency}ms) - Auth required`, "error");
        }
      } else {
        showTestResult(`Server responded with error ${res.status}`, "error");
      }
    } catch (err) {
      showTestResult(`Connection failed: ${err.message}`, "error");
    }
  });

  function showTestResult(msg, type) {
    testResult.className = `test-result-badge ${type}`;
    testResult.textContent = msg;
    testResult.classList.remove("hidden");
  }

  // Validate and Sync API Key
  btnSyncKey?.addEventListener("click", async () => {
    const key = apiKeyInput.value.trim();
    const url = brainUrlInput.value.trim().replace(/\/$/, "");
    let pass = passphraseInput.value.trim();

    if (!key) {
      showApiKeyStatus("Please enter an API key first.", "error");
      return;
    }

    if (!key.startsWith("sk-") && key.length < 15) {
      showApiKeyStatus("Note: API key usually starts with 'sk-'.", "error");
    }

    // Auto-detect cookie if pass missing
    if (!pass && url) {
      const detected = await detectSessionCookie(url);
      if (detected) {
        pass = detected;
        passphraseInput.value = detected;
      }
    }

    showApiKeyStatus("Validating & syncing key...", "checking");

    // Save locally first
    await chrome.storage.sync.set({ apiKey: key });

    // Sync to Brain instance if reachable
    if (url) {
      try {
        const headers = { "Content-Type": "application/json" };
        if (pass) {
          headers["Authorization"] = `Bearer ${pass}`;
          headers["x-brain-passphrase"] = pass;
        }

        const res = await fetch(`${url}/api/client/settings/api-key`, {
          method: "POST",
          headers,
          body: JSON.stringify({ apiKey: key })
        });

        if (res.ok) {
          showApiKeyStatus("✓ API Key Validated & Synced to BrainHQ!", "success");
        } else {
          const err = await res.json().catch(() => ({}));
          showApiKeyStatus(`Saved locally. Brain sync: ${err.error || res.statusText}`, "error");
        }
      } catch (err) {
        showApiKeyStatus("Saved locally in extension (Brain offline).", "success");
      }
    } else {
      showApiKeyStatus("✓ API Key saved locally in extension!", "success");
    }
  });

  function showApiKeyStatus(msg, type) {
    if (!apiKeyStatus) return;
    apiKeyStatus.className = `test-result-badge ${type}`;
    apiKeyStatus.textContent = msg;
    apiKeyStatus.classList.remove("hidden");
  }

  // Save Settings
  btnSaveSettings?.addEventListener("click", async () => {
    const key = apiKeyInput?.value.trim() || "";
    const updated = {
      brainUrl: brainUrlInput.value.trim() || "http://localhost:3000",
      brainName: brainNameInput?.value.trim() || "My Brain",
      apiKey: key,
      passphrase: passphraseInput.value.trim(),
      defaultModel: defaultModelSelect.value,
      defaultSaveType: defaultSaveTypeSelect.value
    };

    await chrome.storage.sync.set(updated);

    // If key provided, also attempt background sync to Brain
    if (key && updated.brainUrl) {
      try {
        const pass = updated.passphrase || (await detectSessionCookie(updated.brainUrl)) || "";
        const headers = { "Content-Type": "application/json" };
        if (pass) {
          headers["Authorization"] = `Bearer ${pass}`;
          headers["x-brain-passphrase"] = pass;
        }
        await fetch(`${updated.brainUrl.replace(/\/$/, "")}/api/client/settings/api-key`, {
          method: "POST",
          headers,
          body: JSON.stringify({ apiKey: key })
        }).catch(() => undefined);
      } catch {}
    }

    saveStatus.textContent = "Settings & API key saved successfully! ✓";
    setTimeout(() => {
      saveStatus.textContent = "";
    }, 2800);
  });
});
