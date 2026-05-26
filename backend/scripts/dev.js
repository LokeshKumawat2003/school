require('dotenv').config();
const { spawn } = require('child_process');
const path = require('path');
const { freePort } = require('../src/utils/freePort');

const PORT = Number(process.env.PORT) || 5000;
freePort(PORT);

console.log('Starting E-Learn API (watch mode)...\n');

const child = spawn(
  process.execPath,
  ['--watch', path.join(__dirname, '..', 'src', 'index.js')],
  {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'development' },
    cwd: path.join(__dirname, '..'),
  }
);

child.on('exit', (code) => process.exit(code ?? 0));

process.on('SIGINT', () => {
  child.kill('SIGTERM');
});
process.on('SIGTERM', () => {
  child.kill('SIGTERM');
});
