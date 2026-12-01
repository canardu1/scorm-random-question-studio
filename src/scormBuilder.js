const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const { FONT_STACKS, RADIUS_VALUES, normalizeTheme } = require('./theme-presets');

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeVimeoUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!/^(www\.)?(vimeo\.com|player\.vimeo\.com)$/.test(url.hostname)) return null;

  const parts = url.pathname.split('/').filter(Boolean);
  let id = null;
  if (url.hostname === 'player.vimeo.com') {
    const videoIndex = parts.indexOf('video');
    id = videoIndex >= 0 ? parts[videoIndex + 1] : parts[0];
  } else {
    id = parts.find((part) => /^\d+$/.test(part));
  }
  if (!id || !/^\d+$/.test(id)) return null;

  const hash = url.searchParams.get('h') || (parts.length > 1 && /^[a-zA-Z0-9]+$/.test(parts[parts.length - 1]) && !/^\d+$/.test(parts[parts.length - 1]) ? parts[parts.length - 1] : '');
  const suffix = hash ? `?h=${encodeURIComponent(hash)}` : '';
  return `https://player.vimeo.com/video/${id}${suffix}`;
}


function hexToRgb(hex) {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

function mixColors(colorA, colorB, weightA) {
  const a = hexToRgb(colorA);
  const b = hexToRgb(colorB);
  return rgbToHex({
    r: a.r * weightA + b.r * (1 - weightA),
    g: a.g * weightA + b.g * (1 - weightA),
    b: a.b * weightA + b.b * (1 - weightA)
  });
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const convert = (channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * convert(r) + 0.7152 * convert(g) + 0.0722 * convert(b);
}

function bestTextOn(hex) {
  return luminance(hex) > 0.42 ? '#111318' : '#ffffff';
}

function buildThemeCss(inputTheme) {
  const theme = normalizeTheme(inputTheme);
  const { primary, accent, background, surface, text } = theme.colors;
  const muted = mixColors(text, background, 0.58);
  const panelStrong = mixColors(surface, text, 0.08);
  const recessed = mixColors(background, surface, 0.62);
  const line = rgba(text, 0.16);
  const onPrimary = bestTextOn(primary);
  const onAccent = bestTextOn(accent);
  const success = '#4fc46b';
  const danger = '#df4b55';
  const fontStack = FONT_STACKS[theme.font].stack;
  const radius = RADIUS_VALUES[theme.radius].value;
  const cardRadius = Math.min(radius, 28);
  const buttonRadius = radius >= 999 ? 999 : Math.max(6, radius - 2);
  const sidebarRight = theme.layout === 'sidebar-right';

  return `/* Tema player generato da SCORM Random Question Studio */
:root {
  --ink: ${text};
  --muted: ${muted};
  --bg: ${background};
  --panel: ${surface};
  --panel-strong: ${panelStrong};
  --line: ${line};
  --amber: ${primary};
  --cyan: ${accent};
  --red: ${danger};
  --green: ${success};
}

body {
  color: ${text};
  background:
    radial-gradient(circle at top left, ${rgba(primary, 0.13)}, transparent 34rem),
    radial-gradient(circle at bottom right, ${rgba(accent, 0.12)}, transparent 32rem),
    ${background};
  font-family: ${fontStack};
}

.course-header, .lesson-sidebar, .stage-panel {
  border-color: ${line};
  border-radius: ${cardRadius}px;
  background: ${rgba(surface, 0.94)};
}
.course-progress-card, .custom-controls {
  border-color: ${line};
  background: ${rgba(recessed, 0.72)};
}
.course-progress-card, .control-button, .restart-lesson, .submit-answer, .question-box, .answer-option, .info-banner {
  border-radius: ${buttonRadius}px;
}
.course-progress { background: ${rgba(text, 0.13)}; }
.course-progress div { background: ${success}; }
.brand-logo {
  display: block;
  max-width: 190px;
  max-height: 72px;
  object-fit: contain;
}
.course-branding {
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 0;
}
.kicker { color: ${accent}; }
.lesson-nav-item { color: ${text}; border-radius: ${Math.min(buttonRadius, 18)}px; }
.lesson-nav-item:hover, .lesson-nav-item.active {
  border-color: ${rgba(accent, 0.36)};
  background: ${rgba(accent, 0.1)};
}
.lesson-nav-item .number { color: ${onPrimary}; background: ${primary}; }
.lesson-nav-item.completed .state { color: ${success}; }
.lesson-status {
  color: ${primary};
  border-color: ${rgba(primary, 0.32)};
  background: ${rgba(primary, 0.1)};
}
.lesson-status.completed {
  color: ${success};
  border-color: ${rgba(success, 0.34)};
  background: ${rgba(success, 0.1)};
}
.control-button { color: ${onAccent}; background: ${accent}; border-radius: ${buttonRadius}px; }
.control-button.secondary { color: ${text}; background: ${rgba(text, 0.14)}; }
.big-play { color: ${onPrimary}; background: ${primary}; box-shadow: 0 18px 44px ${rgba(primary, 0.26)}; }
.video-frame { border-color: ${line}; }
.progress-track { background: ${rgba(text, 0.13)}; }
.watched-progress { background: ${rgba(accent, 0.34)}; }
.playhead-progress { background: ${primary}; }
.info-banner {
  border-color: ${primary};
  color: ${mixColors(primary, text, 0.35)};
  background: ${rgba(primary, 0.09)};
}
.info-banner.success {
  border-color: ${success};
  color: ${mixColors(success, text, 0.35)};
  background: ${rgba(success, 0.09)};
}
.info-banner.error {
  border-color: ${danger};
  color: ${mixColors(danger, text, 0.35)};
  background: ${rgba(danger, 0.1)};
}
.question-box {
  border-color: ${rgba(primary, 0.36)};
  background: ${surface};
}
#checkpointLabel { color: ${accent}; }
.timer-ring-bg { stroke: ${rgba(text, 0.14)}; }
.timer-ring-value { stroke: ${primary}; }
.answer-option {
  color: ${text};
  border-color: ${line};
  background: ${rgba(recessed, 0.58)};
}
.answer-option:hover:not(:disabled), .answer-option.selected {
  border-color: ${accent};
  background: ${rgba(accent, 0.1)};
}
.answer-option.correct { border-color: ${success}; background: ${rgba(success, 0.12)}; }
.answer-option.wrong { border-color: ${danger}; background: ${rgba(danger, 0.12)}; }
.answer-letter { color: ${onPrimary}; background: ${primary}; }
.question-feedback.success { color: ${success}; }
.question-feedback.error { color: ${mixColors(danger, text, 0.42)}; }
.submit-answer { color: ${onPrimary}; background: ${primary}; }
.restart-lesson { color: #2a090c; background: ${danger}; }
${sidebarRight ? `.course-layout { grid-template-columns: minmax(0, 1fr) 300px; }
.lesson-sidebar { order: 2; }
.stage-panel { order: 1; }
@media (max-width: 920px) {
  .lesson-sidebar { order: 2; }
  .stage-panel { order: 1; }
}` : ''}
`;
}

function validateCourse(project) {
  const errors = [];
  if (!project || typeof project !== 'object') return ['Progetto non valido.'];
  if (!project.title?.trim()) errors.push('Inserisci il titolo del corso.');
  if (!Array.isArray(project.lessons) || project.lessons.length === 0) errors.push('Aggiungi almeno una lezione.');

  const maxGap = Number(project.settings?.maxGapMinutes || 15);
  const minGap = Number(project.settings?.minGapMinutes || 10);
  if (!(maxGap > 0) || maxGap > 15) errors.push('L’intervallo massimo deve essere tra 1 e 15 minuti.');
  if (!(minGap >= 5)) errors.push('L’intervallo minimo deve essere di almeno 5 minuti.');
  if (minGap >= maxGap) errors.push('L’intervallo minimo deve essere inferiore al massimo.');

  (project.lessons || []).forEach((lesson, lessonIndex) => {
    const label = `Lezione ${lessonIndex + 1}`;
    if (!lesson.title?.trim()) errors.push(`${label}: titolo mancante.`);
    if (!['mp4', 'vimeo'].includes(lesson.type)) errors.push(`${label}: tipo video non valido.`);
    if (lesson.type === 'mp4') {
      if (!lesson.sourcePath) errors.push(`${label}: seleziona un file MP4.`);
      else if (!/\.mp4$/i.test(lesson.sourcePath)) errors.push(`${label}: il file deve essere MP4.`);
    }
    if (lesson.type === 'vimeo' && !normalizeVimeoUrl(lesson.vimeoUrl)) {
      errors.push(`${label}: URL Vimeo non valido.`);
    }
    if (!Array.isArray(lesson.questions) || lesson.questions.length === 0) {
      errors.push(`${label}: aggiungi almeno una domanda.`);
    }
    (lesson.questions || []).forEach((question, questionIndex) => {
      const qlabel = `${label}, domanda ${questionIndex + 1}`;
      const rawAnswers = (question.answers || []).map((answer) => String(answer || '').trim());
      const answers = rawAnswers.filter(Boolean);
      if (!question.text?.trim()) errors.push(`${qlabel}: testo mancante.`);
      if (answers.length < 2) errors.push(`${qlabel}: servono almeno due risposte.`);
      if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex >= rawAnswers.length || !rawAnswers[question.correctIndex]) {
        errors.push(`${qlabel}: risposta corretta non valida.`);
      }
    });
  });

  const branding = normalizeTheme(project.branding);
  if (branding.logoPath && !/\.(png|jpe?g|svg|webp)$/i.test(branding.logoPath)) {
    errors.push('Il logo deve essere PNG, JPG, SVG o WebP.');
  }
  return errors;
}

async function listFilesRecursive(root, current = root) {
  const entries = await fs.readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(current, entry.name);
    if (entry.isDirectory()) files.push(...await listFilesRecursive(root, fullPath));
    else if (entry.isFile()) files.push(path.relative(root, fullPath).split(path.sep).join('/'));
  }
  return files;
}

function manifestXml(project, version, files) {
  const id = crypto.randomUUID();
  const title = escapeXml(project.title);
  const fileEntries = files
    .filter((file) => file !== 'imsmanifest.xml')
    .map((file) => `      <file href="${escapeXml(file)}"/>`)
    .join('\n');

  if (version === '1.2') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="MANIFEST-${id}" version="1.2"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${title}</title>
      <item identifier="ITEM-1" identifierref="RES-1" isvisible="true">
        <title>${title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-1" type="webcontent" adlcp:scormtype="sco" href="player.html">
${fileEntries}
    </resource>
  </resources>
</manifest>
`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="MANIFEST-${id}" version="1.0"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 4th Edition</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${title}</title>
      <item identifier="ITEM-1" identifierref="RES-1">
        <title>${title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-1" type="webcontent" adlcp:scormType="sco" href="player.html">
${fileEntries}
    </resource>
  </resources>
</manifest>
`;
}

async function zipDirectory(sourceDir, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.rm(outputPath, { force: true });
  await execFileAsync('zip', ['-0qr', outputPath, '.'], { cwd: sourceDir });
}

async function buildScormPackage(project, version, outputPath) {
  if (!['1.2', '2004'].includes(String(version))) throw new Error('Versione SCORM non supportata.');
  const errors = validateCourse(project);
  if (errors.length) throw new Error(errors.join('\n'));

  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'scorm-studio-'));
  try {
    await fs.mkdir(path.join(staging, 'media'), { recursive: true });
    const runtimeDir = path.join(__dirname, 'scorm-runtime');
    for (const file of ['player.html', 'player.css', 'player.js']) {
      await fs.copyFile(path.join(runtimeDir, file), path.join(staging, file));
    }

    const exportLessons = [];
    for (const [index, lesson] of project.lessons.entries()) {
      const exportLesson = {
        id: lesson.id || `lesson-${index + 1}`,
        title: lesson.title.trim(),
        type: lesson.type,
        questions: lesson.questions.map((question, qIndex) => {
          const rawAnswers = question.answers.map((answer) => String(answer || '').trim());
          const indexMap = new Map();
          const answers = rawAnswers.filter((answer, answerIndex) => {
            if (!answer) return false;
            indexMap.set(answerIndex, indexMap.size);
            return true;
          });
          return {
            id: question.id || `q-${index + 1}-${qIndex + 1}`,
            text: question.text.trim(),
            answers,
            correctIndex: indexMap.get(question.correctIndex),
            explanation: String(question.explanation || '').trim()
          };
        })
      };

      if (lesson.type === 'mp4') {
        const fileName = `lesson-${String(index + 1).padStart(2, '0')}.mp4`;
        await fs.copyFile(lesson.sourcePath, path.join(staging, 'media', fileName));
        exportLesson.src = `media/${fileName}`;
      } else {
        exportLesson.embedUrl = normalizeVimeoUrl(lesson.vimeoUrl);
      }
      exportLessons.push(exportLesson);
    }

    const branding = normalizeTheme(project.branding);
    const exportBranding = { ...branding };
    delete exportBranding.logoPath;
    if (branding.logoPath) {
      const extension = path.extname(branding.logoPath).toLowerCase();
      await fs.mkdir(path.join(staging, 'assets'), { recursive: true });
      const logoFile = `assets/brand-logo${extension}`;
      await fs.copyFile(branding.logoPath, path.join(staging, logoFile));
      exportBranding.logo = logoFile;
    }

    const exportData = {
      schema: 'scorm-random-question-course@1',
      scormVersion: String(version),
      title: project.title.trim(),
      description: String(project.description || '').trim(),
      settings: {
        maxGapMinutes: Number(project.settings?.maxGapMinutes || 15),
        minGapMinutes: Number(project.settings?.minGapMinutes || 10),
        answerSeconds: 30
      },
      lessons: exportLessons,
      branding: exportBranding
    };

    await fs.writeFile(path.join(staging, 'course-data.js'), `window.COURSE_DATA=${JSON.stringify(exportData)};\n`, 'utf8');
    await fs.writeFile(path.join(staging, 'theme.css'), buildThemeCss(branding), 'utf8');
    const files = await listFilesRecursive(staging);
    await fs.writeFile(path.join(staging, 'imsmanifest.xml'), manifestXml(exportData, String(version), files), 'utf8');
    await zipDirectory(staging, outputPath);
    return outputPath;
  } finally {
    await fs.rm(staging, { recursive: true, force: true });
  }
}

module.exports = { buildScormPackage, validateCourse, normalizeVimeoUrl, buildThemeCss };
