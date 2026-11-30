import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.demo-extension');
await mkdir(output, {recursive: true});
for (const entry of ['pages', 'scripts', 'styles', 'assets']) {
    await cp(path.join(root, entry), path.join(output, entry), {recursive: true});
}

const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
manifest.name += ' (Showcase demo)';
delete manifest.key;
await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await cp(path.join(root, 'tools/demo/demo-import.html'), path.join(output, 'pages/demo-import.html'));
await cp(path.join(root, 'tools/demo/demo-import.js'), path.join(output, 'scripts/demo-import.js'));

// The showcase opens the importer on first install. Its toolbar still opens Your plan.
const backgroundPath = path.join(output, 'scripts/background.js');
const background = await readFile(backgroundPath, 'utf8');
const settingsURL = "chrome.runtime.getURL('pages/settings.html')";
if (!background.includes(settingsURL)) throw new Error('Could not locate the first-install Settings link.');
await writeFile(backgroundPath, background.replace(settingsURL, "chrome.runtime.getURL('pages/demo-import.html')"));

console.log(`Steady showcase ready: ${output}`);
