// npm/pnpm/yarn run this on install. Keep it working in Windows cmd.exe,
// where the previous POSIX `if ...; then ...; fi` prepare script fails.
const { spawnSync } = require('child_process');
const path = require('path');

const parent = path.basename(path.dirname(process.cwd()));
if (parent !== 'node_modules' && parent !== 'tmp' && parent !== '.tmp') {
  process.exit(0);
}

function runBash(script) {
  const result = spawnSync('bash', [script], { stdio: 'inherit' });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  return result.status === null ? 1 : result.status;
}

if (runBash('./scripts/utils/check-is-in-git-install.sh') !== 0) {
  process.exit(0);
}

const buildStatus = runBash('./scripts/build');
if (buildStatus !== 0) {
  process.exit(buildStatus);
}

process.exit(runBash('./scripts/utils/git-swap.sh'));
