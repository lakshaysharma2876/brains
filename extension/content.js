/**
 * Second Brain Chrome Extension - Content Script
 */

// Listen for messages from background or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "GET_PAGE_DATA") {
    const selectedText = window.getSelection() ? window.getSelection().toString().trim() : "";
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") ||
                     document.querySelector('meta[property="og:description"]')?.getAttribute("content") || "";
    
    sendResponse({
      title: document.title || "Untitled Page",
      url: window.location.href,
      selection: selectedText,
      description: metaDesc,
      favicon: getFaviconUrl()
    });
    return true;
  }

  if (request.type === "GET_CLEAN_TEXT") {
    sendResponse({
      title: document.title,
      url: window.location.href,
      content: extractMainContent()
    });
    return true;
  }

  if (request.type === "TOAST") {
    showToast(request.message, request.status || "success");
    sendResponse({ received: true });
    return true;
  }
});

function getFaviconUrl() {
  const link = document.querySelector('link[rel="icon"]') || 
               document.querySelector('link[rel="shortcut icon"]') ||
               document.querySelector('link[rel="apple-touch-icon"]');
  return link ? link.href : `${window.location.origin}/favicon.ico`;
}

function extractMainContent() {
  const article = document.querySelector("article") || 
                  document.querySelector("main") || 
                  document.querySelector("#content") ||
                  document.querySelector(".content") ||
                  document.body;

  if (!article) return "";
  
  // Clone to avoid mutating the real DOM
  const clone = article.cloneNode(true);
  
  // Remove non-content elements
  const elementsToRemove = clone.querySelectorAll("script, style, nav, footer, iframe, noscript, .ads, .sidebar, .menu");
  elementsToRemove.forEach(el => el.remove());

  return clone.innerText.trim().slice(0, 20000); // safety cap
}

function showToast(message, status = "success") {
  const existing = document.getElementById("second-brain-toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "second-brain-toast";
  toast.className = `second-brain-toast second-brain-toast-${status}`;

  const dots = document.createElement("div");
  dots.style.display = "flex";
  dots.style.gap = "3px";
  dots.style.marginRight = "2px";
  dots.innerHTML = `
    <span style="width: 6px; height: 6px; border-radius: 50%; background: #7C5CFC; display: inline-block;"></span>
    <span style="width: 6px; height: 6px; border-radius: 50%; background: #D2E823; display: inline-block;"></span>
    <span style="width: 6px; height: 6px; border-radius: 50%; background: #FF725E; display: inline-block;"></span>
  `;

  const text = document.createElement("span");
  text.className = "second-brain-toast-text";
  text.textContent = message;

  toast.appendChild(dots);
  toast.appendChild(text);
  document.body.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add("second-brain-toast-visible");
  });

  setTimeout(() => {
    toast.classList.remove("second-brain-toast-visible");
    setTimeout(() => toast.remove(), 350);
  }, 3200);
}
