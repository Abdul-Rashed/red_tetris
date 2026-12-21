// Runs Vitest with any extra CLI arguments.
// On Windows, a working directory with a lower-case drive letter (c:\...) makes
// Vitest load its own modules twice and every suite fails, so Vitest is started
// from the same path with an upper-case drive letter. Elsewhere this is a no-op.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..').replace(/^[a-z]:/, drive => drive.toUpperCase());
const cli = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');
const { status, error } = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit'
});
if (error) throw error;
process.exitCode = status === null ? 1 : status;
