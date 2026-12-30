import fs from 'node:fs';
import path from 'node:path';

const nm = path.resolve(process.cwd(), 'node_modules');
if (!fs.existsSync(nm)) process.exit(0);

let savedBytes = 0;

function dirSize(target) {
  if (!fs.existsSync(target)) return 0;
  const st = fs.lstatSync(target);
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const entry of fs.readdirSync(target)) {
    total += dirSize(path.join(target, entry));
  }
  return total;
}

function removeTarget(relOrAbs) {
  const full = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(nm, relOrAbs);
  if (!fs.existsSync(full)) return;
  try {
    savedBytes += dirSize(full);
    fs.rmSync(full, { recursive: true, force: true });
  } catch {
    // ignore locked or missing files
  }
}

function walkAndDelete(root, predicate) {
  if (!fs.existsSync(root)) return;
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      if (predicate(full, entry.name, true)) {
        removeTarget(full);
      } else {
        walkAndDelete(full, predicate);
      }
    } else if (entry.isFile() && predicate(full, entry.name, false)) {
      removeTarget(full);
    }
  }
}

// 1. Delete source maps, markdown docs, and test/example folders across node_modules
walkAndDelete(nm, (full, name, isDir) => {
  if (isDir) return name === '__tests__' || name === '.cache';
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.map') ||
    lower.endsWith('.md') ||
    lower === 'changelog' ||
    lower === 'history' ||
    lower === 'readme'
  );
});

// 2. heic-to: keep ONLY dist/csp/heic-to.js + dist/csp/heic-to.d.ts + package.json
removeTarget('heic-to/src');
removeTarget('heic-to/example');
removeTarget('heic-to/esbuild.mjs');
removeTarget('heic-to/dist/heic-to.js');
removeTarget('heic-to/dist/heic-to.min.js');
removeTarget('heic-to/dist/heic-to.d.ts');
removeTarget('heic-to/dist/iife');
removeTarget('heic-to/dist/next');
removeTarget('heic-to/dist/csp/heic-to.min.js');

// 3. Unused @firebase subpackages (app only imports app, auth, firestore, analytics + installations)
const unusedFirebasePkgs = [
  'ai',
  'app-check',
  'app-check-compat',
  'app-compat',
  'analytics-compat',
  'auth-compat',
  'database',
  'database-compat',
  'data-connect',
  'firestore-compat',
  'functions',
  'functions-compat',
  'installations-compat',
  'messaging',
  'messaging-compat',
  'performance',
  'performance-compat',
  'remote-config',
  'remote-config-compat',
  'storage',
  'storage-compat',
];
for (const pkg of unusedFirebasePkgs) {
  removeTarget(`@firebase/${pkg}`);
}

// 4. @firebase/firestore: keep only ESM browser bundle + type declarations
const fsDist = path.join(nm, '@firebase/firestore/dist');
if (fs.existsSync(fsDist)) {
  removeTarget(path.join(fsDist, 'intermediate'));
  removeTarget(path.join(fsDist, 'lite'));
  for (const name of fs.readdirSync(fsDist)) {
    if (
      name.includes('.node.') ||
      name.includes('.rn.') ||
      name.includes('.cjs.') ||
      name.startsWith('pipelines') ||
      name.includes('.pipelines.')
    ) {
      removeTarget(path.join(fsDist, name));
    }
  }
}

// 5. @firebase/auth: keep only browser ESM bundle + type declarations
const authDist = path.join(nm, '@firebase/auth/dist');
if (fs.existsSync(authDist)) {
  for (const dir of ['cordova', 'web-extension-esm', 'web-extension-cjs', 'node', 'node-esm', 'rn', 'browser-cjs']) {
    removeTarget(path.join(authDist, dir));
  }
  removeTarget(path.join(authDist, 'index.webworker.js'));
}

// 6. node_modules/firebase prebuilt standalone UMD/compat bundles unused by Vite ESM
const fbDir = path.join(nm, 'firebase');
if (fs.existsSync(fbDir)) {
  for (const name of fs.readdirSync(fbDir)) {
    if (name.startsWith('firebase-') && name.endsWith('.js')) {
      removeTarget(path.join(fbDir, name));
    }
  }
}

// 7. lucide-react: keep ESM + main type declarations only
removeTarget('lucide-react/dist/umd');
removeTarget('lucide-react/dist/cjs');
removeTarget('lucide-react/dist/lucide-react.suffixed.d.ts');
removeTarget('lucide-react/dist/lucide-react.prefixed.d.ts');
removeTarget('lucide-react/dynamic.d.ts');
removeTarget('lucide-react/dynamicIconImports.d.ts');

// 8. typescript: remove unused localized message folders
const tsLib = path.join(nm, 'typescript/lib');
if (fs.existsSync(tsLib)) {
  for (const lang of ['cs', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'pl', 'pt-br', 'ru', 'tr', 'zh-cn', 'zh-tw']) {
    removeTarget(path.join(tsLib, lang));
  }
}

// 9. Tailwind WASM fallback unused on Linux x64 when native oxide-linux-x64-gnu is present
if (fs.existsSync(path.join(nm, '@tailwindcss/oxide-linux-x64-gnu'))) {
  removeTarget('@tailwindcss/oxide-wasm32-wasi');
}

// 10. react-dom unused server/profiling/static CJS bundles
const rdCjs = path.join(nm, 'react-dom/cjs');
if (fs.existsSync(rdCjs)) {
  for (const name of fs.readdirSync(rdCjs)) {
    if (name.includes('profiling') || name.includes('server') || name.includes('static')) {
      removeTarget(path.join(rdCjs, name));
    }
  }
}

// 11. Other unused build-time extras inside node_modules
removeTarget('re2js/build/cjs');
removeTarget('motion/dist/cjs');
removeTarget('framer-motion/dist/cjs');

console.log(`[prune-node-modules] Freed ~${(savedBytes / 1024 / 1024).toFixed(1)} MB from node_modules`);
