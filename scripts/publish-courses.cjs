const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readValidatedVersion } = require('./version.cjs');

const ORIGIN_HTTPS = 'https://github.com/TiamDesigns/Skewl.git';
const BRANCH = 'course-packs';

function runOrThrow(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    ...opts,
  });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function main() {
  const projectRoot = path.join(__dirname, '..');
  const coursesDist = path.join(projectRoot, 'courses-dist');
  const catalogPath = path.join(coursesDist, 'catalog.json');

  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Course catalog not found at ${catalogPath}. Run "npm run courses:build" first.`);
  }

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  if (!catalog || !Array.isArray(catalog.courses) || catalog.courses.length === 0) {
    throw new Error('courses-dist/catalog.json contains no courses.');
  }

  for (const course of catalog.courses) {
    const bundlePath = path.join(coursesDist, course.bundleFile);
    if (!fs.existsSync(bundlePath)) {
      throw new Error(`Missing bundle referenced by catalog.json: ${bundlePath}`);
    }
  }

  const version = readValidatedVersion(projectRoot);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skewl-course-packs-'));

  try {
    copyDirRecursive(coursesDist, tmpDir);
    fs.writeFileSync(
      path.join(tmpDir, 'README.md'),
      `# Skewl Course Packs\n\nOn-demand course bundles for Skewl (latest built with app v${version}).\n\n- Catalog: \`catalog.json\`\n- Packs: \`packs/<course-id>.js\`\n`,
      'utf8',
    );

    runOrThrow('git', ['init', '-b', BRANCH], { cwd: tmpDir });
    runOrThrow('git', ['add', '-A'], { cwd: tmpDir });
    runOrThrow(
      'git',
      ['commit', '-m', `Publish Skewl course packs (v${version})`],
      { cwd: tmpDir },
    );
    runOrThrow(
      'git',
      ['push', '--force', ORIGIN_HTTPS, `${BRANCH}:${BRANCH}`],
      { cwd: tmpDir },
    );

    console.log(
      `Published ${catalog.courses.length} course pack(s) to https://raw.githubusercontent.com/TiamDesigns/Skewl/${BRANCH}/catalog.json`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
