// Основная логика PWA-приложения «Турник Дома»

(function () {
  const {
    CATEGORIES,
    LEVELS,
    EXERCISES,
    EXERCISE_MAP,
    PROGRAMS,
    QUICK_WORKOUTS,
    buildLadderWorkout
  } = window.APP_DATA;

  const STORAGE_KEY = 'turnik_doma_state_v1';

  const DEFAULT_STATE = {
    settings: {
      theme: 'dark',
      weeklyGoal: 4,
      defaultRest: 75,
      readySeconds: 6,
      sound: true,
      voice: false,
      vibration: true
    },
    profile: {
      weightKg: '',
      heightCm: ''
    },
    coach: {
      onboarded: false,
      goal: 'pullups',
      startMaxPullups: 0,
      intensityScale: 1.0,
      restBonusSec: 0,
      lastFeedback: ''
    },
    prMaxPullups: 0,
    activeProgramId: 'zero_to_10',
    programProgress: {}, // { programId: [1, 2, ...] }
    history: [], // [{ id, dateKey, timestamp, title, durationSec, totalReps, pullupReps, kcal, setsDone, feeling, note, programId, dayNum }]
    customWorkouts: [] // [{ id, title, items: [{ id, sets, target, rest }] }]
  };

  let state = loadState();
  let currentTab = 'workouts';
  let exFilterCategory = 'all';
  let exSearchQuery = '';
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let wakeLockSentinel = null;

  // Состояние конструктора тренировок
  let builderDraft = null;

  // Состояние плеера
  let player = null;
  let playerTickId = null;

  // --- Утилиты ---
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredCloneFallback(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredCloneFallback(DEFAULT_STATE),
        ...parsed,
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
        profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
        coach: { ...DEFAULT_STATE.coach, ...(parsed.coach || {}) },
        programProgress: parsed.programProgress || {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        customWorkouts: Array.isArray(parsed.customWorkouts) ? parsed.customWorkouts : []
      };
    } catch (_) {
      return structuredCloneFallback(DEFAULT_STATE);
    }
  }

  function structuredCloneFallback(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLocalDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatSeconds(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}:${String(r).padStart(2, '0')}` : `${r}с`;
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function formatDurationMinutes(sec) {
    const mins = Math.max(1, Math.round(sec / 60));
    return `${mins} мин`;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  function applyTheme() {
    const theme = state.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#f3f6fb' : '#0b0f17');
    }
  }

  function syncSoundSettings() {
    window.SOUND_ENGINE.configure({
      sound: state.settings.sound,
      voice: state.settings.voice,
      vibration: state.settings.vibration
    });
  }

  // --- Подсчёт статистики и серий ---
  function getUniqueWorkoutDaysSet() {
    const set = new Set();
    state.history.forEach(item => {
      if (item.dateKey) set.add(item.dateKey);
    });
    return set;
  }

  function computeStreak() {
    const days = getUniqueWorkoutDaysSet();
    if (days.size === 0) return 0;
    const cursor = new Date();
    const todayKey = getLocalDateKey(cursor);
    if (!days.has(todayKey)) {
      cursor.setDate(cursor.getDate() - 1);
      if (!days.has(getLocalDateKey(cursor))) return 0;
    }
    let streak = 0;
    while (days.has(getLocalDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function getCurrentWeekInfo() {
    const now = new Date();
    const dayOfWeek = (now.getDay() + 6) % 7; // 0 = Пн ... 6 = Вс
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek);
    monday.setHours(0, 0, 0, 0);

    const workoutDays = getUniqueWorkoutDaysSet();
    const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const todayKey = getLocalDateKey(now);
    const result = [];
    let countThisWeek = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = getLocalDateKey(d);
      const done = workoutDays.has(key);
      if (done) countThisWeek++;
      result.push({
        label: labels[i],
        dayNum: d.getDate(),
        key,
        done,
        isToday: key === todayKey
      });
    }
    return { days: result, countThisWeek };
  }

  function estimateWorkoutMinutes(items) {
    let totalSec = 20;
    items.forEach(item => {
      const ex = EXERCISE_MAP[item.id];
      if (!ex) return;
      const sets = item.sets || 1;
      const workSec = ex.type === 'time' ? item.target : Math.max(12, item.target * 3.5);
      const restSec = item.rest != null ? item.rest : state.settings.defaultRest;
      totalSec += sets * workSec + Math.max(0, sets - 1) * restSec + restSec;
    });
    return Math.max(3, Math.round(totalSec / 60));
  }

  function getNextProgramDay(program) {
    const completed = state.programProgress[program.id] || [];
    for (const d of program.days) {
      if (!completed.includes(d.day)) return d;
    }
    return program.days[0];
  }

  // --- Модальные окна ---
  function openModal(title, htmlContent) {
    document.getElementById('modalTitle').textContent = title;
    const body = document.getElementById('modalBody');
    body.innerHTML = htmlContent;
    body.scrollTop = 0;
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalBody').innerHTML = '';
  }

  // --- Рендер шапки ---
  function renderHeader() {
    const streak = computeStreak();
    document.getElementById('headerStreak').textContent = String(streak);
    const totalCount = state.history.length;
    const sub = totalCount > 0
      ? `Выполнено тренировок: ${totalCount}`
      : 'Турник + всё тело · офлайн';
    document.getElementById('headerSubtitle').textContent = sub;
  }

  // --- ЛИЧНЫЙ АДАПТИВНЫЙ ТРЕНЕР ---
  function adaptWorkoutItems(items) {
    const c = state.coach || DEFAULT_STATE.coach;
    const scale = Math.max(0.75, Math.min(1.45, Number(c.intensityScale) || 1));
    const restBonus = Number(c.restBonusSec) || 0;
    const beginnerNoPullups = c.onboarded && c.startMaxPullups === 0 && state.prMaxPullups === 0;

    return items.map(raw => {
      let id = raw.id;
      let note = raw.note || '';
      if (beginnerNoPullups && (id === 'classic_pullups' || id === 'wide_pullups')) {
        id = 'negative_pullups';
        note = note ? `${note} · облегчено` : 'Заменено на негативные под ваш старт';
      }
      const ex = EXERCISE_MAP[id];
      const baseTarget = raw.target || (ex ? ex.defaultTarget : 8);
      const isWarmup = ex && ex.category === 'warmup';
      const scaledTarget = isWarmup
        ? baseTarget
        : Math.max(ex && ex.type === 'time' ? 10 : 2, Math.round(baseTarget * scale));
      const baseRest = raw.rest != null ? raw.rest : state.settings.defaultRest;
      const scaledRest = isWarmup ? baseRest : Math.max(20, Math.min(180, baseRest + restBonus));

      return {
        ...raw,
        id,
        target: scaledTarget,
        rest: scaledRest,
        note
      };
    });
  }

  function buildCoachRecommendation() {
    const c = state.coach || DEFAULT_STATE.coach;
    const activeProgram = PROGRAMS.find(p => p.id === state.activeProgramId) || PROGRAMS[0];
    const nextDay = getNextProgramDay(activeProgram);
    const todayKey = getLocalDateKey();
    const trainedToday = state.history.some(h => h.dateKey === todayKey);

    if (!c.onboarded) {
      return {
        mode: 'onboard',
        badge: 'Личный тренер',
        title: 'С чего начать? Подберу план за 20 секунд',
        desc: 'Ответь на 3 простых вопроса о своём уровне и целях — я сам выберу стартовую программу, подстрою повторения и буду вести тебя день за днём.',
        primaryLabel: '🎯 Подобрать план под меня',
        secondaryLabel: `Или начать День ${nextDay.day}`,
        workout: {
          title: `${activeProgram.title} · День ${nextDay.day}`,
          subtitle: nextDay.title,
          programId: activeProgram.id,
          dayNum: nextDay.day,
          items: adaptWorkoutItems(structuredCloneFallback(nextDay.items))
        }
      };
    }

    if (trainedToday) {
      const feetW = QUICK_WORKOUTS.find(q => q.id === 'quick_feet') || QUICK_WORKOUTS[0];
      return {
        mode: 'recovery',
        badge: 'План на сегодня выполнен ✓',
        title: 'Основная тренировка уже позади!',
        desc: 'Мышцы растут во время восстановления. На сегодня достаточно, но если хочется лёгкого тонуса — сделай 10-минутную профилактику для ступней и икр.',
        primaryLabel: '🦶 Лёгкая для ступней (10 мин)',
        secondaryLabel: 'Настроить план',
        workout: {
          title: feetW.title,
          subtitle: feetW.description,
          items: structuredCloneFallback(feetW.items)
        }
      };
    }

    // Проверяем паузу с последней тренировки
    let daysSinceLast = null;
    if (state.history.length > 0 && state.history[0].timestamp) {
      daysSinceLast = Math.floor((Date.now() - state.history[0].timestamp) / 86400000);
    }

    const adaptedItems = adaptWorkoutItems(structuredCloneFallback(nextDay.items));
    const est = estimateWorkoutMinutes(adaptedItems);
    let reason = `Курс «${activeProgram.title}» · ~${est} мин. ${nextDay.focus}.`;
    if (daysSinceLast != null && daysSinceLast >= 3) {
      reason = `Пауза ${daysSinceLast} дн. — отличное время мягко вернуться! ${reason}`;
    } else if (state.history.length === 0) {
      reason = `Твой персональный старт: ~${est} мин, спокойный темп и техника. ${nextDay.focus}.`;
    }

    // Если вчера была тяжёлая тренировка на подтягивания — предложим альтернативу «Ноги + Ступни»
    const lastHist = state.history[0];
    const altLegs = QUICK_WORKOUTS.find(q => q.id === 'quick_legs');
    let altHint = '';
    if (lastHist && daysSinceLast === 1 && (lastHist.pullupReps || 0) >= 15 && activeProgram.id !== 'legs_and_feet') {
      altHint = 'Вчера хорошо поработал верх тела — сегодня можешь продолжить план или разгрузить спину тренировкой ног.';
    }

    return {
      mode: 'ready',
      badge: 'Твой план на сегодня',
      title: `День ${nextDay.day}: ${nextDay.title}`,
      desc: altHint ? `${altHint} ${reason}` : reason,
      primaryLabel: `▶ Начать День ${nextDay.day} (~${est} мин)`,
      secondaryLabel: 'Изменить цель',
      altWorkout: altHint && altLegs ? {
        title: altLegs.title,
        subtitle: altLegs.description,
        items: adaptWorkoutItems(structuredCloneFallback(altLegs.items))
      } : null,
      workout: {
        title: `${activeProgram.title} · День ${nextDay.day}`,
        subtitle: nextDay.title,
        programId: activeProgram.id,
        dayNum: nextDay.day,
        items: adaptedItems
      }
    };
  }

  function openCoachWizardModal() {
    const draft = {
      startMaxPullups: state.coach.onboarded ? state.coach.startMaxPullups : 0,
      goal: state.coach.goal || 'fullbody',
      weeklyGoal: state.settings.weeklyGoal || 3
    };

    function renderQuiz() {
      const maxOpts = [
        { val: 0, title: '0 раз', sub: 'Только начинаю / сложно' },
        { val: 3, title: '1–5 раз', sub: 'Начальная база' },
        { val: 8, title: '6–12 раз', sub: 'Уверенный средний' },
        { val: 15, title: '13+ раз', sub: 'Продвинутый уровень' }
      ];
      const goalOpts = [
        { val: 'fullbody', title: '🔥 Всё тело дома', sub: 'Турник + отжимания + ноги + ступни' },
        { val: 'pullups', title: '💪 Прогресс в подтягиваниях', sub: 'Увеличить максимум и силу спины' },
        { val: 'legs_feet', title: '🦵 Ноги, колени и ступни', sub: 'Бёдра, ягодицы, икры и свод стопы' },
        { val: 'core', title: '🧱 Пресс, рельеф и тонус', sub: 'Кор + сбалансированные нагрузки' }
      ];
      const freqOpts = [
        { val: 3, title: '3 раза в неделю', sub: 'Оптимально для старта' },
        { val: 4, title: '4 раза в неделю', sub: 'Быстрый прогресс' },
        { val: 5, title: '5 раз в неделю', sub: 'Активный режим' }
      ];

      openModal('Личный тренер · Подбор плана', `
        <p style="margin:0 0 14px;font-size:0.85rem;color:var(--text-muted)">
          Ответь на 3 вопроса — приложение само выберет программу и будет автоматически подстраивать повторения и отдых после каждой тренировки.
        </p>

        <div class="quiz-group">
          <p class="quiz-question">1. Сколько чистых подтягиваний ты сейчас делаешь за 1 подход?</p>
          <div class="quiz-options">
            ${maxOpts.map(o => `
              <button class="quiz-opt ${draft.startMaxPullups === o.val ? 'selected' : ''}" data-q-max="${o.val}" type="button">
                ${o.title}<span>${o.sub}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="quiz-group">
          <p class="quiz-question">2. Что сейчас важнее всего?</p>
          <div class="quiz-options single-col">
            ${goalOpts.map(o => `
              <button class="quiz-opt ${draft.goal === o.val ? 'selected' : ''}" data-q-goal="${o.val}" type="button">
                ${o.title}<span>${o.sub}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="quiz-group">
          <p class="quiz-question">3. Сколько раз в неделю готов заниматься?</p>
          <div class="quiz-options">
            ${freqOpts.map(o => `
              <button class="quiz-opt ${draft.weeklyGoal === o.val ? 'selected' : ''}" data-q-freq="${o.val}" type="button">
                ${o.title}<span>${o.sub}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <button class="btn btn-primary btn-full" id="saveCoachQuizBtn" type="button">
          ✓ Собрать мой личный план
        </button>
      `);

      document.querySelectorAll('[data-q-max]').forEach(btn => {
        btn.addEventListener('click', () => {
          draft.startMaxPullups = Number(btn.dataset.qMax);
          renderQuiz();
        });
      });
      document.querySelectorAll('[data-q-goal]').forEach(btn => {
        btn.addEventListener('click', () => {
          draft.goal = btn.dataset.qGoal;
          renderQuiz();
        });
      });
      document.querySelectorAll('[data-q-freq]').forEach(btn => {
        btn.addEventListener('click', () => {
          draft.weeklyGoal = Number(btn.dataset.qFreq);
          renderQuiz();
        });
      });
      document.getElementById('saveCoachQuizBtn').addEventListener('click', () => {
        let chosenProgram = 'full_body_home';
        let initScale = 1.0;

        if (draft.goal === 'legs_feet') {
          chosenProgram = 'legs_and_feet';
          initScale = draft.startMaxPullups >= 8 ? 1.1 : 1.0;
        } else if (draft.goal === 'fullbody') {
          chosenProgram = 'full_body_home';
          initScale = draft.startMaxPullups === 0 ? 0.9 : (draft.startMaxPullups >= 13 ? 1.2 : 1.0);
        } else if (draft.goal === 'pullups') {
          if (draft.startMaxPullups <= 5) chosenProgram = 'zero_to_10';
          else if (draft.startMaxPullups <= 12) chosenProgram = 'base_10_20';
          else chosenProgram = 'pro_20_plus';
        } else {
          chosenProgram = draft.startMaxPullups <= 5 ? 'full_body_home' : 'base_10_20';
        }

        state.activeProgramId = chosenProgram;
        state.settings.weeklyGoal = draft.weeklyGoal;
        if (draft.startMaxPullups > state.prMaxPullups) {
          state.prMaxPullups = draft.startMaxPullups;
        }
        const progObj = PROGRAMS.find(p => p.id === chosenProgram) || PROGRAMS[0];
        state.coach = {
          onboarded: true,
          goal: draft.goal,
          startMaxPullups: draft.startMaxPullups,
          intensityScale: initScale,
          restBonusSec: draft.startMaxPullups === 0 ? 10 : 0,
          lastFeedback: `План настроен под тебя: выбран курс «${progObj.title}». После каждой тренировки нагрузка будет подстраиваться автоматически.`
        };

        saveState();
        closeModal();
        renderAll();
        showToast(`Личный план готов: ${progObj.title}!`);
      });
    }

    renderQuiz();
  }

  // --- ВКЛАДКА 1: ТРЕНИРОВКИ ---
  function renderWorkoutsTab() {
    const container = document.getElementById('tab-workouts');
    const week = getCurrentWeekInfo();
    const goal = state.settings.weeklyGoal || 4;
    const activeProgram = PROGRAMS.find(p => p.id === state.activeProgramId) || PROGRAMS[0];
    const completedActive = state.programProgress[activeProgram.id] || [];
    const nextDay = getNextProgramDay(activeProgram);
    const coachRec = buildCoachRecommendation();
    const loadPct = Math.round((state.coach.intensityScale || 1) * 100);

    const weekDotsHtml = week.days.map(d => `
      <div class="week-day ${d.done ? 'done' : ''} ${d.isToday ? 'today' : ''}">
        <div class="week-dot">${d.done ? '✓' : d.dayNum}</div>
        <span>${d.label}</span>
      </div>
    `).join('');

    const programsHtml = PROGRAMS.map(prog => {
      const doneArr = state.programProgress[prog.id] || [];
      const pct = Math.round((doneArr.length / prog.days.length) * 100);
      const lvl = LEVELS[prog.level];
      const isCurrent = prog.id === activeProgram.id;
      return `
        <button class="program-card" style="background: ${prog.accent}" data-open-program="${prog.id}" type="button">
          <div class="program-meta-row">
            <span class="program-badge">${isCurrent ? '★ Твой курс' : escapeHtml(prog.badge)}</span>
            <span class="program-badge">${escapeHtml(lvl.label)} · ${prog.days.length} дн.</span>
          </div>
          <h3 class="program-title">${escapeHtml(prog.title)}</h3>
          <p class="program-sub">${escapeHtml(prog.subtitle)}</p>
          <div class="program-progress-row">
            <span>${escapeHtml(prog.scheduleText)}</span>
            <span>${doneArr.length}/${prog.days.length} (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
        </button>
      `;
    }).join('');

    const quickHtml = QUICK_WORKOUTS.map(qw => {
      const lvl = LEVELS[qw.level];
      return `
        <button class="quick-card" data-open-quick="${qw.id}" type="button">
          <span class="quick-tag">${escapeHtml(qw.tag)}</span>
          <h4 class="quick-title">${escapeHtml(qw.title)}</h4>
          <p class="quick-desc">${escapeHtml(qw.description)}</p>
          <div class="quick-foot">
            <span>⏱ ${escapeHtml(qw.duration)}</span>
            <span style="color:${lvl.color}">● ${escapeHtml(lvl.label)}</span>
          </div>
        </button>
      `;
    }).join('');

    const customHtml = state.customWorkouts.length
      ? `<div class="custom-list">
          ${state.customWorkouts.map(cw => `
            <div class="custom-item">
              <div class="custom-info">
                <h4>${escapeHtml(cw.title)}</h4>
                <p>${cw.items.length} упр. · ~${estimateWorkoutMinutes(cw.items)} мин</p>
              </div>
              <div class="custom-actions">
                <button class="btn btn-primary btn-sm" data-start-custom="${cw.id}" type="button">Старт</button>
                <button class="icon-btn" data-edit-custom="${cw.id}" type="button" title="Изменить">✎</button>
                <button class="icon-btn" data-delete-custom="${cw.id}" type="button" title="Удалить">🗑</button>
              </div>
            </div>
          `).join('')}
        </div>`
      : '';

    container.innerHTML = `
      <div class="dashboard-top-grid">
        <div class="coach-card">
          <div class="coach-head">
            <span class="coach-pill">🎯 ${escapeHtml(coachRec.badge)}</span>
            ${state.coach.onboarded ? `<span class="coach-scale-badge">Нагрузка ${loadPct}%</span>` : ''}
          </div>
          <h2 class="coach-title">${escapeHtml(coachRec.title)}</h2>
          <p class="coach-desc">${escapeHtml(coachRec.desc)}</p>
          ${state.coach.lastFeedback ? `<div class="coach-feedback">💡 ${escapeHtml(state.coach.lastFeedback)}</div>` : ''}
          <div class="coach-actions">
            <button class="btn btn-primary" id="coachPrimaryBtn" type="button">${escapeHtml(coachRec.primaryLabel)}</button>
            <button class="btn btn-secondary btn-sm" id="coachSecondaryBtn" type="button">${escapeHtml(coachRec.secondaryLabel)}</button>
            ${coachRec.altWorkout ? `<button class="btn btn-secondary btn-sm" id="coachAltBtn" type="button">🦵 Ноги вместо верха</button>` : ''}
          </div>
        </div>

        <div class="week-card">
          <div class="week-top">
            <div>
              <div class="week-label">Цель на эту неделю</div>
              <div class="week-score">${week.countThisWeek} из ${goal} тренировок</div>
            </div>
            <button class="btn btn-secondary btn-sm" id="continueProgramBtn" type="button">
              ▶ День ${nextDay.day}
            </button>
          </div>
          <div class="week-dots">${weekDotsHtml}</div>
          <div style="margin-top:11px;font-size:0.8rem;color:var(--text-muted)">
            Текущий курс: <strong style="color:var(--text)">${escapeHtml(activeProgram.title)}</strong> (${completedActive.length}/${activeProgram.days.length})
          </div>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Инструменты</h2>
      </div>
      <div class="tools-row">
        <button class="tool-tile" id="openLadderBtn" type="button">
          <strong>🪜 Лесенка</strong>
          <span>Генератор 1→N→1 на любой хват</span>
        </button>
        <button class="tool-tile" id="openBuilderBtn" type="button">
          <strong>🛠 Своя тренировка</strong>
          <span>Собери личный комплекс</span>
        </button>
      </div>

      ${state.customWorkouts.length ? `
        <div class="section-head">
          <h2 class="section-title">Мои тренировки</h2>
          <button class="section-action" id="addCustomInlineBtn" type="button">+ Создать</button>
        </div>
        ${customHtml}
      ` : ''}

      <div class="section-head">
        <h2 class="section-title">Все программы прогрессии</h2>
      </div>
      <div class="program-list">${programsHtml}</div>

      <div class="section-head">
        <h2 class="section-title">Быстрые тренировки дома</h2>
      </div>
      <div class="quick-grid">${quickHtml}</div>
    `;

    container.querySelector('#coachPrimaryBtn').addEventListener('click', () => {
      if (coachRec.mode === 'onboard') {
        openCoachWizardModal();
      } else {
        openWorkoutPreview(coachRec.workout);
      }
    });

    container.querySelector('#coachSecondaryBtn').addEventListener('click', () => {
      if (coachRec.mode === 'onboard') {
        openWorkoutPreview(coachRec.workout);
      } else {
        openCoachWizardModal();
      }
    });

    const coachAltBtn = container.querySelector('#coachAltBtn');
    if (coachAltBtn && coachRec.altWorkout) {
      coachAltBtn.addEventListener('click', () => openWorkoutPreview(coachRec.altWorkout));
    }

    container.querySelector('#continueProgramBtn').addEventListener('click', () => {
      openWorkoutPreview({
        title: `${activeProgram.title} · День ${nextDay.day}`,
        subtitle: nextDay.title,
        programId: activeProgram.id,
        dayNum: nextDay.day,
        items: adaptWorkoutItems(structuredCloneFallback(nextDay.items))
      });
    });

    container.querySelector('#openLadderBtn').addEventListener('click', openLadderModal);
    container.querySelector('#openBuilderBtn').addEventListener('click', () => openBuilderModal(null));
    const addInline = container.querySelector('#addCustomInlineBtn');
    if (addInline) addInline.addEventListener('click', () => openBuilderModal(null));

    container.querySelectorAll('[data-open-program]').forEach(btn => {
      btn.addEventListener('click', () => openProgramModal(btn.dataset.openProgram));
    });

    container.querySelectorAll('[data-open-quick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qw = QUICK_WORKOUTS.find(q => q.id === btn.dataset.openQuick);
        if (!qw) return;
        openWorkoutPreview({
          title: qw.title,
          subtitle: qw.description,
          items: structuredCloneFallback(qw.items)
        });
      });
    });

    container.querySelectorAll('[data-start-custom]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cw = state.customWorkouts.find(c => c.id === btn.dataset.startCustom);
        if (!cw) return;
        openWorkoutPreview({
          title: cw.title,
          subtitle: 'Пользовательский комплекс',
          items: structuredCloneFallback(cw.items)
        });
      });
    });

    container.querySelectorAll('[data-edit-custom]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cw = state.customWorkouts.find(c => c.id === btn.dataset.editCustom);
        if (cw) openBuilderModal(cw);
      });
    });

    container.querySelectorAll('[data-delete-custom]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteCustom;
        if (!confirm('Удалить эту тренировку?')) return;
        state.customWorkouts = state.customWorkouts.filter(c => c.id !== id);
        saveState();
        renderWorkoutsTab();
        showToast('Тренировка удалена');
      });
    });
  }

  // --- Модалка программы по дням ---
  function openProgramModal(programId) {
    const program = PROGRAMS.find(p => p.id === programId);
    if (!program) return;
    state.activeProgramId = program.id;
    saveState();
    renderWorkoutsTab();

    const completed = state.programProgress[program.id] || [];
    const daysHtml = program.days.map(d => {
      const isDone = completed.includes(d.day);
      const est = estimateWorkoutMinutes(d.items);
      return `
        <button class="day-row ${isDone ? 'completed' : ''}" data-pick-day="${d.day}" type="button">
          <div class="day-num">${isDone ? '✓' : d.day}</div>
          <div class="day-info">
            <strong>День ${d.day}: ${escapeHtml(d.title)}</strong>
            <span>${escapeHtml(d.focus)} · ~${est} мин</span>
          </div>
          <span style="color:var(--accent);font-weight:800">→</span>
        </button>
      `;
    }).join('');

    openModal(program.title, `
      <p style="margin:0 0 12px;color:var(--text-muted);font-size:0.88rem">${escapeHtml(program.subtitle)}</p>
      <div class="meta-badges">
        <span class="badge-chip">${escapeHtml(LEVELS[program.level].label)}</span>
        <span class="badge-chip">${escapeHtml(program.scheduleText)}</span>
        <span class="badge-chip">Пройдено: ${completed.length}/${program.days.length}</span>
      </div>
      <div class="day-list">${daysHtml}</div>
    `);

    document.querySelectorAll('[data-pick-day]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dayNum = Number(btn.dataset.pickDay);
        const dayObj = program.days.find(d => d.day === dayNum);
        if (!dayObj) return;
        openWorkoutPreview({
          title: `${program.title} · День ${dayObj.day}`,
          subtitle: dayObj.title,
          programId: program.id,
          dayNum: dayObj.day,
          items: adaptWorkoutItems(structuredCloneFallback(dayObj.items))
        });
      });
    });
  }

  // --- Модалка предпросмотра тренировки перед стартом ---
  function openWorkoutPreview(workout) {
    let restDelta = 0;

    function renderPreviewBody() {
      const adjustedItems = workout.items.map(it => ({
        ...it,
        rest: Math.max(15, (it.rest != null ? it.rest : state.settings.defaultRest) + restDelta)
      }));
      const est = estimateWorkoutMinutes(adjustedItems);
      const totalSets = adjustedItems.reduce((acc, it) => acc + (it.sets || 1), 0);

      const listHtml = adjustedItems.map((it, idx) => {
        const ex = EXERCISE_MAP[it.id];
        if (!ex) return '';
        const targetText = ex.type === 'time' ? `${it.target} сек` : `${it.target} повт.`;
        return `
          <div class="preview-item">
            <div class="ex-thumb">${window.ILLUSTRATIONS.render(ex.anim)}</div>
            <div class="preview-item-info">
              <strong>${escapeHtml(ex.name)}</strong>
              <span>${it.sets} × ${targetText} · отдых ${it.rest}с ${it.note ? '· ' + escapeHtml(it.note) : ''}</span>
            </div>
            <button class="icon-btn" data-info-ex="${ex.id}" type="button" title="Техника">?</button>
          </div>
        `;
      }).join('');

      openModal(workout.title, `
        ${workout.subtitle ? `<p style="margin:0 0 12px;color:var(--text-muted);font-size:0.86rem">${escapeHtml(workout.subtitle)}</p>` : ''}
        <div class="meta-badges">
          <span class="badge-chip">⏱ ~${est} мин</span>
          <span class="badge-chip">🔁 Подходов: ${totalSets}</span>
          <span class="badge-chip">📋 Упражнений: ${adjustedItems.length}</span>
        </div>

        <div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <strong style="font-size:0.88rem">Отдых между подходами</strong>
            <div style="font-size:0.76rem;color:var(--text-muted)">Поправка: ${restDelta === 0 ? 'стандарт' : (restDelta > 0 ? '+' + restDelta + 'с' : restDelta + 'с')}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="btn btn-secondary btn-sm" id="restMinusBtn" type="button">−15с</button>
            <button class="btn btn-secondary btn-sm" id="restPlusBtn" type="button">+15с</button>
          </div>
        </div>

        <div style="margin-bottom:16px">${listHtml}</div>

        <button class="btn btn-primary btn-full" id="launchPlayerBtn" type="button">
          ▶ Начать тренировку
        </button>
      `);

      document.getElementById('restMinusBtn').addEventListener('click', () => {
        restDelta = Math.max(-45, restDelta - 15);
        renderPreviewBody();
      });
      document.getElementById('restPlusBtn').addEventListener('click', () => {
        restDelta = Math.min(90, restDelta + 15);
        renderPreviewBody();
      });
      document.getElementById('launchPlayerBtn').addEventListener('click', () => {
        window.SOUND_ENGINE.unlock();
        closeModal();
        startPlayer({
          ...workout,
          items: adjustedItems
        });
      });

      document.querySelectorAll('[data-info-ex]').forEach(btn => {
        btn.addEventListener('click', () => {
          openExerciseDetailModal(btn.dataset.infoEx, () => renderPreviewBody());
        });
      });
    }

    renderPreviewBody();
  }

  // --- ВКЛАДКА 2: УПРАЖНЕНИЯ ---
  function renderExercisesTab() {
    const container = document.getElementById('tab-exercises');
    const q = exSearchQuery.trim().toLowerCase();
    const filtered = EXERCISES.filter(ex => {
      const catOk = exFilterCategory === 'all' || ex.category === exFilterCategory;
      const qOk = !q || ex.name.toLowerCase().includes(q) || ex.muscles.toLowerCase().includes(q) || ex.grip.toLowerCase().includes(q);
      return catOk && qOk;
    });

    const pillsHtml = Object.values(CATEGORIES).map(c => `
      <button class="pill ${exFilterCategory === c.id ? 'active' : ''}" data-cat="${c.id}" type="button">
        ${escapeHtml(c.label)}
      </button>
    `).join('');

    const listHtml = filtered.length
      ? filtered.map(ex => {
          const lvl = LEVELS[ex.level];
          const unit = ex.type === 'time' ? `${ex.defaultTarget} сек` : `${ex.defaultTarget} повт.`;
          return `
            <button class="exercise-row" data-ex-id="${ex.id}" type="button">
              <div class="ex-thumb">${window.ILLUSTRATIONS.render(ex.anim)}</div>
              <div class="ex-info">
                <h4 class="ex-name">${escapeHtml(ex.name)}</h4>
                <div class="ex-meta">
                  <span><span class="level-dot" style="background:${lvl.color}"></span> ${escapeHtml(lvl.label)}</span>
                  <span>· ${unit}</span>
                </div>
                <div class="ex-meta" style="margin-top:2px">${escapeHtml(ex.muscles)}</div>
              </div>
              <span style="color:var(--text-muted);font-weight:700">›</span>
            </button>
          `;
        }).join('')
      : `<div class="card" style="text-align:center;color:var(--text-muted)">Упражнения не найдены. Попробуйте другой запрос.</div>`;

    container.innerHTML = `
      <input class="search-box" id="exSearchInput" type="search" placeholder="Поиск упражнения, мышцы или хвата..." value="${escapeHtml(exSearchQuery)}" />
      <div class="pills-row">${pillsHtml}</div>
      <div class="exercise-list">${listHtml}</div>
    `;

    const searchInput = container.querySelector('#exSearchInput');
    searchInput.addEventListener('input', e => {
      exSearchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderExercisesTab();
      const nextInput = document.getElementById('exSearchInput');
      if (nextInput) {
        nextInput.focus();
        try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    container.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        exFilterCategory = btn.dataset.cat;
        renderExercisesTab();
      });
    });

    container.querySelectorAll('[data-ex-id]').forEach(btn => {
      btn.addEventListener('click', () => openExerciseDetailModal(btn.dataset.exId));
    });
  }

  function openExerciseDetailModal(exId, onBack) {
    const ex = EXERCISE_MAP[exId];
    if (!ex) return;
    const lvl = LEVELS[ex.level];

    openModal(ex.name, `
      <div class="ex-hero-box">${window.ILLUSTRATIONS.render(ex.anim)}</div>
      <div class="meta-badges">
        <span class="badge-chip" style="color:${lvl.color}">● ${escapeHtml(lvl.label)}</span>
        <span class="badge-chip">✋ ${escapeHtml(ex.grip)}</span>
        <span class="badge-chip">🎯 ${escapeHtml(ex.muscles)}</span>
      </div>

      <h3 style="margin:0 0 8px;font-size:0.95rem">Техника выполнения</h3>
      <ol class="steps-list">
        ${ex.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
      </ol>

      <div class="tip-box">
        <strong>Совет тренера:</strong> ${escapeHtml(ex.tip)}
      </div>

      <div style="display:flex;flex-direction:column;gap:8px">
        <button class="btn btn-primary btn-full" id="quickSetBtn" type="button">
          ⚡ Быстрая серия (3 подхода)
        </button>
        ${onBack ? `<button class="btn btn-secondary btn-full" id="backToPreviewBtn" type="button">← Назад к тренировке</button>` : ''}
      </div>
    `);

    document.getElementById('quickSetBtn').addEventListener('click', () => {
      window.SOUND_ENGINE.unlock();
      closeModal();
      startPlayer({
        title: ex.name,
        subtitle: 'Быстрая проработка упражнения',
        items: [{ id: ex.id, sets: 3, target: ex.defaultTarget, rest: state.settings.defaultRest }]
      });
    });

    const backBtn = document.getElementById('backToPreviewBtn');
    if (backBtn && onBack) {
      backBtn.addEventListener('click', onBack);
    }
  }

  // --- ВКЛАДКА 3: ОТЧЁТЫ И ПРОГРЕСС ---
  function renderStatsTab() {
    const container = document.getElementById('tab-stats');
    const totalWorkouts = state.history.length;
    const totalPullups = state.history.reduce((s, h) => s + (h.pullupReps || 0), 0);
    const totalSec = state.history.reduce((s, h) => s + (h.durationSec || 0), 0);
    const streak = computeStreak();

    // Календарь текущего месяца
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthName = now.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Пн = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const activeDays = getUniqueWorkoutDaysSet();
    const todayKey = getLocalDateKey(now);

    let calCells = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
      .map(d => `<div class="cal-head">${d}</div>`).join('');
    for (let i = 0; i < startOffset; i++) {
      calCells += `<div class="cal-cell empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isActive = activeDays.has(key);
      const isToday = key === todayKey;
      calCells += `<div class="cal-cell ${isActive ? 'active' : ''} ${isToday ? 'today' : ''}">${d}</div>`;
    }

    // График последних 7 тренировок по объёму повторений
    const last7 = state.history.slice(0, 7).reverse();
    let chartSvg = `<p style="margin:8px 0 0;font-size:0.84rem;color:var(--text-muted)">Завершите первую тренировку — здесь появится график прогресса.</p>`;
    if (last7.length > 0) {
      const maxVal = Math.max(10, ...last7.map(h => h.totalReps || 1));
      const barW = 36;
      const gap = 14;
      const svgW = Math.max(280, last7.length * (barW + gap) + 20);
      const bars = last7.map((h, idx) => {
        const val = h.totalReps || 0;
        const barH = Math.max(8, Math.round((val / maxVal) * 96));
        const x = 14 + idx * (barW + gap);
        const y = 114 - barH;
        const shortDate = (h.dateKey || '').slice(5).split('-').reverse().join('.');
        return `
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="8" fill="#ff6b35"/>
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${val}</text>
          <text x="${x + barW / 2}" y="132" text-anchor="middle" fill="#94a3b8" font-size="10">${shortDate}</text>
        `;
      }).join('');
      chartSvg = `
        <svg viewBox="0 0 ${svgW} 142" style="width:100%;height:142px;display:block;color:var(--text)">
          <line x1="8" y1="115" x2="${svgW - 8}" y2="115" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
          ${bars}
        </svg>
      `;
    }

    // ИМТ
    const w = parseFloat(state.profile.weightKg);
    const hCm = parseFloat(state.profile.heightCm);
    let bmiBlock = `<div class="bmi-result"><span>Введите вес и рост для расчёта ИМТ</span><strong>—</strong></div>`;
    if (w > 20 && hCm > 90) {
      const bmi = w / Math.pow(hCm / 100, 2);
      const bmiFixed = bmi.toFixed(1);
      let label = 'Норма';
      let color = '#22c55e';
      if (bmi < 18.5) { label = 'Недостаток веса'; color = '#38bdf8'; }
      else if (bmi >= 25 && bmi < 30) { label = 'Избыточный вес'; color = '#f59e0b'; }
      else if (bmi >= 30) { label = 'Высокий ИМТ'; color = '#ef4444'; }
      bmiBlock = `<div class="bmi-result"><span>Индекс массы тела: <strong style="color:${color}">${label}</strong></span><strong style="font-size:1.1rem;color:${color}">${bmiFixed}</strong></div>`;
    }

    const historyHtml = state.history.length
      ? state.history.slice(0, 15).map(item => {
          const dt = new Date(item.timestamp);
          const dateLabel = dt.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
          return `
            <div class="history-item">
              <div>
                <h4>${escapeHtml(item.title)}</h4>
                <p>${dateLabel} · ${formatDurationMinutes(item.durationSec)} · ${item.totalReps} повт.${item.note ? ' · ' + escapeHtml(item.note) : ''}</p>
              </div>
              <span style="font-size:1.15rem">${escapeHtml(item.feeling || '💪')}</span>
            </div>
          `;
        }).join('')
      : `<div class="card" style="text-align:center;color:var(--text-muted)">История пока пуста. Самое время сделать первую тренировку!</div>`;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Всего тренировок</div>
          <div class="kpi-value">${totalWorkouts}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Всего подтягиваний</div>
          <div class="kpi-value kpi-accent">${totalPullups}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Общее время</div>
          <div class="kpi-value">${Math.round(totalSec / 60)} мин</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Текущая серия</div>
          <div class="kpi-value">🔥 ${streak} дн.</div>
        </div>
      </div>

      <div class="pr-banner">
        <div>
          <div style="font-size:0.78rem;color:var(--text-muted);font-weight:700">ЛИЧНЫЙ РЕКОРД (ЗА 1 ПОДХОД)</div>
          <div style="font-size:1.55rem;font-weight:900;color:var(--green)">${state.prMaxPullups} подтягиваний</div>
        </div>
        <button class="btn btn-secondary btn-sm" id="editPrBtn" type="button">Обновить</button>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="text-transform:capitalize">${escapeHtml(monthName)}</strong>
          <span style="font-size:0.78rem;color:var(--text-muted)">Календарь активности</span>
        </div>
        <div class="calendar-grid">${calCells}</div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <strong>Объём повторений (последние тренировки)</strong>
        <div class="chart-wrap">${chartSvg}</div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <strong>Параметры тела и ИМТ</strong>
        <div class="bmi-row">
          <div>
            <label class="field-label" for="weightInput">Вес (кг)</label>
            <input class="input" id="weightInput" type="number" step="0.1" min="30" max="250" placeholder="75" value="${escapeHtml(state.profile.weightKg)}" />
          </div>
          <div>
            <label class="field-label" for="heightInput">Рост (см)</label>
            <input class="input" id="heightInput" type="number" min="100" max="240" placeholder="178" value="${escapeHtml(state.profile.heightCm)}" />
          </div>
          <button class="btn btn-primary btn-sm" id="saveBmiBtn" type="button" style="height:42px">Ок</button>
        </div>
        ${bmiBlock}
      </div>

      <div class="section-head">
        <h2 class="section-title">Дневник тренировок</h2>
      </div>
      <div class="history-list">${historyHtml}</div>
    `;

    container.querySelector('#editPrBtn').addEventListener('click', () => {
      const val = prompt('Введите ваш текущий максимум чистых подтягиваний за один подход:', String(state.prMaxPullups));
      if (val === null) return;
      const num = parseInt(val, 10);
      if (!Number.isNaN(num) && num >= 0 && num <= 200) {
        state.prMaxPullups = num;
        saveState();
        renderStatsTab();
        showToast('Личный рекорд обновлён!');
      }
    });

    container.querySelector('#saveBmiBtn').addEventListener('click', () => {
      state.profile.weightKg = document.getElementById('weightInput').value.trim();
      state.profile.heightCm = document.getElementById('heightInput').value.trim();
      saveState();
      renderStatsTab();
      showToast('Параметры сохранены');
    });
  }

  // --- ВКЛАДКА 4: ПРОФИЛЬ И НАСТРОЙКИ ---
  function renderSettingsTab() {
    const container = document.getElementById('tab-settings');
    const s = state.settings;

    container.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">Личный тренер</h2>
      </div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-text">
            <strong>Персональный подбор программы</strong>
            <span>Текущая нагрузка: ${Math.round((state.coach.intensityScale || 1) * 100)}% · перенастроить цель и уровень</span>
          </div>
          <button class="btn btn-primary btn-sm" id="reopenCoachBtn" type="button">Настроить</button>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Настройки тренировок</h2>
      </div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-text">
            <strong>Цель тренировок в неделю</strong>
            <span>Сколько дней в неделю планируете заниматься</span>
          </div>
          <select class="input" id="setWeeklyGoal" style="width:92px">
            ${[2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${s.weeklyGoal === n ? 'selected' : ''}>${n} дн.</option>`).join('')}
          </select>
        </div>

        <div class="setting-row">
          <div class="setting-text">
            <strong>Отдых по умолчанию</strong>
            <span>Для быстрых серий и новых тренировок</span>
          </div>
          <select class="input" id="setDefaultRest" style="width:96px">
            ${[30, 45, 60, 75, 90, 120].map(sec => `<option value="${sec}" ${s.defaultRest === sec ? 'selected' : ''}>${sec} сек</option>`).join('')}
          </select>
        </div>

        <div class="setting-row">
          <div class="setting-text">
            <strong>Обратный отсчёт старта</strong>
            <span>Время на подготовку к турнику</span>
          </div>
          <select class="input" id="setReadySec" style="width:96px">
            ${[3, 5, 6, 10, 15].map(sec => `<option value="${sec}" ${s.readySeconds === sec ? 'selected' : ''}>${sec} сек</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Звук и оформление</h2>
      </div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-text">
            <strong>Звуковые сигналы таймера</strong>
            <span>Отсчёт 3-2-1 и завершение отдыха</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggleSound" ${s.sound ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-text">
            <strong>Голосовые подсказки (RU)</strong>
            <span>Озвучивает названия упражнений и отдых</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggleVoice" ${s.voice ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-text">
            <strong>Вибрация на телефоне</strong>
            <span>Тактильный отклик таймера</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggleVib" ${s.vibration ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div class="setting-text">
            <strong>Светлая тема</strong>
            <span>Переключить тёмный / светлый экран</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggleLight" ${s.theme === 'light' ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Приложение и данные</h2>
      </div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-text">
            <strong>Установка на телефон</strong>
            <span>Инструкция для Android, iPhone и ПК</span>
          </div>
          <button class="btn btn-secondary btn-sm" id="openInstallGuideBtn" type="button">Открыть</button>
        </div>
        <div class="setting-row">
          <div class="setting-text">
            <strong>Резервная копия (JSON)</strong>
            <span>Сохранить дневник на устройство</span>
          </div>
          <button class="btn btn-secondary btn-sm" id="exportBackupBtn" type="button">Экспорт</button>
        </div>
        <div class="setting-row">
          <div class="setting-text">
            <strong>Восстановить из файла</strong>
            <span>Загрузить ранее сохранённый прогресс</span>
          </div>
          <button class="btn btn-secondary btn-sm" id="importBackupBtn" type="button">Импорт</button>
        </div>
        <div class="setting-row">
          <div class="setting-text">
            <strong>Сбросить весь прогресс</strong>
            <span>Удалить историю, рекорды и программы</span>
          </div>
          <button class="btn btn-danger btn-sm" id="resetDataBtn" type="button">Сбросить</button>
        </div>
      </div>

      <p style="text-align:center;font-size:0.78rem;color:var(--text-muted);margin-top:16px">
        Турник Дома v1.0 · Бесплатное офлайн PWA-приложение.<br/>Все данные хранятся только на вашем устройстве.
      </p>
    `;

    container.querySelector('#reopenCoachBtn').addEventListener('click', openCoachWizardModal);

    container.querySelector('#setWeeklyGoal').addEventListener('change', e => {
      state.settings.weeklyGoal = Number(e.target.value);
      saveState();
      showToast('Цель недели обновлена');
    });
    container.querySelector('#setDefaultRest').addEventListener('change', e => {
      state.settings.defaultRest = Number(e.target.value);
      saveState();
      showToast('Отдых по умолчанию обновлён');
    });
    container.querySelector('#setReadySec').addEventListener('change', e => {
      state.settings.readySeconds = Number(e.target.value);
      saveState();
    });
    container.querySelector('#toggleSound').addEventListener('change', e => {
      state.settings.sound = e.target.checked;
      syncSoundSettings();
      saveState();
      if (e.target.checked) window.SOUND_ENGINE.tick();
    });
    container.querySelector('#toggleVoice').addEventListener('change', e => {
      state.settings.voice = e.target.checked;
      syncSoundSettings();
      saveState();
      if (e.target.checked) window.SOUND_ENGINE.speak('Голосовой тренер включён');
    });
    container.querySelector('#toggleVib').addEventListener('change', e => {
      state.settings.vibration = e.target.checked;
      syncSoundSettings();
      saveState();
    });
    container.querySelector('#toggleLight').addEventListener('change', e => {
      state.settings.theme = e.target.checked ? 'light' : 'dark';
      applyTheme();
      saveState();
    });

    container.querySelector('#openInstallGuideBtn').addEventListener('click', openInstallGuideModal);
    container.querySelector('#exportBackupBtn').addEventListener('click', exportBackup);
    container.querySelector('#importBackupBtn').addEventListener('click', () => {
      document.getElementById('importFileInput').click();
    });
    container.querySelector('#resetDataBtn').addEventListener('click', () => {
      if (!confirm('Точно удалить всю историю тренировок и прогресс? Это действие нельзя отменить.')) return;
      state = structuredCloneFallback(DEFAULT_STATE);
      saveState();
      applyTheme();
      syncSoundSettings();
      renderAll();
      showToast('Данные очищены');
    });
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `turnik-doma-backup-${getLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Резервная копия сохранена');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.history)) {
          throw new Error('Неверный формат файла');
        }
        state = {
          ...structuredCloneFallback(DEFAULT_STATE),
          ...parsed,
          settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
          profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) }
        };
        saveState();
        applyTheme();
        syncSoundSettings();
        renderAll();
        showToast('Прогресс успешно восстановлен!');
      } catch (_) {
        showToast('Ошибка: файл повреждён или не подходит');
      }
    };
    reader.readAsText(file);
  }

  // --- Интерактивный генератор ЛЕСЕНКИ ---
  function openLadderModal() {
    let peak = 5;
    let exId = 'classic_pullups';
    let restBase = 15;

    const repExercises = EXERCISES.filter(e => e.type === 'reps');

    function renderLadder() {
      const rungs = [];
      for (let i = 1; i <= peak; i++) rungs.push(i);
      for (let i = peak - 1; i >= 1; i--) rungs.push(i);
      const total = peak * peak;

      openModal('Генератор «Лесенка»', `
        <p style="margin:0 0 14px;font-size:0.86rem;color:var(--text-muted)">
          Один из лучших способов быстро увеличить выносливость на турнике: поднимаемся по +1 до вершины и спускаемся обратно.
        </p>

        <div style="margin-bottom:12px">
          <label class="field-label" for="ladderExSelect">Упражнение</label>
          <select class="input" id="ladderExSelect">
            ${repExercises.map(e => `<option value="${e.id}" ${e.id === exId ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')}
          </select>
        </div>

        <div style="margin-bottom:14px">
          <label class="field-label">Вершина лесенки: <strong style="color:var(--accent)">${peak}</strong> (итого ${total} повт.)</label>
          <input type="range" id="ladderPeakRange" min="3" max="10" value="${peak}" style="width:100%;accent-color:var(--accent)" />
        </div>

        <div style="margin-bottom:14px">
          <label class="field-label">Темп отдыха</label>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
            <button class="btn ${restBase === 10 ? 'btn-primary' : 'btn-secondary'} btn-sm" data-pace="10" type="button">Быстрый</button>
            <button class="btn ${restBase === 15 ? 'btn-primary' : 'btn-secondary'} btn-sm" data-pace="15" type="button">Средний</button>
            <button class="btn ${restBase === 22 ? 'btn-primary' : 'btn-secondary'} btn-sm" data-pace="22" type="button">Силовой</button>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px;text-align:center">
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px">Схема подходов</div>
          <div style="font-weight:800;font-size:0.95rem;letter-spacing:0.04em;color:var(--accent)">${rungs.join(' → ')}</div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-top:6px">Подходов: ${rungs.length} · Всего повторений: ${total}</div>
        </div>

        <button class="btn btn-primary btn-full" id="startLadderBtn" type="button">▶ Запустить лесенку</button>
      `);

      document.getElementById('ladderExSelect').addEventListener('change', e => {
        exId = e.target.value;
      });
      document.getElementById('ladderPeakRange').addEventListener('input', e => {
        peak = Number(e.target.value);
        renderLadder();
      });
      document.querySelectorAll('[data-pace]').forEach(btn => {
        btn.addEventListener('click', () => {
          restBase = Number(btn.dataset.pace);
          renderLadder();
        });
      });
      document.getElementById('startLadderBtn').addEventListener('click', () => {
        const w = buildLadderWorkout(peak, exId, restBase);
        window.SOUND_ENGINE.unlock();
        closeModal();
        startPlayer(w);
      });
    }

    renderLadder();
  }

  // --- Конструктор своей тренировки ---
  function openBuilderModal(existingWorkout) {
    builderDraft = existingWorkout
      ? structuredCloneFallback(existingWorkout)
      : {
          id: 'custom_' + Date.now(),
          title: 'Моя тренировка на турнике',
          items: [
            { id: 'arm_circles', sets: 1, target: 30, rest: 20 },
            { id: 'classic_pullups', sets: 4, target: 8, rest: 90 },
            { id: 'knee_raises', sets: 3, target: 12, rest: 60 }
          ]
        };

    const isEditing = Boolean(existingWorkout);

    function renderBuilder() {
      const rowsHtml = builderDraft.items.map((item, idx) => {
        const ex = EXERCISE_MAP[item.id];
        if (!ex) return '';
        const unitLabel = ex.type === 'time' ? 'сек' : 'повт';
        return `
          <div class="builder-row">
            <div class="builder-ex-name">${escapeHtml(ex.name)}</div>
            <div>
              <div style="font-size:0.66rem;color:var(--text-muted);text-align:center">Подх.</div>
              <input class="mini-input" type="number" min="1" max="15" value="${item.sets}" data-b-idx="${idx}" data-b-field="sets" />
            </div>
            <div>
              <div style="font-size:0.66rem;color:var(--text-muted);text-align:center">${unitLabel}</div>
              <input class="mini-input" type="number" min="1" max="300" value="${item.target}" data-b-idx="${idx}" data-b-field="target" />
            </div>
            <div>
              <div style="font-size:0.66rem;color:var(--text-muted);text-align:center">Отд.(с)</div>
              <input class="mini-input" type="number" min="10" max="300" step="5" value="${item.rest}" data-b-idx="${idx}" data-b-field="rest" />
            </div>
            <button class="icon-btn" style="width:32px;height:32px" data-b-del="${idx}" type="button" title="Убрать">✕</button>
          </div>
        `;
      }).join('');

      openModal(isEditing ? 'Редактировать тренировку' : 'Конструктор тренировки', `
        <div style="margin-bottom:12px">
          <label class="field-label" for="builderTitleInput">Название тренировки</label>
          <input class="input" id="builderTitleInput" type="text" maxlength="48" value="${escapeHtml(builderDraft.title)}" />
        </div>

        <div style="display:flex;gap:8px;margin-bottom:14px">
          <select class="input" id="builderAddSelect" style="flex:1">
            ${EXERCISES.map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('')}
          </select>
          <button class="btn btn-secondary btn-sm" id="builderAddBtn" type="button" style="white-space:nowrap">+ Добавить</button>
        </div>

        <div style="margin-bottom:14px">
          ${rowsHtml || '<p style="text-align:center;color:var(--text-muted);font-size:0.86rem">Добавьте хотя бы одно упражнение</p>'}
        </div>

        <button class="btn btn-primary btn-full" id="builderSaveBtn" type="button">💾 Сохранить тренировку</button>
      `);

      document.getElementById('builderTitleInput').addEventListener('input', e => {
        builderDraft.title = e.target.value;
      });
      document.getElementById('builderAddBtn').addEventListener('click', () => {
        const exId = document.getElementById('builderAddSelect').value;
        const ex = EXERCISE_MAP[exId];
        if (!ex) return;
        builderDraft.items.push({
          id: ex.id,
          sets: ex.category === 'warmup' ? 1 : 3,
          target: ex.defaultTarget,
          rest: ex.category === 'warmup' ? 20 : state.settings.defaultRest
        });
        renderBuilder();
      });
      document.querySelectorAll('[data-b-idx]').forEach(inp => {
        inp.addEventListener('change', e => {
          const idx = Number(e.target.dataset.bIdx);
          const field = e.target.dataset.bField;
          const val = Math.max(1, parseInt(e.target.value, 10) || 1);
          builderDraft.items[idx][field] = val;
        });
      });
      document.querySelectorAll('[data-b-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.bDel);
          builderDraft.items.splice(idx, 1);
          renderBuilder();
        });
      });
      document.getElementById('builderSaveBtn').addEventListener('click', () => {
        const cleanTitle = (builderDraft.title || '').trim() || 'Моя тренировка';
        if (builderDraft.items.length === 0) {
          showToast('Добавьте хотя бы одно упражнение');
          return;
        }
        builderDraft.title = cleanTitle;
        const existingIdx = state.customWorkouts.findIndex(c => c.id === builderDraft.id);
        if (existingIdx >= 0) {
          state.customWorkouts[existingIdx] = builderDraft;
        } else {
          state.customWorkouts.unshift(builderDraft);
        }
        saveState();
        closeModal();
        renderWorkoutsTab();
        showToast('Тренировка сохранена!');
      });
    }

    renderBuilder();
  }

  // --- Памятка по установке PWA ---
  function openInstallGuideModal() {
    openModal('Как установить на телефон', `
      <div class="guide-block">
        <h3>📱 Android (Chrome / Edge / Яндекс Браузер)</h3>
        <ol>
          <li>Откройте ссылку на приложение в браузере телефона (через HTTPS, например Netlify Drop или GitHub Pages).</li>
          <li>Нажмите кнопку <strong>«Установить»</strong> вверху экрана — или меню <strong>⋮ → «Установить приложение» / «Добавить на гл. экран»</strong>.</li>
          <li>Иконка «Турник Дома» появится среди обычных приложений и будет работать без интернета.</li>
        </ol>
      </div>
      <div class="guide-block">
        <h3>🍏 iPhone / iPad (Safari)</h3>
        <ol>
          <li>Откройте ссылку именно в браузере <strong>Safari</strong>.</li>
          <li>Нажмите кнопку <strong>«Поделиться»</strong> (квадрат со стрелкой вверх внизу экрана).</li>
          <li>Пролистайте вниз и выберите <strong>«На экран „Домой“» → «Добавить»</strong>.</li>
        </ol>
      </div>
      <div class="guide-block">
        <h3>💻 Компьютер (Windows / Mac)</h3>
        <ol>
          <li>Откройте в Chrome или Edge локально (<code>http://localhost:8080</code>) или по вашей HTTPS-ссылке.</li>
          <li>Нажмите значок установки <strong>⊕</strong> в правой части адресной строки.</li>
        </ol>
      </div>
    `);
  }

  // ==========================================================
  // ПОЛНОЭКРАННЫЙ ПЛЕЕР ТРЕНИРОВКИ
  // ==========================================================
  async function requestWakeLock() {
    if ('wakeLock' in navigator) {
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
      } catch (_) {}
    }
  }

  function releaseWakeLock() {
    if (wakeLockSentinel) {
      try { wakeLockSentinel.release(); } catch (_) {}
      wakeLockSentinel = null;
    }
  }

  function stopPlayerTick() {
    if (playerTickId) {
      clearInterval(playerTickId);
      playerTickId = null;
    }
  }

  function startPlayer(workout) {
    const steps = [];
    workout.items.forEach((item, itemIndex) => {
      const ex = EXERCISE_MAP[item.id];
      if (!ex) return;
      const sets = Math.max(1, item.sets || 1);
      for (let s = 1; s <= sets; s++) {
        steps.push({
          itemIndex,
          exId: ex.id,
          setNum: s,
          totalSets: sets,
          target: Math.max(1, item.target || ex.defaultTarget),
          restAfter: item.rest != null ? item.rest : state.settings.defaultRest,
          note: item.note || ''
        });
      }
    });

    if (steps.length === 0) {
      showToast('В тренировке нет упражнений');
      return;
    }

    player = {
      workout,
      steps,
      stepIndex: 0,
      phase: 'ready', // 'ready' | 'work' | 'rest' | 'summary'
      startedAt: Date.now(),
      timerTotal: state.settings.readySeconds || 6,
      timerLeft: state.settings.readySeconds || 6,
      paused: false,
      actualReps: steps[0].target,
      showTip: false,
      completedSets: [], // [{ exId, value, isTime }]
      feeling: '💪',
      note: '',
      newPr: false
    };

    document.getElementById('playerOverlay').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    requestWakeLock();

    const firstEx = EXERCISE_MAP[steps[0].exId];
    window.SOUND_ENGINE.speak(`Приготовьтесь. Первое упражнение: ${firstEx.name}`);
    renderPlayer();
    startCountdownTick();
  }

  function startCountdownTick() {
    stopPlayerTick();
    playerTickId = setInterval(() => {
      if (!player || player.paused) return;
      if (player.phase !== 'ready' && player.phase !== 'rest' && !(player.phase === 'work' && isCurrentStepTimed())) {
        return;
      }

      player.timerLeft -= 1;

      if (player.timerLeft > 0 && player.timerLeft <= 3) {
        window.SOUND_ENGINE.tick();
      }

      if (player.timerLeft <= 0) {
        stopPlayerTick();
        if (player.phase === 'ready') {
          enterWorkPhase();
        } else if (player.phase === 'rest') {
          player.stepIndex += 1;
          enterWorkPhase();
        } else if (player.phase === 'work') {
          completeCurrentStep(player.steps[player.stepIndex].target);
        }
        return;
      }

      updateTimerDomOnly();
    }, 1000);
  }

  function isCurrentStepTimed() {
    if (!player) return false;
    const st = player.steps[player.stepIndex];
    if (!st) return false;
    const ex = EXERCISE_MAP[st.exId];
    return ex && ex.type === 'time';
  }

  function enterWorkPhase() {
    if (!player) return;
    const step = player.steps[player.stepIndex];
    const ex = EXERCISE_MAP[step.exId];
    player.phase = 'work';
    player.paused = false;
    player.showTip = false;
    player.actualReps = step.target;

    window.SOUND_ENGINE.go();
    if (ex.type === 'time') {
      player.timerTotal = step.target;
      player.timerLeft = step.target;
      window.SOUND_ENGINE.speak(`${ex.name}, ${step.target} секунд`);
      renderPlayer();
      startCountdownTick();
    } else {
      stopPlayerTick();
      window.SOUND_ENGINE.speak(`${ex.name}, подход ${step.setNum}, цель ${step.target}`);
      renderPlayer();
    }
  }

  function completeCurrentStep(recordedValue) {
    if (!player) return;
    stopPlayerTick();
    const step = player.steps[player.stepIndex];
    const ex = EXERCISE_MAP[step.exId];

    player.completedSets.push({
      exId: ex.id,
      value: Math.max(0, recordedValue),
      isTime: ex.type === 'time'
    });

    if (player.stepIndex >= player.steps.length - 1) {
      enterSummaryPhase();
      return;
    }

    const restSec = Math.max(10, step.restAfter || state.settings.defaultRest);
    player.phase = 'rest';
    player.paused = false;
    player.timerTotal = restSec;
    player.timerLeft = restSec;
    window.SOUND_ENGINE.setDone();
    window.SOUND_ENGINE.speak(`Отдых ${restSec} секунд`);
    renderPlayer();
    startCountdownTick();
  }

  function enterSummaryPhase() {
    stopPlayerTick();
    player.phase = 'summary';
    player.durationSec = Math.max(10, Math.round((Date.now() - player.startedAt) / 1000));

    let totalReps = 0;
    let pullupReps = 0;
    let kcal = 0;
    let bestSinglePullupSet = 0;

    player.completedSets.forEach(cs => {
      const ex = EXERCISE_MAP[cs.exId];
      if (!ex) return;
      kcal += cs.value * (ex.kcalPerUnit || 0.5);
      if (!cs.isTime) {
        totalReps += cs.value;
        if (ex.isPullupCounted) {
          pullupReps += cs.value;
          if (ex.id !== 'negative_pullups' && cs.value > bestSinglePullupSet) {
            bestSinglePullupSet = cs.value;
          }
        }
      }
    });

    player.summary = {
      totalReps,
      pullupReps,
      kcal: Math.max(5, Math.round(kcal)),
      bestSinglePullupSet
    };

    if (bestSinglePullupSet > state.prMaxPullups) {
      player.newPr = true;
    }

    window.SOUND_ENGINE.finish();
    window.SOUND_ENGINE.speak('Отличная работа! Тренировка завершена.');
    renderPlayer();
  }

  function saveFinishedWorkoutAndClose() {
    if (!player || !player.summary) {
      closePlayer();
      return;
    }

    if (player.newPr && player.summary.bestSinglePullupSet > state.prMaxPullups) {
      state.prMaxPullups = player.summary.bestSinglePullupSet;
    }

    if (player.workout.programId && player.workout.dayNum) {
      const pid = player.workout.programId;
      const arr = state.programProgress[pid] || [];
      if (!arr.includes(player.workout.dayNum)) {
        arr.push(player.workout.dayNum);
        arr.sort((a, b) => a - b);
        state.programProgress[pid] = arr;
      }
    }

    // Автоматическая адаптация нагрузки личным тренером по итогу занятия
    const plannedReps = player.steps.reduce((acc, st) => {
      const ex = EXERCISE_MAP[st.exId];
      return acc + (ex && ex.type === 'reps' ? st.target : 0);
    }, 0);
    const completionRatio = plannedReps > 0 ? player.summary.totalReps / plannedReps : 1;

    if (player.feeling === '😎' || completionRatio >= 1.15) {
      state.coach.intensityScale = Math.min(1.45, Math.round(((state.coach.intensityScale || 1) + 0.08) * 100) / 100);
      state.coach.restBonusSec = Math.max(-15, (state.coach.restBonusSec || 0) - 5);
      state.coach.lastFeedback = 'Отличный запас сил! Я немного повысил нагрузку на следующую тренировку, чтобы ты быстрее прогрессировал.';
    } else if (player.feeling === '🔥' || completionRatio < 0.72) {
      state.coach.intensityScale = Math.max(0.75, Math.round(((state.coach.intensityScale || 1) - 0.08) * 100) / 100);
      state.coach.restBonusSec = Math.min(30, (state.coach.restBonusSec || 0) + 10);
      state.coach.lastFeedback = 'Тренировка далась тяжело — я чуть смягчил объём и добавил +10с к отдыху, чтобы ты рос стабильно и без перегруза.';
    } else {
      state.coach.intensityScale = Math.min(1.45, Math.round(((state.coach.intensityScale || 1) + 0.03) * 100) / 100);
      state.coach.lastFeedback = 'Идеальный рабочий темп! Сохраняю плавный рост нагрузки на следующем занятии.';
    }

    state.history.unshift({
      id: 'hist_' + Date.now(),
      dateKey: getLocalDateKey(),
      timestamp: Date.now(),
      title: player.workout.title,
      durationSec: player.durationSec,
      totalReps: player.summary.totalReps,
      pullupReps: player.summary.pullupReps,
      kcal: player.summary.kcal,
      setsDone: player.completedSets.length,
      feeling: player.feeling,
      note: player.note.trim(),
      programId: player.workout.programId || null,
      dayNum: player.workout.dayNum || null
    });

    saveState();
    closePlayer();
    renderAll();
    showToast('Тренировка записана, тренер обновил план! 💪');
  }

  function closePlayer() {
    stopPlayerTick();
    releaseWakeLock();
    player = null;
    document.getElementById('playerOverlay').classList.add('hidden');
    document.body.style.overflow = '';
    document.getElementById('playerShell').innerHTML = '';
  }

  function updateTimerDomOnly() {
    const numEl = document.getElementById('playerTimerNumber');
    const ringEl = document.getElementById('playerTimerRing');
    if (!numEl || !ringEl || !player) return;
    numEl.textContent = player.phase === 'ready' ? String(Math.max(0, player.timerLeft)) : formatClock(player.timerLeft);
    const radius = 82;
    const circumference = 2 * Math.PI * radius;
    const ratio = player.timerTotal > 0 ? Math.max(0, player.timerLeft / player.timerTotal) : 0;
    ringEl.style.strokeDashoffset = String(circumference * (1 - ratio));
  }

  function renderTimerRingHtml(phaseClass, displayText, caption) {
    const radius = 82;
    const circumference = 2 * Math.PI * radius;
    const ratio = player.timerTotal > 0 ? Math.max(0, player.timerLeft / player.timerTotal) : 0;
    const offset = circumference * (1 - ratio);
    return `
      <div class="timer-ring-wrap">
        <svg class="timer-ring-svg" viewBox="0 0 188 188">
          <circle class="timer-ring-bg" cx="94" cy="94" r="${radius}"></circle>
          <circle id="playerTimerRing" class="timer-ring-fg ${phaseClass}" cx="94" cy="94" r="${radius}"
            stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
        </svg>
        <div>
          <div class="timer-number" id="playerTimerNumber">${displayText}</div>
          <div class="timer-caption">${caption}</div>
        </div>
      </div>
    `;
  }

  function renderPlayer() {
    if (!player) return;
    const shell = document.getElementById('playerShell');
    const totalSteps = player.steps.length;
    const progressPct = player.phase === 'summary'
      ? 100
      : Math.round(((player.stepIndex + (player.phase === 'rest' ? 0.6 : 0)) / totalSteps) * 100);

    const topBarHtml = `
      <div class="player-top">
        <button class="icon-btn" id="playerExitBtn" type="button" aria-label="Выйти">✕</button>
        <div class="player-progress">
          <div class="player-progress-bar" style="width:${progressPct}%"></div>
        </div>
        <span class="player-step-label">${Math.min(player.stepIndex + 1, totalSteps)}/${totalSteps}</span>
        <button class="icon-btn" id="playerMuteBtn" type="button" title="Звук">${state.settings.sound ? '🔊' : '🔇'}</button>
      </div>
    `;

    // 1. ФАЗА ПОДГОТОВКИ
    if (player.phase === 'ready') {
      const firstStep = player.steps[0];
      const firstEx = EXERCISE_MAP[firstStep.exId];
      shell.innerHTML = `
        ${topBarHtml}
        <div class="player-stage">
          <div>
            <span class="player-phase-tag ready">Приготовьтесь</span>
            <h2 class="player-ex-title">${escapeHtml(firstEx.name)}</h2>
            <p class="player-ex-sub">✋ ${escapeHtml(firstEx.grip)}</p>
          </div>

          <div class="player-visual">${window.ILLUSTRATIONS.render(firstEx.anim)}</div>

          ${renderTimerRingHtml('ready', String(player.timerLeft), 'до старта')}

          <div class="player-actions">
            <button class="btn btn-primary btn-full" id="readySkipBtn" type="button">Начать сразу →</button>
          </div>
        </div>
      `;
      bindCommonPlayerButtons();
      document.getElementById('readySkipBtn').addEventListener('click', () => {
        stopPlayerTick();
        enterWorkPhase();
      });
      return;
    }

    // 2. ФАЗА РАБОТЫ
    if (player.phase === 'work') {
      const step = player.steps[player.stepIndex];
      const ex = EXERCISE_MAP[step.exId];
      const isLast = player.stepIndex === totalSteps - 1;
      const isTimed = ex.type === 'time';

      const controlHtml = isTimed
        ? `
          ${renderTimerRingHtml('', formatClock(player.timerLeft), player.paused ? 'пауза' : 'держим!')}
          <div class="player-actions">
            <div class="player-actions-row">
              <button class="btn btn-secondary" id="workPauseBtn" type="button">${player.paused ? '▶ Продолжить' : '⏸ Пауза'}</button>
              <button class="btn btn-secondary" id="workAdd10Btn" type="button">+10 сек</button>
            </div>
            <button class="btn btn-primary btn-full" id="workDoneBtn" type="button">
              ${isLast ? '🏁 Завершить тренировку' : '✓ Готово · К отдыху'}
            </button>
          </div>
        `
        : `
          <div class="reps-control">
            <button class="reps-btn" id="repMinusBtn" type="button" aria-label="Меньше">−</button>
            <div class="reps-big">
              <strong id="repActualValue">${player.actualReps}</strong>
              <span>цель: ${step.target} повт.</span>
            </div>
            <button class="reps-btn" id="repPlusBtn" type="button" aria-label="Больше">+</button>
          </div>
          <div class="player-actions">
            <button class="btn btn-primary btn-full" id="workDoneBtn" type="button">
              ${isLast ? '🏁 Завершить тренировку' : '✓ Выполнено · Отдых ' + step.restAfter + 'с'}
            </button>
          </div>
        `;

      shell.innerHTML = `
        ${topBarHtml}
        <div class="player-stage">
          <div>
            <span class="player-phase-tag">Подход ${step.setNum} из ${step.totalSets}${step.note ? ' · ' + escapeHtml(step.note) : ''}</span>
            <h2 class="player-ex-title">${escapeHtml(ex.name)}</h2>
            <p class="player-ex-sub">✋ ${escapeHtml(ex.grip)}</p>
          </div>

          <div class="player-visual">${window.ILLUSTRATIONS.render(ex.anim)}</div>

          <div style="width:100%">
            <button class="btn btn-ghost btn-sm" id="toggleTipBtn" type="button">
              ${player.showTip ? 'Скрыть подсказку ▲' : '💡 Подсказка по технике ▼'}
            </button>
            ${player.showTip ? `<div class="tip-box" style="margin-top:8px;margin-bottom:0;text-align:left">${escapeHtml(ex.tip)}</div>` : ''}
          </div>

          ${controlHtml}
        </div>
      `;

      bindCommonPlayerButtons();

      document.getElementById('toggleTipBtn').addEventListener('click', () => {
        player.showTip = !player.showTip;
        renderPlayer();
      });

      if (isTimed) {
        document.getElementById('workPauseBtn').addEventListener('click', () => {
          player.paused = !player.paused;
          renderPlayer();
        });
        document.getElementById('workAdd10Btn').addEventListener('click', () => {
          player.timerLeft += 10;
          player.timerTotal += 10;
          updateTimerDomOnly();
        });
        document.getElementById('workDoneBtn').addEventListener('click', () => {
          const doneSec = Math.max(1, player.timerTotal - player.timerLeft);
          completeCurrentStep(doneSec);
        });
      } else {
        document.getElementById('repMinusBtn').addEventListener('click', () => {
          player.actualReps = Math.max(0, player.actualReps - 1);
          document.getElementById('repActualValue').textContent = String(player.actualReps);
        });
        document.getElementById('repPlusBtn').addEventListener('click', () => {
          player.actualReps = Math.min(200, player.actualReps + 1);
          document.getElementById('repActualValue').textContent = String(player.actualReps);
        });
        document.getElementById('workDoneBtn').addEventListener('click', () => {
          completeCurrentStep(player.actualReps);
        });
      }
      return;
    }

    // 3. ФАЗА ОТДЫХА
    if (player.phase === 'rest') {
      const nextStep = player.steps[player.stepIndex + 1];
      const nextEx = EXERCISE_MAP[nextStep.exId];
      const nextTarget = nextEx.type === 'time' ? `${nextStep.target} сек` : `${nextStep.target} повт.`;

      shell.innerHTML = `
        ${topBarHtml}
        <div class="player-stage">
          <div>
            <span class="player-phase-tag rest">Отдых · Восстановите дыхание</span>
            <h2 class="player-ex-title">Отдыхаем</h2>
            <p class="player-ex-sub">Встряхните руки и предплечья</p>
          </div>

          ${renderTimerRingHtml('rest', formatClock(player.timerLeft), player.paused ? 'на паузе' : 'до подхода')}

          <div class="next-up-card">
            <div class="ex-thumb">${window.ILLUSTRATIONS.render(nextEx.anim)}</div>
            <div>
              <div style="font-size:0.74rem;color:var(--blue);font-weight:800;text-transform:uppercase">Далее · Подход ${nextStep.setNum}/${nextStep.totalSets}</div>
              <strong style="font-size:0.95rem">${escapeHtml(nextEx.name)}</strong>
              <div style="font-size:0.8rem;color:var(--text-muted)">Цель: ${nextTarget}</div>
            </div>
          </div>

          <div class="player-actions">
            <div class="player-actions-row">
              <button class="btn btn-secondary" id="restAdd20Btn" type="button">+20 сек</button>
              <button class="btn btn-primary" id="restSkipBtn" type="button">Пропустить →</button>
            </div>
          </div>
        </div>
      `;

      bindCommonPlayerButtons();
      document.getElementById('restAdd20Btn').addEventListener('click', () => {
        player.timerLeft += 20;
        player.timerTotal += 20;
        updateTimerDomOnly();
      });
      document.getElementById('restSkipBtn').addEventListener('click', () => {
        stopPlayerTick();
        player.stepIndex += 1;
        enterWorkPhase();
      });
      return;
    }

    // 4. ЭКРАН ЗАВЕРШЕНИЯ
    if (player.phase === 'summary') {
      const sum = player.summary;
      const feelings = [
        { e: '😎', l: 'Легко' },
        { e: '💪', l: 'Отлично' },
        { e: '🔥', l: 'Тяжело' }
      ];

      shell.innerHTML = `
        <div class="player-stage" style="justify-content:center">
          <div>
            <div class="victory-emoji">🏆</div>
            <h2 class="player-ex-title">Тренировка выполнена!</h2>
            <p class="player-ex-sub">${escapeHtml(player.workout.title)}</p>
          </div>

          ${player.newPr ? `<div class="pr-celebrate">🎉 Новый личный рекорд: ${sum.bestSinglePullupSet} подтягиваний за подход!</div>` : ''}

          <div class="summary-grid">
            <div class="summary-stat">
              <strong>${formatSeconds(player.durationSec)}</strong>
              <span>Время</span>
            </div>
            <div class="summary-stat">
              <strong>${sum.totalReps}</strong>
              <span>Повторений</span>
            </div>
            <div class="summary-stat">
              <strong>~${sum.kcal}</strong>
              <span>Ккал</span>
            </div>
          </div>

          <div class="card" style="width:100%;text-align:left">
            <label class="field-label">Как прошла тренировка?</label>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">
              ${feelings.map(f => `
                <button class="btn ${player.feeling === f.e ? 'btn-primary' : 'btn-secondary'} btn-sm" data-feel="${f.e}" type="button">
                  ${f.e} ${f.l}
                </button>
              `).join('')}
            </div>
            <label class="field-label" for="summaryNoteInput">Заметка (необязательно)</label>
            <input class="input" id="summaryNoteInput" type="text" maxlength="80" placeholder="Например: чистая техника, без раскачки" value="${escapeHtml(player.note)}" />
          </div>

          <div class="player-actions">
            <button class="btn btn-primary btn-full" id="saveFinishBtn" type="button">✓ Сохранить результат</button>
          </div>
        </div>
      `;

      shell.querySelectorAll('[data-feel]').forEach(btn => {
        btn.addEventListener('click', () => {
          player.feeling = btn.dataset.feel;
          renderPlayer();
        });
      });
      shell.querySelector('#summaryNoteInput').addEventListener('input', e => {
        player.note = e.target.value;
      });
      shell.querySelector('#saveFinishBtn').addEventListener('click', saveFinishedWorkoutAndClose);
    }
  }

  function bindCommonPlayerButtons() {
    const exitBtn = document.getElementById('playerExitBtn');
    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        if (confirm('Завершить тренировку досрочно? Прогресс этого занятия не сохранится.')) {
          closePlayer();
        }
      });
    }
    const muteBtn = document.getElementById('playerMuteBtn');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        state.settings.sound = !state.settings.sound;
        syncSoundSettings();
        saveState();
        muteBtn.textContent = state.settings.sound ? '🔊' : '🔇';
      });
    }
  }

  // --- Переключение вкладок ---
  function switchTab(tabName) {
    currentTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(p => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.getElementById('mainContent').scrollTop = 0;
    window.scrollTo(0, 0);

    if (tabName === 'workouts') renderWorkoutsTab();
    else if (tabName === 'exercises') renderExercisesTab();
    else if (tabName === 'stats') renderStatsTab();
    else if (tabName === 'settings') renderSettingsTab();
  }

  function renderAll() {
    renderHeader();
    renderWorkoutsTab();
    renderExercisesTab();
    renderStatsTab();
    renderSettingsTab();
  }

  // --- Инициализация PWA и событий ---
  function initPwa() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    const installBtn = document.getElementById('installPwaBtn');
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.classList.remove('hidden');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) {
          openInstallGuideModal();
          return;
        }
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('Приложение установлено! 🎉');
          installBtn.classList.add('hidden');
        }
        deferredInstallPrompt = null;
      });
    }

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (installBtn) installBtn.classList.add('hidden');
    });
  }

  function init() {
    applyTheme();
    syncSoundSettings();

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', e => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    document.getElementById('importFileInput').addEventListener('change', e => {
      handleImportFile(e.target.files[0]);
      e.target.value = '';
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !document.getElementById('modalBackdrop').classList.contains('hidden')) {
        closeModal();
      }
    });

    renderAll();
    initPwa();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
