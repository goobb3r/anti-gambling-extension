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
await build({
    entryPoints: [path.join(root, 'tools/feedback.jsx')],
    outfile: path.join(output, 'scripts/feedback.js'),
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
    let html = await readFile(file, 'utf8');
    if (page === 'pause.html' || page === 'popup.html') {
        html = html.replace('<body ', '<body data-preview-completion-motion ');
    }
    await writeFile(file, html.replace('</body>', '    <script type="module" src="../scripts/feedback.js"></script>\n    </body>'));
}
console.log(`Feedback extension ready: ${output}\nLoad this folder unpacked in Chrome. Rebuild and reload after source edits.`);
