// mindmap.js

let tabs = [];
let tasks = [];
let activeTaskId = null;
let tabPositions = {};
let tabTaskMap = {};
let sessions = {};

const canvas = document.getElementById("canvas");
const taskList = document.getElementById("task-list");
const addTaskBtn = document.getElementById("add-task-btn");
const taskInput = document.getElementById("task-input");
const saveSessionBtn = document.getElementById("save-session-btn");
const sessionList = document.getElementById("session-list");
const sessionInput = document.getElementById("session-input");

// --- Initialization ---
init();

async function init() {
  await loadSessions();
  await loadTabs();
  layoutTabs();
  render();
}

// --- Load tabs from background ---
function loadTabs() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_TABS" }, (res) => {
      tabs = res.tabs || [];
      tabs.forEach((t) => {
        if (!tabPositions[t.id]) tabPositions[t.id] = { x: 500, y: 500 };
        if (!tabTaskMap[t.id]) tabTaskMap[t.id] = null;
      });
      resolve();
    });
  });
}

// --- Layout ---
function layoutTabs() {
  const cx = 800, cy = 600, radius = 300;
  tabs.forEach((tab, i) => {
    const angle = (2 * Math.PI * i) / tabs.length;
    tabPositions[tab.id] = {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle)
    };
  });
}

// --- Render everything ---
function render() {
  renderTasks();
  renderTabs();
  renderSessions();
}

// --- Render Tasks ---
function renderTasks() {
  taskList.innerHTML = "";
  tasks.forEach((task) => {
    const div = document.createElement("div");
    div.textContent = task.name;
    div.className = "task-pill" + (task.id === activeTaskId ? " active" : "");
    div.addEventListener("click", () => {
      activeTaskId = task.id === activeTaskId ? null : task.id;
      render();
    });
    taskList.appendChild(div);
  });
}

// --- Render Tabs ---
function renderTabs() {
  canvas.innerHTML = "";
  tabs.forEach((tab) => {
    const node = document.createElement("div");
    node.className = "tab-node";
    const pos = tabPositions[tab.id];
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

    node.querySelector(".assign").addEventListener("click", () => {
      if (!activeTaskId) return;
      tabTaskMap[tab.id] = activeTaskId;
      render();
    });

    node.querySelector(".go").addEventListener("click", () => {
      chrome.tabs.update(tab.id, { active: true });
    });

    makeDraggable(node, tab.id);
    canvas.appendChild(node);
  });
}

// --- Render Sessions ---
function renderSessions() {
  sessionList.innerHTML = "";
  Object.keys(sessions).forEach((name) => {
    const btn = document.createElement("button");
    btn.textContent = name;
    btn.addEventListener("click", () => loadSession(name));
    sessionList.appendChild(btn);
  });
}

// --- Draggable ---
function makeDraggable(el, id) {
  let dragging = false, startX, startY, origX, origY;

  el.addEventListener("mousedown", (e) => {
    dragging = true;
    startX = e.clientX; startY = e.clientY;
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

// --- Task Add ---
addTaskBtn.addEventListener("click", () => {
  const name = taskInput.value.trim();
  if (!name) return;
  tasks.push({ id: "task-" + Date.now(), name });
  taskInput.value = "";
  render();
});

// --- Save Session ---
saveSessionBtn.addEventListener("click", () => {
  const name = sessionInput.value.trim() || "Session " + new Date().toLocaleString();
  sessions[name] = { tasks, tabPositions, tabTaskMap };
  saveSessions();
  render();
});

// --- Storage ---
function saveSessions() {
  chrome.storage.local.set({ tabscapeSessions: sessions });
}
function loadSessions() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["tabscapeSessions"], (res) => {
      sessions = res.tabscapeSessions || {};
      resolve();
    });
  });
}
function loadSession(name) {
  const s = sessions[name];
  if (!s) return;
  tasks = s.tasks;
  tabPositions = s.tabPositions;
  tabTaskMap = s.tabTaskMap;
  render();
}
