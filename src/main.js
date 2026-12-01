const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { buildScormPackage } = require('./scormBuilder');

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 960,
    minWidth: 1180,
    minHeight: 760,
    title: 'SCORM Random Question Studio',
    backgroundColor: '#111318',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('dialog:select-video', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Seleziona video MP4',
    properties: ['openFile'],
    filters: [{ name: 'Video MP4', extensions: ['mp4'] }]
  });
  return result.canceled ? null : result.filePaths[0];
});


ipcMain.handle('dialog:select-logo', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Seleziona logo',
    properties: ['openFile'],
    filters: [{ name: 'Immagini', extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp'] }]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('project:save', async (_event, project) => {
  const result = await dialog.showSaveDialog({
    title: 'Salva progetto',
    defaultPath: `${project.title || 'corso-scorm'}.scormproj.json`,
    filters: [{ name: 'Progetto SCORM', extensions: ['json'] }]
  });
  if (result.canceled) return null;
  await fs.writeFile(result.filePath, JSON.stringify(project, null, 2), 'utf8');
  return result.filePath;
});

ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Apri progetto',
    properties: ['openFile'],
    filters: [{ name: 'Progetto SCORM', extensions: ['json'] }]
  });
  if (result.canceled) return null;
  const filePath = result.filePaths[0];
  const raw = await fs.readFile(filePath, 'utf8');
  return { filePath, project: JSON.parse(raw) };
});

ipcMain.handle('scorm:export', async (_event, { project, version }) => {
  const defaultName = `${(project.title || 'corso-scorm').replace(/[^a-z0-9_-]+/gi, '-')}-scorm-${version}.zip`;
  const result = await dialog.showSaveDialog({
    title: `Esporta SCORM ${version}`,
    defaultPath: defaultName,
    filters: [{ name: 'Pacchetto SCORM', extensions: ['zip'] }]
  });
  if (result.canceled) return null;

  try {
    await buildScormPackage(project, version, result.filePath);
    return { outputPath: result.filePath };
  } catch (error) {
    return { error: error.message };
  }
});
