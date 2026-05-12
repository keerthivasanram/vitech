'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Detect that app is running inside Electron
    isElectron: true,

    // Open the file manager focused on the given file path
    openPath: (filePath) => ipcRenderer.invoke('open-path', filePath),

    // Get the app version (e.g. "1.0.0")
    getVersion: () => ipcRenderer.invoke('get-version'),

    // Get the OS platform ('win32' | 'darwin' | 'linux')
    platform: process.platform,

    // Retry backend startup from error screen
    retry: () => ipcRenderer.send('retry-launch'),

    // Quit the application
    quit: () => ipcRenderer.send('app-quit'),
});
