/* ============================================================
   TabScape Background Script (Clean Version)
   Handles: opening popup window, tab queries, and session storage
============================================================ */

/* ------------------------------------------------------------
   OPEN / FOCUS THE MINDMAP POPUP
------------------------------------------------------------- */
chrome.action.onClicked.addListener(async () => {
  try {
    const url = chrome.runtime.getURL("mindmap.html");

    // Find any existing TabScape popup
    const windows = await chrome.windows.getAll({ populate: true });
    const existing = windows.find(w =>
      w.tabs?.some(t => t.url?.includes("mindmap.html"))
    );

    if (existing) {
      await chrome.windows.update(existing.id, { focused: true });
      return;
    }

    // Create a new popup window
    await chrome.windows.create({
      url,
      type: "popup",
      width: 1200,
      height: 800
    });

  } catch (err) {
    console.error("Error opening TabScape popup:", err);
  }
});


/* ============================================================
   MESSAGE HANDLER
============================================================ */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  /* ------------------------------------------------------------
     GET TABS
  ------------------------------------------------------------- */
  if (msg.type === "GET_TABS") {
    chrome.tabs
      .query({ windowType: "normal" })
      .then((tabs) => sendResponse({ tabs }))
      .catch((err) => {
        console.error("Failed to get tabs:", err);
        sendResponse({ tabs: [] });
      });
    return true; // async response
  }


  /* ------------------------------------------------------------
     SAVE SESSION
  ------------------------------------------------------------- */
  if (msg.type === "SAVE_SESSION") {
    chrome.storage.local.get(["sessions"], (res) => {
      const sessions = res.sessions || [];

      sessions.push({
        id: msg.id,
        name: msg.name,
        tabs: msg.tabs,
        tasks: msg.tasks || [],
        tabPositions: msg.tabPositions || {},
        tabTaskMap: msg.tabTaskMap || {}
      });

      chrome.storage.local.set({ sessions }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }


  /* ------------------------------------------------------------
     RENAME SESSION
  ------------------------------------------------------------- */
  if (msg.type === "RENAME_SESSION") {
    chrome.storage.local.get(["sessions"], (res) => {
      const updated = (res.sessions || []).map((s) =>
        s.id === msg.id ? { ...s, name: msg.newName } : s
      );

      chrome.storage.local.set({ sessions: updated }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }


  /* ------------------------------------------------------------
     DELETE SESSION
  ------------------------------------------------------------- */
  if (msg.type === "DELETE_SESSION") {
    chrome.storage.local.get(["sessions"], (res) => {
      const filtered = (res.sessions || []).filter((s) => s.id !== msg.id);

      chrome.storage.local.set({ sessions: filtered }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }


  /* ------------------------------------------------------------
     GET ALL SESSIONS
  ------------------------------------------------------------- */
  if (msg.type === "GET_SESSIONS") {
    chrome.storage.local.get(["sessions"], (res) => {
      sendResponse({ sessions: res.sessions || [] });
    });
    return true;
  }

});
