/* TaskNest 3.0 - client-side feature layer. Activity is stored in Supabase with RLS. */
(() => {
  "use strict";

  const PROJECT_URL = "https://iyzmysofhqheavjseeio.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_3Yum7ofeLIncUs2sTtxo3A_VHWh1mmr";
  const PROJECT_REF = "iyzmysofhqheavjseeio";
  const STORAGE_KEY = `sb-${PROJECT_REF}-auth-token`;
  const $ = (selector, root = document) => root.querySelector(selector);

  const welcomeTitle = $("#tn-welcome-title");
  const welcomeCopy = $("#tn-welcome-copy");
  const activityList = $("#tn-activity-list");
  const achievementsList = $("#tn-achievements-list");
  const todoList = $("#todo-list");
  const taskForm = $("#task-form");
  const taskInput = $("#todo-input");
  const submitTask = $("#submit-task");

  let activeUserId = null;
  let activeAccessToken = null;
  let editingTask = null;
  let lastCompletedCount = null;
  let lastTotalCount = null;
  let refreshTimer = null;

  function readSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (!value?.access_token || !value?.user?.id) return null;
      return value;
    } catch (_) {
      return null;
    }
  }

  function greetingFor(date = new Date()) {
    const hour = date.getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }

  function updateWelcome(user) {
    const name = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "there";
    if (welcomeTitle) welcomeTitle.textContent = `${greetingFor()}, ${name}!`;
    if (welcomeCopy) welcomeCopy.textContent = "Your goals are waiting. Make today count, one task at a time.";
  }

  function headers(token, extra = {}) {
    return {
      apikey: PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extra
    };
  }

  async function activityRequest(path, options = {}) {
    if (!activeAccessToken) throw new Error("Please sign in again to load your activity.");
    const response = await fetch(`${PROJECT_URL}/rest/v1/${path}`, {
      ...options,
      headers: headers(activeAccessToken, options.headers || {})
    });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(message || `Activity request failed (${response.status}).`);
    }
    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  function niceAction(action) {
    return ({
      created: "Added a task",
      updated: "Edited a task",
      completed: "Completed a task",
      reopened: "Reopened a task",
      deleted: "Deleted a task"
    })[action] || "Updated your workspace";
  }

  function actionIcon(action) {
    return ({ created: "+", updated: "✎", completed: "✓", reopened: "↶", deleted: "×" })[action] || "•";
  }

  function timeAgo(value) {
    const date = new Date(value);
    const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
    return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function renderActivity(rows) {
    if (!activityList) return;
    activityList.replaceChildren();
    if (!rows?.length) {
      const empty = document.createElement("p");
      empty.className = "muted-copy";
      empty.textContent = "No activity yet. Add or complete a task to start your history.";
      activityList.appendChild(empty);
      return;
    }
    rows.slice(0, 8).forEach(row => {
      const item = document.createElement("div");
      item.className = "tn-activity-item";
      const dot = document.createElement("span");
      dot.className = "tn-activity-dot";
      dot.textContent = actionIcon(row.action);
      const copy = document.createElement("div");
      copy.className = "tn-activity-copy";
      const title = document.createElement("b");
      title.textContent = `${niceAction(row.action)}: ${row.task_title}`;
      const time = document.createElement("small");
      time.textContent = timeAgo(row.created_at);
      copy.append(title, time);
      item.append(dot, copy);
      activityList.appendChild(item);
    });
  }

  const badgeDefinitions = [
    { id: "first-task", icon: "🌱", name: "First Step", description: "Add your first task.", test: stats => stats.created >= 1 },
    { id: "ten-completed", icon: "🏅", name: "Task Finisher", description: "Complete 10 tasks.", test: stats => stats.completed >= 10 },
    { id: "fifty-completed", icon: "🏆", name: "Productivity Pro", description: "Complete 50 tasks.", test: stats => stats.completed >= 50 },
    { id: "perfect-day", icon: "⚡", name: "Perfect Day", description: "Complete 5 tasks in one day.", test: stats => stats.completedToday >= 5 }
  ];

  function renderAchievements(stats) {
    if (!achievementsList) return;
    achievementsList.replaceChildren();
    badgeDefinitions.forEach(badge => {
      const unlocked = badge.test(stats);
      const item = document.createElement("div");
      item.className = `tn-achievement${unlocked ? "" : " locked"}`;
      const icon = document.createElement("span");
      icon.className = "tn-achievement-icon";
      icon.textContent = badge.icon;
      const copy = document.createElement("div");
      copy.className = "tn-achievement-copy";
      const name = document.createElement("b");
      name.textContent = badge.name;
      const description = document.createElement("small");
      description.textContent = badge.description;
      copy.append(name, description);
      const status = document.createElement("span");
      status.className = "tn-achievement-status";
      status.textContent = unlocked ? "UNLOCKED" : "LOCKED";
      item.append(icon, copy, status);
      achievementsList.appendChild(item);
    });
  }

  async function refreshPanels() {
    if (!activeUserId || !activeAccessToken) return;
    try {
      const rows = await activityRequest(
        "tasknest_activity?select=action,task_title,created_at&order=created_at.desc&limit=1000"
      );
      renderActivity(rows || []);
      const today = new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const stats = { created: 0, completed: 0, completedToday: 0 };
      (rows || []).forEach(row => {
        if (row.action === "created") stats.created++;
        if (row.action === "completed") {
          stats.completed++;
          if (new Date(row.created_at) >= new Date(start)) stats.completedToday++;
        }
      });
      renderAchievements(stats);
    } catch (error) {
      if (activityList) {
        activityList.innerHTML = "";
        const note = document.createElement("p");
        note.className = "muted-copy";
        note.textContent = "Activity history needs the TaskNest 3.0 database setup.";
        activityList.appendChild(note);
      }
      renderAchievements({ created: 0, completed: 0, completedToday: 0 });
      console.warn("TaskNest activity history:", error.message);
    }
  }

  async function recordActivity(action, title) {
    if (!activeUserId || !activeAccessToken || !title) return;
    try {
      await activityRequest("tasknest_activity", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: activeUserId, action, task_title: String(title).slice(0, 180) })
      });
      await refreshPanels();
    } catch (error) {
      console.warn("Could not save TaskNest activity:", error.message);
    }
  }

  function currentNumber(selector) {
    const value = Number($(selector)?.textContent || 0);
    return Number.isFinite(value) ? value : 0;
  }

  function installTaskTracking() {
    if (!taskForm || !todoList) return;

    document.addEventListener("click", event => {
      const editButton = event.target.closest(".task-action:not(.delete)");
      if (editButton) {
        const row = editButton.closest(".task-item");
        editingTask = row ? {
          id: row.dataset.id,
          title: $(".task-title", row)?.textContent || ""
        } : null;
      }
      const deleteButton = event.target.closest(".task-action.delete");
      if (deleteButton) {
        const row = deleteButton.closest(".task-item");
        if (!row) return;
        const id = row.dataset.id;
        const title = $(".task-title", row)?.textContent || "";
        const before = currentNumber("#stat-total");
        window.setTimeout(() => {
          if (currentNumber("#stat-total") < before) recordActivity("deleted", title);
        }, 1200);
      }
    }, true);

    taskForm.addEventListener("submit", () => {
      const isEdit = Boolean(editingTask) || (submitTask?.textContent || "").toLowerCase().includes("save changes");
      const oldTask = editingTask;
      const newTitle = taskInput?.value.trim() || "";
      const before = currentNumber("#stat-total");
      window.setTimeout(() => {
        const after = currentNumber("#stat-total");
        if (isEdit) {
          if (oldTask && newTitle && oldTask.title !== newTitle) recordActivity("updated", newTitle);
          editingTask = null;
        } else if (newTitle && after > before) {
          recordActivity("created", newTitle);
        }
      }, 1300);
    }, true);

    const cancelButton = $("#cancel-edit");
    cancelButton?.addEventListener("click", () => { editingTask = null; });

    todoList.addEventListener("change", event => {
      const checkbox = event.target.closest(".task-check");
      if (!checkbox) return;
      const row = checkbox.closest(".task-item");
      if (!row) return;
      const title = $(".task-title", row)?.textContent || "";
      const before = currentNumber("#stat-completed");
      window.setTimeout(() => {
        const after = currentNumber("#stat-completed");
        if (after > before) recordActivity("completed", title);
        else if (after < before) recordActivity("reopened", title);
      }, 1000);
    }, true);
  }

  function setActiveSession(session) {
    if (!session?.user?.id || !session.access_token) {
      activeUserId = null;
      activeAccessToken = null;
      lastCompletedCount = null;
      lastTotalCount = null;
      return;
    }
    if (activeUserId !== session.user.id) {
      activeUserId = session.user.id;
      activeAccessToken = session.access_token;
      updateWelcome(session.user);
      lastCompletedCount = currentNumber("#stat-completed");
      lastTotalCount = currentNumber("#stat-total");
      refreshPanels();
      return;
    }
    activeAccessToken = session.access_token;
    updateWelcome(session.user);
  }

  function pollSession() {
    const session = readSession();
    const appVisible = $("#todo-app") && !$("#todo-app").hidden;
    if (session && appVisible) setActiveSession(session);
    else if (!appVisible) setActiveSession(null);
  }

  installTaskTracking();
  pollSession();
  window.setInterval(pollSession, 1500);
  window.setInterval(() => {
    if (activeUserId) refreshPanels();
  }, 60000);
  window.setInterval(() => {
    if (welcomeTitle && activeUserId) {
      const session = readSession();
      if (session?.user) updateWelcome(session.user);
    }
  }, 60000);
})();
