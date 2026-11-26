const { spawn } = require('node:child_process');
const http = require('node:http');
const electronPath = require('electron');

const VITE_URL = 'http://localhost:5173';
const isWin = process.platform === 'win32';

const viteProc = spawn(isWin ? 'npx.cmd' : 'npx', ['vite', '--port', '5173', '--strictPort'], {
  stdio: 'inherit',
  shell: isWin,
});

function waitForServer(url, retries = 60) {
  return new Promise((resolve, reject) => {
    const attempt = (left) => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (left <= 0) return reject(new Error('Timed out waiting for Vite dev server'));
          setTimeout(() => attempt(left - 1), 250);
        });
    };
    attempt(retries);
  });
}

waitForServer(VITE_URL)
  .then(() => {
    const env = { ...process.env, ELECTRON_RENDERER_URL: VITE_URL };
    delete env.ELECTRON_RUN_AS_NODE;

    const electronProc = spawn(electronPath, ['.'], {
      stdio: 'inherit',
      env,
    });
    electronProc.on('close', (code) => {
      viteProc.kill();
      process.exit(code ?? 0);
    });
  })
  .catch((err) => {
    console.error(err);
    viteProc.kill();
    process.exit(1);
  });

process.on('SIGINT', () => {
  viteProc.kill();
  process.exit(0);
});
