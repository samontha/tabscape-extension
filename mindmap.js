/* ============================================================
   FRONTEND UI – Mindmap Window
   Fully using BACKGROUND SESSION SYSTEM
   ============================================================ */

let tabs = [];
let tasks = [];
let activeTaskId = null;

let tabPositions = {};   // { tabId: {x,y} }
let tabTaskMap = {};     // { tabId: taskId }

let sessions = [];       // [{ id, name, tabs, tasks, tabPositions, tabTaskMap }]
let selectedSessionId = null;

const canvas = document.getElementById("canvas");
const taskList = document.getElementById("task-list");
const addTaskBtn = document.getElementById("add-task-btn");
const taskInput = document.getElementById("task-input");

const newSessionBtn = document.getElementById("new-session-btn");
const saveSessionBtn = document.getElementById("save-session-btn");
const sessionInput = document.getElementById("session-input");
const sessionList = document.getElementById("session-list");

const globalRenameBtn = document.getElementById("global-rename-session-btn");
const globalDeleteBtn = document.getElementById("global-delete-session-btn");

/* ------------------------------------------------------------
   INIT
------------------------------------------------------------- */
init();

async function init() {
  await loadSessionsFromBackground();
  await loadTabsFromBackground();
  layoutTabs();
  render();
}

/* ------------------------------------------------------------
   LOAD TABS (from background.js GET_TABS)
------------------------------------------------------------- */
function loadTabsFromBackground() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_TABS" }, (res) => {
      tabs = res.tabs || [];

      tabs.forEach((t) => {
        if (!tabPositions[t.id]) {
          tabPositions[t.id] = { x: 500, y: 500 };
        }
        if (tabTaskMap[t.id] === undefined) {
          tabTaskMap[t.id] = null;
        }
      });

      resolve();
    });
  });
}

/* ------------------------------------------------------------
   CIRCULAR LAYOUT (for tabs missing positions)
------------------------------------------------------------- */
function layoutTabs() {
  const cx = 800, cy = 600, radius = 300;

  tabs.forEach((tab, i) => {
    if (!tabPositions[tab.id]) {
      const angle = (2 * Math.PI * i) / tabs.length;
      tabPositions[tab.id] = {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle)
      };
    }
  });
}

/* ------------------------------------------------------------
   RENDER EVERYTHING
------------------------------------------------------------- */
function render() {
  renderTasks();
  renderTabs();
  renderSessionListUI();
}

/* ------------------------------------------------------------
   TASK UI
------------------------------------------------------------- */
function renderTasks() {
  taskList.innerHTML = "";
  tasks.forEach((task) => {
    const count = tabs.filter(t => tabTaskMap[t.id] === task.id).length;

    const div = document.createElement("div");
    div.textContent = count > 0 ? `${task.name} (${count})` : task.name;
    div.className = "task-pill" + (task.id === activeTaskId ? " active" : "");

    div.addEventListener("click", () => {
      // toggle filter
      activeTaskId = task.id === activeTaskId ? null : task.id;
      render();
    });

    taskList.appendChild(div);
  });
}

/* ADD A TASK (per-session) */
addTaskBtn.addEventListener("click", () => {
  const name = taskInput.value.trim();
  if (!name) return;

  tasks.push({ id: "task-" + Date.now(), name });
  taskInput.value = "";
  render();
});

/* ------------------------------------------------------------
   TAB NODES RENDER
------------------------------------------------------------- */
function renderTabs() {
  canvas.innerHTML = "";

  tabs.forEach((tab) => {
    // FILTER: Only show tabs assigned to the active task if a task is selected
    if (activeTaskId && tabTaskMap[tab.id] !== activeTaskId) {
      return;
    }

    if (!tabPositions[tab.id]) {
      tabPositions[tab.id] = { x: 600, y: 500 };
    }
    if (tabTaskMap[tab.id] === undefined) {
      tabTaskMap[tab.id] = null;
    }

    const pos = tabPositions[tab.id];

    const node = document.createElement("div");
    node.className = "tab-node";
    node.style.left = pos.x + "px";
    node.style.top = pos.y + "px";

    node.innerHTML = `
      <div class="title">${tab.title}</div>
      <div class="url">${tab.url}</div>
      <div class="actions">
        <button class="assign">Assign</button>
        <button class="go">Go</button>
      </div>
    `;

    // Assign to current active task
    node.querySelector(".assign").addEventListener("click", () => {
      if (!activeTaskId) return;
      tabTaskMap[tab.id] = activeTaskId;
      render();
    });

    // Go to tab
    node.querySelector(".go").addEventListener("click", () => {
      chrome.tabs.update(tab.id, { active: true });
    });

    makeDraggable(node, tab.id);
    canvas.appendChild(node);
  });
}

/* ------------------------------------------------------------
   DRAGGING SUPPORT
------------------------------------------------------------- */
function makeDraggable(el, id) {
  let dragging = false, startX, startY, origX, origY;

  el.addEventListener("mousedown", (e) => {
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origX = tabPositions[id].x;
    origY = tabPositions[id].y;

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });

  function onMove(e) {
    if (!dragging) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    tabPositions[id].x = origX + dx;
    tabPositions[id].y = origY + dy;

    el.style.left = tabPositions[id].x + "px";
    el.style.top = tabPositions[id].y + "px";
  }

  function onUp() {
    dragging = false;
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
  }
}

/* ============================================================
   SESSION SYSTEM — USING BACKGROUND SERVICE WORKER
============================================================ */

/* Load all sessions from background */
function loadSessionsFromBackground() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_SESSIONS" }, (res) => {
      sessions = res.sessions || [];
      if (selectedSessionId && !sessions.some(s => s.id === selectedSessionId)) {
        selectedSessionId = null;
      }
      resolve();
    });
  });
}

/* Save the current session (always as new) */
saveSessionBtn.addEventListener("click", () => {
  const name =
    sessionInput.value.trim() ||
    "Session " + new Date().toLocaleString();
  saveCurrentSession(name);
});

function saveCurrentSession(name) {
  const sessionId = crypto.randomUUID();

  const sessionTabs = tabs.map((t) => ({
    id: t.id,
    url: t.url,
    x: tabPositions[t.id].x,
    y: tabPositions[t.id].y,
    task: tabTaskMap[t.id]
  }));

  chrome.runtime.sendMessage(
    {
      type: "SAVE_SESSION",
      id: sessionId,
      name,
      tabs: sessionTabs,
      tasks,
      tabPositions,
      tabTaskMap
    },
    async (res) => {
      if (res && res.success) {
        await loadSessionsFromBackground();
        selectedSessionId = sessionId;
        render();
        alert("Session saved!");
      }
    }
  );
}

/* ------------------------------------------------------------
   Render session list
------------------------------------------------------------- */
function renderSessionListUI() {
  sessionList.innerHTML = "";

  sessions.forEach((s) => {
    const row = document.createElement("div");
    row.className = "session-row" + (s.id === selectedSessionId ? " selected" : "");

    row.innerHTML = `
      <button class="session-name-btn">${s.name}</button>
    `;

    row.addEventListener("click", () => {
      selectedSessionId = s.id;
      loadSessionFromStorage(s.id);
    });

    sessionList.appendChild(row);
  });
}

/* ------------------------------------------------------------
   Load a saved session into the mindmap
------------------------------------------------------------- */
function loadSessionFromStorage(sessionId) {
  chrome.storage.local.get(["sessions"], async (res) => {
    const all = res.sessions || [];
    const found = all.find((s) => s.id === sessionId);
    if (!found) return;

    // Restore tasks
    tasks = found.tasks || [];

    // Rebuild virtual tabs from saved session data
    tabs = found.tabs.map((t) => ({
      id: t.id,          // session-stable ID
      url: t.url,
      title: t.url.replace(/^https?:\/\//, "").slice(0, 30), // fake title from URL
    }));

    // Restore positions + assignments
    tabPositions = found.tabPositions || {};
    tabTaskMap = found.tabTaskMap || {};

    // Layout missing tabs
    tabs.forEach((t) => {
      if (!tabPositions[t.id]) {
        tabPositions[t.id] = {
          x: Math.random() * 800 + 200,
          y: Math.random() * 600 + 200
        };
      }
    });

    activeTaskId = null;
    render();
  });
}

/* ------------------------------------------------------------
   Global rename & delete sessions
------------------------------------------------------------- */
if (globalRenameBtn) {
  globalRenameBtn.addEventListener("click", () => {
    if (!selectedSessionId) {
      alert("Select a session first.");
      return;
    }
    const current = sessions.find(s => s.id === selectedSessionId);
    if (!current) return;

    const newName = prompt("New session name:", current.name);
    if (!newName) return;

    renameSession(selectedSessionId, newName);
  });
}

if (globalDeleteBtn) {
  globalDeleteBtn.addEventListener("click", () => {
    if (!selectedSessionId) {
      alert("Select a session first.");
      return;
    }
    if (!confirm("Delete this session?")) return;

    deleteSession(selectedSessionId);
  });
}

function renameSession(id, newName) {
  chrome.runtime.sendMessage(
    { type: "RENAME_SESSION", id, newName },
    async (res) => {
      if (res && res.success) {
        await loadSessionsFromBackground();
        render();
      }
    }
  );
}

function deleteSession(id) {
  chrome.runtime.sendMessage(
    { type: "DELETE_SESSION", id },
    async (res) => {
      if (res && res.success) {
        await loadSessionsFromBackground();
        if (selectedSessionId === id) {
          selectedSessionId = null;
        }
        render();
      }
    }
  );
}

/* ------------------------------------------------------------
   NEW SESSION – clear current workspace but keep tabs
------------------------------------------------------------- */
newSessionBtn.addEventListener("click", () => {
  if (!confirm("Start a new session? Current layout and tasks will be cleared (but tabs stay).")) {
    return;
  }

  tasks = [];
  activeTaskId = null;
  tabTaskMap = {};
  tabPositions = {};

  layoutTabs();
  render();

  sessionInput.value = "";
  selectedSessionId = null;
});
