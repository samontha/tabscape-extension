// opens mindmap window and communicates with UI

chrome.action.onClicked.addListener(async () => {
  try {
    const url = chrome.runtime.getURL("mindmap.html");

    // Look for an existing TabScape popup first
    const allWindows = await chrome.windows.getAll({ populate: true });
    const existing = allWindows.find(w =>
      w.tabs?.some(t => t.url?.includes("mindmap.html"))
    );

    if (existing) {
      await chrome.windows.update(existing.id, { focused: true });
      return;
    }

    // Create a brand-new popup window for TabScape
    await chrome.windows.create({
      url,
      type: "popup",
      width: 1200,
      height: 800
    });
  } catch (err) {
    console.error("Error creating or focusing TabScape window:", err);
  }
});

// Respond to requests for tab data
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_TABS") {
    // Only return normal browsing tabs; never reference sender.tab.id
    chrome.tabs
      .query({ windowType: "normal" })
      .then(tabs => sendResponse({ tabs }))
      .catch(err => {
        console.error("Failed to query tabs:", err);
        sendResponse({ tabs: [] });
      });
    return true; // keep the channel open
  }
});
