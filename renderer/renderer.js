const STORAGE_KEY = 'scorm-random-question-studio-project';

const $ = (selector) => document.querySelector(selector);
const lessonsList = $('#lessonsList');
const toast = $('#toast');
const themeApi = window.SCORM_THEME_PRESETS;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function uid(prefix) {
  return `${prefix}-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function createQuestion() {
  return {
    id: uid('q'),
    text: '',
    answers: ['', '', '', ''],
    correctIndex: 0,
    explanation: ''
  };
}

function createLesson(index = 0) {
  return {
    id: uid('lesson'),
    title: `Lezione ${index + 1}`,
    type: 'mp4',
    sourcePath: '',
    vimeoUrl: '',
    questions: [createQuestion()]
  };
}

function defaultBranding() {
  return themeApi.normalizeTheme({ preset: 'control-dark' });
}

function defaultProject() {
  return {
    title: '',
    description: '',
    settings: { maxGapMinutes: 15, minGapMinutes: 10 },
    branding: defaultBranding(),
    lessons: [createLesson(0)]
  };
}

function normalizeProject(project) {
  const base = defaultProject();
  const normalized = {
    title: String(project?.title ?? base.title),
    description: String(project?.description ?? ''),
    settings: {
      maxGapMinutes: Number(project?.settings?.maxGapMinutes ?? 15),
      minGapMinutes: Number(project?.settings?.minGapMinutes ?? 10)
    },
    branding: themeApi.normalizeTheme(project?.branding || base.branding),
    lessons: Array.isArray(project?.lessons) ? project.lessons.map((lesson, index) => ({
      id: lesson.id || uid('lesson'),
      title: String(lesson.title ?? `Lezione ${index + 1}`),
      type: lesson.type === 'vimeo' ? 'vimeo' : 'mp4',
      sourcePath: String(lesson.sourcePath ?? ''),
      vimeoUrl: String(lesson.vimeoUrl ?? ''),
      questions: Array.isArray(lesson.questions) && lesson.questions.length ? lesson.questions.map((question) => ({
        id: question.id || uid('q'),
        text: String(question.text ?? ''),
        answers: [0, 1, 2, 3].map((answerIndex) => String(question.answers?.[answerIndex] ?? '')),
        correctIndex: Number.isInteger(question.correctIndex) ? question.correctIndex : 0,
        explanation: String(question.explanation ?? '')
      })) : [createQuestion()]
    })) : base.lessons
  };
  return normalized;
}

function loadInitialProject() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeProject(JSON.parse(saved)) : defaultProject();
  } catch {
    return defaultProject();
  }
}

let project = loadInitialProject();
let validationTimer = null;
let toastTimer = null;

function persistLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
}

function showToast(message, type = 'success') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  toastTimer = setTimeout(() => toast.className = 'toast', 4200);
}

function fileName(filePath) {
  return filePath ? filePath.split(/[\\/]/).pop() : '';
}

function isValidVimeoUrl(value) {
  try {
    const url = new URL(value);
    return /(^|\.)(player\.)?vimeo\.com$/.test(url.hostname) && /\d+/.test(url.pathname);
  } catch {
    return false;
  }
}

function validateProject() {
  const errors = [];
  if (!project.title.trim()) errors.push('Inserisci il titolo del corso.');
  if (!project.lessons.length) errors.push('Aggiungi almeno una lezione.');
  if (!(Number(project.settings.maxGapMinutes) > 0) || Number(project.settings.maxGapMinutes) > 15) {
    errors.push('L’intervallo massimo deve essere tra 1 e 15 minuti.');
  }
  if (!(Number(project.settings.minGapMinutes) >= 5)) errors.push('L’intervallo minimo deve essere di almeno 5 minuti.');
  if (Number(project.settings.minGapMinutes) >= Number(project.settings.maxGapMinutes)) {
    errors.push('L’intervallo minimo deve essere inferiore al massimo.');
  }

  project.lessons.forEach((lesson, lessonIndex) => {
    const label = `Lezione ${lessonIndex + 1}`;
    if (!lesson.title.trim()) errors.push(`${label}: titolo mancante.`);
    if (lesson.type === 'mp4' && !/\.mp4$/i.test(lesson.sourcePath || '')) errors.push(`${label}: seleziona un file MP4.`);
    if (lesson.type === 'vimeo' && !isValidVimeoUrl(lesson.vimeoUrl)) errors.push(`${label}: inserisci un URL Vimeo valido.`);
    if (!lesson.questions.length) errors.push(`${label}: aggiungi almeno una domanda.`);
    lesson.questions.forEach((question, questionIndex) => {
      const qlabel = `${label}, domanda ${questionIndex + 1}`;
      const filledAnswers = question.answers.filter((answer) => answer.trim());
      if (!question.text.trim()) errors.push(`${qlabel}: testo mancante.`);
      if (filledAnswers.length < 2) errors.push(`${qlabel}: servono almeno due risposte.`);
      if (!question.answers[question.correctIndex]?.trim()) errors.push(`${qlabel}: la risposta corretta non può essere vuota.`);
    });
  });
  if (project.branding.logoPath && !/\.(png|jpe?g|svg|webp)$/i.test(project.branding.logoPath)) {
    errors.push('Il logo deve essere PNG, JPG, SVG o WebP.');
  }
  return errors;
}

function renderValidation() {
  const errors = validateProject();
  $('#lessonCount').textContent = project.lessons.length;
  $('#questionCount').textContent = project.lessons.reduce((sum, lesson) => sum + lesson.questions.length, 0);
  const panel = $('#validationPanel');
  if (!errors.length) {
    panel.innerHTML = '<div class="ok">✓ Progetto pronto per l’export SCORM.</div>';
    return;
  }
  panel.innerHTML = errors.slice(0, 8).map((error) => `<div class="error">${escapeHtml(error)}</div>`).join('') +
    (errors.length > 8 ? `<div class="error">…altri ${errors.length - 8} problemi da correggere.</div>` : '');
}

function scheduleValidation() {
  clearTimeout(validationTimer);
  validationTimer = setTimeout(renderValidation, 120);
}

function renderSettings() {
  $('#courseTitle').value = project.title;
  $('#courseDescription').value = project.description;
  $('#maxGapMinutes').value = project.settings.maxGapMinutes;
  $('#minGapMinutes').value = project.settings.minGapMinutes;
}

function fileUrl(filePath) {
  return `file://${encodeURI(filePath).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
}

function populateThemeControls() {
  const presetSelect = $('#themePreset');
  if (!presetSelect.options.length) {
    presetSelect.innerHTML = Object.entries(themeApi.THEME_PRESETS).map(([id, preset]) =>
      `<option value="${id}">${escapeHtml(preset.label)}</option>`
    ).join('') + '<option value="custom">Personalizzato</option>';
    $('#fontSelect').innerHTML = Object.entries(themeApi.FONT_STACKS).map(([id, font]) =>
      `<option value="${id}">${escapeHtml(font.label)}</option>`
    ).join('');
    $('#radiusSelect').innerHTML = Object.entries(themeApi.RADIUS_VALUES).map(([id, radius]) =>
      `<option value="${id}">${escapeHtml(radius.label)}</option>`
    ).join('');
  }
}

function updateThemePreview() {
  const theme = project.branding;
  const preview = $('#playerPreview');
  const colors = theme.colors;
  preview.style.setProperty('--preview-primary', colors.primary);
  preview.style.setProperty('--preview-accent', colors.accent);
  preview.style.setProperty('--preview-bg', colors.background);
  preview.style.setProperty('--preview-surface', colors.surface);
  preview.style.setProperty('--preview-text', colors.text);
  preview.style.setProperty('--preview-radius', `${Math.min(themeApi.RADIUS_VALUES[theme.radius].value, 28)}px`);
  preview.style.fontFamily = themeApi.FONT_STACKS[theme.font].stack;
  preview.querySelector('.preview-main').classList.toggle('sidebar-right', theme.layout === 'sidebar-right');

  const title = project.title.trim();
  $('#previewBrandMark').textContent = title ? title.split(/\s+/).slice(0, 2).join(' ').toUpperCase() : 'BRAND';
  const previewLogo = $('#previewLogo');
  if (theme.logoPath) {
    previewLogo.src = fileUrl(theme.logoPath);
    previewLogo.classList.remove('hidden');
  } else {
    previewLogo.removeAttribute('src');
    previewLogo.classList.add('hidden');
  }
}

function renderThemeControls() {
  populateThemeControls();
  const theme = project.branding;
  $('#themePreset').value = theme.preset;
  $('#fontSelect').value = theme.font;
  $('#layoutSelect').value = theme.layout;
  $('#radiusSelect').value = theme.radius;
  $('#colorPrimary').value = theme.colors.primary;
  $('#colorAccent').value = theme.colors.accent;
  $('#colorBackground').value = theme.colors.background;
  $('#colorSurface').value = theme.colors.surface;
  $('#colorText').value = theme.colors.text;
  $('#logoFileLabel').textContent = theme.logoPath ? fileName(theme.logoPath) : 'Nessun logo';
  $('#logoFileLabel').title = theme.logoPath || '';
  $('#removeLogoBtn').classList.toggle('hidden', !theme.logoPath);
  updateThemePreview();
}

function applyThemePreset(presetId) {
  const preset = themeApi.THEME_PRESETS[presetId];
  if (!preset) return;
  const logoPath = project.branding.logoPath;
  project.branding = themeApi.normalizeTheme({ ...clone(preset), preset: presetId, logoPath });
}

function updateBrandingField(target) {
  const colorFields = {
    colorPrimary: 'primary',
    colorAccent: 'accent',
    colorBackground: 'background',
    colorSurface: 'surface',
    colorText: 'text'
  };
  let handled = true;
  if (target.id === 'themePreset') {
    if (target.value !== 'custom') applyThemePreset(target.value);
    renderThemeControls();
  } else if (target.id === 'fontSelect') {
    project.branding.font = target.value;
    project.branding.preset = 'custom';
  } else if (target.id === 'layoutSelect') {
    project.branding.layout = target.value;
    project.branding.preset = 'custom';
  } else if (target.id === 'radiusSelect') {
    project.branding.radius = target.value;
    project.branding.preset = 'custom';
  } else if (colorFields[target.id]) {
    project.branding.colors[colorFields[target.id]] = target.value;
    project.branding.preset = 'custom';
  } else {
    handled = false;
  }
  if (!handled) return false;
  project.branding = themeApi.normalizeTheme(project.branding);
  updateThemePreview();
  persistLocal();
  scheduleValidation();
  if (target.id !== 'themePreset') $('#themePreset').value = project.branding.preset;
  return true;
}

function answerRowsHtml(question, lessonIndex, questionIndex) {
  return question.answers.map((answer, answerIndex) => `
    <label class="answer-row">
      <input type="radio"
        name="correct-${lessonIndex}-${questionIndex}"
        data-field="correctIndex"
        data-answer-index="${answerIndex}"
        ${question.correctIndex === answerIndex ? 'checked' : ''}
        title="Risposta corretta">
      <input type="text"
        data-field="answer"
        data-answer-index="${answerIndex}"
        value="${escapeHtml(answer)}"
        placeholder="Risposta ${answerIndex + 1}${answerIndex > 1 ? ' (opzionale)' : ''}">
    </label>
  `).join('');
}

function questionHtml(question, lessonIndex, questionIndex) {
  return `
    <article class="question-card" data-question-index="${questionIndex}">
      <div class="question-top">
        <label class="field">
          <span class="question-label">Domanda ${questionIndex + 1}</span>
          <textarea rows="2" data-field="questionText" placeholder="Scrivi una domanda coerente con questa lezione">${escapeHtml(question.text)}</textarea>
        </label>
        <button class="icon-btn danger" data-action="remove-question" title="Elimina domanda" aria-label="Elimina domanda">×</button>
      </div>
      <div class="answers-grid">
        ${answerRowsHtml(question, lessonIndex, questionIndex)}
      </div>
      <div class="correct-note">Seleziona il cerchio accanto alla risposta corretta. Le risposte vuote non verranno incluse nel pacchetto.</div>
      <label class="field explanation-field">
        <span>Feedback / spiegazione (opzionale)</span>
        <input type="text" data-field="explanation" value="${escapeHtml(question.explanation)}" placeholder="Mostrato dopo la risposta">
      </label>
    </article>
  `;
}

function videoConfigHtml(lesson, lessonIndex) {
  if (lesson.type === 'mp4') {
    return `
      <div class="file-row">
        <button class="ghost" data-action="select-video">Scegli MP4</button>
        <div class="file-name" title="${escapeHtml(lesson.sourcePath)}">${lesson.sourcePath ? escapeHtml(fileName(lesson.sourcePath)) : 'Nessun file selezionato'}</div>
      </div>
    `;
  }
  return `
    <label class="field">
      <span>URL Vimeo</span>
      <input type="url" data-lesson-field="vimeoUrl" value="${escapeHtml(lesson.vimeoUrl)}" placeholder="https://vimeo.com/123456789">
    </label>
    <p class="vimeo-hint">Il video Vimeo resterà esterno: il pacchetto SCORM richiederà connessione internet durante la fruizione.</p>
  `;
}

function lessonHtml(lesson, lessonIndex) {
  return `
    <article class="lesson-card" data-lesson-index="${lessonIndex}" data-index="${String(lessonIndex + 1).padStart(2, '0')}">
      <div class="lesson-head">
        <label class="field">
          <span>Titolo lezione</span>
          <input type="text" data-lesson-field="title" value="${escapeHtml(lesson.title)}" placeholder="Titolo lezione">
        </label>
        <label class="field">
          <span>Tipo video</span>
          <select data-lesson-field="type">
            <option value="mp4" ${lesson.type === 'mp4' ? 'selected' : ''}>File MP4</option>
            <option value="vimeo" ${lesson.type === 'vimeo' ? 'selected' : ''}>Link Vimeo</option>
          </select>
        </label>
        <div class="lesson-actions">
          <button class="icon-btn" data-action="move-up" title="Sposta su" ${lessonIndex === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon-btn" data-action="move-down" title="Sposta giù" ${lessonIndex === project.lessons.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="icon-btn danger" data-action="remove-lesson" title="Elimina lezione">×</button>
        </div>
      </div>
      <div class="video-config">
        ${videoConfigHtml(lesson, lessonIndex)}
      </div>
      <div class="questions-block">
        <div class="questions-header">
          <div>
            <h3>Pool domande della lezione</h3>
            <p>Il player sceglierà casualmente da questo pool in punti casuali del video.</p>
          </div>
          <button class="add-question" data-action="add-question">+ Domanda</button>
        </div>
        ${lesson.questions.map((question, questionIndex) => questionHtml(question, lessonIndex, questionIndex)).join('')}
      </div>
    </article>
  `;
}

function renderLessons() {
  if (!project.lessons.length) {
    lessonsList.innerHTML = `
      <div class="empty-state">
        <strong>Nessuna lezione</strong>
        Aggiungi la prima lezione video per iniziare a costruire il corso.
      </div>`;
  } else {
    lessonsList.innerHTML = project.lessons.map(lessonHtml).join('');
  }
  renderValidation();
}

function renderAll() {
  renderSettings();
  renderThemeControls();
  renderLessons();
}

function updateProjectField(target) {
  if (updateBrandingField(target)) return;
  if (target.id === 'courseTitle') project.title = target.value;
  if (target.id === 'courseDescription') project.description = target.value;
  if (target.id === 'maxGapMinutes') project.settings.maxGapMinutes = Number(target.value);
  if (target.id === 'minGapMinutes') project.settings.minGapMinutes = Number(target.value);
  if (target.id === 'courseTitle') updateThemePreview();

  const lessonCard = target.closest('[data-lesson-index]');
  if (!lessonCard) {
    persistLocal();
    scheduleValidation();
    return;
  }

  const lessonIndex = Number(lessonCard.dataset.lessonIndex);
  const lesson = project.lessons[lessonIndex];
  if (!lesson) return;

  if (target.dataset.lessonField) {
    lesson[target.dataset.lessonField] = target.value;
    if (target.dataset.lessonField === 'type') renderLessons();
  }

  const questionCard = target.closest('[data-question-index]');
  if (questionCard) {
    const questionIndex = Number(questionCard.dataset.questionIndex);
    const question = lesson.questions[questionIndex];
    if (question) {
      if (target.dataset.field === 'questionText') question.text = target.value;
      if (target.dataset.field === 'answer') question.answers[Number(target.dataset.answerIndex)] = target.value;
      if (target.dataset.field === 'correctIndex') question.correctIndex = Number(target.dataset.answerIndex);
      if (target.dataset.field === 'explanation') question.explanation = target.value;
    }
  }

  persistLocal();
  scheduleValidation();
}

function moveLesson(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= project.lessons.length) return;
  const [lesson] = project.lessons.splice(index, 1);
  project.lessons.splice(target, 0, lesson);
}

async function handleAction(button) {
  const action = button.dataset.action;
  if (action === 'add-lesson') {
    project.lessons.push(createLesson(project.lessons.length));
    persistLocal();
    renderLessons();
    return;
  }

  const lessonCard = button.closest('[data-lesson-index]');
  if (!lessonCard) return;
  const lessonIndex = Number(lessonCard.dataset.lessonIndex);
  const lesson = project.lessons[lessonIndex];
  if (!lesson) return;

  if (action === 'select-video') {
    const selected = await window.scormStudio.selectVideo();
    if (selected) {
      lesson.sourcePath = selected;
      persistLocal();
      renderLessons();
    }
    return;
  }
  if (action === 'remove-lesson') {
    if (project.lessons.length === 1) {
      showToast('Il corso deve contenere almeno una lezione.', 'error');
      return;
    }
    project.lessons.splice(lessonIndex, 1);
  }
  if (action === 'move-up') moveLesson(lessonIndex, -1);
  if (action === 'move-down') moveLesson(lessonIndex, 1);
  if (action === 'add-question') lesson.questions.push(createQuestion());
  if (action === 'remove-question') {
    const questionCard = button.closest('[data-question-index]');
    const questionIndex = Number(questionCard?.dataset.questionIndex);
    if (lesson.questions.length === 1) {
      showToast('Ogni lezione deve avere almeno una domanda.', 'error');
      return;
    }
    lesson.questions.splice(questionIndex, 1);
  }

  persistLocal();
  renderLessons();
}

async function exportScorm(version, button) {
  const errors = validateProject();
  if (errors.length) {
    showToast(errors.slice(0, 5).join('\n'), 'error');
    renderValidation();
    return;
  }

  button.disabled = true;
  const originalText = button.textContent;
  button.textContent = 'Export in corso…';
  try {
    const result = await window.scormStudio.exportScorm(project, version);
    if (!result) showToast('Export annullato.', 'error');
    else if (result.error) showToast(result.error, 'error');
    else showToast(`Pacchetto SCORM ${version} creato:\n${result.outputPath}`, 'success');
  } catch (error) {
    showToast(error.message || 'Errore durante l’export.', 'error');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

document.addEventListener('input', (event) => updateProjectField(event.target));
document.addEventListener('change', (event) => updateProjectField(event.target));

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.action) handleAction(button);
});

$('#addLessonBtn').addEventListener('click', () => {
  project.lessons.push(createLesson(project.lessons.length));
  persistLocal();
  renderLessons();
});

$('#selectLogoBtn').addEventListener('click', async () => {
  const selected = await window.scormStudio.selectLogo();
  if (!selected) return;
  project.branding.logoPath = selected;
  project.branding.preset = 'custom';
  persistLocal();
  renderThemeControls();
  scheduleValidation();
});

$('#removeLogoBtn').addEventListener('click', () => {
  project.branding.logoPath = '';
  project.branding.preset = 'custom';
  persistLocal();
  renderThemeControls();
  scheduleValidation();
});

$('#previewLogo').addEventListener('error', () => {
  $('#previewLogo').classList.add('hidden');
});

$('#saveProjectBtn').addEventListener('click', async () => {
  const savedPath = await window.scormStudio.saveProject(project);
  if (savedPath) showToast(`Progetto salvato:\n${savedPath}`, 'success');
});

$('#openProjectBtn').addEventListener('click', async () => {
  try {
    const result = await window.scormStudio.openProject();
    if (!result) return;
    project = normalizeProject(result.project);
    persistLocal();
    renderAll();
    showToast(`Progetto aperto:\n${result.filePath}`, 'success');
  } catch (error) {
    showToast(`Impossibile aprire il progetto: ${error.message}`, 'error');
  }
});

$('#export12Btn').addEventListener('click', (event) => exportScorm('1.2', event.currentTarget));
$('#export2004Btn').addEventListener('click', (event) => exportScorm('2004', event.currentTarget));

renderAll();
