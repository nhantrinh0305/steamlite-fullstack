param([switch]$Check)
$ErrorActionPreference = 'Stop'

$cloud = (Get-Command cloudflared.exe -ErrorAction SilentlyContinue).Source
if (!$cloud) {
    $cloud = @(
        "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe"
        "$env:ProgramFiles\cloudflared\cloudflared.exe"
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\cloudflared.exe"
    ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
if (!$cloud) { throw 'Khong tim thay cloudflared. Chay winget install --id Cloudflare.cloudflared -e' }

Push-Location -LiteralPath $PSScriptRoot
try {
    # Run in one Node process so the API and website share a single origin.
    @'
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const [cloud, mode] = process.argv.slice(2);
const front = path.resolve('frontend');
const back = path.resolve('backend');
let local = 'http://127.0.0.1';
let tunnel;

function stop(code) {
  if (tunnel && tunnel.exitCode === null) tunnel.kill();
  process.exit(code);
}
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
process.on('exit', () => { if (tunnel && !tunnel.killed) tunnel.kill(); });

async function main() {
  execFileSync(cloud, ['--version']);
  if (!fs.existsSync(path.join(back, '.env'))) throw Error('Thieu backend/.env');
  console.log('Dang build SteamLite...');
  process.env.VITE_API_URL = '/api';
  const vite = await import(pathToFileURL(path.join(front, 'node_modules/vite/dist/node/index.js')));
  // Keep the build in memory. Leave the local dist and .env files untouched.
  const { output } = await vite.build({
    root: front, configFile: false, logLevel: 'warn',
    build: { write: false, copyPublicDir: false }
  });
  const files = new Map(output.map(f => ['/' + f.fileName,
    Buffer.from(f.type === 'chunk' ? f.code : f.source)]));
  if (!files.has('/index.html')) throw Error('Thieu index.html');

  process.chdir(back);
  process.env.CLIENT_URL = local;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const load = require('node:module').createRequire(path.join(back, 'package.json'));
  load('ts-node/register/transpile-only');
  const { app } = load('./src/app.ts');
  const { env } = load('./src/config/env.ts');
  const { prisma } = load('./src/lib/prisma.ts');
  await prisma.$connect();
  await prisma.game.count();
  app.use(load('express').static(path.join(front, 'public'), { index: false }));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) return res.sendStatus(404);
    const file = files.has(req.path) ? req.path : '/index.html';
    res.type(path.extname(file)).send(files.get(file));
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  local += ':' + server.address().port;
  env.clientUrl = local;
  for (const route of ['/', '/assistant', '/health', '/api/games']) {
    const response = await fetch(local + route, { headers: { Origin: local } });
    if (!response.ok) throw Error(route + ' HTTP ' + response.status);
    if (route === '/api/games' || route === '/health') await response.json();
    else if (!(await response.text()).includes('id="root"')) throw Error(route);
  }
  console.log('Frontend, API va SQLite: OK');
  if (mode === 'check') return stop(0);

  console.log('Demo tren laptop: ' + local);
  startTunnel(1);
}

function startTunnel(attempt) {
  const { env } = require(path.join(back, 'src/config/env.ts'));
  console.log('Dang tao Cloudflare Tunnel (lan ' + attempt + ')...');
  tunnel = spawn(cloud, ['tunnel', '--url', local], { windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  const timer = setTimeout(() => {
    console.error('Cloudflare qua thoi gian ket noi.');
    tunnel.kill();
  }, 45000);
  let url, connected = false, shown = false;
  function onLine(line) {
    const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i);
    if (match) url = match[0];
    if (/Registered tunnel connection/i.test(line)) connected = true;
    if (!line.includes(' INF ') || /Registered tunnel connection/i.test(line)) console.error(line);
    if (url && connected && !shown) {
      clearTimeout(timer);
      env.clientUrl = local + ',' + url;
      shown = true;
      console.log('\nLINK STEAMLITE: ' + url + '\nGiu cua so nay mo. Nhan Ctrl+C de dung.\n');
    }
  }
  for (const input of [tunnel.stderr, tunnel.stdout])
    require('node:readline').createInterface({ input }).on('line', onLine);
  tunnel.once('error', err => { console.error(err.message); stop(1); });
  tunnel.once('close', (code, signal) => {
    clearTimeout(timer);
    console.error('Cloudflare da dung: ' + (signal || code));
    if (attempt < 4) setTimeout(() => startTunnel(attempt + 1), attempt * 3000);
    else console.log('Tiep tuc demo tren laptop: ' + local);
  });
}
main().catch(err => {
  console.error(err.message);
  stop(1);
});
'@ | & node.exe - $cloud $(if ($Check) { 'check' } else { 'start' })
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne -1073741510) { throw 'SteamLite da dung. Xem thong bao o tren.' }
} finally {
    Pop-Location
}
