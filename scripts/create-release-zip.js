const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

async function main() {
  const root = path.join(__dirname, '..');
  const distDir = path.join(root, 'dist');
  const appDirName = 'SCORM Random Question Studio-darwin-arm64';
  const appDir = path.join(distDir, appDirName);
  const releaseDir = path.join(distDir, 'release');
  const outputPath = path.join(releaseDir, 'SCORM-Random-Question-Studio-macOS-arm64.zip');

  try {
    await fs.access(appDir);
  } catch {
    throw new Error(`Packaged app not found: ${appDir}\nRun npm run pack first.`);
  }

  await fs.mkdir(releaseDir, { recursive: true });
  await fs.rm(outputPath, { force: true });
  await execFileAsync('zip', ['-qry', outputPath, appDirName], { cwd: distDir });
  const stats = await fs.stat(outputPath);
  console.log(`Release zip created: ${outputPath} (${(stats.size / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
