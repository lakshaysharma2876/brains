# Second Brain Chrome Extension 🧠

A companion Google Chrome Extension (Manifest V3) for the **Second Brain Platform**, enabling seamless web clipping, highlight capture, and continuous AI research directly from any browser tab or side panel.

---

## Features

- ⚡ **1-Click Web Clipper & Excerpt Saver**: Capture article highlights, source URLs, page titles, tags, and personal reflections directly into your Second Brain memory or knowledge base.
- 💬 **Ask Brain AI**: Instant conversational queries against your private vector database and semantic graph right inside your browser.
- 🌌 **Side Panel Companion (Chrome 114+)**: Keep your Second Brain open in Chrome's native side panel while reading articles, documentation, or PDF papers.
- 🖱️ **Right-Click Context Menus**:
  - `Save selection to Brain`: Instantly saves selected text.
  - `Ask Brain about selection`: Automatically opens the AI chat with the highlighted snippet.
  - `Save page bookmark to Brain`: Captures the whole tab.
- ⌨️ **Keyboard Shortcuts**:
  - `Alt + Shift + B`: Open Quick Clipper Popup
  - `Alt + Shift + S`: Open Side Panel Companion
  - `Alt + Shift + C`: Quick Save Highlight
- 🎨 **Sleek Obsidian UI**: Matches the dark 3D design of the Second Brain platform with cyan/indigo glowing accents and responsive micro-animations.

---

## Installation & Setup

### 1. Load in Chrome (Developer Mode)

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `extension` directory inside this repository (`d:/brains/extension`).
5. The **Second Brain** extension icon will now appear in your browser toolbar!

### 2. Configure Your Brain Instance

1. Right-click the Second Brain extension icon and select **Options** (or click the ⚙️ gear icon in the popup).
2. Set your **Brain Instance URL**:
   - Local development: `http://localhost:3000`
   - Production / Vercel: `https://your-second-brain-domain.vercel.app`
3. If your Brain deployment is protected with a passphrase or token, enter it in the **Client Passphrase / Auth Secret** field.
4. Click **⚡ Test Connection** to verify connectivity, then click **Save Settings**.

---

## Architecture & Permissions

- **Manifest V3**: Compliant with latest Chrome extension specifications.
- **Permissions**:
  - `storage`: Preserves user settings, preferences, and recent capture history.
  - `activeTab` & `scripting`: Gathers page metadata and highlighted text when requested.
  - `contextMenus`: Adds right-click options for rapid clipping.
  - `sidePanel`: Integrates with Chrome's Side Panel API for full-height companion mode.
- **Host Permissions**: Enables communication with local dev servers (`http://localhost:*/*`) and hosted instances (`https://*/*`).
