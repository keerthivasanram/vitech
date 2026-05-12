'use strict';

const { app, BrowserWindow, shell, dialog, ipcMain, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
const { spawn, execSync } = require('child_process');
const http = require('http');
const fs = require('fs');

// ── Constants ────────────────────────────────────────────────────────────────

const BACKEND_PORT = process.env.PORT || 5000;
const BACKEND_URL  = `http://localhost:${BACKEND_PORT}`;
const HEALTH_URL   = `${BACKEND_URL}/api/health`;
const MAX_WAIT_MS  = 45_000;   // 45 s max for backend to boot
const POLL_MS      = 600;
const IS_DEV       = !app.isPackaged;

// ── State ────────────────────────────────────────────────────────────────────

let backendProcess = null;
let mainWindow     = null;
let tray           = null;

// ── Window state persistence ─────────────────────────────────────────────────

function getWindowStatePath() {
    return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
    try {
        const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
        return JSON.parse(raw);
    } catch {
        return { width: 1440, height: 900, x: undefined, y: undefined, maximized: false };
    }
}

function saveWindowState(win) {
    try {
        const bounds = win.getBounds();
        const state  = { ...bounds, maximized: win.isMaximized() };
        fs.writeFileSync(getWindowStatePath(), JSON.stringify(state));
    } catch { /* non-fatal */ }
}

// ── Locate backend root ──────────────────────────────────────────────────────

function getBackendRoot() {
    const packed = path.join(process.resourcesPath || '', 'backend');
    if (fs.existsSync(path.join(packed, 'server.js'))) return packed;
    return path.join(__dirname, '..', 'backend');
}

// ── Ensure .env exists in backend (first-run setup) ─────────────────────────

function ensureEnv(backendRoot) {
    const envPath     = path.join(backendRoot, '.env');
    const examplePath = path.join(backendRoot, '.env.example');
    if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
        fs.copyFileSync(examplePath, envPath);
        console.log('[ELECTRON] Created backend/.env from .env.example (first run)');
    }
}

// ── Spawn backend (Node/Express) ─────────────────────────────────────────────

function spawnBackend() {
    const backendRoot = getBackendRoot();
    ensureEnv(backendRoot);

    const nodeBin = process.execPath; // same Node bundled with Electron

    const env = {
        ...process.env,
        PORT: String(BACKEND_PORT),
        NODE_ENV: 'production',
        ELECTRON: '1',
        ELECTRON_RUN_AS_NODE: '1',
    };

    backendProcess = spawn(nodeBin, ['server.js'], {
        cwd: backendRoot,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    backendProcess.stdout.on('data', d => process.stdout.write('[BACKEND] ' + d));
    backendProcess.stderr.on('data', d => process.stderr.write('[BACKEND ERR] ' + d));

    backendProcess.on('exit', (code, sig) => {
        console.log(`[BACKEND] exited code=${code} signal=${sig}`);
        backendProcess = null;
    });

    console.log('[ELECTRON] Backend process spawned, pid:', backendProcess.pid);
}

// ── Poll until backend is ready ──────────────────────────────────────────────

function waitForBackend() {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + MAX_WAIT_MS;

        function ping() {
            http.get(HEALTH_URL, res => {
                if (res.statusCode === 200) return resolve();
                if (Date.now() > deadline)  return reject(new Error('Backend startup timeout'));
                setTimeout(ping, POLL_MS);
            }).on('error', () => {
                if (Date.now() > deadline) return reject(new Error('Backend startup timeout'));
                setTimeout(ping, POLL_MS);
            });
        }

        ping();
    });
}

// ── App menu ─────────────────────────────────────────────────────────────────

function buildMenu() {
    const template = [
        {
            label: 'File',
            submenu: [
                { role: 'quit', label: 'Quit Vitech Search' }
            ]
        },
        {
            label: 'View',
            submenu: [
                {
                    label: 'Reload',
                    accelerator: 'CmdOrCtrl+R',
                    click: () => mainWindow?.loadURL(BACKEND_URL)
                },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
                ...(IS_DEV ? [
                    { type: 'separator' },
                    { role: 'toggleDevTools', label: 'Developer Tools' }
                ] : [])
            ]
        },
        {
            label: 'Window',
            submenu: [
                { role: 'minimize' },
                { role: 'zoom' },
            ]
        }
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ── System tray ───────────────────────────────────────────────────────────────

function createTray() {
    const iconPath = path.join(__dirname, '..', 'frontend', 'src', 'assets', 'logo.png');
    let icon;
    try {
        icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    } catch {
        icon = nativeImage.createEmpty();
    }

    tray = new Tray(icon);
    tray.setToolTip('Vitech Search');

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Show Window',
            click: () => {
                mainWindow?.show();
                mainWindow?.focus();
            }
        },
        { type: 'separator' },
        {
            label: 'Quit',
            click: () => {
                killBackend();
                app.quit();
            }
        }
    ]);

    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
        mainWindow?.show();
        mainWindow?.focus();
    });
}

// ── Create main window ───────────────────────────────────────────────────────

function createWindow() {
    const saved = loadWindowState();

    mainWindow = new BrowserWindow({
        width:     saved.width  || 1440,
        height:    saved.height || 900,
        x:         saved.x,
        y:         saved.y,
        minWidth:  1024,
        minHeight: 640,
        title:     'Vitech Search',
        backgroundColor: '#f8fafc',  // matches app light background
        show: false,
        webPreferences: {
            preload:          path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration:  false,
            webSecurity:      true,
        },
    });

    if (saved.maximized) mainWindow.maximize();

    // Show loading page while backend boots
    mainWindow.loadFile(path.join(__dirname, 'loading.html'));
    mainWindow.once('ready-to-show', () => mainWindow.show());

    // Persist window state on close
    mainWindow.on('close', () => saveWindowState(mainWindow));

    // Minimise to tray instead of closing (Windows behaviour)
    mainWindow.on('close', (e) => {
        if (process.platform !== 'darwin' && tray) {
            e.preventDefault();
            mainWindow.hide();
        }
    });

    // Open external links in system browser
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });
}

// ── Show error screen ─────────────────────────────────────────────────────────

function showErrorScreen(message) {
    const errorFile = path.join(__dirname, 'error.html');
    if (mainWindow && fs.existsSync(errorFile)) {
        mainWindow.loadFile(errorFile, { query: { message } });
    } else {
        dialog.showErrorBox(
            'Startup Failed',
            `The backend server did not start.\n\n${message}\n\nCheck that MongoDB is running and the .env file is configured correctly.`
        );
        app.quit();
    }
}

// ── Navigate to app once backend is ready ────────────────────────────────────

async function launchApp() {
    buildMenu();
    createWindow();
    createTray();
    spawnBackend();

    try {
        await waitForBackend();
        mainWindow.loadURL(BACKEND_URL);
    } catch (err) {
        showErrorScreen(err.message);
    }
}

// ── Kill backend on exit ─────────────────────────────────────────────────────

function killBackend() {
    if (!backendProcess) return;
    try {
        if (process.platform === 'win32') {
            execSync(`taskkill /PID ${backendProcess.pid} /T /F`, { stdio: 'ignore' });
        } else {
            backendProcess.kill('SIGTERM');
        }
    } catch { /* already gone */ }
    backendProcess = null;
}

// ── App lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(launchApp);

app.on('window-all-closed', () => {
    // On macOS keep running in tray until explicitly quit
    if (process.platform !== 'darwin') {
        killBackend();
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) launchApp();
    else mainWindow?.show();
});

app.on('before-quit', () => {
    // Remove the close-to-tray handler so window actually closes
    mainWindow?.removeAllListeners('close');
    saveWindowState(mainWindow);
    killBackend();
});

// ── IPC handlers ─────────────────────────────────────────────────────────────

ipcMain.handle('open-path',    (_e, filePath) => shell.showItemInFolder(filePath));
ipcMain.handle('get-version',  ()             => app.getVersion());
ipcMain.handle('get-platform', ()             => process.platform);
ipcMain.on('app-quit',         ()             => { killBackend(); app.quit(); });

// Retry — reload from error screen
ipcMain.on('retry-launch', async () => {
    mainWindow?.loadFile(path.join(__dirname, 'loading.html'));
    spawnBackend();
    try {
        await waitForBackend();
        mainWindow.loadURL(BACKEND_URL);
    } catch (err) {
        showErrorScreen(err.message);
    }
});
