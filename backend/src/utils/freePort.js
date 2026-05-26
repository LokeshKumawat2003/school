const { execSync } = require('child_process');

function freePort(port = Number(process.env.PORT) || 5000) {
  const selfPid = String(process.pid);

  if (process.platform === 'win32') {
    try {
      const out = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8' });
      const pids = new Set();
      out.split('\n').forEach((line) => {
        if (!line.includes('LISTENING')) return;
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && pid !== '0' && pid !== selfPid) pids.add(pid);
      });
      pids.forEach((pid) => {
        try {
          execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore' });
          console.log(`Freed port ${port} (stopped PID ${pid})`);
        } catch {
          /* ignore */
        }
      });
    } catch {
      /* port free */
    }
    return;
  }

  try {
    execSync(`lsof -ti:${port} | grep -v ${selfPid} | xargs -r kill -9`, {
      stdio: 'ignore',
      shell: true,
    });
  } catch {
    /* port free */
  }
}

module.exports = { freePort };
