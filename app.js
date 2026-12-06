// ==============================================
// TASKNEST 2.0
// Supabase Auth + Tasks + Dashboard + Calendar
// ==============================================

const SUPABASE_URL = "https://iyzmysofhqheavjseeio.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_3Yum7ofeLIncUs2sTtxo3A_VHWh1mmr";
if (!window.supabase || !window.supabase.createClient) {
    document.body.innerHTML = '<p style="font-family:sans-serif;padding:30px">Could not load Supabase. Check your internet connection and reload.</p>';
    throw new Error("Supabase library did not load.");
}

if (SUPABASE_PUBLISHABLE_KEY === "PASTE_YOUR_REAL_PUBLISHABLE_KEY_HERE") {
    console.error("Add your real Supabase publishable key in app.js.");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (selector) => document.querySelector(selector);
const authSection = $("#auth-section");
const todoApp = $("#todo-app");
const authMessage = $("#auth-message");
const signinForm = $("#signin-form");
const signupForm = $("#signup-form");
const signinBtn = $("#signin-btn");
const signupBtn = $("#signup-btn");
const signoutBtn = $("#signout-btn");
const userEmail = $("#user-email");
const userAvatar = $("#user-avatar");
const taskForm = $("#task-form");
const taskInput = $("#todo-input");
const categoryInput = $("#task-category");
const priorityInput = $("#task-priority");
const dueDateInput = $("#task-due-date");
const reminderInput = $("#task-reminder");
const submitTaskBtn = $("#submit-task");
const cancelEditBtn = $("#cancel-edit");
const todoList = $("#todo-list");
const emptyState = $("#empty-state");
const taskFeedback = $("#task-feedback");
const searchInput = $("#task-search");
const categoryFilter = $("#category-filter");
const filterButtons = [...document.querySelectorAll("[data-filter]")];
const navButtons = [...document.querySelectorAll("[data-view]")];
const statTotal = $("#stat-total");
const statCompleted = $("#stat-completed");
const statPending = $("#stat-pending");
const statRate = $("#stat-rate");
const progressFill = $("#progress-fill");
const visibleCount = $("#visible-count");
const calendarGrid = $("#calendar-grid");
const calendarMonth = $("#calendar-month");
const upcomingList = $("#upcoming-list");
const selectedDateClear = $("#clear-date-filter");

let currentUser = null;
let todos = [];
let currentFilter = "all";
let currentView = "all";
let editingId = null;
let calendarCursor = new Date();
let selectedCalendarDate = null;
let draggedTaskId = null;
const remindedTaskIds = new Set();

const categories = ["Personal", "Study", "Work", "Health", "Other"];
const priorities = ["low", "medium", "high"];

function setMessage(element, message, type = "error") {
    element.textContent = message || "";
    element.classList.toggle("success-message", type === "success");
}

function setAuthTab(tab) {
    const signInActive = tab === "signin";
    signinForm.hidden = !signInActive;
    signupForm.hidden = signInActive;
    $("#show-signin").classList.toggle("active", signInActive);
    $("#show-signup").classList.toggle("active", !signInActive);
    $("#show-signin").setAttribute("aria-selected", String(signInActive));
    $("#show-signup").setAttribute("aria-selected", String(!signInActive));
    setMessage(authMessage, "");
}

$("#show-signin").addEventListener("click", () => setAuthTab("signin"));
$("#show-signup").addEventListener("click", () => setAuthTab("signup"));

function showAuth() {
    currentUser = null;
    todos = [];
    editingId = null;
    authSection.hidden = false;
    todoApp.hidden = true;
    setAuthTab("signin");
    renderTasks();
}

async function openApp(user) {
    if (!user) return;
    currentUser = user;
    authSection.hidden = true;
    todoApp.hidden = false;
    userEmail.textContent = user.email || "Your account";
    userAvatar.textContent = (user.email || "T").charAt(0).toUpperCase();
    await loadTasks();
}

signinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#signin-email").value.trim();
    const password = $("#signin-password").value;
    if (!email || !password) return setMessage(authMessage, "Enter your email and password.");
    signinBtn.disabled = true;
    signinBtn.textContent = "Signing in...";
    try {
        const { data, error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setMessage(authMessage, "");
        await openApp(data.user);
    } catch (error) {
        setMessage(authMessage, error.message || "Could not sign in.");
    } finally {
        signinBtn.disabled = false;
        signinBtn.innerHTML = 'Sign in <span>→</span>';
    }
});

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#signup-email").value.trim();
    const password = $("#signup-password").value;
    if (!email || !password) return setMessage(authMessage, "Enter an email and password.");
    if (password.length < 6) return setMessage(authMessage, "Use at least 6 characters for your password.");
    signupBtn.disabled = true;
    signupBtn.textContent = "Creating account...";
    try {
        const { data, error } = await db.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin + window.location.pathname }
        });
        if (error) throw error;
        if (data.session && data.user) {
            setMessage(authMessage, "");
            await openApp(data.user);
        } else {
            setMessage(authMessage, "Account created. Check your email to confirm it, then sign in.", "success");
            setAuthTab("signin");
            $("#signin-email").value = email;
        }
    } catch (error) {
        setMessage(authMessage, error.message || "Could not create account.");
    } finally {
        signupBtn.disabled = false;
        signupBtn.textContent = "Create my account →";
    }
});

signoutBtn.addEventListener("click", async () => {
    signoutBtn.disabled = true;
    try {
        const { error } = await db.auth.signOut();
        if (error) throw error;
        showAuth();
    } catch (error) {
        showTaskFeedback(error.message);
    } finally {
        signoutBtn.disabled = false;
    }
});

db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
        showAuth();
    } else if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session?.user && !currentUser) {
        // Defer database work outside the auth callback to avoid locking the auth client.
        setTimeout(() => {
            if (!currentUser && session.user) openApp(session.user);
        }, 0);
    }
});

async function initialize() {
    try {
        const { data, error } = await db.auth.getSession();
        if (error) throw error;
        if (data.session?.user) await openApp(data.session.user);
        else showAuth();
    } catch (error) {
        setMessage(authMessage, error.message || "Could not connect to your account.");
    }
}

function showTaskFeedback(message, success = false) {
    taskFeedback.textContent = message || "";
    taskFeedback.style.color = success ? "var(--mint)" : "var(--red)";
}

async function loadTasks() {
    if (!currentUser) return;
    const { data, error } = await db
        .from("todos")
        .select("*")
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
    if (error) {
        showTaskFeedback(error.message);
        return;
    }
    todos = data || [];
    renderAll();
}

function getVisibleTasks() {
    const search = searchInput.value.trim().toLowerCase();
    const category = categoryFilter.value;
    return todos.filter((task) => {
        const matchesSearch = !search || task.title.toLowerCase().includes(search);
        const matchesCategory = category === "all" || task.category === category;
        let matchesFilter = currentFilter === "all" ||
            (currentFilter === "pending" && !task.completed) ||
            (currentFilter === "completed" && task.completed);
        if (currentView === "today") {
            matchesFilter = matchesFilter && task.due_date === localDateString(new Date());
        } else if (currentView === "upcoming") {
            matchesFilter = matchesFilter && !task.completed && task.due_date && task.due_date >= localDateString(new Date());
        } else if (currentView === "completed") {
            matchesFilter = matchesFilter && task.completed;
        }
        if (selectedCalendarDate) matchesFilter = matchesFilter && task.due_date === selectedCalendarDate;
        return matchesSearch && matchesCategory && matchesFilter;
    });
}

function makePill(text, className = "") {
    const pill = document.createElement("span");
    pill.className = `meta-pill ${className}`.trim();
    pill.textContent = text;
    return pill;
}

function formatDate(dateValue) {
    if (!dateValue) return "";
    const date = new Date(`${dateValue}T12:00:00`);
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isOverdue(task) {
    return !task.completed && task.due_date && task.due_date < localDateString(new Date());
}

function createTaskElement(task) {
    const item = document.createElement("article");
    item.className = `task-item${task.completed ? " is-complete" : ""}`;
    item.dataset.id = task.id;
    item.draggable = currentFilter === "all" && currentView === "all" && !searchInput.value && categoryFilter.value === "all" && !selectedCalendarDate;

    const handle = document.createElement("span");
    handle.className = "drag-handle";
    handle.textContent = "⠿";
    handle.title = item.draggable ? "Drag to reorder" : "Clear filters to reorder";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = Boolean(task.completed);
    checkbox.setAttribute("aria-label", `Mark ${task.title} as ${task.completed ? "not completed" : "completed"}`);
    checkbox.addEventListener("change", () => updateTask(task.id, { completed: checkbox.checked }));

    const copy = document.createElement("div");
    copy.className = "task-copy";
    const title = document.createElement("p");
    title.className = "task-title";
    title.textContent = task.title;
    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.appendChild(makePill(task.category || "Personal"));
    meta.appendChild(makePill(`${task.priority || "medium"} priority`, `priority-${task.priority || "medium"}`));
    if (task.due_date) meta.appendChild(makePill(`${isOverdue(task) ? "Overdue · " : "Due · "}${formatDate(task.due_date)}`, `task-due${isOverdue(task) ? " overdue" : ""}`));
    if (task.reminder_at) meta.appendChild(makePill("Reminder set", ""));
    copy.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "task-action";
    edit.textContent = "✎";
    edit.title = "Edit task";
    edit.setAttribute("aria-label", `Edit ${task.title}`);
    edit.addEventListener("click", () => startEditing(task));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "task-action delete";
    remove.textContent = "×";
    remove.title = "Delete task";
    remove.setAttribute("aria-label", `Delete ${task.title}`);
    remove.addEventListener("click", () => deleteTask(task.id));
    actions.append(edit, remove);

    item.append(handle, checkbox, copy, actions);
    return item;
}

function renderTasks() {
    const visible = getVisibleTasks();
    todoList.replaceChildren(...visible.map(createTaskElement));
    emptyState.hidden = visible.length > 0;
    visibleCount.textContent = String(visible.length);
    const heading = currentView === "today" ? "Today" : currentView === "upcoming" ? "Upcoming" : currentView === "completed" ? "Completed" : selectedCalendarDate ? formatDate(selectedCalendarDate) : currentFilter === "pending" ? "To do" : currentFilter === "completed" ? "Completed" : "All tasks";
    $("#list-heading").firstChild.textContent = `${heading} `;
    filterButtons.forEach(button => button.classList.toggle("active", button.dataset.filter === currentFilter));
    selectedDateClear.hidden = !selectedCalendarDate;
}

function renderStats() {
    const total = todos.length;
    const complete = todos.filter(task => task.completed).length;
    const pending = total - complete;
    const rate = total ? Math.round(complete / total * 100) : 0;
    statTotal.textContent = String(total);
    statCompleted.textContent = String(complete);
    statPending.textContent = String(pending);
    statRate.textContent = `${rate}%`;
    progressFill.style.width = `${rate}%`;
}

function renderUpcoming() {
    const today = localDateString(new Date());
    const upcoming = todos.filter(task => !task.completed && task.due_date && task.due_date >= today)
        .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 4);
    upcomingList.replaceChildren();
    if (!upcoming.length) {
        const empty = document.createElement("p");
        empty.className = "muted-copy";
        empty.textContent = "No upcoming deadlines yet.";
        upcomingList.appendChild(empty);
        return;
    }
    upcoming.forEach(task => {
        const row = document.createElement("div");
        row.className = "upcoming-item";
        const date = new Date(`${task.due_date}T12:00:00`);
        const dateBox = document.createElement("div");
        dateBox.className = "upcoming-date";
        dateBox.textContent = date.getDate();
        const copy = document.createElement("div");
        copy.className = "upcoming-copy";
        const title = document.createElement("b");
        title.textContent = task.title;
        const small = document.createElement("small");
        small.textContent = `${date.toLocaleDateString(undefined, { month: "short" })} · ${task.category || "Personal"}`;
        copy.append(title, small);
        row.append(dateBox, copy);
        upcomingList.appendChild(row);
    });
}

function renderAll() {
    renderStats();
    renderTasks();
    renderCalendar();
    renderUpcoming();
}

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function localDateTimeToIso(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function resetTaskForm() {
    taskForm.reset();
    priorityInput.value = "medium";
    categoryInput.value = "Personal";
    editingId = null;
    submitTaskBtn.innerHTML = "Add task <span>＋</span>";
    cancelEditBtn.hidden = true;
    $("#edit-hint").textContent = "Tip: drag tasks to change their order.";
}

function startEditing(task) {
    editingId = task.id;
    taskInput.value = task.title;
    categoryInput.value = categories.includes(task.category) ? task.category : "Other";
    priorityInput.value = priorities.includes(task.priority) ? task.priority : "medium";
    dueDateInput.value = task.due_date || "";
    if (task.reminder_at) {
        const local = new Date(task.reminder_at);
        const offset = local.getTimezoneOffset() * 60000;
        reminderInput.value = new Date(local.getTime() - offset).toISOString().slice(0, 16);
    } else {
        reminderInput.value = "";
    }
    submitTaskBtn.innerHTML = "Save changes <span>✓</span>";
    cancelEditBtn.hidden = false;
    $("#edit-hint").textContent = "You are editing this task.";
    taskInput.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

cancelEditBtn.addEventListener("click", resetTaskForm);

taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) return;
    const title = taskInput.value.trim();
    if (!title) return showTaskFeedback("Add a task title first.");
    const reminderValue = reminderInput.value;
    if (reminderValue && new Date(reminderValue).getTime() < Date.now()) {
        return showTaskFeedback("Choose a reminder time in the future.");
    }
    const payload = {
        title,
        category: categories.includes(categoryInput.value) ? categoryInput.value : "Personal",
        priority: priorities.includes(priorityInput.value) ? priorityInput.value : "medium",
        due_date: dueDateInput.value || null,
        reminder_at: localDateTimeToIso(reminderValue)
    };
    submitTaskBtn.disabled = true;
    try {
        if (reminderValue && "Notification" in window && Notification.permission === "default") {
            try { await Notification.requestPermission(); } catch (_) { /* Notifications are optional. */ }
        }
        if (editingId) {
            const { data, error } = await db.from("todos").update(payload).eq("id", editingId).select().single();
            if (error) throw error;
            todos = todos.map(task => task.id === editingId ? data : task);
            showTaskFeedback("Task updated.", true);
        } else {
            const nextPosition = todos.reduce((max, task) => Math.max(max, Number(task.position) || 0), -1) + 1;
            const { data, error } = await db.from("todos").insert({ ...payload, completed: false, position: nextPosition }).select().single();
            if (error) throw error;
            todos.push(data);
            showTaskFeedback("Task added to your list.", true);
        }
        resetTaskForm();
        renderAll();
    } catch (error) {
        showTaskFeedback(error.message || "Could not save this task.");
    } finally {
        submitTaskBtn.disabled = false;
    }
});

async function updateTask(id, changes) {
    const { data, error } = await db.from("todos").update(changes).eq("id", id).select().single();
    if (error) {
        showTaskFeedback(error.message);
        renderTasks();
        return;
    }
    todos = todos.map(task => task.id === id ? data : task);
    renderAll();
}

async function deleteTask(id) {
    const task = todos.find(item => item.id === id);
    if (!task || !window.confirm(`Delete “${task.title}”?`)) return;
    const { error } = await db.from("todos").delete().eq("id", id);
    if (error) return showTaskFeedback(error.message);
    todos = todos.filter(item => item.id !== id);
    renderAll();
    showTaskFeedback("Task deleted.", true);
}

$("#clear-all").addEventListener("click", async () => {
    if (!currentUser || !todos.length) return;
    if (!window.confirm("Clear all your tasks? This cannot be undone.")) return;
    const { error } = await db.from("todos").delete().eq("user_id", currentUser.id);
    if (error) return showTaskFeedback(error.message);
    todos = [];
    resetTaskForm();
    renderAll();
    showTaskFeedback("Your task list is clear.", true);
});

filterButtons.forEach(button => button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    currentView = "all";
    selectedCalendarDate = null;
    navButtons.forEach(item => item.classList.toggle("active", item.dataset.view === "all"));
    renderTasks();
}));

navButtons.forEach(button => button.addEventListener("click", () => {
    currentView = button.dataset.view;
    currentFilter = currentView === "completed" ? "completed" : "all";
    selectedCalendarDate = null;
    navButtons.forEach(item => item.classList.toggle("active", item === button));
    filterButtons.forEach(item => item.classList.toggle("active", item.dataset.filter === currentFilter));
    renderTasks();
}));

searchInput.addEventListener("input", renderTasks);
categoryFilter.addEventListener("change", renderTasks);

// Drag and drop ordering is enabled in the unfiltered Overview list.
todoList.addEventListener("dragstart", (event) => {
    const item = event.target.closest(".task-item");
    if (!item || !item.draggable) return;
    draggedTaskId = item.dataset.id;
    item.classList.add("dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedTaskId);
});

todoList.addEventListener("dragend", (event) => {
    const item = event.target.closest(".task-item");
    if (item) item.classList.remove("dragging");
    todoList.querySelectorAll(".drag-over").forEach(node => node.classList.remove("drag-over"));
});

todoList.addEventListener("dragover", (event) => {
    event.preventDefault();
    const target = event.target.closest(".task-item");
    if (target && target.dataset.id !== draggedTaskId) target.classList.add("drag-over");
});

todoList.addEventListener("dragleave", (event) => {
    const target = event.target.closest(".task-item");
    if (target) target.classList.remove("drag-over");
});

todoList.addEventListener("drop", async (event) => {
    event.preventDefault();
    const target = event.target.closest(".task-item");
    if (!target || !draggedTaskId || target.dataset.id === draggedTaskId) return;
    const fromIndex = todos.findIndex(task => task.id === draggedTaskId);
    const toIndex = todos.findIndex(task => task.id === target.dataset.id);
    if (fromIndex < 0 || toIndex < 0) return;
    const reordered = [...todos];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    todos = reordered.map((task, index) => ({ ...task, position: index }));
    renderTasks();
    const updates = todos.map(task => db.from("todos").update({ position: task.position }).eq("id", task.id));
    const results = await Promise.all(updates);
    const failed = results.find(result => result.error);
    if (failed) {
        showTaskFeedback(failed.error.message);
        await loadTasks();
    } else {
        showTaskFeedback("Task order saved.", true);
    }
});

function renderCalendar() {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    calendarMonth.textContent = calendarCursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    calendarGrid.replaceChildren();
    ["S", "M", "T", "W", "T", "F", "S"].forEach(day => {
        const label = document.createElement("span");
        label.className = "calendar-weekday";
        label.textContent = day;
        calendarGrid.appendChild(label);
    });
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let i = 0; i < firstDay; i++) {
        const blank = document.createElement("span");
        blank.className = "calendar-day empty";
        calendarGrid.appendChild(blank);
    }
    const today = localDateString(new Date());
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateString = localDateString(date);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calendar-day";
        button.textContent = String(day);
        if (dateString === today) button.classList.add("today");
        if (dateString === selectedCalendarDate) button.classList.add("selected");
        if (todos.some(task => task.due_date === dateString)) button.classList.add("has-tasks");
        button.setAttribute("aria-label", date.toLocaleDateString());
        button.addEventListener("click", () => {
            selectedCalendarDate = selectedCalendarDate === dateString ? null : dateString;
            currentView = "all";
            currentFilter = "all";
            navButtons.forEach(item => item.classList.toggle("active", item.dataset.view === "all"));
            filterButtons.forEach(item => item.classList.toggle("active", item.dataset.filter === "all"));
            renderTasks();
            renderCalendar();
        });
        calendarGrid.appendChild(button);
    }
    selectedDateClear.hidden = !selectedCalendarDate;
}

$("#calendar-prev").addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
    renderCalendar();
});
$("#calendar-next").addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
    renderCalendar();
});
selectedDateClear.addEventListener("click", () => {
    selectedCalendarDate = null;
    renderAll();
});

// Theme preference is stored locally; task data remains in Supabase.
const savedTheme = localStorage.getItem("tasknest-theme");
if (savedTheme === "dark") document.documentElement.classList.add("dark");
$("#theme-toggle").addEventListener("click", () => {
    document.documentElement.classList.toggle("dark");
    localStorage.setItem("tasknest-theme", document.documentElement.classList.contains("dark") ? "dark" : "light");
});

$("#notifications-btn").addEventListener("click", async () => {
    if (!("Notification" in window)) {
        showTaskFeedback("This browser does not support desktop notifications.");
        return;
    }
    const permission = await Notification.requestPermission();
    showTaskFeedback(permission === "granted" ? "Reminders are enabled while TaskNest is open." : "Notifications were not enabled.", permission === "granted");
});

function checkReminders() {
    if (!currentUser || !("Notification" in window) || Notification.permission !== "granted") return;
    const now = Date.now();
    todos.forEach(task => {
        if (task.completed || !task.reminder_at || remindedTaskIds.has(task.id)) return;
        const reminderTime = new Date(task.reminder_at).getTime();
        if (Number.isFinite(reminderTime) && reminderTime <= now) {
            new Notification("TaskNest reminder", { body: task.title });
            remindedTaskIds.add(task.id);
        }
    });
}
setInterval(checkReminders, 30000);

const todayLabel = $("#today-label");
todayLabel.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();

initialize();
