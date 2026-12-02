const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { buildScormPackage, normalizeVimeoUrl } = require('../src/scormBuilder');

function unzipText(zipPath, fileName) {
  return execFileSync('unzip', ['-p', zipPath, fileName], { encoding: 'utf8' });
}

function unzipList(zipPath) {
  return execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).trim().split('\n');
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scorm-studio-test-'));
  try {
    const videoPath = path.join(__dirname, 'fixtures', 'sample.mp4');

    const logoPath = path.join(temp, 'logo.png');
    fs.writeFileSync(logoPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

    const project = {
      title: 'Corso di prova',
      description: 'Test export',
      settings: { maxGapMinutes: 15, minGapMinutes: 5 },
      branding: {
        preset: 'custom',
        logoPath,
        layout: 'sidebar-right',
        font: 'georgia',
        radius: 'soft',
        colors: {
          primary: '#123456',
          accent: '#aa8722',
          background: '#f7f4ee',
          surface: '#ffffff',
          text: '#18202a'
        }
      },
      lessons: [
        {
          id: 'lesson-a',
          title: 'Video MP4',
          type: 'mp4',
          sourcePath: videoPath,
          questions: [{
            id: 'q1',
            text: 'Domanda di prova?',
            answers: ['Sbagliata', '', 'Corretta', ''],
            correctIndex: 2,
            explanation: 'Spiegazione'
          }]
        },
        {
          id: 'lesson-b',
          title: 'Video Vimeo',
          type: 'vimeo',
          vimeoUrl: 'https://vimeo.com/123456789',
          questions: [{
            id: 'q2',
            text: 'Domanda Vimeo?',
            answers: ['Corretta', 'Sbagliata'],
            correctIndex: 0,
            explanation: ''
          }]
        }
      ]
    };

    assert.strictEqual(normalizeVimeoUrl('https://vimeo.com/123456789'), 'https://player.vimeo.com/video/123456789');
    assert.strictEqual(normalizeVimeoUrl('https://vimeo.com/123456789/abc123def'), 'https://player.vimeo.com/video/123456789?h=abc123def');
    assert.strictEqual(normalizeVimeoUrl('https://player.vimeo.com/video/123456789?h=abc123def'), 'https://player.vimeo.com/video/123456789?h=abc123def');
    assert.strictEqual(normalizeVimeoUrl('https://example.com/123456789'), null);

    for (const version of ['1.2', '2004']) {
      const output = path.join(temp, `course-${version}.zip`);
      await buildScormPackage(project, version, output);
      assert.ok(fs.statSync(output).size > 1000, 'zip non vuoto');
      const files = unzipList(output);
      for (const required of ['imsmanifest.xml', 'player.html', 'player.css', 'player.js', 'course-data.js', 'media/lesson-01.mp4', 'theme.css', 'assets/brand-logo.png', 'RUNTIME-LICENSE.txt']) {
        assert.ok(files.includes(required), `${required} mancante in SCORM ${version}`);
      }
      for (const runtimeFile of ['player.html', 'player.css', 'player.js', 'theme.css']) {
        assert.ok(unzipText(output, runtimeFile).includes('LICENSE-output-exception'), `${runtimeFile} deve contenere il riferimento alla Output Exception`);
      }
      assert.ok(unzipText(output, 'RUNTIME-LICENSE.txt').includes('terms of your choice'), 'RUNTIME-LICENSE.txt contiene la concessione di licenza per l’output');
      const manifest = unzipText(output, 'imsmanifest.xml');
      assert.ok(manifest.includes('ADL SCORM'));
      assert.ok(manifest.includes(version === '1.2' ? '<schemaversion>1.2</schemaversion>' : '<schemaversion>2004 4th Edition</schemaversion>'));
      const dataJs = unzipText(output, 'course-data.js');
      const data = JSON.parse(dataJs.match(/window\.COURSE_DATA=(.*);\s*$/s)[1]);
      assert.strictEqual(data.scormVersion, version);
      assert.strictEqual(data.lessons.length, 2);
      assert.strictEqual(data.lessons[0].src, 'media/lesson-01.mp4');
      assert.strictEqual(data.lessons[0].questions[0].answers.length, 2);
      assert.strictEqual(data.lessons[0].questions[0].correctIndex, 1, 'correctIndex deve essere rimappato dopo aver rimosso risposte vuote');
      assert.strictEqual(data.lessons[1].embedUrl, 'https://player.vimeo.com/video/123456789');
      assert.strictEqual(data.branding.logo, 'assets/brand-logo.png');
      assert.strictEqual(data.branding.layout, 'sidebar-right');
      assert.ok(!data.branding.logoPath, 'il path locale del logo non deve finire nel pacchetto');
      const themeCss = unzipText(output, 'theme.css');
      assert.ok(themeCss.includes('#123456'), 'theme.css contiene il colore primario');
      assert.ok(themeCss.includes('Georgia'), 'theme.css contiene il font scelto');
      assert.ok(themeCss.includes('grid-template-columns: minmax(0, 1fr) 300px'), 'theme.css contiene il layout sidebar-right');
    }

    const svgLogoPath = path.join(temp, 'logo.svg');
    fs.writeFileSync(svgLogoPath, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#123456"/></svg>');
    project.branding.logoPath = svgLogoPath;
    const overwrittenOutput = path.join(temp, 'course-1.2.zip');
    await buildScormPackage(project, '1.2', overwrittenOutput);
    const overwrittenFiles = unzipList(overwrittenOutput);
    assert.ok(overwrittenFiles.includes('assets/brand-logo.svg'), 'logo SVG presente dopo re-export');
    assert.ok(!overwrittenFiles.includes('assets/brand-logo.png'), 'il vecchio logo non deve restare nel zip sovrascritto');

    console.log('Export SCORM 1.2 e 2004: OK');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
