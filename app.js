const STORAGE_KEY = "brightday.family.v1";
const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const dialogs = {
  task: document.querySelector("#task-dialog"),
  points: document.querySelector("#points-dialog"),
  child: document.querySelector("#child-dialog")
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const makeId = () => {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

const starterState = () => {
  const childId = makeId();
  return {
    children: [{ id: childId, name: "Avery", createdAt: new Date().toISOString() }],
    tasks: [
      { id: makeId(), childId, title: "Make the bed", points: 2, dueDate: today(), status: "open", createdAt: new Date().toISOString() },
      { id: makeId(), childId, title: "Put toys away", points: 3, dueDate: today(), status: "open", createdAt: new Date().toISOString() }
    ],
    activity: []
  };
};

const isValidState = value =>
  value && Array.isArray(value.children) && Array.isArray(value.tasks) && Array.isArray(value.activity) &&
  value.children.every(child => child && typeof child.id === "string" && typeof child.name === "string") &&
  value.tasks.every(task => task && typeof task.id === "string" && typeof task.childId === "string" &&
    typeof task.title === "string" && Number.isFinite(task.points) && (task.status === "open" || task.status === "done")) &&
  value.activity.every(item => item && typeof item.childId === "string" && Number.isFinite(item.points));

let storageNotice = "";
let state;
try {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    state = starterState();
  } else {
    const parsed = JSON.parse(saved);
    if (!isValidState(parsed)) throw new Error("Saved family data has an unexpected format.");
    state = parsed;
  }
} catch (error) {
  state = starterState();
  storageNotice = "Saved data could not be read. This session is temporary until browser storage is available.";
  console.error("Could not load Brightday data:", error);
}

let selectedChildId = state.children[0]?.id || null;
let currentView = "home";
let taskFilter = "all";
let toastTimer;

const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

const childById = id => state.children.find(child => child.id === id);
const childActivity = childId => state.activity.filter(item => item.childId === childId);

function showToast(message) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
}

function commit(nextState, successMessage) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch (error) {
    console.error("Could not save Brightday data:", error);
    showToast("Couldn't save changes on this device. Check browser storage and try again.");
    return false;
  }
  state = nextState;
  storageNotice = "";
  if (!childById(selectedChildId)) selectedChildId = state.children[0]?.id || null;
  render();
  if (successMessage) showToast(successMessage);
  return true;
}

function totalsFor(childId) {
  return childActivity(childId).reduce((totals, item) => {
    if (item.points > 0) totals.good += item.points;
    if (item.points < 0) totals.bad += Math.abs(item.points);
    totals.balance += item.points;
    return totals;
  }, { good: 0, bad: 0, balance: 0 });
}

function formatDue(dateString) {
  if (!dateString) return "No due date";
  const date = new Date(`${dateString}T12:00:00`);
  if (dateString === today()) return "Due today";
  return `Due ${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date)}`;
}

function formatTime(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Just now";
  const now = new Date();
  const isToday = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  if (isToday) return `Today, ${new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date)}`;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

function childrenMarkup() {
  return state.children.map(child => `
    <button class="child-chip${child.id === selectedChildId ? " is-selected" : ""}" type="button"
      data-action="select-child" data-id="${escapeHtml(child.id)}" aria-pressed="${child.id === selectedChildId}">
      <span class="avatar" aria-hidden="true">${escapeHtml(child.name.trim().charAt(0).toUpperCase())}</span>
      <span>${escapeHtml(child.name)}</span>
    </button>
  `).join("");
}

function taskMarkup(task) {
  const child = childById(task.childId);
  const title = escapeHtml(task.title);
  const symbol = task.status === "done" ? "✓" : "✦";
  return `
    <article class="task-card${task.status === "done" ? " is-done" : ""}">
      <span class="task-symbol" aria-hidden="true">${symbol}</span>
      <div class="task-details">
        <p class="task-title">${title}</p>
        <div class="task-meta"><span>${escapeHtml(child?.name || "Family")}</span><span>·</span><span>${formatDue(task.dueDate)}</span></div>
      </div>
      <span class="reward">+${task.points} pts</span>
      <button class="task-check" type="button" data-action="complete-task" data-id="${escapeHtml(task.id)}"
        aria-label="${task.status === "done" ? "Task completed" : `Mark ${title} complete`}" ${task.status === "done" ? "disabled" : ""}>✓</button>
    </article>
  `;
}

function activityMarkup(item) {
  const child = childById(item.childId);
  const isBad = item.points < 0;
  const isTask = item.source === "task";
  const sign = isBad ? "" : "+";
  const pointsClass = isBad ? "is-bad" : "is-good";
  const iconClass = isBad ? "is-bad" : isTask ? "" : "is-neutral";
  const icon = isBad ? "−" : isTask ? "✓" : "✦";
  return `
    <article class="activity-item">
      <span class="activity-icon ${iconClass}" aria-hidden="true">${icon}</span>
      <div class="activity-copy">
        <p class="activity-title">${escapeHtml(item.note)}</p>
        <div class="activity-meta">${escapeHtml(child?.name || "Family")} · ${formatTime(item.createdAt)}</div>
      </div>
      <span class="activity-points ${pointsClass}">${sign}${item.points}</span>
    </article>
  `;
}

function selectedTasks() {
  return state.tasks.filter(task => task.childId === selectedChildId);
}

function renderHome() {
  const child = childById(selectedChildId);
  if (!child) return renderNoChildren();
  const totals = totalsFor(child.id);
  const tasks = selectedTasks();
  const openTasks = tasks.filter(task => task.status === "open");
  const recent = childActivity(child.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  return `
    <div class="page-heading">
      <div><p class="eyebrow">Your family dashboard</p><h1>Small steps,<br>big ${escapeHtml(child.name)}.</h1></div>
      <button class="button button-soft add-child-button" type="button" data-action="open-dialog" data-dialog="child"><span aria-hidden="true">＋</span> Add kid</button>
    </div>
    <div class="children-strip" aria-label="Choose a child">${childrenMarkup()}</div>
    ${storageNotice ? `<p class="notice">${escapeHtml(storageNotice)}</p>` : ""}
    <section class="score-card" aria-label="Points summary for ${escapeHtml(child.name)}">
      <div class="score-content">
        <p class="eyebrow">Your point balance</p>
        <div class="score-row"><span class="score-total">${totals.balance}</span><span class="score-caption">points balance</span></div>
        <div class="score-breakdown">
          <span class="score-pill"><b>＋${totals.good}</b> good</span>
          <span class="score-pill"><b>−${totals.bad}</b> reminders</span>
        </div>
      </div>
    </section>
    <div class="quick-actions" aria-label="Adjust points">
      <button class="quick-action" type="button" data-action="point" data-kind="good">
        <span class="quick-icon" aria-hidden="true">＋</span><span class="quick-copy"><strong>Give good points</strong><span>Celebrate a good choice</span></span>
      </button>
      <button class="quick-action is-bad" type="button" data-action="point" data-kind="bad">
        <span class="quick-icon" aria-hidden="true">−</span><span class="quick-copy"><strong>Add a reminder</strong><span>Track a bad point</span></span>
      </button>
    </div>
    <section class="section-block">
      <div class="section-heading">
        <h2 class="section-title">On the list</h2>
        <button class="section-action" type="button" data-action="open-dialog" data-dialog="task"><span class="plus" aria-hidden="true">＋</span> New task</button>
      </div>
      ${openTasks.length ? `<div class="task-list">${openTasks.slice(0, 3).map(taskMarkup).join("")}</div>` :
        `<div class="empty-state"><strong>All caught up!</strong>${tasks.length ? "Every task is done. Add another little mission?" : "Add a task to get the good points rolling."}</div>`}
    </section>
    <section class="section-block">
      <div class="section-heading">
        <h2 class="section-title">Recent moments</h2>
        <button class="section-action" type="button" data-action="navigate" data-view="activity">See all <span aria-hidden="true">→</span></button>
      </div>
      ${recent.length ? `<div class="activity-list">${recent.map(activityMarkup).join("")}</div>` :
        `<div class="empty-state"><strong>The story starts here</strong>Task rewards and point changes will show up here.</div>`}
    </section>
  `;
}

function renderTasks() {
  const child = childById(selectedChildId);
  if (!child) return renderNoChildren();
  const tasks = selectedTasks().filter(task => taskFilter === "all" || task.status === taskFilter);
  return `
    <div class="page-heading">
      <div><p class="eyebrow">${escapeHtml(child.name)}'s list</p><h1>Little missions</h1></div>
      <button class="button button-primary add-child-button" type="button" data-action="open-dialog" data-dialog="task"><span aria-hidden="true">＋</span> Add task</button>
    </div>
    <div class="children-strip" aria-label="Choose a child">${childrenMarkup()}</div>
    ${storageNotice ? `<p class="notice">${escapeHtml(storageNotice)}</p>` : ""}
    <div class="filter-row" aria-label="Filter tasks">
      ${[["all", "All"], ["open", "To do"], ["done", "Done"]].map(([value, label]) =>
        `<button class="filter-chip${taskFilter === value ? " is-active" : ""}" type="button" data-action="filter-tasks" data-filter="${value}" aria-pressed="${taskFilter === value}">${label}</button>`
      ).join("")}
    </div>
    ${tasks.length ? `<div class="task-list">${tasks.map(taskMarkup).join("")}</div>` :
      `<div class="empty-state"><strong>${taskFilter === "done" ? "No finished tasks yet" : taskFilter === "open" ? "Nothing waiting" : "A fresh start"}</strong>${taskFilter === "done" ? "Completed missions and their rewards will appear here." : "Create a task and choose how many good points it earns."}</div>`}
  `;
}

function renderActivity() {
  const child = childById(selectedChildId);
  if (!child) return renderNoChildren();
  const events = childActivity(child.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return `
    <div class="page-heading">
      <div><p class="eyebrow">${escapeHtml(child.name)}'s journey</p><h1>Every little win</h1></div>
      <button class="button button-soft add-child-button" type="button" data-action="open-dialog" data-dialog="points"><span aria-hidden="true">＋</span> Add points</button>
    </div>
    <div class="children-strip" aria-label="Choose a child">${childrenMarkup()}</div>
    ${storageNotice ? `<p class="notice">${escapeHtml(storageNotice)}</p>` : ""}
    ${events.length ? `<div class="activity-list">${events.map(activityMarkup).join("")}</div>` :
      `<div class="empty-state"><strong>Good things are growing</strong>Finish a task or add points to start ${escapeHtml(child.name)}'s activity history.</div>`}
  `;
}

function renderNoChildren() {
  return `
    <div class="page-heading"><div><p class="eyebrow">Your family dashboard</p><h1>Make room<br>for little wins.</h1></div></div>
    ${storageNotice ? `<p class="notice">${escapeHtml(storageNotice)}</p>` : ""}
    <div class="empty-state"><strong>Add your first kid</strong>Then you can assign tasks and celebrate good choices.</div>
    <button class="button button-primary button-wide" type="button" data-action="open-dialog" data-dialog="child">＋ Add a kid</button>
  `;
}

function render() {
  if (currentView === "tasks") app.innerHTML = renderTasks();
  else if (currentView === "activity") app.innerHTML = renderActivity();
  else app.innerHTML = renderHome();
  document.querySelectorAll(".nav-item").forEach(button => {
    const isActive = button.dataset.view === currentView;
    button.classList.toggle("is-active", isActive);
    if (isActive) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  updateChildSelects();
}

function updateChildSelects() {
  const options = state.children.map(child =>
    `<option value="${escapeHtml(child.id)}"${child.id === selectedChildId ? " selected" : ""}>${escapeHtml(child.name)}</option>`
  ).join("");
  document.querySelector("#task-child").innerHTML = options;
  document.querySelector("#points-child").innerHTML = options;
}

function openDialog(name, kind) {
  if (name === "task" || name === "points") {
    if (state.children.length === 0) {
      showToast("Add a kid before creating tasks or points.");
      return;
    }
    updateChildSelects();
    if (name === "points" && kind) document.querySelector("#point-kind").value = kind;
  }
  dialogs[name]?.showModal();
}

function recordPointChange(childId, points, note, source = "manual") {
  return {
    childId,
    points,
    note,
    source,
    createdAt: new Date().toISOString()
  };
}

function completeTask(taskId) {
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || task.status !== "open") return;
  const next = {
    ...state,
    tasks: state.tasks.map(item => item.id === taskId ? { ...item, status: "done", completedAt: new Date().toISOString() } : item),
    activity: [recordPointChange(task.childId, task.points, `Finished: ${task.title}`, "task"), ...state.activity]
  };
  commit(next, `Task complete! ${task.points} good points added.`);
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action } = button.dataset;
  if (action === "navigate") {
    currentView = button.dataset.view;
    render();
  } else if (action === "select-child") {
    selectedChildId = button.dataset.id;
    render();
  } else if (action === "filter-tasks") {
    taskFilter = button.dataset.filter;
    render();
  } else if (action === "open-dialog") {
    openDialog(button.dataset.dialog);
  } else if (action === "point") {
    openDialog("points", button.dataset.kind);
  } else if (action === "complete-task") {
    completeTask(button.dataset.id);
  } else if (action === "close-dialog") {
    button.closest("dialog").close();
  }
});

document.querySelector("#task-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const title = String(form.get("title")).trim();
  const points = Number(form.get("points"));
  const childId = String(form.get("childId"));
  if (!title || !childById(childId) || !Number.isInteger(points) || points < 1 || points > 100) return;
  const task = {
    id: makeId(), childId, title, points,
    dueDate: String(form.get("dueDate") || ""),
    status: "open",
    createdAt: new Date().toISOString()
  };
  const next = { ...state, tasks: [task, ...state.tasks] };
  if (commit(next, "Task added to the list.")) {
    dialogs.task.close();
    event.currentTarget.reset();
    document.querySelector("#task-points").value = "2";
  }
});

document.querySelector("#points-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const kind = String(form.get("kind"));
  const points = Number(form.get("points"));
  const childId = String(form.get("childId"));
  const reason = String(form.get("reason")).trim();
  if (!childById(childId) || !Number.isInteger(points) || points < 1 || points > 100 || !reason) return;
  const signedPoints = kind === "bad" ? -points : points;
  const next = {
    ...state,
    activity: [recordPointChange(childId, signedPoints, reason), ...state.activity]
  };
  if (commit(next, kind === "bad" ? "Reminder recorded." : "Good points added!")) {
    dialogs.points.close();
    event.currentTarget.reset();
  }
});

document.querySelector("#child-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = String(new FormData(event.currentTarget).get("name")).trim();
  if (!name) return;
  const child = { id: makeId(), name, createdAt: new Date().toISOString() };
  const next = { ...state, children: [...state.children, child] };
  if (commit(next, `${name} joined the family.`)) {
    selectedChildId = child.id;
    currentView = "home";
    render();
    dialogs.child.close();
    event.currentTarget.reset();
  }
});

render();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.error("Brightday could not register its offline service worker:", error);
      showToast("Offline setup failed. The app still works while this page is open.");
    });
  });
}
