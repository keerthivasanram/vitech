'use strict';

// Launch Electron without ELECTRON_RUN_AS_NODE so the full Electron API
// is available (ELECTRON_RUN_AS_NODE=1 forces plain-Node mode and disables
// the Electron API layer — needs to be cleared before spawning).

const { spawn } = require('child_process');
const path = require('path');

const electronBin = require('electron'); // returns binary path in plain Node context
const appRoot = __dirname;

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, [appRoot], {
    stdio: 'inherit',
    env,
});

child.on('exit', code => process.exit(code || 0));
