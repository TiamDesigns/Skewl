const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readValidatedVersion, syncAndroidGradleVersion } = require('./version.cjs');

function findJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', 'javac.exe'))) {
    return process.env.JAVA_HOME;
  }
  const searchRoots = [
    path.join(os.homedir(), 'tools', 'jdk21'),
    path.join(os.homedir(), 'tools'),
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Java',
    'C:\\Program Files\\Microsoft',
  ];
  for (const root of searchRoots) {
    if (!fs.existsSync(root)) continue;
    if (fs.existsSync(path.join(root, 'bin', 'javac.exe'))) return root;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(root, entry.name);
      if (fs.existsSync(path.join(candidate, 'bin', 'javac.exe'))) return candidate;
    }
  }
  return null;
}

function findAndroidHome() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'tools', 'android-sdk'),
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Android', 'Sdk'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function buildCleanEnv(javaHome, androidHome) {
  const env = { ...process.env };
  delete env.Path;
  delete env.path;
  delete env.PATH;
  const basePath = process.env.PATH || process.env.Path || '';
  env.JAVA_HOME = javaHome;
  env.ANDROID_HOME = androidHome;
  env.ANDROID_SDK_ROOT = androidHome;
  env.PATH = `${path.join(javaHome, 'bin')};${path.join(androidHome, 'platform-tools')};${basePath}`;
  return env;
}

function runOrThrow(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    ...opts,
  });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

function main() {
  const projectRoot = path.join(__dirname, '..');
  const androidDir = path.join(projectRoot, 'android');
  const releaseDir = path.join(projectRoot, 'release');

  const javaHome = findJavaHome();
  if (!javaHome) {
    throw new Error('JDK 21 (javac.exe) not found. Expected under C:\\Users\\tiamb\\tools\\jdk21');
  }
  const androidHome = findAndroidHome();
  if (!androidHome) {
    throw new Error('Android SDK not found. Expected under C:\\Users\\tiamb\\tools\\android-sdk');
  }

  console.log(`Using JAVA_HOME=${javaHome}`);
  console.log(`Using ANDROID_HOME=${androidHome}`);

  const env = buildCleanEnv(javaHome, androidHome);

  if (!fs.existsSync(androidDir)) {
    console.log('Adding Capacitor Android platform...');
    runOrThrow('cmd.exe', ['/d', '/c', 'npx', 'cap', 'add', 'android'], { cwd: projectRoot, env });
  } else {
    console.log('Syncing web bundle into Capacitor Android project...');
    runOrThrow('cmd.exe', ['/d', '/c', 'npx', 'cap', 'sync', 'android'], { cwd: projectRoot, env });
  }

  const localProps = path.join(androidDir, 'local.properties');
  const normalizedSdk = androidHome.replace(/\\/g, '/');
  fs.writeFileSync(localProps, `sdk.dir=${normalizedSdk}\n`, 'utf8');

  const appVersion = readValidatedVersion(projectRoot);
  syncAndroidGradleVersion(projectRoot);

  const gradlewBat = path.join(androidDir, 'gradlew.bat');
  console.log(`Building Android APK v${appVersion} via Gradle (assembleDebug)...`);
  runOrThrow('cmd.exe', ['/d', '/c', gradlewBat, 'assembleDebug', '--no-daemon'], {
    cwd: androidDir,
    env,
  });

  const builtApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  if (!fs.existsSync(builtApk)) {
    throw new Error(`Expected APK output not found at ${builtApk}`);
  }

  const apkFilename = `Skewl-${appVersion}-Android.apk`;

  fs.mkdirSync(releaseDir, { recursive: true });
  for (const entry of fs.readdirSync(releaseDir)) {
    if (/^Skewl-.*-Android\.apk$/i.test(entry) && entry !== apkFilename) {
      fs.unlinkSync(path.join(releaseDir, entry));
    }
  }
  const targetApk = path.join(releaseDir, apkFilename);
  fs.copyFileSync(builtApk, targetApk);
  const sizeMb = (fs.statSync(targetApk).size / (1024 * 1024)).toFixed(2);
  console.log(`Built standalone Android APK: ${targetApk} (${sizeMb} MB)`);
}

main();
