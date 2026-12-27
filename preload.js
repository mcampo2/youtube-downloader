const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('api', {
  folder: () => ipcRenderer.invoke('folder'),
  browse: () => ipcRenderer.invoke('browse'),
  paste: () => ipcRenderer.invoke('paste'),
  run: options => ipcRenderer.invoke('run', options),
  cancel: () => ipcRenderer.invoke('cancel'),
  show: () => ipcRenderer.invoke('show'),
  progress: callback => ipcRenderer.on('progress', (_, data) => callback(data))
})
