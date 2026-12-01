#!/usr/bin/env node
// Builds the cPanel bundle: a tarball whose contents are exactly what the
// "Setup Node.js App" application root expects — server.js at the top level,
// with .next, node_modules and public beside it.
//
// Usage: npm run deploy   (after `npm run build`, which this will run if needed)

const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const standalone = path.join(root, '.next', 'standalone');
const staticDir = path.join(root, '.next', 'static');
const publicDir = path.join(root, 'public');
const tarPath = path.join(root, 'gatherly-app.tar.gz');

function fail(message) {
  console.error(`\n❌ ${message}`);
  process.exit(1);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true });
}

// 1. Build if the standalone output is missing or older than the last source edit.
const serverJs = path.join(standalone, 'server.js');
if (!fs.existsSync(serverJs)) {
  console.log('Building (no standalone output yet)...');
  execSync('npm run build', { stdio: 'inherit', cwd: root });
}
if (!fs.existsSync(serverJs)) fail('server.js is missing from .next/standalone');

// 2. Assets the standalone output does not copy on its own.
console.log('Copying static assets...');
copyDir(staticDir, path.join(standalone, '.next', 'static'));
copyDir(publicDir, path.join(standalone, 'public'));

// 3. Next copies .env files into standalone on its own; ship none of them.
// The server reads /home/<user>/withgatherly.com/.env at runtime instead.
for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  const file = path.join(standalone, name);
  if (fs.existsSync(file)) {
    fs.rmSync(file);
    console.log(`Removed ${name} from the bundle`);
  }
}

// 4. Pack the contents (not the folder) so extraction lands at the app root.
console.log('Creating gatherly-app.tar.gz...');
fs.rmSync(tarPath, { force: true });
// execFile avoids the shell, so Windows paths survive quoting intact.
const posix = (value) => value.replace(/\\/g, '/');
execFileSync(
  'tar',
  // A relative archive name: GNU tar reads `C:` in a path as a remote host.
  ['-czf', path.basename(tarPath), '--exclude=.env', '--exclude=.env.local', '-C', posix(standalone), '.'],
  { cwd: root, stdio: 'inherit' },
);

const size = fs.statSync(tarPath).size;
const entries = execFileSync('tar', ['-tzf', path.basename(tarPath)], { cwd: root })
  .toString()
  .trim()
  .split('\n').length;
console.log(`\n✅ ${path.basename(tarPath)} — ${(size / 1024 / 1024).toFixed(1)} MB, ${entries} entries`);

console.log(`
Upload and restart:
  1. FTP: 66.29.148.162:21, explicit TLS, user bflzfdnchn
     Remote dir: /withgatherly.com
  2. Upload gatherly-app.tar.gz there.
  3. On the host (cPanel Terminal or File Manager extract):
       cd ~/withgatherly.com && tar -xzf gatherly-app.tar.gz && rm gatherly-app.tar.gz
  4. cPanel → Setup Node.js App → Restart (or click Save, then Run).
  5. Check: curl -sk https://withgatherly.com/api/health
`);
