#!/usr/bin/env node
// npm run deploy -- [--app-url https://example.com]
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');

const manifests = ['package.json', 'package-lock.json'];
const migrationDir = 'db/migrations';
const migrationScript = 'scripts/db-migrate.mjs';
const runbook = 'deploy/CPANEL-DEPLOY.md';
const buildConfig = ['next.config.mjs', 'tsconfig.json'];
const appFiles = /\.(?:ts|tsx|js|jsx|mjs|cjs|css|json|svg|ico|png|webp|avif|jpe?g|gif|woff2?|ttf|otf)$/i;
const publicFiles = /\.(?:svg|ico|png|webp|avif|jpe?g|gif|woff2?|ttf|otf|webm|mp4|txt)$/i;
const sqlFiles = /^\d{4}_[a-z\d_]+\.sql$/;
const serverFiles = /^(?!.*\.nft\.json$).*\.(?:js|json|html|rsc|body|meta|xml|txt)$/i;
const staticFiles = /\.(?:js|css|json|svg|ico|png|webp|avif|jpe?g|gif|woff2?|ttf|otf)$/i;
const nextFiles = [
  'BUILD_ID', 'app-build-manifest.json', 'app-path-routes-manifest.json',
  'build-manifest.json', 'package.json', 'prerender-manifest.json',
  'react-loadable-manifest.json', 'required-server-files.json', 'routes-manifest.json',
];

function copyFile(src, dest) {
  if (!fs.lstatSync(src).isFile()) throw new Error(`Expected a regular file: ${src}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
}

function copyTree(src, dest, allowed, { optional = false, recurse = true } = {}) {
  const stat = fs.lstatSync(src, { throwIfNoEntry: false });
  if (!stat && optional) return;
  if (!stat?.isDirectory()) throw new Error(`Expected a real directory: ${src}`);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const { name } = entry;
    if (name.startsWith('.') || name.toLowerCase() === 'node_modules') continue;
    const from = path.join(src, name);
    const to = path.join(dest, name);
    if (entry.isDirectory() && recurse) copyTree(from, to, allowed);
    else if (allowed.test(name)) copyFile(from, to);
  }
}

function copyMigrations(src, dest) {
  const source = path.join(src, migrationDir);
  const target = path.join(dest, migrationDir);
  copyTree(source, target, sqlFiles, { recurse: false });
  const entries = fs.readdirSync(source);
  if (!entries.some((name) => sqlFiles.test(name)) || entries.some((name) => name.endsWith('.sql') && !sqlFiles.test(name))) {
    throw new Error('Expected only conventionally named SQL migrations in db/migrations');
  }
}

function stageSnapshot(src, snapshot) {
  fs.mkdirSync(snapshot);
  for (const file of [...manifests, ...buildConfig, migrationScript, runbook]) {
    copyFile(path.join(src, file), path.join(snapshot, file));
  }
  for (const dir of ['app', 'components', 'lib']) copyTree(path.join(src, dir), path.join(snapshot, dir), appFiles);
  copyTree(path.join(src, 'public'), path.join(snapshot, 'public'), publicFiles, { optional: true });
  copyMigrations(src, snapshot);
}

function verifyReadinessManifest(snapshot) {
  const manifest = JSON.parse(fs.readFileSync(path.join(snapshot, 'app/api/health/required-migrations.json'), 'utf8'));
  if (!Array.isArray(manifest) || !manifest.every((name) => typeof name === 'string' && sqlFiles.test(name))) {
    throw new Error('Invalid schema readiness manifest');
  }
  const shipped = fs.readdirSync(path.join(snapshot, migrationDir)).sort();
  const required = [...manifest].sort();
  if (JSON.stringify(shipped) !== JSON.stringify(required)) {
    throw new Error(`Schema readiness manifest must match db/migrations exactly (packaged: ${shipped.join(', ')}; required: ${required.join(', ')})`);
  }
}

function assembleRuntime(snapshot, runtime) {
  fs.mkdirSync(runtime);
  const standalone = path.join(snapshot, '.next', 'standalone');
  const standaloneNext = path.join(standalone, '.next');
  const runtimeNext = path.join(runtime, '.next');
  for (const file of [...manifests, migrationScript]) {
    copyFile(path.join(snapshot, file), path.join(runtime, file));
  }
  copyFile(path.join(snapshot, runbook), path.join(runtime, path.basename(runbook)));
  copyFile(path.join(standalone, 'server.js'), path.join(runtime, 'server.js'));
  for (const file of nextFiles) {
    const source = path.join(standaloneNext, file);
    if (file === 'BUILD_ID' || fs.existsSync(source)) copyFile(source, path.join(runtimeNext, file));
  }
  copyTree(path.join(standaloneNext, 'server'), path.join(runtimeNext, 'server'), serverFiles);
  copyTree(path.join(snapshot, '.next', 'static'), path.join(runtimeNext, 'static'), staticFiles);
  copyTree(path.join(snapshot, 'public'), path.join(runtime, 'public'), publicFiles, { optional: true });
  copyMigrations(snapshot, runtime);
  // Passenger controls the listener. For a direct local invocation, PORT goes
  // to Next unchanged; don't treat the machine's inherited HOSTNAME as a bind address.
  const lock = JSON.parse(fs.readFileSync(path.join(snapshot, 'package-lock.json'), 'utf8'));
  const expectedNext = lock.packages['node_modules/next']?.version;
  if (!expectedNext) throw new Error('package-lock.json does not pin a Next.js version');
  // A Next.js other than the one that compiled .next/ cannot serve it: the
  // mismatches surface as unrelated-looking faults (a missing
  // .next/server/preview-props.json, or "cookies called outside a request
  // scope"), so refuse to start and name the cause instead.
  fs.writeFileSync(path.join(runtime, 'app.js'), [
    "'use strict';",
    "process.env.HOSTNAME = process.env.BIND_HOST || '127.0.0.1';",
    '',
    `const EXPECTED_NEXT = ${JSON.stringify(expectedNext)};`,
    'function resolvedPackage(name) {',
    '  try {',
    "    const file = require.resolve(name + '/package.json');",
    "    return { file, version: JSON.parse(require('fs').readFileSync(file, 'utf8')).version };",
    '  } catch (error) {',
    "    return { error: String((error && error.code) || error) };",
    '  }',
    '}',
    "const next = resolvedPackage('next');",
    "const pg = resolvedPackage('pg');",
    'if (next.version !== EXPECTED_NEXT || pg.error) {',
    '  console.error([',
    "    'Gatherly startup check failed: these dependencies cannot serve this build.',",
    "    '  The bundle was built with next ' + EXPECTED_NEXT + ' and needs pg next to it.',",
    "    '  next: ' + (next.error ? 'not installed (' + next.error + ')' : next.version + ' from ' + next.file),",
    "    '  pg: ' + (pg.error ? 'not installed (' + pg.error + ')' : pg.version + ' from ' + pg.file),",
    "    '  Install them from the bundle: run npm ci --omit=dev in the app root.',",
    "    '  If next resolves outside the app root, a global or parent install is being used;',",
    "    '  remove it (npm rm -g next) and install locally before restarting.',",
    "    '  A different Next.js version cannot serve a build it did not compile.',",
    "  ].join('\\n'));",
    '  process.exit(1);',
    '}',
    "require('./server.js');",
    '',
  ].join('\n'));
}

function snapshotDigest(snapshot) {
  const hash = createHash('sha256');
  const files = fs.readdirSync(snapshot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(snapshot, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(snapshot, file));
    hash.update(`${file}\0${bytes.length}\0`).update(bytes);
  }
  return hash.digest('hex');
}

function buildEnvironment(temp, origin) {
  // In particular, do not inherit private app variables, NODE_OPTIONS, or npm
  // configs that could load credentials or inject public build-time values.
  const keys = /^(?:PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|SYSTEMDRIVE|LANG|LC_ALL)$/i;
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => keys.test(name) && name.toUpperCase() !== 'PATH')),
    PATH: [path.dirname(process.execPath), process.env.PATH].filter(Boolean).join(path.delimiter),
    TEMP: temp, TMP: temp, TMPDIR: temp, NEXT_TELEMETRY_DISABLED: '1', CI: '1',
    npm_config_userconfig: path.join(temp, 'empty-user-npmrc'),
    npm_config_globalconfig: path.join(temp, 'empty-global-npmrc'),
    ...(origin ? { APP_URL: origin } : {}),
  };
}

function publicOrigin(value) {
  if (value === undefined) return undefined;
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('--app-url must be a public HTTP(S) origin without credentials, path, query or fragment');
  }
  return url.origin;
}

const zipScript = `
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import sys
root, output = map(Path, sys.argv[1:])
with ZipFile(output, 'x', ZIP_DEFLATED, strict_timestamps=False) as archive:
    for file in sorted(root.rglob('*')):
        if file.is_file():
            archive.write(file, file.relative_to(root).as_posix())
with ZipFile(output) as archive:
    bad = archive.testzip()
    if bad is not None:
        raise RuntimeError('ZIP integrity check failed: ' + bad)
`;

function main() {
  const { values } = parseArgs({ options: { 'app-url': { type: 'string' } } });
  const origin = publicOrigin(values['app-url']);
  const npmCli = process.env.npm_execpath;
  if (!npmCli || !path.isAbsolute(npmCli)) throw new Error('Run the packer via npm run deploy');
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor !== 22 && nodeMajor !== 24) throw new Error('Build the portable cPanel archive with Node 22 or 24');
  const root = path.resolve(__dirname, '..');
  const work = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'gatherly-cpanel-pack-'));
  try {
    const snapshot = path.join(work, 'snapshot');
    const runtime = path.join(work, 'runtime');
    const temporaryZip = path.join(work, 'gatherly-app.zip');
    const output = path.join(root, 'gatherly-app.zip');
    stageSnapshot(root, snapshot);
    verifyReadinessManifest(snapshot);
    console.log(`Allowlisted snapshot SHA-256: ${snapshotDigest(snapshot)}`);
    const env = buildEnvironment(work, origin);
    const options = { cwd: snapshot, env, stdio: 'inherit' };
    execFileSync(process.execPath, [npmCli, 'ci', '--include=dev', '--no-audit', '--no-fund'], options);
    execFileSync(process.execPath, [npmCli, 'run', 'build'], options);
    assembleRuntime(snapshot, runtime);
    const python = process.platform === 'win32' ? 'python' : 'python3';
    execFileSync(python, ['-I', '-c', zipScript, runtime, temporaryZip], options);
    fs.copyFileSync(temporaryZip, output);
    console.log(`Wrote ${output}. Installation and readiness checks: CPANEL-DEPLOY.md inside the ZIP.`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (require.main === module) main();
module.exports = { stageSnapshot, assembleRuntime, verifyReadinessManifest };
