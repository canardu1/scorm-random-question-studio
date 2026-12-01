(function () {
  'use strict';

  const course = window.COURSE_DATA;
  if (!course) {
    document.body.innerHTML = '<div style="padding:2rem;color:white">Dati corso mancanti.</div>';
    return;
  }

  const $ = (selector) => document.querySelector(selector);
  const elements = {
    courseTitle: $('#courseTitle'),
    brandLogo: $('#brandLogo'),
    courseDescription: $('#courseDescription'),
    courseProgressLabel: $('#courseProgressLabel'),
    courseProgressBar: $('#courseProgressBar'),
    lessonList: $('#lessonList'),
    lessonCounter: $('#lessonCounter'),
    lessonTitle: $('#lessonTitle'),
    lessonStatus: $('#lessonStatus'),
    videoContainer: $('#videoContainer'),
    startOverlay: $('#startOverlay'),
    startOverlayButton: $('#startOverlayButton'),
    playPauseButton: $('#playPauseButton'),
    rewindButton: $('#rewindButton'),
    currentTimeLabel: $('#currentTimeLabel'),
    durationLabel: $('#durationLabel'),
    progressTrack: $('#progressTrack'),
    watchedProgress: $('#watchedProgress'),
    playheadProgress: $('#playheadProgress'),
    infoBanner: $('#infoBanner'),
    questionModal: $('#questionModal'),
    checkpointLabel: $('#checkpointLabel'),
    timerRing: $('#timerRing'),
    timerLabel: $('#timerLabel'),
    questionText: $('#questionText'),
    answersList: $('#answersList'),
    questionFeedback: $('#questionFeedback'),
    submitAnswerButton: $('#submitAnswerButton'),
    continueButton: $('#continueButton'),
    restartButton: $('#restartButton')
  };

  function createScormClient(version) {
    const is2004 = version === '2004';
    const apiName = is2004 ? 'API_1484_11' : 'API';

    function scan(win, depth) {
      if (!win || depth > 12) return null;
      try {
        if (win[apiName]) return win[apiName];
      } catch (_) { /* accesso cross-origin */ }
      try {
        if (win.parent && win.parent !== win) {
          const found = scan(win.parent, depth + 1);
          if (found) return found;
        }
      } catch (_) { /* accesso cross-origin */ }
      try {
        if (win.opener && win.opener !== win) {
          const found = scan(win.opener, depth + 1);
          if (found) return found;
        }
      } catch (_) { /* accesso cross-origin */ }
      return null;
    }

    const api = scan(window, 0);
    let initialized = false;
    const startedAt = Date.now();

    function call(methods, args) {
      if (!api) return 'false';
      for (const method of methods) {
        if (typeof api[method] === 'function') {
          try {
            return String(api[method].apply(api, args || []));
          } catch (_) {
            return 'false';
          }
        }
      }
      return 'false';
    }

    function get(elementName) {
      return call(is2004 ? ['GetValue'] : ['LMSGetValue'], [elementName]);
    }

    function set(elementName, value) {
      return call(is2004 ? ['SetValue'] : ['LMSSetValue'], [elementName, String(value)]);
    }

    function sessionTime() {
      const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      if (is2004) {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `PT${h}H${m}M${s}S`;
      }
      const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
      const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      return `${h}:${m}:${s}.00`;
    }

    return {
      available: Boolean(api),
      initialize() {
        if (!api || initialized) return initialized;
        initialized = call(is2004 ? ['Initialize'] : ['LMSInitialize'], ['']) === 'true';
        return initialized;
      },
      getSuspendData() {
        if (!api) return '';
        return get('cmi.suspend_data') || '';
      },
      persist(data, completed) {
        if (!api || !initialized) return;
        set('cmi.suspend_data', data);
        if (is2004) {
          set('cmi.completion_status', completed ? 'completed' : 'incomplete');
          if (completed) set('cmi.success_status', 'passed');
          set('cmi.session_time', sessionTime());
        } else {
          set('cmi.core.lesson_status', completed ? 'completed' : 'incomplete');
          set('cmi.core.session_time', sessionTime());
        }
        call(is2004 ? ['Commit'] : ['LMSCommit'], ['']);
      },
      terminate() {
        if (!api || !initialized) return;
        call(is2004 ? ['Commit'] : ['LMSCommit'], ['']);
        call(is2004 ? ['Terminate'] : ['LMSFinish'], ['']);
        initialized = false;
      }
    };
  }

  const scorm = createScormClient(course.scormVersion);

  function fingerprintCourse() {
    const source = `${course.title}|${course.lessons.map((lesson) => `${lesson.id}:${lesson.title}`).join('|')}`;
    let hash = 0;
    for (let index = 0; index < source.length; index += 1) {
      hash = ((hash << 5) - hash + source.charCodeAt(index)) | 0;
    }
    return String(hash);
  }

  const fingerprint = fingerprintCourse();
  function emptyState() {
    return { fingerprint, lessons: {}, global: { watchSinceQuestion: 0 } };
  }
  let state = emptyState();

  function parseSavedState() {
    const raw = scorm.getSuspendData();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.fingerprint === fingerprint && parsed.lessons) state = parsed;
    } catch (_) {
      state = emptyState();
    }
  }

  function shuffle(array) {
    const copy = array.slice();
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
    }
    return copy;
  }

  function shuffledQuestionIndexes(lesson) {
    return shuffle(lesson.questions.map((_question, index) => index));
  }

  function generateSchedule(duration) {
    if (!Number.isFinite(duration) || duration <= 4) return [1];
    const maxGap = Math.max(60, Number(course.settings.maxGapMinutes || 15) * 60);
    const minGap = Math.max(0, Number(course.settings.minGapMinutes || 10) * 60);
    const edge = duration < 90 ? Math.min(5, duration * 0.1) : Math.min(30, Math.max(5, duration * 0.06));
    let start = edge;
    let end = duration - edge;
    if (end <= start) {
      start = Math.max(0.5, duration * 0.25);
      end = Math.max(start + 0.5, duration * 0.75);
    }

    const usableLength = Math.max(1, end - start);
    const maxBySpacing = Math.max(1, Math.floor(usableLength / Math.max(1, minGap)) + 1);
    const minimalCount = Math.max(1, Math.ceil(duration / maxGap) - 1);

    function valid(times) {
      if (!times.length) return false;
      let previous = 0;
      for (const time of times) {
        if (time - previous > maxGap + 1) return false;
        if (previous > 0 && time - previous < minGap - 0.05) return false;
        previous = time;
      }
      return duration - previous <= maxGap + 1;
    }

    function randomTimes(count) {
      return Array.from({ length: count }, () => start + Math.random() * usableLength).sort((a, b) => a - b);
    }

    for (let count = minimalCount; count <= maxBySpacing; count += 1) {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        const candidate = randomTimes(count);
        if (valid(candidate)) return candidate.map((time) => Math.round(time * 10) / 10);
      }
    }

    const fallbackCount = Math.max(1, Math.min(maxBySpacing, Math.ceil(duration / maxGap)));
    return Array.from({ length: fallbackCount }, (_item, index) => {
      const time = start + usableLength * ((index + 1) / (fallbackCount + 1));
      return Math.round(time * 10) / 10;
    });
  }

  function freshLessonState(lesson, duration) {
    const schedule = Number.isFinite(duration) && duration > 0 ? generateSchedule(duration) : [];
    return {
      completed: false,
      maxTime: 0,
      ended: false,
      duration: Number.isFinite(duration) ? duration : 0,
      schedule,
      passed: schedule.map(() => false),
      questionQueue: shuffledQuestionIndexes(lesson),
      attempt: 1
    };
  }

  function getGlobalState() {
    if (!state.global || typeof state.global !== 'object') state.global = { watchSinceQuestion: 0 };
    if (!Number.isFinite(state.global.watchSinceQuestion) || state.global.watchSinceQuestion < 0) {
      state.global.watchSinceQuestion = 0;
    }
    return state.global;
  }

  function getLessonState(lesson) {
    if (!state.lessons[lesson.id]) state.lessons[lesson.id] = freshLessonState(lesson);
    const lessonState = state.lessons[lesson.id];
    lessonState.passed = Array.isArray(lessonState.passed) ? lessonState.passed : [];
    lessonState.schedule = Array.isArray(lessonState.schedule) ? lessonState.schedule : [];
    lessonState.questionQueue = Array.isArray(lessonState.questionQueue) ? lessonState.questionQueue : [];
    return lessonState;
  }

  function ensureSchedule(lesson, duration) {
    const lessonState = getLessonState(lesson);
    const needsSchedule = !lessonState.schedule.length || Math.abs((lessonState.duration || 0) - duration) > 2;
    if (needsSchedule && Number.isFinite(duration) && duration > 0) {
      const oldPassedCount = lessonState.passed.filter(Boolean).length;
      lessonState.duration = duration;
      lessonState.schedule = generateSchedule(duration);
      lessonState.passed = lessonState.schedule.map((_time, index) => index < oldPassedCount);
      if (!lessonState.questionQueue.length) lessonState.questionQueue = shuffledQuestionIndexes(lesson);
    }
    return lessonState;
  }

  function allCheckpointsPassed(lessonState) {
    return lessonState.schedule.length > 0 && lessonState.passed.every(Boolean);
  }

  function allLessonsCompleted() {
    return course.lessons.every((lesson) => getLessonState(lesson).completed);
  }

  function courseCompletionRatio() {
    if (!course.lessons.length) return 0;
    return course.lessons.filter((lesson) => getLessonState(lesson).completed).length / course.lessons.length;
  }

  let saveTimer = null;
  function persistState(immediate) {
    clearTimeout(saveTimer);
    saveTimer = null;
    const write = () => scorm.persist(JSON.stringify(state), allLessonsCompleted());
    if (immediate) write();
    else saveTimer = setTimeout(write, 2500);
  }

  function flushPendingSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    scorm.persist(JSON.stringify(state), allLessonsCompleted());
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  class Mp4Controller {
    constructor(container, lesson, events) {
      this.events = events;
      this.video = document.createElement('video');
      this.video.src = lesson.src;
      this.video.preload = 'metadata';
      this.video.playsInline = true;
      this.video.controls = false;
      this.video.disablePictureInPicture = true;
      this.video.addEventListener('loadedmetadata', () => this.events.onReady(this.video.duration));
      this.video.addEventListener('timeupdate', () => this.events.onTimeUpdate(this.video.currentTime));
      this.video.addEventListener('ended', () => this.events.onEnded());
      this.video.addEventListener('play', () => this.events.onPlayState(true));
      this.video.addEventListener('pause', () => this.events.onPlayState(false));
      this.video.addEventListener('error', () => this.events.onError('Impossibile caricare il video MP4.'));
      container.appendChild(this.video);
    }
    play() { return this.video.play().catch(() => undefined); }
    pause() { this.video.pause(); return Promise.resolve(); }
    seek(time) {
      this.video.currentTime = Math.max(0, time);
      return Promise.resolve();
    }
    destroy() {
      this.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
    }
  }

  class VimeoController {
    constructor(container, lesson, events) {
      this.events = events;
      this.ready = false;
      this.iframe = document.createElement('iframe');
      this.iframe.allow = 'autoplay; fullscreen; picture-in-picture';
      this.iframe.allowFullscreen = true;
      this.iframe.src = this.embedUrl(lesson.embedUrl);
      container.appendChild(this.iframe);

      if (!window.Vimeo || !window.Vimeo.Player) {
        events.onError('Impossibile caricare il player Vimeo. Verifica la connessione internet.');
        return;
      }
      this.player = new Vimeo.Player(this.iframe);
      this.player.ready().then(async () => {
        this.ready = true;
        const duration = await this.player.getDuration();
        this.events.onReady(duration);
      }).catch(() => this.events.onError('Video Vimeo non disponibile o non incorporabile.'));
      this.player.on('timeupdate', (data) => this.events.onTimeUpdate(data.seconds));
      this.player.on('ended', () => this.events.onEnded());
      this.player.on('play', () => this.events.onPlayState(true));
      this.player.on('pause', () => this.events.onPlayState(false));
      this.player.on('error', () => this.events.onError('Errore durante la riproduzione Vimeo.'));
    }
    embedUrl(url) {
      try {
        const parsed = new URL(url);
        parsed.searchParams.set('autoplay', '0');
        parsed.searchParams.set('controls', '0');
        parsed.searchParams.set('playsinline', '1');
        parsed.searchParams.set('keyboard', '0');
        return parsed.toString();
      } catch (_) {
        return url;
      }
    }
    play() { return this.player ? this.player.play().catch(() => undefined) : Promise.resolve(); }
    pause() { return this.player ? this.player.pause().catch(() => undefined) : Promise.resolve(); }
    seek(time) { return this.player ? this.player.setCurrentTime(Math.max(0, time)).catch(() => undefined) : Promise.resolve(); }
    destroy() {
      if (this.player) {
        try {
          const result = this.player.destroy();
          if (result && typeof result.catch === 'function') result.catch(() => undefined);
        } catch (_) { /* distruzione player già avvenuta */ }
      }
      this.iframe.remove();
    }
  }

  let currentLessonIndex = 0;
  let controller = null;
  let duration = 0;
  let currentTime = 0;
  let isPlaying = false;
  let questionActive = false;
  let suppressTimeUpdates = false;
  let selectedAnswerIndex = null;
  let currentQuestionContext = null;
  let countdownInterval = null;
  let loadToken = 0;
  let timeBaseline = null;

  function currentLesson() {
    return course.lessons[currentLessonIndex];
  }

  function updatePlaybackUi() {
    elements.currentTimeLabel.textContent = formatTime(currentTime);
    elements.durationLabel.textContent = formatTime(duration);
    const playhead = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
    const lessonState = getLessonState(currentLesson());
    const watched = duration ? Math.min(100, ((lessonState.maxTime || 0) / duration) * 100) : 0;
    elements.playheadProgress.style.width = `${playhead}%`;
    elements.watchedProgress.style.width = `${watched}%`;
    elements.progressTrack.setAttribute('aria-valuenow', String(Math.round(playhead)));
  }

  function updateTransportUi() {
    elements.playPauseButton.textContent = isPlaying ? 'Pausa' : 'Play';
    elements.playPauseButton.disabled = questionActive || !controller;
    elements.rewindButton.disabled = questionActive || !controller;
  }

  function renderCourseProgress() {
    const percent = Math.round(courseCompletionRatio() * 100);
    elements.courseProgressLabel.textContent = `${percent}%`;
    elements.courseProgressBar.style.width = `${percent}%`;
  }

  function renderLessonList() {
    elements.lessonList.innerHTML = course.lessons.map((lesson, index) => {
      const lessonState = getLessonState(lesson);
      const completed = lessonState.completed;
      return `
        <button class="lesson-nav-item ${index === currentLessonIndex ? 'active' : ''} ${completed ? 'completed' : ''}" data-lesson-index="${index}">
          <span class="number">${index + 1}</span>
          <span class="title">${escapeHtml(lesson.title)}</span>
          <span class="state">${completed ? '✓' : '●'}</span>
        </button>
      `;
    }).join('');
    renderCourseProgress();
  }

  function renderLessonHeader() {
    const lesson = currentLesson();
    const lessonState = getLessonState(lesson);
    elements.lessonCounter.textContent = `LEZIONE ${currentLessonIndex + 1} DI ${course.lessons.length}`;
    elements.lessonTitle.textContent = lesson.title;
    elements.lessonStatus.textContent = lessonState.completed ? 'Completata' : 'Da completare';
    elements.lessonStatus.classList.toggle('completed', lessonState.completed);
  }

  function setBanner(message, type) {
    elements.infoBanner.textContent = message;
    elements.infoBanner.className = `info-banner ${type || ''}`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async function controlledSeek(time) {
    if (!controller) return;
    suppressTimeUpdates = true;
    timeBaseline = null;
    await controller.seek(Math.max(0, time));
    setTimeout(() => { suppressTimeUpdates = false; }, 450);
  }

  function firstUnpassedCheckpoint(lessonState) {
    const index = lessonState.passed.findIndex((passed) => !passed);
    return index >= 0 ? { index, time: lessonState.schedule[index] } : null;
  }

  function cappedSeekTarget(lessonState, target) {
    let capped = Math.min(Math.max(0, target), Math.max(0, lessonState.maxTime || 0));
    const checkpoint = firstUnpassedCheckpoint(lessonState);
    if (checkpoint && capped > checkpoint.time) capped = Math.max(0, checkpoint.time - 0.2);
    return capped;
  }

  function resetQuestionButtons() {
    elements.submitAnswerButton.classList.remove('hidden');
    elements.submitAnswerButton.disabled = true;
    elements.continueButton.classList.add('hidden');
    elements.restartButton.classList.add('hidden');
  }

  function stopCountdown() {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }

  function startCountdown(totalSeconds, onTimeout) {
    stopCountdown();
    const circumference = 169.65;
    const endsAt = Date.now() + totalSeconds * 1000;
    const tick = () => {
      const remaining = Math.max(0, (endsAt - Date.now()) / 1000);
      elements.timerLabel.textContent = String(Math.ceil(remaining));
      elements.timerRing.style.strokeDashoffset = String(circumference * (1 - remaining / totalSeconds));
      elements.timerRing.parentElement.parentElement.classList.toggle('danger', remaining <= 8);
      if (remaining <= 0) {
        stopCountdown();
        onTimeout();
      }
    };
    tick();
    countdownInterval = setInterval(tick, 100);
  }

  function nextQuestionIndex(lesson, lessonState) {
    if (!lessonState.questionQueue.length) lessonState.questionQueue = shuffledQuestionIndexes(lesson);
    return lessonState.questionQueue.shift();
  }

  function renderQuestion(lesson, question, checkpointIndex, totalCheckpoints) {
    selectedAnswerIndex = null;
    const answerOrder = shuffle(question.answers.map((answer, index) => ({ answer, index })));
    currentQuestionContext = { lesson, question, checkpointIndex, answerOrder };
    elements.checkpointLabel.textContent = `Checkpoint ${checkpointIndex + 1} di ${totalCheckpoints}`;
    elements.questionText.textContent = question.text;
    elements.questionFeedback.textContent = '';
    elements.questionFeedback.className = 'question-feedback';
    resetQuestionButtons();
    elements.answersList.innerHTML = answerOrder.map((item, displayIndex) => `
      <button class="answer-option" data-answer-index="${item.index}">
        <span class="answer-letter">${String.fromCharCode(65 + displayIndex)}</span>
        <span>${escapeHtml(item.answer)}</span>
      </button>
    `).join('');
    elements.questionModal.classList.remove('hidden');
  }

  function triggerQuestion(checkpointIndex) {
    const lesson = currentLesson();
    const lessonState = getLessonState(lesson);
    if (questionActive || lessonState.completed || lessonState.passed[checkpointIndex]) return;
    getGlobalState().watchSinceQuestion = 0;
    questionActive = true;
    controller.pause();
    updateTransportUi();
    const questionIndex = nextQuestionIndex(lesson, lessonState);
    const question = lesson.questions[questionIndex];
    renderQuestion(lesson, question, checkpointIndex, lessonState.schedule.length);
    persistState(true);
    startCountdown(Number(course.settings.answerSeconds || 30), handleTimeout);
  }

  function minimumQuestionGapSeconds() {
    return Math.max(0, Number(course.settings.minGapMinutes || 10) * 60);
  }

  function canTriggerQuestionNow() {
    return getGlobalState().watchSinceQuestion >= minimumQuestionGapSeconds();
  }

  function maybeTriggerQuestion(seconds) {
    const lessonState = getLessonState(currentLesson());
    if (questionActive || lessonState.completed) return;
    const checkpointIndex = lessonState.schedule.findIndex((time, index) => !lessonState.passed[index] && seconds >= time - 0.05);
    if (checkpointIndex >= 0 && canTriggerQuestionNow()) triggerQuestion(checkpointIndex);
  }

  function completeLesson() {
    const lesson = currentLesson();
    const lessonState = getLessonState(lesson);
    lessonState.completed = true;
    lessonState.ended = true;
    lessonState.maxTime = Math.max(lessonState.maxTime || 0, duration || 0);
    renderLessonList();
    renderLessonHeader();
    updatePlaybackUi();
    if (allLessonsCompleted()) {
      setBanner('Corso completato. Il completamento è stato comunicato al LMS.', 'success');
    } else {
      setBanner('Lezione completata. Puoi passare alla lezione successiva dal menu laterale.', 'success');
    }
    persistState(true);
  }

  function resetLessonAfterFailure() {
    const lesson = currentLesson();
    const previousAttempt = getLessonState(lesson).attempt || 1;
    state.lessons[lesson.id] = freshLessonState(lesson, duration);
    state.lessons[lesson.id].attempt = previousAttempt + 1;
    state.lessons[lesson.id].duration = duration;
    persistState(true);
  }

  async function restartLesson() {
    stopCountdown();
    questionActive = false;
    currentQuestionContext = null;
    elements.questionModal.classList.add('hidden');
    resetLessonAfterFailure();
    currentTime = 0;
    isPlaying = false;
    renderLessonList();
    renderLessonHeader();
    updatePlaybackUi();
    updateTransportUi();
    await controlledSeek(0);
    elements.startOverlay.classList.remove('hidden');
    setBanner('Risposta errata o tempo scaduto: la lezione è stata azzerata. Ricomincia dall’inizio.', 'error');
  }

  function finishCorrectAnswer(question, checkpointIndex) {
    const lessonState = getLessonState(currentLesson());
    lessonState.passed[checkpointIndex] = true;
    persistState(true);
    elements.questionFeedback.className = 'question-feedback success';
    elements.questionFeedback.textContent = question.explanation
      ? `Risposta corretta. ${question.explanation}`
      : 'Risposta corretta. Puoi continuare il video.';
    elements.submitAnswerButton.classList.add('hidden');
    elements.continueButton.classList.remove('hidden');
  }

  function finishWrongAnswer(message) {
    elements.questionFeedback.className = 'question-feedback error';
    elements.questionFeedback.textContent = message;
    elements.submitAnswerButton.classList.add('hidden');
    elements.restartButton.classList.remove('hidden');
  }

  function handleSubmitAnswer() {
    if (!currentQuestionContext || selectedAnswerIndex === null) return;
    stopCountdown();
    const { question, checkpointIndex } = currentQuestionContext;
    const answerButtons = Array.from(elements.answersList.querySelectorAll('.answer-option'));
    answerButtons.forEach((button) => { button.disabled = true; });
    const selectedButton = elements.answersList.querySelector(`[data-answer-index="${selectedAnswerIndex}"]`);
    if (selectedAnswerIndex === question.correctIndex) {
      selectedButton.classList.add('correct');
      finishCorrectAnswer(question, checkpointIndex);
    } else {
      selectedButton.classList.add('wrong');
      finishWrongAnswer('Risposta errata. La lezione deve essere vista da capo.');
    }
  }

  function handleTimeout() {
    if (!currentQuestionContext) return;
    Array.from(elements.answersList.querySelectorAll('.answer-option')).forEach((button) => { button.disabled = true; });
    finishWrongAnswer('Tempo scaduto. La lezione deve essere vista da capo.');
  }

  function closeQuestionAndResume() {
    stopCountdown();
    const lessonState = getLessonState(currentLesson());
    questionActive = false;
    currentQuestionContext = null;
    elements.questionModal.classList.add('hidden');
    updateTransportUi();
    if (lessonState.ended && allCheckpointsPassed(lessonState)) {
      completeLesson();
    } else {
      controller.play();
    }
  }

  function handleTimeUpdate(seconds) {
    if (suppressTimeUpdates || questionActive || !Number.isFinite(seconds)) return;
    const lessonState = getLessonState(currentLesson());
    if (!lessonState.completed && seconds > (lessonState.maxTime || 0) + 1.25) {
      controlledSeek(lessonState.maxTime || 0);
      return;
    }

    if (timeBaseline === null) {
      timeBaseline = seconds;
    } else {
      const delta = seconds - timeBaseline;
      if (delta > 0 && delta <= 2) getGlobalState().watchSinceQuestion += delta;
      timeBaseline = seconds;
    }

    currentTime = seconds;
    if (!lessonState.completed) lessonState.maxTime = Math.max(lessonState.maxTime || 0, seconds);
    updatePlaybackUi();
    maybeTriggerQuestion(seconds);
    persistState(false);
  }

  function handleEnded() {
    const lessonState = getLessonState(currentLesson());
    currentTime = duration;
    lessonState.maxTime = Math.max(lessonState.maxTime || 0, duration || 0);
    lessonState.ended = true;
    updatePlaybackUi();
    if (allCheckpointsPassed(lessonState)) {
      completeLesson();
    } else {
      const checkpoint = firstUnpassedCheckpoint(lessonState);
      if (checkpoint && canTriggerQuestionNow()) triggerQuestion(checkpoint.index);
      else completeLesson();
    }
    persistState(true);
  }

  async function handleDurationReady(loadedDuration) {
    duration = Number.isFinite(loadedDuration) ? loadedDuration : 0;
    const lesson = currentLesson();
    const lessonState = ensureSchedule(lesson, duration);
    renderLessonHeader();
    updatePlaybackUi();
    if (lessonState.maxTime > 1 && !lessonState.completed) {
      await controlledSeek(cappedSeekTarget(lessonState, lessonState.maxTime));
    }
  }

  function handlePlayerError(message) {
    setBanner(message, 'error');
  }

  async function selectLesson(index) {
    if (questionActive || index === currentLessonIndex && controller) return;
    flushPendingSave();
    currentLessonIndex = index;
    const token = ++loadToken;
    const lesson = currentLesson();
    if (controller) controller.destroy();
    controller = null;
    duration = 0;
    currentTime = 0;
    timeBaseline = null;
    isPlaying = false;
    elements.videoContainer.innerHTML = '';
    elements.startOverlay.classList.remove('hidden');
    renderLessonList();
    renderLessonHeader();
    updatePlaybackUi();
    updateTransportUi();
    setBanner('Le domande appariranno in punti casuali. Hai 30 secondi per rispondere: in caso di errore o timeout la lezione ripartirà da zero.', '');

    const events = {
      onReady: (loadedDuration) => { if (token === loadToken) handleDurationReady(loadedDuration); },
      onTimeUpdate: (seconds) => { if (token === loadToken) handleTimeUpdate(seconds); },
      onEnded: () => { if (token === loadToken) handleEnded(); },
      onPlayState: (playing) => {
        if (token !== loadToken) return;
        isPlaying = playing;
        if (playing) elements.startOverlay.classList.add('hidden');
        updateTransportUi();
      },
      onError: handlePlayerError
    };

    controller = lesson.type === 'mp4'
      ? new Mp4Controller(elements.videoContainer, lesson, events)
      : new VimeoController(elements.videoContainer, lesson, events);
    updateTransportUi();
  }

  function togglePlay() {
    if (!controller || questionActive) return;
    if (isPlaying) controller.pause();
    else controller.play();
  }

  function rewindTenSeconds() {
    if (!controller || questionActive) return;
    controlledSeek(Math.max(0, currentTime - 10));
  }

  function seekFromProgress(event) {
    if (!controller || questionActive || !duration) return;
    const rect = elements.progressTrack.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const requested = ratio * duration;
    const lessonState = getLessonState(currentLesson());
    const target = lessonState.completed ? requested : cappedSeekTarget(lessonState, requested);
    if (requested > target + 0.5) {
      setBanner('Non puoi saltare in avanti: puoi tornare indietro solo sulle parti già viste.', 'error');
      return;
    }
    controlledSeek(target);
  }

  elements.playPauseButton.addEventListener('click', togglePlay);
  elements.startOverlayButton.addEventListener('click', togglePlay);
  elements.rewindButton.addEventListener('click', rewindTenSeconds);
  elements.progressTrack.addEventListener('click', seekFromProgress);
  elements.submitAnswerButton.addEventListener('click', handleSubmitAnswer);
  elements.continueButton.addEventListener('click', closeQuestionAndResume);
  elements.restartButton.addEventListener('click', restartLesson);

  elements.answersList.addEventListener('click', (event) => {
    const button = event.target.closest('.answer-option');
    if (!button || button.disabled || !currentQuestionContext) return;
    selectedAnswerIndex = Number(button.dataset.answerIndex);
    Array.from(elements.answersList.querySelectorAll('.answer-option')).forEach((option) => option.classList.remove('selected'));
    button.classList.add('selected');
    elements.submitAnswerButton.disabled = false;
  });

  elements.lessonList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-lesson-index]');
    if (!button) return;
    selectLesson(Number(button.dataset.lessonIndex));
  });

  document.addEventListener('keydown', (event) => {
    if (questionActive) return;
    if (event.code === 'Space' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
      event.preventDefault();
      togglePlay();
    }
  });

  window.addEventListener('beforeunload', () => {
    flushPendingSave();
    scorm.terminate();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingSave();
  });

  function initialize() {
    document.title = course.title || 'Corso SCORM';
    elements.courseTitle.textContent = course.title || 'Corso SCORM';
    elements.courseDescription.textContent = course.description || '';
    if (course.branding?.logo) {
      elements.brandLogo.src = course.branding.logo;
      elements.brandLogo.classList.remove('hidden');
    }
    scorm.initialize();
    parseSavedState();
    renderLessonList();
    const firstIncomplete = course.lessons.findIndex((lesson) => !getLessonState(lesson).completed);
    selectLesson(firstIncomplete >= 0 ? firstIncomplete : 0);
  }

  initialize();
})();
