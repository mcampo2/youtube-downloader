const { app, BrowserWindow, dialog, clipboard, shell } = require('electron')
const path = require('node:path')
const { videoURL, inspect, download } = require('./downloader')

function createWindow() {
  const icon = path.join(__dirname, 'assets', 'icon.png')
  app.dock?.setIcon(icon)
  const win = new BrowserWindow({
    icon,
    width: 580, height: 374, useContentSize: true, minWidth: 530, minHeight: 374,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true }
  })
  let folder = app.getPath('downloads')
  let task, finished
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.on('closed', () => task?.abort())
  const ipc = win.webContents.ipc
  ipc.handle('folder', () => folder)
  ipc.handle('paste', () => clipboard.readText())
  ipc.handle('browse', async () => {
    const result = await dialog.showOpenDialog(win, {
      defaultPath: folder, properties: ['openDirectory', 'createDirectory']
    })
    if (!result.canceled) folder = result.filePaths[0]
    return folder
  })
  ipc.handle('show', () => { if (finished) shell.showItemInFolder(finished) })
  ipc.handle('cancel', () => task?.abort())
  ipc.handle('run', async (_, { input, format, quality }) => {
    if (task) return { error: 'Another task is running.' }
    task = new AbortController()
    try {
      const url = videoURL(input)
      if (!format) return await inspect(url, task.signal)
      finished = await download(url, folder, format, quality, task.signal, progress => {
        if (!win.isDestroyed()) win.webContents.send('progress', progress)
      })
      return { saved: true }
    } catch (error) {
      return { error: task.signal.aborted ? 'Cancelled' : error.message }
    } finally { task = null }
  })
  win.loadFile('index.html')
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
