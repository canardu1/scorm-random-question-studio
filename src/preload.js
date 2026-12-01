const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('scormStudio', {
  selectVideo: () => ipcRenderer.invoke('dialog:select-video'),
  selectLogo: () => ipcRenderer.invoke('dialog:select-logo'),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
  openProject: () => ipcRenderer.invoke('project:open'),
  exportScorm: (project, version) => ipcRenderer.invoke('scorm:export', { project, version })
});
