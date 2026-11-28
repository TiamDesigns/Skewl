const fs = require('node:fs');
const path = require('node:path');

const SEMVER_3_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function parseThreePartVersion(version) {
  const trimmed = String(version || '').trim();
  const match = SEMVER_3_RE.exec(trimmed);
  if (!match) {
    throw new Error(
      `Invalid version "${version}". Expected strict 3-part x.x.x format (version.feature.fix).`,
    );
  }
  return {
    major: Number(match[1]),
    feature: Number(match[2]),
    fix: Number(match[3]),
  };
}

function computeAndroidVersionCode(version) {
  const { major, feature, fix } = parseThreePartVersion(version);
  return major * 10000 + feature * 100 + fix;
}

function readValidatedVersion(projectRoot = path.join(__dirname, '..')) {
  const pkgPath = path.join(projectRoot, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  parseThreePartVersion(pkg.version);
  return pkg.version;
}

function bumpVersion(currentVersion, kind) {
  const { major, feature, fix } = parseThreePartVersion(currentVersion);
  switch (kind) {
    case 'major':
      return `${major + 1}.0.0`;
    case 'feature':
      return `${major}.${feature + 1}.0`;
    case 'fix':
      return `${major}.${feature}.${fix + 1}`;
    default:
      throw new Error(`Unknown bump kind "${kind}". Expected major, feature, or fix.`);
  }
}

function syncAndroidGradleVersion(projectRoot = path.join(__dirname, '..')) {
  const version = readValidatedVersion(projectRoot);
  const versionCode = computeAndroidVersionCode(version);
  const gradlePath = path.join(projectRoot, 'android', 'app', 'build.gradle');
  if (!fs.existsSync(gradlePath)) {
    return { version, versionCode, updated: false };
  }

  const prev = fs.readFileSync(gradlePath, 'utf8');
  let next = prev.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  next = next.replace(/versionName\s+"[^"]+"/, `versionName "${version}"`);
  if (next !== prev) {
    fs.writeFileSync(gradlePath, next, 'utf8');
  }
  return { version, versionCode, updated: next !== prev };
}

if (require.main === module) {
  const projectRoot = path.join(__dirname, '..');
  const pkgPath = path.join(projectRoot, 'package.json');
  const bumpArg = process.argv.find((arg) => arg.startsWith('--bump='));

  if (bumpArg) {
    const kind = bumpArg.slice('--bump='.length).trim();
    const pkgRaw = fs.readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(pkgRaw);
    const nextVersion = bumpVersion(pkg.version, kind);
    const updatedPkg = pkgRaw.replace(
      /"version"\s*:\s*"[^"]+"/,
      `"version": "${nextVersion}"`,
    );
    if (updatedPkg === pkgRaw) {
      throw new Error('Could not locate "version" field in package.json');
    }
    fs.writeFileSync(pkgPath, updatedPkg, 'utf8');
    console.log(`Bumped package.json version: ${pkg.version} -> ${nextVersion}`);
  }

  const synced = syncAndroidGradleVersion(projectRoot);
  console.log(
    `Synced version: ${synced.version} (Android versionCode=${synced.versionCode})`,
  );
}

module.exports = {
  SEMVER_3_RE,
  parseThreePartVersion,
  computeAndroidVersionCode,
  readValidatedVersion,
  syncAndroidGradleVersion,
};
