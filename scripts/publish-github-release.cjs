const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readValidatedVersion } = require('./version.cjs');

const REPO = 'TiamDesigns/Skewl';

function parseArgs(argv) {
  let notes = null;
  let notesFile = null;
  let clobber = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--clobber') {
      clobber = true;
    } else if (arg.startsWith('--notes=')) {
      notes = arg.slice('--notes='.length);
    } else if (arg === '--notes' && i + 1 < argv.length) {
      notes = argv[++i];
    } else if (arg.startsWith('--notes-file=')) {
      notesFile = arg.slice('--notes-file='.length);
    } else if (arg === '--notes-file' && i + 1 < argv.length) {
      notesFile = argv[++i];
    }
  }
  return { notes, notesFile, clobber };
}

function runGh(args, opts = {}) {
  return spawnSync('gh', args, {
    encoding: 'utf8',
    ...opts,
  });
}

function main() {
  const projectRoot = path.join(__dirname, '..');
  const releaseDir = path.join(projectRoot, 'release');
  const version = readValidatedVersion(projectRoot);
  const tag = `v${version}`;
  const { notes, notesFile, clobber } = parseArgs(process.argv.slice(2));

  const requiredAssets = [
    `Skewl-${version}-Setup.exe`,
    `Skewl-${version}-Setup.exe.blockmap`,
    'latest.yml',
  ].map((name) => path.join(releaseDir, name));

  const optionalAssets = [
    `Skewl-${version}-Portable.exe`,
    `Skewl-${version}-Android.apk`,
  ]
    .map((name) => path.join(releaseDir, name))
    .filter((filePath) => fs.existsSync(filePath));

  for (const filePath of requiredAssets) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Required release asset not found: ${filePath}. Run "npm run desktop:build" first.`);
    }
  }

  const latestYmlPath = path.join(releaseDir, 'latest.yml');
  const latestYml = fs.readFileSync(latestYmlPath, 'utf8');
  const escapedVersion = version.replace(/\./g, '\\.');
  if (!new RegExp(`^version:\\s*${escapedVersion}\\s*$`, 'm').test(latestYml)) {
    throw new Error(`release/latest.yml does not match version ${version}. Rebuild desktop release first.`);
  }

  const assets = [...requiredAssets, ...optionalAssets];
  console.log(`Preparing GitHub release ${tag} on ${REPO} with ${assets.length} asset(s):`);
  for (const a of assets) {
    const mb = (fs.statSync(a).size / (1024 * 1024)).toFixed(2);
    console.log(`  - ${path.basename(a)} (${mb} MB)`);
  }

  const viewRes = runGh(['release', 'view', tag, '--repo', REPO, '--json', 'tagName']);
  const releaseExists = viewRes.status === 0;

  if (releaseExists) {
    if (!clobber) {
      throw new Error(
        `GitHub release ${tag} already exists on ${REPO}. Bump version (npm run version:fix) or pass --clobber to overwrite assets.`,
      );
    }
    console.log(`Release ${tag} already exists; uploading with --clobber...`);
    const uploadRes = runGh(['release', 'upload', tag, ...assets, '--repo', REPO, '--clobber'], {
      stdio: 'inherit',
    });
    if (uploadRes.status !== 0) {
      throw new Error(`gh release upload failed with exit code ${uploadRes.status}`);
    }
    console.log(`Updated GitHub release: https://github.com/${REPO}/releases/tag/${tag}`);
    return;
  }

  const createArgs = ['release', 'create', tag, ...assets, '--repo', REPO, '--title', `Skewl ${tag}`];
  if (notesFile) {
    createArgs.push('--notes-file', notesFile);
  } else if (notes !== null) {
    createArgs.push('--notes', notes);
  } else {
    const listRes = runGh(['release', 'list', '--repo', REPO, '--limit', '1']);
    const hasPriorRelease = listRes.status === 0 && Boolean(listRes.stdout.trim());
    if (hasPriorRelease) {
      createArgs.push('--generate-notes');
    } else {
      createArgs.push('--notes', `Skewl ${tag} release.`);
    }
  }

  const createRes = runGh(createArgs, { stdio: 'inherit' });
  if (createRes.status !== 0) {
    throw new Error(`gh release create failed with exit code ${createRes.status}`);
  }
}

main();
