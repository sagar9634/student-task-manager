/* ==========================================================================
   StudyFlow — Student Productivity Dashboard Application Logic
   100% Vanilla JavaScript, offline-first, persisted in browser LocalStorage
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "studyflow_dashboard_v1";
  const FOCUS_SECONDS = 25 * 60;
  const BREAK_SECONDS = 5 * 60;
  const POMO_RING_RADIUS = 96;
  const POMO_RING_CIRCUMFERENCE = 2 * Math.PI * POMO_RING_RADIUS;
  const PROGRESS_RING_RADIUS = 56;
  const PROGRESS_RING_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RING_RADIUS;

  // ------------------------------------------------------------------------
  // Utilities & Date Helpers
  // ------------------------------------------------------------------------
  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getWeekdayName(date = new Date()) {
    return date.toLocaleDateString(undefined, { weekday: "long" });
  }

  function formatFullDate(date = new Date()) {
    return date.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  function formatTimeMMSS(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatDurationHMS(totalSeconds) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatMinutesHuman(minutes) {
    if (!minutes || minutes <= 0) return "0m";
    if (minutes < 60) return `${minutes}m`;
    const hrs = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML;
  }

  function formatTimestamp(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // ------------------------------------------------------------------------
  // Default / Sample State & Storage Persistence
  // ------------------------------------------------------------------------
  function createSampleState() {
    const today = getLocalDateKey();
    const todayDayName = getWeekdayName();

    const subjects = [
      { id: "sub_math", name: "Mathematics", goalHours: 6, color: "#4f46e5" },
      { id: "sub_cs", name: "Computer Science", goalHours: 8, color: "#10b981" },
      { id: "sub_phys", name: "Physics", goalHours: 5, color: "#f59e0b" },
    ];

    return {
      settings: {
        theme: "light",
        studentName: "Student",
        dailyGoalMinutes: 120,
        soundEnabled: true,
      },
      tasks: [
        {
          id: "task_1",
          title: "Review Calculus integration techniques",
          priority: "high",
          dueDate: today,
          completed: false,
          completedDate: null,
          createdAt: new Date().toISOString(),
        },
        {
          id: "task_2",
          title: "Implement binary search tree lab",
          priority: "medium",
          dueDate: today,
          completed: true,
          completedDate: today,
          createdAt: new Date().toISOString(),
        },
        {
          id: "task_3",
          title: "Read Physics Chapter 4 summary",
          priority: "low",
          dueDate: "",
          completed: false,
          completedDate: null,
          createdAt: new Date().toISOString(),
        },
      ],
      subjects,
      schedules: [
        {
          id: "sch_1",
          subjectId: "sub_cs",
          day: todayDayName,
          startTime: "16:00",
          durationMinutes: 60,
          topic: "Data Structures & Algorithms Practice",
          completed: false,
        },
        {
          id: "sch_2",
          subjectId: "sub_math",
          day: todayDayName,
          startTime: "18:30",
          durationMinutes: 45,
          topic: "Calculus Problem Set",
          completed: false,
        },
      ],
      studySessions: [
        {
          id: "ses_1",
          subjectId: "sub_cs",
          durationMinutes: 25,
          date: today,
          source: "pomodoro",
          createdAt: new Date().toISOString(),
        },
      ],
      notes: [
        {
          id: "note_1",
          title: "Algorithms Quick Reference",
          tag: "Computer Science",
          content:
            "Key Time Complexities:\n- Binary Search: O(log n)\n- Merge Sort: O(n log n)\n- Hash Table Lookup: O(1) average\n\nRemember to trace edge cases: empty input, single element, and duplicates.",
          updatedAt: new Date().toISOString(),
        },
        {
          id: "note_2",
          title: "Exam Study Checklist",
          tag: "General",
          content:
            "1. Review lecture summaries\n2. Solve past paper questions under timed conditions\n3. Revisit weak topics using Pomodoro focus intervals",
          updatedAt: new Date().toISOString(),
        },
      ],
      pomodorosByDate: {
        [today]: 1,
      },
    };
  }

  function createEmptyState() {
    return {
      settings: {
        theme: "light",
        studentName: "Student",
        dailyGoalMinutes: 120,
        soundEnabled: true,
      },
      tasks: [],
      subjects: [],
      schedules: [],
      studySessions: [],
      notes: [],
      pomodorosByDate: {},
    };
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== "object") return createSampleState();

    return {
      settings: {
        theme: raw.settings?.theme === "dark" ? "dark" : "light",
        studentName: typeof raw.settings?.studentName === "string" && raw.settings.studentName.trim()
          ? raw.settings.studentName.trim()
          : "Student",
        dailyGoalMinutes: Number(raw.settings?.dailyGoalMinutes) >= 15
          ? Number(raw.settings.dailyGoalMinutes)
          : 120,
        soundEnabled: raw.settings?.soundEnabled !== false,
      },
      tasks: Array.isArray(raw.tasks) ? raw.tasks : base.tasks,
      subjects: Array.isArray(raw.subjects) ? raw.subjects : base.subjects,
      schedules: Array.isArray(raw.schedules) ? raw.schedules : base.schedules,
      studySessions: Array.isArray(raw.studySessions) ? raw.studySessions : base.studySessions,
      notes: Array.isArray(raw.notes) ? raw.notes : base.notes,
      pomodorosByDate: raw.pomodorosByDate && typeof raw.pomodorosByDate === "object"
        ? raw.pomodorosByDate
        : {},
    };
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        const sample = createSampleState();
        saveState(sample);
        return sample;
      }
      return normalizeState(JSON.parse(saved));
    } catch (error) {
      console.error("Failed to read from LocalStorage:", error);
      return createSampleState();
    }
  }

  function saveState(nextState = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      return true;
    } catch (error) {
      console.error("Failed to save to LocalStorage:", error);
      showToast("Storage error: Could not persist changes locally.", "error");
      return false;
    }
  }

  // ------------------------------------------------------------------------
  // Application State & Runtime Timers
  // ------------------------------------------------------------------------
  let state = loadState();
  let activeView = "dashboard";
  let todoStatusFilter = "all";
  let todoPriorityFilter = "all";
  let todoSearchQuery = "";
  let scheduleDayFilter = "All";
  let activeNoteId = state.notes[0]?.id || null;
  let noteSearchQuery = "";
  let noteAutosaveTimer = null;
  let confirmCallback = null;

  const stopwatch = {
    running: false,
    elapsedSeconds: 0,
    intervalId: null,
  };

  const pomodoro = {
    mode: "focus", // 'focus' | 'break'
    remainingSeconds: FOCUS_SECONDS,
    running: false,
    intervalId: null,
  };

  // ------------------------------------------------------------------------
  // DOM References
  // ------------------------------------------------------------------------
  const dom = {
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    openSidebarBtn: document.getElementById("open-sidebar-btn"),
    closeSidebarBtn: document.getElementById("close-sidebar-btn"),
    navItems: document.querySelectorAll(".nav-item[data-view]"),
    views: document.querySelectorAll(".view"),
    pageTitle: document.getElementById("page-title"),
    topbarDate: document.getElementById("topbar-date"),
    navTodoBadge: document.getElementById("nav-todo-badge"),
    navTimerPill: document.getElementById("nav-timer-pill"),
    topbarPomodoroChip: document.getElementById("topbar-pomodoro-chip"),
    topbarTimerText: document.getElementById("topbar-timer-text"),
    quickThemeBtn: document.getElementById("quick-theme-btn"),
    quickThemeLabel: document.getElementById("quick-theme-label"),

    // Dashboard
    welcomeBadge: document.getElementById("welcome-badge"),
    welcomeHeading: document.getElementById("welcome-heading"),
    welcomeDate: document.getElementById("welcome-date"),
    dashTotalTasks: document.getElementById("dash-total-tasks"),
    dashCompletedTasks: document.getElementById("dash-completed-tasks"),
    dashPendingTasks: document.getElementById("dash-pending-tasks"),
    dashStudyTime: document.getElementById("dash-study-time"),
    dashQuickTaskForm: document.getElementById("dash-quick-task-form"),
    dashQuickTaskInput: document.getElementById("dash-quick-task-input"),
    dashQuickTaskPriority: document.getElementById("dash-quick-task-priority"),
    dashTaskPreview: document.getElementById("dash-task-preview"),
    dashSchedulePreview: document.getElementById("dash-schedule-preview"),
    dashProgressFill: document.getElementById("dash-progress-fill"),
    dashProgressPct: document.getElementById("dash-progress-pct"),
    dashProgressNote: document.getElementById("dash-progress-note"),

    // To-Do
    todoForm: document.getElementById("todo-form"),
    todoTitleInput: document.getElementById("todo-title-input"),
    todoPriorityInput: document.getElementById("todo-priority-input"),
    todoDueInput: document.getElementById("todo-due-input"),
    todoFilterButtons: document.querySelectorAll("[data-todo-filter]"),
    todoPriorityFilter: document.getElementById("todo-priority-filter"),
    todoSearchInput: document.getElementById("todo-search-input"),
    todoList: document.getElementById("todo-list"),

    // Edit Task Modal
    editTaskModal: document.getElementById("edit-task-modal"),
    editTaskForm: document.getElementById("edit-task-form"),
    editTaskId: document.getElementById("edit-task-id"),
    editTaskName: document.getElementById("edit-task-name"),
    editTaskPriority: document.getElementById("edit-task-priority"),
    editTaskDue: document.getElementById("edit-task-due"),

    // Study Planner
    subjectForm: document.getElementById("subject-form"),
    subjectNameInput: document.getElementById("subject-name-input"),
    subjectGoalInput: document.getElementById("subject-goal-input"),
    subjectColorInput: document.getElementById("subject-color-input"),
    subjectsList: document.getElementById("subjects-list"),
    liveSessionSubject: document.getElementById("live-session-subject"),
    stopwatchDisplay: document.getElementById("stopwatch-display"),
    stopwatchStatus: document.getElementById("stopwatch-status"),
    stopwatchToggleBtn: document.getElementById("stopwatch-toggle-btn"),
    stopwatchSaveBtn: document.getElementById("stopwatch-save-btn"),
    manualSessionForm: document.getElementById("manual-session-form"),
    manualSessionSubject: document.getElementById("manual-session-subject"),
    manualSessionMinutes: document.getElementById("manual-session-minutes"),
    scheduleForm: document.getElementById("schedule-form"),
    scheduleSubjectInput: document.getElementById("schedule-subject-input"),
    scheduleDayInput: document.getElementById("schedule-day-input"),
    scheduleStartInput: document.getElementById("schedule-start-input"),
    scheduleDurationInput: document.getElementById("schedule-duration-input"),
    scheduleTopicInput: document.getElementById("schedule-topic-input"),
    scheduleDayFilters: document.querySelectorAll("#schedule-day-filters [data-day]"),
    scheduleList: document.getElementById("schedule-list"),
    sessionsHistoryList: document.getElementById("sessions-history-list"),

    // Notes
    newNoteBtn: document.getElementById("new-note-btn"),
    emptyNewNoteBtn: document.getElementById("empty-new-note-btn"),
    notesSearchInput: document.getElementById("notes-search-input"),
    notesList: document.getElementById("notes-list"),
    notesEmptyEditor: document.getElementById("notes-empty-editor"),
    notesEditorContainer: document.getElementById("notes-editor-container"),
    noteTagInput: document.getElementById("note-tag-input"),
    noteSaveStatus: document.getElementById("note-save-status"),
    noteUpdatedAt: document.getElementById("note-updated-at"),
    deleteNoteBtn: document.getElementById("delete-note-btn"),
    noteTitleInput: document.getElementById("note-title-input"),
    noteContentInput: document.getElementById("note-content-input"),
    noteWordCount: document.getElementById("note-word-count"),

    // Pomodoro
    modeTabs: document.querySelectorAll(".mode-tab[data-mode]"),
    pomodoroRingProgress: document.getElementById("pomodoro-ring-progress"),
    pomodoroModeLabel: document.getElementById("pomodoro-mode-label"),
    pomodoroDisplay: document.getElementById("pomodoro-display"),
    pomodoroStatusText: document.getElementById("pomodoro-status-text"),
    pomodoroStartBtn: document.getElementById("pomodoro-start-btn"),
    pomodoroPauseBtn: document.getElementById("pomodoro-pause-btn"),
    pomodoroResetBtn: document.getElementById("pomodoro-reset-btn"),
    pomoTodayCount: document.getElementById("pomo-today-count"),
    pomoTodayMinutes: document.getElementById("pomo-today-minutes"),
    pomoSubjectSelect: document.getElementById("pomo-subject-select"),
    pomoSoundToggle: document.getElementById("pomo-sound-toggle"),

    // Progress Tracker
    progressRadialFill: document.getElementById("progress-radial-fill"),
    progressCompletionPct: document.getElementById("progress-completion-pct"),
    progressCompletionDetail: document.getElementById("progress-completion-detail"),
    dailyProductivityScore: document.getElementById("daily-productivity-score"),
    dailyProductivityBar: document.getElementById("daily-productivity-bar"),
    metricTasksToday: document.getElementById("metric-tasks-today"),
    metricStudyToday: document.getElementById("metric-study-today"),
    metricPomosToday: document.getElementById("metric-pomos-today"),
    priorityBreakdown: document.getElementById("priority-breakdown"),
    weeklyChart: document.getElementById("weekly-chart"),
    subjectProgressList: document.getElementById("subject-progress-list"),

    // Settings
    themeChoiceCards: document.querySelectorAll("[data-theme-choice]"),
    profileSettingsForm: document.getElementById("profile-settings-form"),
    settingsNameInput: document.getElementById("settings-name-input"),
    settingsDailyGoalInput: document.getElementById("settings-daily-goal-input"),
    exportDataBtn: document.getElementById("export-data-btn"),
    importDataInput: document.getElementById("import-data-input"),
    resetDemoBtn: document.getElementById("reset-demo-btn"),
    clearAllDataBtn: document.getElementById("clear-all-data-btn"),

    // Confirm Modal & Toast
    confirmModal: document.getElementById("confirm-modal"),
    confirmModalTitle: document.getElementById("confirm-modal-title"),
    confirmModalMessage: document.getElementById("confirm-modal-message"),
    confirmModalOk: document.getElementById("confirm-modal-ok"),
    toastContainer: document.getElementById("toast-container"),
  };

  // ------------------------------------------------------------------------
  // Toast & Confirm Modal
  // ------------------------------------------------------------------------
  function showToast(message, type = "default") {
    const toast = document.createElement("div");
    toast.className = `toast ${type !== "default" ? `toast-${type}` : ""}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove("hidden");
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add("hidden");
  }

  function requestConfirm(title, message, onConfirm) {
    dom.confirmModalTitle.textContent = title;
    dom.confirmModalMessage.textContent = message;
    confirmCallback = onConfirm;
    openModal("confirm-modal");
  }

  // ------------------------------------------------------------------------
  // Navigation & Theme
  // ------------------------------------------------------------------------
  const VIEW_TITLES = {
    dashboard: "Dashboard",
    todos: "To-Do List",
    planner: "Study Planner",
    notes: "Notes",
    pomodoro: "Pomodoro Timer",
    progress: "Progress Tracker",
    settings: "Settings",
  };

  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    activeView = viewName;

    dom.navItems.forEach((btn) => {
      const isMatch = btn.dataset.view === viewName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    dom.views.forEach((section) => {
      section.classList.toggle("active", section.id === `view-${viewName}`);
    });

    dom.pageTitle.textContent = VIEW_TITLES[viewName];
    closeMobileSidebar();

    // Refresh view-specific visuals on switch
    if (viewName === "dashboard") renderDashboard();
    if (viewName === "progress") renderProgress();
    if (viewName === "notes") renderNotesList();
  }

  function openMobileSidebar() {
    dom.sidebar.classList.add("open");
    dom.sidebarBackdrop.classList.add("visible");
  }

  function closeMobileSidebar() {
    dom.sidebar.classList.remove("open");
    dom.sidebarBackdrop.classList.remove("visible");
  }

  function applyTheme(theme) {
    const validTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", validTheme);
    state.settings.theme = validTheme;
    saveState();

    dom.quickThemeLabel.textContent = validTheme === "dark" ? "Light Mode" : "Dark Mode";
    dom.themeChoiceCards.forEach((card) => {
      card.classList.toggle("active", card.dataset.themeChoice === validTheme);
    });
  }

  // ------------------------------------------------------------------------
  // Date & Greeting Header
  // ------------------------------------------------------------------------
  function updateHeaderDates() {
    const now = new Date();
    const formatted = formatFullDate(now);
    dom.topbarDate.textContent = formatted;
    dom.welcomeDate.textContent = formatted;

    const hour = now.getHours();
    let greeting = "Good evening";
    if (hour < 12) greeting = "Good morning";
    else if (hour < 17) greeting = "Good afternoon";

    const studentName = state.settings.studentName || "Student";
    dom.welcomeHeading.textContent = `${greeting}, ${studentName}!`;

    const pendingCount = state.tasks.filter((t) => !t.completed).length;
    dom.welcomeBadge.textContent =
      pendingCount === 0
        ? "All caught up!"
        : `${pendingCount} task${pendingCount === 1 ? "" : "s"} pending today`;
  }

  // ------------------------------------------------------------------------
  // Dashboard Rendering
  // ------------------------------------------------------------------------
  function getTodayStudyMinutes() {
    const today = getLocalDateKey();
    return state.studySessions
      .filter((s) => s.date === today)
      .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
  }

  function renderDashboard() {
    updateHeaderDates();

    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const studyMinutes = getTodayStudyMinutes();

    dom.dashTotalTasks.textContent = String(total);
    dom.dashCompletedTasks.textContent = String(completed);
    dom.dashPendingTasks.textContent = String(pending);
    dom.dashStudyTime.textContent = formatMinutesHuman(studyMinutes);
    dom.navTodoBadge.textContent = String(pending);

    // Completion bar
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    dom.dashProgressFill.style.width = `${pct}%`;
    dom.dashProgressPct.textContent = `${pct}%`;
    dom.dashProgressNote.textContent =
      total === 0
        ? "Add tasks to start tracking completion."
        : `${completed} of ${total} tasks completed overall.`;

    // Pending tasks preview (top 5, high priority first)
    const priorityRank = { high: 0, medium: 1, low: 2 };
    const pendingTasks = state.tasks
      .filter((t) => !t.completed)
      .sort((a, b) => (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1))
      .slice(0, 5);

    if (pendingTasks.length === 0) {
      dom.dashTaskPreview.innerHTML = `<li class="empty-state small-text">No pending tasks. Enjoy your momentum!</li>`;
    } else {
      dom.dashTaskPreview.innerHTML = pendingTasks
        .map(
          (t) => `
          <li class="compact-item">
            <div class="todo-left">
              <button class="todo-checkbox" data-dash-toggle-task="${escapeHtml(t.id)}" type="button" aria-label="Mark task complete"></button>
              <span class="todo-title">${escapeHtml(t.title)}</span>
            </div>
            <span class="priority-badge priority-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span>
          </li>`
        )
        .join("");
    }

    // Today's study plan preview
    const todayDay = getWeekdayName();
    const todaySchedule = state.schedules
      .filter((s) => s.day === todayDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (todaySchedule.length === 0) {
      dom.dashSchedulePreview.innerHTML = `<li class="empty-state small-text">No study blocks scheduled for ${escapeHtml(todayDay)}.</li>`;
    } else {
      dom.dashSchedulePreview.innerHTML = todaySchedule
        .slice(0, 4)
        .map((item) => {
          const subject = getSubjectById(item.subjectId);
          return `
            <li class="compact-item">
              <div>
                <div class="todo-title">${escapeHtml(item.topic)}</div>
                <div class="todo-meta">${escapeHtml(subject?.name || "General")} · ${escapeHtml(item.startTime)} (${item.durationMinutes}m)</div>
              </div>
              <span class="priority-badge ${item.completed ? "priority-low" : "priority-medium"}">
                ${item.completed ? "Done" : "Planned"}
              </span>
            </li>`;
        })
        .join("");
    }
  }

  // ------------------------------------------------------------------------
  // To-Do List Management
  // ------------------------------------------------------------------------
  function addTask(title, priority = "medium", dueDate = "") {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast("Please enter a task title.", "error");
      return false;
    }

    state.tasks.unshift({
      id: generateId("task"),
      title: cleanTitle,
      priority: ["high", "medium", "low"].includes(priority) ? priority : "medium",
      dueDate: dueDate || "",
      completed: false,
      completedDate: null,
      createdAt: new Date().toISOString(),
    });

    saveState();
    renderTodos();
    renderDashboard();
    renderProgress();
    showToast("Task added.", "success");
    return true;
  }

  function toggleTaskComplete(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.completed = !task.completed;
    task.completedDate = task.completed ? getLocalDateKey() : null;
    saveState();
    renderTodos();
    renderDashboard();
    renderProgress();
  }

  function deleteTask(taskId) {
    state.tasks = state.tasks.filter((t) => t.id !== taskId);
    saveState();
    renderTodos();
    renderDashboard();
    renderProgress();
    showToast("Task deleted.");
  }

  function openEditTaskModal(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    dom.editTaskId.value = task.id;
    dom.editTaskName.value = task.title;
    dom.editTaskPriority.value = task.priority;
    dom.editTaskDue.value = task.dueDate || "";
    openModal("edit-task-modal");
  }

  function renderTodos() {
    const filtered = state.tasks.filter((task) => {
      if (todoStatusFilter === "pending" && task.completed) return false;
      if (todoStatusFilter === "completed" && !task.completed) return false;
      if (todoPriorityFilter !== "all" && task.priority !== todoPriorityFilter) return false;
      if (todoSearchQuery && !task.title.toLowerCase().includes(todoSearchQuery.toLowerCase())) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      dom.todoList.innerHTML = `<li class="empty-state">No matching tasks found.</li>`;
      return;
    }

    dom.todoList.innerHTML = filtered
      .map((task) => {
        const dueLabel = task.dueDate ? `Due ${escapeHtml(task.dueDate)}` : "No due date";
        return `
          <li class="todo-item ${task.completed ? "completed" : ""}">
            <div class="todo-left">
              <button class="todo-checkbox ${task.completed ? "checked" : ""}" data-toggle-task="${escapeHtml(task.id)}" type="button" aria-label="Toggle task completion">
                ${
                  task.completed
                    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
                    : ""
                }
              </button>
              <div class="todo-text-wrap">
                <span class="todo-title">${escapeHtml(task.title)}</span>
                <span class="todo-meta">${dueLabel}</span>
              </div>
            </div>
            <div class="todo-right">
              <span class="priority-badge priority-${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
              <button class="icon-btn" data-edit-task="${escapeHtml(task.id)}" type="button" title="Edit task" aria-label="Edit task">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
              <button class="icon-btn" data-delete-task="${escapeHtml(task.id)}" type="button" title="Delete task" aria-label="Delete task">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </li>`;
      })
      .join("");
  }

  // ------------------------------------------------------------------------
  // Study Planner: Subjects, Schedules & Study Sessions
  // ------------------------------------------------------------------------
  function getSubjectById(subjectId) {
    return state.subjects.find((s) => s.id === subjectId) || null;
  }

  function populateSubjectSelects() {
    const selects = [
      dom.liveSessionSubject,
      dom.manualSessionSubject,
      dom.scheduleSubjectInput,
      dom.pomoSubjectSelect,
    ];

    selects.forEach((selectEl) => {
      if (!selectEl) return;
      const previous = selectEl.value;
      if (state.subjects.length === 0) {
        selectEl.innerHTML = `<option value="">General Study</option>`;
        return;
      }
      selectEl.innerHTML =
        `<option value="">General Study</option>` +
        state.subjects
          .map((sub) => `<option value="${escapeHtml(sub.id)}">${escapeHtml(sub.name)}</option>`)
          .join("");
      if (previous && state.subjects.some((s) => s.id === previous)) {
        selectEl.value = previous;
      } else if (state.subjects[0] && selectEl !== dom.pomoSubjectSelect) {
        selectEl.value = state.subjects[0].id;
      }
    });
  }

  function renderSubjects() {
    populateSubjectSelects();
    if (state.subjects.length === 0) {
      dom.subjectsList.innerHTML = `<div class="empty-state small-text">Add your study subjects to organize schedules and track progress.</div>`;
      return;
    }

    dom.subjectsList.innerHTML = state.subjects
      .map(
        (sub) => `
        <div class="subject-chip-card">
          <div class="subject-chip-info">
            <span class="subject-dot" style="background:${escapeHtml(sub.color)}"></span>
            <div>
              <div class="subject-chip-name">${escapeHtml(sub.name)}</div>
              <div class="subject-chip-goal">Goal: ${Number(sub.goalHours) || 5}h/wk</div>
            </div>
          </div>
          <button class="icon-btn" data-delete-subject="${escapeHtml(sub.id)}" type="button" title="Remove subject" aria-label="Remove subject">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>`
      )
      .join("");
  }

  function recordStudySession(subjectId, durationMinutes, source = "manual") {
    const mins = Math.max(1, Math.round(Number(durationMinutes) || 0));
    state.studySessions.unshift({
      id: generateId("ses"),
      subjectId: subjectId || "",
      durationMinutes: mins,
      date: getLocalDateKey(),
      source,
      createdAt: new Date().toISOString(),
    });
    saveState();
    renderSessionsHistory();
    renderDashboard();
    renderProgress();
  }

  function renderSchedules() {
    const items = state.schedules
      .filter((s) => scheduleDayFilter === "All" || s.day === scheduleDayFilter)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (items.length === 0) {
      dom.scheduleList.innerHTML = `<div class="empty-state">No study schedule blocks for this filter yet.</div>`;
      return;
    }

    dom.scheduleList.innerHTML = items
      .map((item) => {
        const subject = getSubjectById(item.subjectId);
        const accentColor = subject?.color || "#4f46e5";
        return `
          <div class="schedule-card ${item.completed ? "done" : ""}" style="border-left-color: ${escapeHtml(accentColor)}">
            <div class="schedule-card-top">
              <span class="schedule-day-tag">${escapeHtml(item.day)} · ${escapeHtml(item.startTime)} (${item.durationMinutes}m)</span>
              <button class="icon-btn" data-delete-schedule="${escapeHtml(item.id)}" type="button" title="Delete block" aria-label="Delete schedule block">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
            <div class="schedule-topic">${escapeHtml(item.topic)}</div>
            <div class="schedule-card-bottom">
              <span class="small-text muted-text">${escapeHtml(subject?.name || "General Study")}</span>
              <button class="${item.completed ? "btn-outline" : "btn-secondary"}" data-toggle-schedule="${escapeHtml(item.id)}" type="button">
                ${item.completed ? "Completed" : "Mark Done & Log"}
              </button>
            </div>
          </div>`;
      })
      .join("");
  }

  function renderSessionsHistory() {
    if (state.studySessions.length === 0) {
      dom.sessionsHistoryList.innerHTML = `<li class="empty-state small-text">No study sessions logged yet.</li>`;
      return;
    }

    dom.sessionsHistoryList.innerHTML = state.studySessions
      .slice(0, 12)
      .map((ses) => {
        const subject = getSubjectById(ses.subjectId);
        const sourceLabel =
          ses.source === "pomodoro"
            ? "Pomodoro"
            : ses.source === "stopwatch"
            ? "Live Timer"
            : ses.source === "schedule"
            ? "Planned Block"
            : "Manual Log";

        return `
          <li class="compact-item">
            <div>
              <div class="todo-title">${escapeHtml(subject?.name || "General Study")} · ${ses.durationMinutes} min</div>
              <div class="todo-meta">${escapeHtml(ses.date)} · ${sourceLabel}</div>
            </div>
            <button class="icon-btn" data-delete-session="${escapeHtml(ses.id)}" type="button" title="Remove log" aria-label="Remove study session log">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </li>`;
      })
      .join("");
  }

  function updateStopwatchUI() {
    dom.stopwatchDisplay.textContent = formatDurationHMS(stopwatch.elapsedSeconds);
    dom.stopwatchToggleBtn.textContent = stopwatch.running ? "Pause" : stopwatch.elapsedSeconds > 0 ? "Resume" : "Start Session";
    dom.stopwatchStatus.textContent = stopwatch.running
      ? "Session in progress..."
      : stopwatch.elapsedSeconds > 0
      ? "Paused"
      : "Ready to track";
    dom.stopwatchSaveBtn.disabled = stopwatch.elapsedSeconds === 0;
  }

  function toggleStopwatch() {
    if (stopwatch.running) {
      clearInterval(stopwatch.intervalId);
      stopwatch.running = false;
    } else {
      stopwatch.running = true;
      stopwatch.intervalId = setInterval(() => {
        stopwatch.elapsedSeconds += 1;
        updateStopwatchUI();
      }, 1000);
    }
    updateStopwatchUI();
  }

  function saveAndResetStopwatch() {
    if (stopwatch.elapsedSeconds <= 0) return;
    if (stopwatch.running) {
      clearInterval(stopwatch.intervalId);
      stopwatch.running = false;
    }
    const loggedMinutes = Math.max(1, Math.round(stopwatch.elapsedSeconds / 60));
    const subjectId = dom.liveSessionSubject.value;
    recordStudySession(subjectId, loggedMinutes, "stopwatch");
    stopwatch.elapsedSeconds = 0;
    updateStopwatchUI();
    showToast(`Logged ${loggedMinutes} min study session!`, "success");
  }

  // ------------------------------------------------------------------------
  // Notes (With Auto-Save)
  // ------------------------------------------------------------------------
  function getActiveNote() {
    return state.notes.find((n) => n.id === activeNoteId) || null;
  }

  function createNewNote() {
    const note = {
      id: generateId("note"),
      title: "",
      tag: "",
      content: "",
      updatedAt: new Date().toISOString(),
    };
    state.notes.unshift(note);
    activeNoteId = note.id;
    saveState();
    renderNotesList();
    loadActiveNoteIntoEditor();
    dom.noteTitleInput.focus();
  }

  function renderNotesList(reloadEditor = true) {
    const filtered = state.notes.filter((n) => {
      if (!noteSearchQuery) return true;
      const q = noteSearchQuery.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.tag || "").toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      dom.notesList.innerHTML = `<li class="empty-state small-text">No notes found.</li>`;
    } else {
      dom.notesList.innerHTML = filtered
        .map((n) => {
          const title = n.title.trim() || "Untitled Note";
          const preview = n.content.trim().replace(/\s+/g, " ") || "Empty note...";
          return `
            <li>
              <button class="note-list-item ${n.id === activeNoteId ? "active" : ""}" data-select-note="${escapeHtml(n.id)}" type="button">
                <div class="note-list-title">${escapeHtml(title)}</div>
                <div class="note-list-preview">${escapeHtml(preview)}</div>
              </button>
            </li>`;
        })
        .join("");
    }

    if (reloadEditor) {
      loadActiveNoteIntoEditor();
    }
  }

  function updateNoteWordCount(text) {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    dom.noteWordCount.textContent = `${words} word${words === 1 ? "" : "s"} · ${text.length} characters`;
  }

  function loadActiveNoteIntoEditor() {
    const note = getActiveNote();
    if (!note) {
      dom.notesEmptyEditor.classList.remove("hidden");
      dom.notesEditorContainer.classList.add("hidden");
      return;
    }

    dom.notesEmptyEditor.classList.add("hidden");
    dom.notesEditorContainer.classList.remove("hidden");

    dom.noteTitleInput.value = note.title;
    dom.noteTagInput.value = note.tag || "";
    dom.noteContentInput.value = note.content;
    dom.noteUpdatedAt.textContent = `Updated ${formatTimestamp(note.updatedAt)}`;
    dom.noteSaveStatus.textContent = "Saved";
    dom.noteSaveStatus.classList.remove("saving");
    updateNoteWordCount(note.content);
  }

  function persistActiveNoteImmediately() {
    const note = getActiveNote();
    if (!note) return;
    note.title = dom.noteTitleInput.value;
    note.tag = dom.noteTagInput.value.trim();
    note.content = dom.noteContentInput.value;
    note.updatedAt = new Date().toISOString();
    saveState();
    dom.noteSaveStatus.textContent = "Saved";
    dom.noteSaveStatus.classList.remove("saving");
    dom.noteUpdatedAt.textContent = `Updated ${formatTimestamp(note.updatedAt)}`;
    renderNotesList(false);
  }

  function scheduleNoteAutosave() {
    const note = getActiveNote();
    if (!note) return;
    dom.noteSaveStatus.textContent = "Saving...";
    dom.noteSaveStatus.classList.add("saving");
    updateNoteWordCount(dom.noteContentInput.value);

    if (noteAutosaveTimer) clearTimeout(noteAutosaveTimer);
    noteAutosaveTimer = setTimeout(() => {
      persistActiveNoteImmediately();
    }, 350);
  }

  // ------------------------------------------------------------------------
  // Pomodoro Timer
  // ------------------------------------------------------------------------
  function playCompletionChime() {
    if (!state.settings.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.14);
        osc.stop(ctx.currentTime + idx * 0.14 + 0.32);
      });
    } catch {
      // Audio playback blocked or unavailable; ignore gracefully
    }
  }

  function updatePomodoroUI() {
    const total = pomodoro.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
    const formatted = formatTimeMMSS(pomodoro.remainingSeconds);

    dom.pomodoroDisplay.textContent = formatted;
    dom.topbarTimerText.textContent = formatted;
    dom.navTimerPill.textContent = formatted;
    dom.navTimerPill.classList.toggle("hidden", !pomodoro.running && pomodoro.remainingSeconds === total);
    dom.topbarPomodoroChip.classList.toggle("running", pomodoro.running);

    const progressFraction = pomodoro.remainingSeconds / total;
    dom.pomodoroRingProgress.style.strokeDasharray = String(POMO_RING_CIRCUMFERENCE);
    dom.pomodoroRingProgress.style.strokeDashoffset = String(
      POMO_RING_CIRCUMFERENCE * (1 - progressFraction)
    );
    dom.pomodoroRingProgress.style.stroke =
      pomodoro.mode === "focus" ? "var(--accent)" : "var(--success)";

    dom.pomodoroModeLabel.textContent =
      pomodoro.mode === "focus" ? "Focus Session" : "Short Break";

    dom.pomodoroStartBtn.disabled = pomodoro.running;
    dom.pomodoroPauseBtn.disabled = !pomodoro.running;
    dom.pomodoroStartBtn.textContent =
      pomodoro.remainingSeconds < total && !pomodoro.running ? "Resume" : "Start";

    if (pomodoro.running) {
      dom.pomodoroStatusText.textContent =
        pomodoro.mode === "focus" ? "Stay focused..." : "Relax and recharge...";
    } else if (pomodoro.remainingSeconds === total) {
      dom.pomodoroStatusText.textContent = "Ready to begin";
    } else {
      dom.pomodoroStatusText.textContent = "Paused";
    }

    const today = getLocalDateKey();
    const todayPomos = Number(state.pomodorosByDate[today]) || 0;
    dom.pomoTodayCount.textContent = String(todayPomos);
    dom.pomoTodayMinutes.textContent = formatMinutesHuman(todayPomos * 25);
  }

  function setPomodoroMode(mode) {
    pausePomodoro();
    pomodoro.mode = mode === "break" ? "break" : "focus";
    pomodoro.remainingSeconds = pomodoro.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;

    dom.modeTabs.forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.mode === pomodoro.mode);
    });
    updatePomodoroUI();
  }

  function startPomodoro() {
    if (pomodoro.running) return;
    pomodoro.running = true;
    pomodoro.intervalId = setInterval(() => {
      if (pomodoro.remainingSeconds > 0) {
        pomodoro.remainingSeconds -= 1;
        updatePomodoroUI();
        return;
      }

      // Interval completed
      clearInterval(pomodoro.intervalId);
      pomodoro.running = false;
      playCompletionChime();

      if (pomodoro.mode === "focus") {
        const today = getLocalDateKey();
        state.pomodorosByDate[today] = (Number(state.pomodorosByDate[today]) || 0) + 1;
        recordStudySession(dom.pomoSubjectSelect.value, 25, "pomodoro");
        showToast("Focus session complete! 25m logged.", "success");
        setPomodoroMode("break");
      } else {
        showToast("Break finished! Ready for next focus session.", "success");
        setPomodoroMode("focus");
      }
    }, 1000);
    updatePomodoroUI();
  }

  function pausePomodoro() {
    if (pomodoro.intervalId) {
      clearInterval(pomodoro.intervalId);
      pomodoro.intervalId = null;
    }
    pomodoro.running = false;
    updatePomodoroUI();
  }

  function resetPomodoro() {
    pausePomodoro();
    pomodoro.remainingSeconds = pomodoro.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
    updatePomodoroUI();
  }

  // ------------------------------------------------------------------------
  // Progress Tracker
  // ------------------------------------------------------------------------
  function renderProgress() {
    const totalTasks = state.tasks.length;
    const completedTasks = state.tasks.filter((t) => t.completed).length;
    const pct = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    dom.progressRadialFill.style.strokeDasharray = String(PROGRESS_RING_CIRCUMFERENCE);
    dom.progressRadialFill.style.strokeDashoffset = String(
      PROGRESS_RING_CIRCUMFERENCE * (1 - pct / 100)
    );
    dom.progressCompletionPct.textContent = `${pct}%`;
    dom.progressCompletionDetail.textContent = `${completedTasks} of ${totalTasks} tasks completed`;

    // Today's productivity score (0 - 100)
    const today = getLocalDateKey();
    const tasksDoneToday = state.tasks.filter((t) => t.completed && t.completedDate === today).length;
    const studyMinsToday = getTodayStudyMinutes();
    const pomosToday = Number(state.pomodorosByDate[today]) || 0;
    const goalMins = Math.max(15, Number(state.settings.dailyGoalMinutes) || 120);

    // 60 points from study goal progress + 40 points from up to 4 tasks completed today
    const studyPoints = Math.min(60, Math.round((studyMinsToday / goalMins) * 60));
    const taskPoints = Math.min(40, tasksDoneToday * 10);
    const dailyScore = Math.min(100, studyPoints + taskPoints);

    dom.dailyProductivityScore.textContent = String(dailyScore);
    dom.dailyProductivityBar.style.width = `${dailyScore}%`;
    dom.metricTasksToday.textContent = String(tasksDoneToday);
    dom.metricStudyToday.textContent = `${studyMinsToday} min`;
    dom.metricPomosToday.textContent = String(pomosToday);

    // Priority breakdown
    const priorities = [
      { key: "high", label: "High Priority" },
      { key: "medium", label: "Medium Priority" },
      { key: "low", label: "Low Priority" },
    ];
    dom.priorityBreakdown.innerHTML = priorities
      .map((p) => {
        const subset = state.tasks.filter((t) => t.priority === p.key);
        const done = subset.filter((t) => t.completed).length;
        const pPct = subset.length === 0 ? 0 : Math.round((done / subset.length) * 100);
        return `
          <div class="breakdown-row">
            <div class="breakdown-label-row">
              <span>${p.label}</span>
              <span class="muted-text">${done}/${subset.length} (${pPct}%)</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width: ${pPct}%"></div>
            </div>
          </div>`;
      })
      .join("");

    // 7-day productivity chart
    const days = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = getLocalDateKey(d);
      const dayLabel = d.toLocaleDateString(undefined, { weekday: "short" });
      const dayStudy = state.studySessions
        .filter((s) => s.date === key)
        .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
      const dayTasks = state.tasks.filter((t) => t.completed && t.completedDate === key).length;
      const activityScore = dayStudy + dayTasks * 15;
      days.push({ key, dayLabel, dayStudy, dayTasks, activityScore });
    }

    const maxScore = Math.max(60, ...days.map((d) => d.activityScore));
    dom.weeklyChart.innerHTML = days
      .map((d) => {
        const heightPct = Math.round((d.activityScore / maxScore) * 100);
        const tooltip = `${d.dayLabel}: ${d.dayStudy}m study, ${d.dayTasks} tasks`;
        return `
          <div class="chart-col" title="${escapeHtml(tooltip)}">
            <span class="chart-val">${d.dayStudy}m</span>
            <div class="chart-bar-wrap">
              <div class="chart-bar" style="height: ${Math.max(4, heightPct)}%"></div>
            </div>
            <span class="chart-day">${escapeHtml(d.dayLabel)}</span>
          </div>`;
      })
      .join("");

    // Subject study progress
    if (state.subjects.length === 0) {
      dom.subjectProgressList.innerHTML = `<div class="empty-state small-text">Add subjects in Study Planner to see per-subject progress.</div>`;
    } else {
      dom.subjectProgressList.innerHTML = state.subjects
        .map((sub) => {
          const loggedMins = state.studySessions
            .filter((s) => s.subjectId === sub.id)
            .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
          const goalMins = (Number(sub.goalHours) || 5) * 60;
          const sPct = Math.min(100, Math.round((loggedMins / goalMins) * 100));
          return `
            <div class="breakdown-row">
              <div class="breakdown-label-row">
                <span>${escapeHtml(sub.name)}</span>
                <span class="muted-text">${formatMinutesHuman(loggedMins)} / ${sub.goalHours}h (${sPct}%)</span>
              </div>
              <div class="progress-bar-track">
                <div class="progress-bar-fill" style="width: ${sPct}%; background: ${escapeHtml(sub.color)}"></div>
              </div>
            </div>`;
        })
        .join("");
    }
  }

  // ------------------------------------------------------------------------
  // Settings & Data Import/Export
  // ------------------------------------------------------------------------
  function syncSettingsUI() {
    dom.settingsNameInput.value = state.settings.studentName || "Student";
    dom.settingsDailyGoalInput.value = String(state.settings.dailyGoalMinutes || 120);
    dom.pomoSoundToggle.checked = state.settings.soundEnabled !== false;
  }

  function exportBackup() {
    try {
      const payload = JSON.stringify(state, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `studyflow-backup-${getLocalDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Backup exported!", "success");
    } catch (error) {
      console.error(error);
      showToast("Failed to export backup.", "error");
    }
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        state = normalizeState(parsed);
        saveState();
        activeNoteId = state.notes[0]?.id || null;
        renderAll();
        showToast("Backup restored successfully!", "success");
      } catch (error) {
        console.error(error);
        showToast("Invalid backup JSON file.", "error");
      }
    };
    reader.onerror = () => {
      showToast("Could not read selected file.", "error");
    };
    reader.readAsText(file);
  }

  // ------------------------------------------------------------------------
  // Event Binding
  // ------------------------------------------------------------------------
  function bindEvents() {
    // Navigation & Sidebar
    dom.navItems.forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.jump));
    });

    dom.topbarPomodoroChip.addEventListener("click", () => switchView("pomodoro"));
    dom.openSidebarBtn.addEventListener("click", openMobileSidebar);
    dom.closeSidebarBtn.addEventListener("click", closeMobileSidebar);
    dom.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

    // Quick theme toggle & settings theme cards
    dom.quickThemeBtn.addEventListener("click", () => {
      applyTheme(state.settings.theme === "dark" ? "light" : "dark");
    });
    dom.themeChoiceCards.forEach((card) => {
      card.addEventListener("click", () => applyTheme(card.dataset.themeChoice));
    });

    // Dashboard quick task
    dom.dashQuickTaskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (addTask(dom.dashQuickTaskInput.value, dom.dashQuickTaskPriority.value)) {
        dom.dashQuickTaskInput.value = "";
      }
    });

    dom.dashTaskPreview.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-dash-toggle-task]");
      if (toggleBtn) toggleTaskComplete(toggleBtn.dataset.dashToggleTask);
    });

    // To-Do form & filters
    dom.todoForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (addTask(dom.todoTitleInput.value, dom.todoPriorityInput.value, dom.todoDueInput.value)) {
        dom.todoTitleInput.value = "";
        dom.todoDueInput.value = "";
      }
    });

    dom.todoFilterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        todoStatusFilter = btn.dataset.todoFilter;
        dom.todoFilterButtons.forEach((b) => b.classList.toggle("active", b === btn));
        renderTodos();
      });
    });

    dom.todoPriorityFilter.addEventListener("change", () => {
      todoPriorityFilter = dom.todoPriorityFilter.value;
      renderTodos();
    });

    dom.todoSearchInput.addEventListener("input", () => {
      todoSearchQuery = dom.todoSearchInput.value.trim();
      renderTodos();
    });

    dom.todoList.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-toggle-task]");
      if (toggleBtn) return toggleTaskComplete(toggleBtn.dataset.toggleTask);

      const editBtn = e.target.closest("[data-edit-task]");
      if (editBtn) return openEditTaskModal(editBtn.dataset.editTask);

      const delBtn = e.target.closest("[data-delete-task]");
      if (delBtn) return deleteTask(delBtn.dataset.deleteTask);
    });

    // Edit Task Modal Submit
    dom.editTaskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const task = state.tasks.find((t) => t.id === dom.editTaskId.value);
      const newTitle = dom.editTaskName.value.trim();
      if (!task || !newTitle) {
        showToast("Task title cannot be empty.", "error");
        return;
      }
      task.title = newTitle;
      task.priority = dom.editTaskPriority.value;
      task.dueDate = dom.editTaskDue.value || "";
      saveState();
      closeModal("edit-task-modal");
      renderTodos();
      renderDashboard();
      renderProgress();
      showToast("Task updated.", "success");
    });

    // Study Planner: Subjects
    dom.subjectForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = dom.subjectNameInput.value.trim();
      const goalHours = Math.max(1, Math.min(80, Number(dom.subjectGoalInput.value) || 5));
      const color = dom.subjectColorInput.value || "#4f46e5";
      if (!name) {
        showToast("Please enter a subject name.", "error");
        return;
      }
      state.subjects.push({ id: generateId("sub"), name, goalHours, color });
      saveState();
      dom.subjectNameInput.value = "";
      renderSubjects();
      renderSchedules();
      renderProgress();
      showToast("Subject added.", "success");
    });

    dom.subjectsList.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-delete-subject]");
      if (!delBtn) return;
      const id = delBtn.dataset.deleteSubject;
      state.subjects = state.subjects.filter((s) => s.id !== id);
      saveState();
      renderSubjects();
      renderSchedules();
      renderProgress();
      showToast("Subject removed.");
    });

    // Study Planner: Live Stopwatch & Manual Log
    dom.stopwatchToggleBtn.addEventListener("click", toggleStopwatch);
    dom.stopwatchSaveBtn.addEventListener("click", saveAndResetStopwatch);

    dom.manualSessionForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const mins = Number(dom.manualSessionMinutes.value);
      if (!mins || mins < 1) {
        showToast("Enter valid minutes (1 or more).", "error");
        return;
      }
      recordStudySession(dom.manualSessionSubject.value, mins, "manual");
      showToast(`Logged ${mins} minutes of study.`, "success");
    });

    // Study Planner: Schedules
    dom.scheduleForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const topic = dom.scheduleTopicInput.value.trim();
      const durationMinutes = Math.max(10, Number(dom.scheduleDurationInput.value) || 60);
      if (!topic) {
        showToast("Please enter a study topic.", "error");
        return;
      }
      state.schedules.push({
        id: generateId("sch"),
        subjectId: dom.scheduleSubjectInput.value,
        day: dom.scheduleDayInput.value,
        startTime: dom.scheduleStartInput.value || "16:00",
        durationMinutes,
        topic,
        completed: false,
      });
      saveState();
      dom.scheduleTopicInput.value = "";
      renderSchedules();
      renderDashboard();
      showToast("Study block scheduled.", "success");
    });

    dom.scheduleDayFilters.forEach((btn) => {
      btn.addEventListener("click", () => {
        scheduleDayFilter = btn.dataset.day;
        dom.scheduleDayFilters.forEach((b) => b.classList.toggle("active", b === btn));
        renderSchedules();
      });
    });

    dom.scheduleList.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-toggle-schedule]");
      if (toggleBtn) {
        const block = state.schedules.find((s) => s.id === toggleBtn.dataset.toggleSchedule);
        if (!block) return;
        block.completed = !block.completed;
        if (block.completed) {
          recordStudySession(block.subjectId, block.durationMinutes, "schedule");
          showToast(`Completed & logged ${block.durationMinutes}m!`, "success");
        } else {
          saveState();
        }
        renderSchedules();
        renderDashboard();
        return;
      }

      const delBtn = e.target.closest("[data-delete-schedule]");
      if (delBtn) {
        state.schedules = state.schedules.filter((s) => s.id !== delBtn.dataset.deleteSchedule);
        saveState();
        renderSchedules();
        renderDashboard();
        showToast("Study block deleted.");
      }
    });

    dom.sessionsHistoryList.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-delete-session]");
      if (!delBtn) return;
      state.studySessions = state.studySessions.filter((s) => s.id !== delBtn.dataset.deleteSession);
      saveState();
      renderSessionsHistory();
      renderDashboard();
      renderProgress();
    });

    // Notes
    dom.newNoteBtn.addEventListener("click", createNewNote);
    dom.emptyNewNoteBtn.addEventListener("click", createNewNote);

    dom.notesSearchInput.addEventListener("input", () => {
      noteSearchQuery = dom.notesSearchInput.value.trim();
      renderNotesList();
    });

    dom.notesList.addEventListener("click", (e) => {
      const item = e.target.closest("[data-select-note]");
      if (!item) return;
      if (noteAutosaveTimer) {
        clearTimeout(noteAutosaveTimer);
        persistActiveNoteImmediately();
      }
      activeNoteId = item.dataset.selectNote;
      renderNotesList();
    });

    [dom.noteTitleInput, dom.noteTagInput, dom.noteContentInput].forEach((field) => {
      field.addEventListener("input", scheduleNoteAutosave);
      field.addEventListener("blur", () => {
        if (noteAutosaveTimer) {
          clearTimeout(noteAutosaveTimer);
          noteAutosaveTimer = null;
          persistActiveNoteImmediately();
        }
      });
    });

    dom.deleteNoteBtn.addEventListener("click", () => {
      if (!activeNoteId) return;
      requestConfirm("Delete Note", "Are you sure you want to delete this note? This cannot be undone.", () => {
        state.notes = state.notes.filter((n) => n.id !== activeNoteId);
        activeNoteId = state.notes[0]?.id || null;
        saveState();
        renderNotesList();
        showToast("Note deleted.");
      });
    });

    // Pomodoro
    dom.modeTabs.forEach((tab) => {
      tab.addEventListener("click", () => setPomodoroMode(tab.dataset.mode));
    });
    dom.pomodoroStartBtn.addEventListener("click", startPomodoro);
    dom.pomodoroPauseBtn.addEventListener("click", pausePomodoro);
    dom.pomodoroResetBtn.addEventListener("click", resetPomodoro);

    dom.pomoSoundToggle.addEventListener("change", () => {
      state.settings.soundEnabled = dom.pomoSoundToggle.checked;
      saveState();
    });

    // Settings
    dom.profileSettingsForm.addEventListener("submit", (e) => {
      e.preventDefault();
      state.settings.studentName = dom.settingsNameInput.value.trim() || "Student";
      state.settings.dailyGoalMinutes = Math.max(
        15,
        Math.min(720, Number(dom.settingsDailyGoalInput.value) || 120)
      );
      saveState();
      updateHeaderDates();
      renderProgress();
      showToast("Preferences saved.", "success");
    });

    dom.exportDataBtn.addEventListener("click", exportBackup);
    dom.importDataInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      importBackup(file);
      e.target.value = "";
    });

    dom.resetDemoBtn.addEventListener("click", () => {
      requestConfirm(
        "Load Sample Data",
        "Replace current data with sample student tasks, subjects, and notes?",
        () => {
          const currentTheme = state.settings.theme;
          state = createSampleState();
          state.settings.theme = currentTheme;
          saveState();
          activeNoteId = state.notes[0]?.id || null;
          renderAll();
          showToast("Sample data loaded.", "success");
        }
      );
    });

    dom.clearAllDataBtn.addEventListener("click", () => {
      requestConfirm(
        "Clear All Data",
        "This will erase all tasks, notes, schedules, and study history stored locally.",
        () => {
          const currentTheme = state.settings.theme;
          state = createEmptyState();
          state.settings.theme = currentTheme;
          saveState();
          activeNoteId = null;
          renderAll();
          showToast("All local data cleared.");
        }
      );
    });

    // Modal closing & confirmation
    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    });

    dom.confirmModalOk.addEventListener("click", () => {
      closeModal("confirm-modal");
      if (typeof confirmCallback === "function") {
        const fn = confirmCallback;
        confirmCallback = null;
        fn();
      }
    });
  }

  // ------------------------------------------------------------------------
  // Initialization
  // ------------------------------------------------------------------------
  function renderAll() {
    applyTheme(state.settings.theme);
    syncSettingsUI();
    renderDashboard();
    renderTodos();
    renderSubjects();
    renderSchedules();
    renderSessionsHistory();
    renderNotesList();
    updateStopwatchUI();
    updatePomodoroUI();
    renderProgress();
  }

  function init() {
    // Set default schedule day select to today
    const todayDay = getWeekdayName();
    if ([...dom.scheduleDayInput.options].some((opt) => opt.value === todayDay)) {
      dom.scheduleDayInput.value = todayDay;
    }

    bindEvents();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
