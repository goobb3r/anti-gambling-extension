import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.dev-extension');
await mkdir(output, {recursive: true});
// Copy only runtime files. Never include personal tooling or dependencies.
for (const entry of ['pages', 'scripts', 'styles', 'assets']) {
    await cp(path.join(root, entry), path.join(output, entry), {recursive: true});
}
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
manifest.name += ' (Feedback development)';
await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// The generated worker seeds sample data before serving development state.
const workerPath = path.join(output, manifest.background.service_worker);
const worker = await readFile(workerPath, 'utf8');
const stateReader = 'async function readState() {';
if (!worker.includes(stateReader)) throw new Error('Could not locate the development worker state reader.');
await writeFile(workerPath, "import {seedDemoData} from './seed-demo.js';\n" +
    worker.replace(stateReader, stateReader + '\n  await seedDemoData(syncRules);'));

await build({
    entryPoints: {
        feedback: path.join(root, 'tools/feedback.jsx'),
        'seed-demo': path.join(root, 'tools/demo/seed.js'),
    },
    outdir: path.join(output, 'scripts'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120',
    define: {'process.env.NODE_ENV': '"development"'},
    // External source maps keep the bundle compatible with extension CSP.
    sourcemap: true,
});
for (const page of await readdir(path.join(output, 'pages'))) {
    if (!page.endsWith('.html')) continue;
    const file = path.join(output, 'pages', page);
    const html = await readFile(file, 'utf8');
    await writeFile(file, html.replace('</body>', '    <script type="module" src="../scripts/feedback.js"></script>\n    </body>'));
}
console.log(`Feedback extension ready: ${output}\nLoad this folder unpacked in Chrome. Rebuild and reload after source edits.`);
