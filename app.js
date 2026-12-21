const STORAGE_KEY = "wrong-note-problems-v1";
const GOAL_KEY = "wrong-note-weekly-goal-v1";

const state = {
  problems: [],
  currentView: "dashboard",
  reviewQueue: [],
  reviewIndex: 0,
  reviewAnswered: false,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const elements = {
  views: $$(".view"),
  navItems: $$(".nav-item[data-view]"),
  pageTitle: $("#pageTitle"),
  navProblemCount: $("#navProblemCount"),
  totalProblemStat: $("#totalProblemStat"),
  todayReviewStat: $("#todayReviewStat"),
  masteredStat: $("#masteredStat"),
  accuracyStat: $("#accuracyStat"),
  heroReviewCount: $("#heroReviewCount"),
  recentProblemList: $("#recentProblemList"),
  subjectSummary: $("#subjectSummary"),
  libraryProblemList: $("#libraryProblemList"),
  emptyLibrary: $("#emptyLibrary"),
  libraryCount: $("#libraryCount"),
  searchInput: $("#searchInput"),
  subjectFilter: $("#subjectFilter"),
  statusFilter: $("#statusFilter"),
  problemModal: $("#problemModal"),
  problemForm: $("#problemForm"),
  modalTitle: $("#modalTitle"),
  toast: $("#toast"),
  reviewEmpty: $("#reviewEmpty"),
  reviewSession: $("#reviewSession"),
  reviewSubject: $("#reviewSubject"),
  reviewIndex: $("#reviewIndex"),
  reviewProgressBar: $("#reviewProgressBar"),
  reviewQuestion: $("#reviewQuestion"),
  reviewAnswerArea: $("#reviewAnswerArea"),
  reviewAnswer: $("#reviewAnswer"),
  reviewExplanation: $("#reviewExplanation"),
  reviewMemoBox: $("#reviewMemoBox"),
  reviewMemo: $("#reviewMemo"),
  showAnswerButton: $("#showAnswerButton"),
  reviewActions: $("#reviewActions"),
  weeklyDone: $("#weeklyDone"),
  weeklyGoal: $("#weeklyGoal"),
  weeklyProgress: $("#weeklyProgress"),
};

const difficultyLabels = {
  easy: "쉬움",
  medium: "보통",
  hard: "어려움",
};

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadProblems() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    state.problems = Array.isArray(stored) ? stored : [];
  } catch {
    state.problems = [];
  }
}

function saveProblems() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.problems));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((today - target) / 86400000);

  if (diff === 0) return "오늘";
  if (diff === 1) return "어제";
  if (diff > 1 && diff < 7) return `${diff}일 전`;
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function isSameDay(a, b) {
  const first = new Date(a);
  const second = new Date(b);
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function getReviewProblems() {
  const now = Date.now();
  return state.problems
    .filter((problem) => problem.status !== "mastered")
    .filter((problem) => !problem.nextReview || problem.nextReview <= now)
    .sort((a, b) => (a.nextReview || 0) - (b.nextReview || 0));
}

function getWeeklyReviewCount() {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset);
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);

  return state.problems.reduce((total, problem) => {
    const history = Array.isArray(problem.history) ? problem.history : [];
    return total + history.filter((entry) => {
      const time = new Date(entry.timestamp);
      return time >= monday && time < nextMonday;
    }).length;
  }, 0);
}

function getAccuracy() {
  const history = state.problems.flatMap((problem) =>
    Array.isArray(problem.history) ? problem.history : [],
  );
  if (!history.length) return 0;
  const correct = history.filter((entry) => entry.result !== "difficult").length;
  return Math.round((correct / history.length) * 100);
}

function switchView(view) {
  state.currentView = view;
  elements.views.forEach((section) => {
    section.classList.toggle("active", section.id === `${view}View`);
  });
  elements.navItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.view === view);
  });

  const titles = {
    dashboard: "오늘의 학습",
    library: "내 오답",
    review: "복습하기",
  };
  elements.pageTitle.textContent = titles[view];
  $(".sidebar").classList.remove("open");

  if (view === "library") renderLibrary();
  if (view === "review") prepareReview();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderDashboard() {
  const problems = state.problems;
  const todayReviews = problems.reduce((total, problem) => {
    const history = Array.isArray(problem.history) ? problem.history : [];
    return total + history.filter((entry) => isSameDay(entry.timestamp, Date.now())).length;
  }, 0);
  const mastered = problems.filter((problem) => problem.status === "mastered").length;
  const reviewDue = getReviewProblems().length;

  elements.navProblemCount.textContent = problems.length;
  elements.totalProblemStat.textContent = problems.length;
  elements.todayReviewStat.textContent = todayReviews;
  elements.masteredStat.textContent = mastered;
  elements.accuracyStat.textContent = `${getAccuracy()}%`;
  elements.heroReviewCount.textContent = `${reviewDue}문제`;

  const weeklyGoal = Number(localStorage.getItem(GOAL_KEY)) || 20;
  const weeklyDone = getWeeklyReviewCount();
  elements.weeklyGoal.textContent = weeklyGoal;
  elements.weeklyDone.textContent = weeklyDone;
  elements.weeklyProgress.style.width = `${Math.min((weeklyDone / weeklyGoal) * 100, 100)}%`;

  renderRecentProblems();
  renderSubjectSummary();
}

function renderRecentProblems() {
  const recent = [...state.problems]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);

  if (!recent.length) {
    elements.recentProblemList.innerHTML = `
      <div class="empty-state">
        <h3>첫 오답을 기록해 보세요</h3>
        <p>틀린 문제를 추가하면 여기에 표시됩니다.</p>
      </div>`;
    return;
  }

  elements.recentProblemList.innerHTML = recent
    .map(
      (problem) => `
      <div class="problem-row">
        <span class="problem-row-icon">N</span>
        <div>
          <h4>${escapeHtml(problem.question)}</h4>
          <p>${escapeHtml(problem.subject)} · ${formatDate(problem.createdAt)}</p>
        </div>
        <span class="difficulty-chip ${problem.difficulty}">
          ${difficultyLabels[problem.difficulty]}
        </span>
      </div>`,
    )
    .join("");
}

function renderSubjectSummary() {
  const subjectCounts = state.problems.reduce((acc, problem) => {
    acc[problem.subject] = (acc[problem.subject] || 0) + 1;
    return acc;
  }, {});

  const subjects = Object.entries(subjectCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  if (!subjects.length) {
    elements.subjectSummary.innerHTML =
      '<p class="goal-help">오답을 기록하면 과목별 학습 현황이 표시됩니다.</p>';
    return;
  }

  const maxCount = subjects[0][1];
  elements.subjectSummary.innerHTML = subjects
    .map(
      ([subject, count]) => `
      <div class="subject-item">
        <span>${escapeHtml(subject)}</span>
        <small>${count}문제</small>
        <div><i style="width:${Math.max((count / maxCount) * 100, 10)}%"></i></div>
      </div>`,
    )
    .join("");
}

function updateSubjectFilter() {
  const current = elements.subjectFilter.value;
  const subjects = [...new Set(state.problems.map((problem) => problem.subject))].sort();
  elements.subjectFilter.innerHTML =
    '<option value="all">모든 과목</option>' +
    subjects
      .map((subject) => `<option value="${escapeHtml(subject)}">${escapeHtml(subject)}</option>`)
      .join("");
  if (subjects.includes(current)) elements.subjectFilter.value = current;
}

function getFilteredProblems() {
  const query = elements.searchInput.value.trim().toLowerCase();
  const subject = elements.subjectFilter.value;
  const status = elements.statusFilter.value;

  return [...state.problems]
    .filter((problem) => {
      const searchable = [
        problem.question,
        problem.subject,
        problem.answer,
        problem.explanation,
        problem.memo,
      ]
        .join(" ")
        .toLowerCase();
      return !query || searchable.includes(query);
    })
    .filter((problem) => subject === "all" || problem.subject === subject)
    .filter((problem) => status === "all" || problem.status === status)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function renderLibrary() {
  updateSubjectFilter();
  const filtered = getFilteredProblems();
  elements.libraryCount.textContent = `${filtered.length}개의 문제`;
  elements.libraryProblemList.innerHTML = filtered
    .map(
      (problem) => `
      <article class="library-card">
        <div class="card-top">
          <span class="subject-chip">${escapeHtml(problem.subject)}</span>
          <span class="card-status ${problem.status === "mastered" ? "mastered" : ""}">
            ${problem.status === "mastered" ? "✓ 완료" : "학습 중"}
          </span>
        </div>
        <h3>${escapeHtml(problem.question)}</h3>
        <p>정답: ${escapeHtml(problem.answer)} · ${escapeHtml(problem.explanation || "해설 없음")}</p>
        <div class="card-footer">
          <span>${formatDate(problem.createdAt)} · ${difficultyLabels[problem.difficulty]}</span>
          <div class="card-actions">
            <button data-edit="${problem.id}">수정</button>
            <button data-delete="${problem.id}">삭제</button>
          </div>
        </div>
      </article>`,
    )
    .join("");

  elements.emptyLibrary.classList.toggle("hidden", filtered.length > 0);
  elements.libraryProblemList.classList.toggle("hidden", filtered.length === 0);
}

function openProblemModal(problem = null) {
  $("#problemId").value = problem?.id || "";
  $("#subjectInput").value = problem?.subject || "";
  $("#difficultyInput").value = problem?.difficulty || "medium";
  $("#questionInput").value = problem?.question || "";
  $("#wrongAnswerInput").value = problem?.wrongAnswer || "";
  $("#answerInput").value = problem?.answer || "";
  $("#explanationInput").value = problem?.explanation || "";
  $("#memoInput").value = problem?.memo || "";
  elements.modalTitle.textContent = problem ? "오답 수정" : "새 오답 추가";
  elements.problemModal.classList.remove("hidden");
  setTimeout(() => $("#subjectInput").focus(), 0);
}

function closeProblemModal() {
  elements.problemModal.classList.add("hidden");
  elements.problemForm.reset();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function handleProblemSubmit(event) {
  event.preventDefault();
  const id = $("#problemId").value;
  const existing = state.problems.find((problem) => problem.id === id);
  const data = {
    subject: $("#subjectInput").value.trim(),
    difficulty: $("#difficultyInput").value,
    question: $("#questionInput").value.trim(),
    wrongAnswer: $("#wrongAnswerInput").value.trim(),
    answer: $("#answerInput").value.trim(),
    explanation: $("#explanationInput").value.trim(),
    memo: $("#memoInput").value.trim(),
  };

  if (!data.subject || !data.question || !data.answer) {
    showToast("필수 항목을 모두 입력해 주세요.");
    return;
  }

  if (existing) {
    Object.assign(existing, data);
  } else {
    state.problems.push({
      id: makeId(),
      ...data,
      status: "learning",
      createdAt: Date.now(),
      nextReview: Date.now(),
      history: [],
    });
  }

  saveProblems();
  closeProblemModal();
  renderAll();
  showToast(existing ? "오답이 수정되었습니다." : "오답이 추가되었습니다.");
}

function deleteProblem(id) {
  const problem = state.problems.find((item) => item.id === id);
  if (!problem || !window.confirm(`"${problem.question.slice(0, 25)}…" 문제를 삭제할까요?`)) {
    return;
  }
  state.problems = state.problems.filter((item) => item.id !== id);
  saveProblems();
  renderAll();
  showToast("문제가 삭제되었습니다.");
}

function prepareReview() {
  state.reviewQueue = getReviewProblems();
  state.reviewIndex = 0;
  state.reviewAnswered = false;
  const hasProblems = state.reviewQueue.length > 0;
  elements.reviewEmpty.classList.toggle("hidden", hasProblems);
  elements.reviewSession.classList.toggle("hidden", !hasProblems);
  if (hasProblems) renderReviewProblem();
}

function renderReviewProblem() {
  const problem = state.reviewQueue[state.reviewIndex];
  if (!problem) {
    prepareReview();
    return;
  }

  state.reviewAnswered = false;
  elements.reviewSubject.textContent = problem.subject;
  elements.reviewIndex.textContent = `${state.reviewIndex + 1} / ${state.reviewQueue.length}`;
  elements.reviewProgressBar.style.width =
    `${((state.reviewIndex + 1) / state.reviewQueue.length) * 100}%`;
  elements.reviewQuestion.textContent = problem.question;
  elements.reviewAnswer.textContent = problem.answer;
  elements.reviewExplanation.textContent =
    problem.explanation || "등록된 해설이 없습니다.";
  elements.reviewMemo.textContent = problem.memo;
  elements.reviewMemoBox.classList.toggle("hidden", !problem.memo);
  elements.reviewAnswerArea.classList.add("hidden");
  elements.showAnswerButton.classList.remove("hidden");
  elements.reviewActions.classList.add("hidden");
}

function revealAnswer() {
  state.reviewAnswered = true;
  elements.reviewAnswerArea.classList.remove("hidden");
  elements.showAnswerButton.classList.add("hidden");
  elements.reviewActions.classList.remove("hidden");
}

function recordReview(result) {
  if (!state.reviewAnswered) return;
  const problem = state.reviewQueue[state.reviewIndex];
  if (!problem) return;

  const intervalDays = {
    difficult: 1,
    unsure: 2,
    easy: 7,
  };
  const nextReview = Date.now() + intervalDays[result] * 86400000;
  problem.history = Array.isArray(problem.history) ? problem.history : [];
  problem.history.push({ result, timestamp: Date.now() });
  problem.nextReview = nextReview;
  if (result === "easy" && problem.history.length >= 3) {
    problem.status = "mastered";
  }

  saveProblems();
  state.reviewIndex += 1;
  if (state.reviewIndex >= state.reviewQueue.length) {
    renderAll();
    prepareReview();
    showToast("복습 세션을 완료했습니다!");
  } else {
    renderReviewProblem();
  }
}

function renderAll() {
  renderDashboard();
  if (state.currentView === "library") renderLibrary();
}

function bindEvents() {
  elements.navItems.forEach((item) =>
    item.addEventListener("click", () => switchView(item.dataset.view)),
  );
  $$("[data-view-link]").forEach((button) =>
    button.addEventListener("click", () => switchView(button.dataset.viewLink)),
  );

  $("#addProblemButton").addEventListener("click", () => openProblemModal());
  $("#emptyAddButton").addEventListener("click", () => openProblemModal());
  $("#startReviewButton").addEventListener("click", () => switchView("review"));
  $("#focusReviewButton").addEventListener("click", () => switchView("review"));
  $("#modalClose").addEventListener("click", closeProblemModal);
  $("#modalCancel").addEventListener("click", closeProblemModal);
  elements.problemForm.addEventListener("submit", handleProblemSubmit);
  elements.problemModal.addEventListener("click", (event) => {
    if (event.target === elements.problemModal) closeProblemModal();
  });

  elements.searchInput.addEventListener("input", renderLibrary);
  elements.subjectFilter.addEventListener("change", renderLibrary);
  elements.statusFilter.addEventListener("change", renderLibrary);
  $("#clearFilters").addEventListener("click", () => {
    elements.searchInput.value = "";
    elements.subjectFilter.value = "all";
    elements.statusFilter.value = "all";
    renderLibrary();
  });

  elements.libraryProblemList.addEventListener("click", (event) => {
    const editButton = event.target.closest("[data-edit]");
    const deleteButton = event.target.closest("[data-delete]");
    if (editButton) {
      const problem = state.problems.find((item) => item.id === editButton.dataset.edit);
      openProblemModal(problem);
    }
    if (deleteButton) deleteProblem(deleteButton.dataset.delete);
  });

  elements.showAnswerButton.addEventListener("click", revealAnswer);
  $$("[data-result]").forEach((button) =>
    button.addEventListener("click", () => recordReview(button.dataset.result)),
  );

  $("#mobileMenu").addEventListener("click", () => {
    $(".sidebar").classList.toggle("open");
  });

  $("#settingsButton").addEventListener("click", () => {
    const current = Number(localStorage.getItem(GOAL_KEY)) || 20;
    const entered = window.prompt("주간 복습 목표를 입력해 주세요.", current);
    const goal = Number(entered);
    if (entered !== null && Number.isFinite(goal) && goal > 0) {
      localStorage.setItem(GOAL_KEY, String(Math.round(goal)));
      renderDashboard();
      showToast("주간 목표가 변경되었습니다.");
    }
  });

  $("#notificationButton").addEventListener("click", () => {
    const count = getReviewProblems().length;
    showToast(count ? `오늘 복습할 문제는 ${count}개입니다.` : "오늘 복습할 문제가 없습니다.");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeProblemModal();
  });
}

function init() {
  loadProblems();
  bindEvents();
  renderAll();
  switchView("dashboard");
}

init();
