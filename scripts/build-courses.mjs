import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const defaultVersion = String(pkg.version || '1.0.0');

const HOST_EXPORTS = [
  {
    name: 'MathTex',
    absPath: path.resolve(projectRoot, 'src/components/common/MathTex.tsx'),
  },
  {
    name: 'EngText',
    absPath: path.resolve(projectRoot, 'src/components/common/EngText.tsx'),
  },
  {
    name: 'LyryxStepper',
    absPath: path.resolve(projectRoot, 'src/components/common/LyryxStepper.tsx'),
  },
  {
    name: 'ScratchPageSurface',
    absPath: path.resolve(projectRoot, 'src/components/common/ScratchPageSurface.tsx'),
  },
  {
    name: 'ActiveCircuitContext',
    absPath: path.resolve(projectRoot, 'src/components/schematic/ActiveCircuitContext.tsx'),
  },
  {
    name: 'ActiveCodeContext',
    absPath: path.resolve(projectRoot, 'src/components/ceg3136/ActiveCodeContext.tsx'),
  },
  {
    name: 'scratchpadStore',
    absPath: path.resolve(projectRoot, 'src/engine/scratchpadStore.ts'),
  },
  {
    name: 'progression',
    absPath: path.resolve(projectRoot, 'src/engine/progression.ts'),
  },
];

const PACKS = [
  {
    entry: path.resolve(projectRoot, 'src/courses/packs/elg-2138/entry.tsx'),
    manifest: {
      id: 'elg-2138',
      code: 'ELG 2138',
      title: 'Circuit Theory I',
      subtitle: 'Dorf & Svoboda · 6 Interactive Trainers',
      description:
        'Parametric DC/AC MNA solver, Passive Sign Convention rapid trainer, Supernode/Supermesh Lasso, Thévenin Sandbox, Switch Time-Machine, and AC Phasor Lab.',
      accentHex: '#e05a47',
      version: defaultVersion,
      bundleFile: 'packs/elg-2138.js',
      storageProgressKey: 'skewl_elg2138_progress_v3',
      examHistoryKey: 'skewl_exam_history_v1',
      scratchpadMode: 'circuit',
      calculatorDefaultTab: 'scientific',
      examSubtitle: 'Midterm · Final · Mini-Exams',
      compendiumTitle: 'Formula Compendium',
      compendiumSubtitle: 'Mod 1–8 equations & laws',
      openButtonLabel: 'Open Interactive Trainers',
      useEngTextInBanner: true,
      tags: ['Electrical Engineering', 'Circuits', 'DC/AC', 'uOttawa'],
      moduleCount: 8,
    },
  },
  {
    entry: path.resolve(projectRoot, 'src/courses/packs/ceg-3136/entry.tsx'),
    manifest: {
      id: 'ceg-3136',
      code: 'CEG 3136',
      title: 'Computer Architecture II',
      subtitle: 'Yifeng Zhu 4th Ed. · ARM Cortex-M & Embedded C Studio',
      description:
        'Fixed-point Q-format & IEEE 754, C99 bitfield register drivers, ARM Cortex-M T32 ISA & NZCV flags, AAPCS stack frames, disassembly-to-C, NVIC/EXTI ISRs, DMA, SysTick/Timers, ADC & serial buses.',
      accentHex: '#2563eb',
      version: defaultVersion,
      bundleFile: 'packs/ceg-3136.js',
      storageProgressKey: 'skewl_ceg3136_progress_v1',
      examHistoryKey: 'skewl_ceg3136_exam_history_v1',
      scratchpadMode: 'code-trace',
      calculatorDefaultTab: 'programmer',
      examSubtitle: 'Midterm · Final · Code & MCQ Blitz',
      compendiumTitle: 'Architecture Compendium',
      compendiumSubtitle: 'Mod 1–8 C, ISA & registers',
      openButtonLabel: 'Open Architecture Studio',
      useEngTextInBanner: false,
      tags: ['Computer Engineering', 'ARM Cortex-M', 'Embedded C', 'uOttawa'],
      moduleCount: 8,
    },
  },
];

function normalizeFsPath(p) {
  return path.resolve(p).replace(/\\/g, '/').toLowerCase();
}

function skewlHostExternalsPlugin() {
  const pathToVirtual = new Map();
  for (const h of HOST_EXPORTS) {
    pathToVirtual.set(normalizeFsPath(h.absPath), `@skewl/host/${h.name}`);
  }

  return {
    name: 'skewl-host-externals',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (source.startsWith('@skewl/host/')) {
        return { id: source, external: true };
      }
      if (source.startsWith('.') && importer) {
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (resolved && !resolved.external) {
          const clean = normalizeFsPath(resolved.id.split('?')[0]);
          const virtualId = pathToVirtual.get(clean);
          if (virtualId) {
            return { id: virtualId, external: true };
          }
        }
      }
      return null;
    },
  };
}

async function main() {
  const coursesDistDir = path.join(projectRoot, 'courses-dist');
  const packsOutDir = path.join(coursesDistDir, 'packs');
  fs.rmSync(coursesDistDir, { recursive: true, force: true });
  fs.mkdirSync(packsOutDir, { recursive: true });

  const globals = {
    react: 'window.__SKEWL_HOST__.React',
    'react/jsx-runtime': 'window.__SKEWL_HOST__.jsxRuntime',
    'react-dom': 'window.__SKEWL_HOST__.ReactDOM',
    mathjs: 'window.__SKEWL_HOST__.mathjs',
  };
  for (const h of HOST_EXPORTS) {
    globals[`@skewl/host/${h.name}`] = `window.__SKEWL_HOST__.sdk.${h.name}`;
  }

  const catalogCourses = [];

  for (const pack of PACKS) {
    const id = pack.manifest.id;
    const tempOutDir = path.join(coursesDistDir, '.tmp', id);
    fs.rmSync(tempOutDir, { recursive: true, force: true });

    console.log(`Building course pack: ${pack.manifest.code} (${id})...`);
    await build({
      configFile: false,
      root: projectRoot,
      plugins: [skewlHostExternalsPlugin(), react(), tailwindcss()],
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
      },
      build: {
        outDir: tempOutDir,
        emptyOutDir: true,
        cssCodeSplit: false,
        minify: 'esbuild',
        lib: {
          entry: pack.entry,
          name: '__skewlCourseExport',
          formats: ['iife'],
          fileName: () => `${id}.js`,
        },
        rollupOptions: {
          external: [
            'react',
            'react/jsx-runtime',
            'react-dom',
            'mathjs',
            ...HOST_EXPORTS.map((h) => `@skewl/host/${h.name}`),
          ],
          output: {
            globals,
            exports: 'default',
          },
        },
      },
    });

    const jsPath = path.join(tempOutDir, `${id}.js`);
    if (!fs.existsSync(jsPath)) {
      throw new Error(`Expected built course bundle not found: ${jsPath}`);
    }
    let jsCode = fs.readFileSync(jsPath, 'utf8');

    const cssFiles = fs
      .readdirSync(tempOutDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(tempOutDir, f), 'utf8'));
    const cssText = cssFiles.join('\n').trim();
    if (cssText) {
      jsCode += `\n;(function(){if(typeof __skewlCourseExport==="object"&&__skewlCourseExport){__skewlCourseExport.__css=${JSON.stringify(cssText)};}})();\n`;
    }

    const finalJsPath = path.join(packsOutDir, `${id}.js`);
    fs.writeFileSync(finalJsPath, jsCode, 'utf8');

    const sha256 = crypto.createHash('sha256').update(jsCode, 'utf8').digest('hex');
    const sizeBytes = Buffer.byteLength(jsCode, 'utf8');

    catalogCourses.push({
      ...pack.manifest,
      sha256,
      sizeBytes,
    });

    console.log(
      `  -> packs/${id}.js (${(sizeBytes / 1024).toFixed(1)} KB, sha256=${sha256.slice(0, 12)}...)`,
    );
  }

  fs.rmSync(path.join(coursesDistDir, '.tmp'), { recursive: true, force: true });

  const catalog = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    baseUrl: 'https://raw.githubusercontent.com/TiamDesigns/Skewl/course-packs',
    courses: catalogCourses,
  };

  fs.writeFileSync(
    path.join(coursesDistDir, 'catalog.json'),
    JSON.stringify(catalog, null, 2),
    'utf8',
  );
  console.log(`Wrote courses-dist/catalog.json (${catalogCourses.length} courses).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
