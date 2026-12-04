import ts from 'typescript';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(root, '.qa', 'tests');
// Compile a separate DOM-free simulation test tree; no browser or app UI is accessed.
async function compile(relative) {
  const directory = path.join(root, relative);
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(relative, entry.name);
    if (entry.isDirectory()) { await compile(file); continue; }
    if (!file.endsWith('.ts')) continue;
    const source = await fs.readFile(path.join(root, file), 'utf8');
    let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
    js = js.replace(/(from\s*['"])(\.[^'"]+)(['"])/g, (_, prefix, specifier, suffix) => prefix + (path.extname(specifier) ? specifier : specifier + '.js') + suffix);
    const target = path.join(output, file.replace(/\.ts$/, '.js'));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, js);
  }
}
await compile('src');
await compile('tests');
await fs.writeFile(path.join(output, 'package.json'), '{"type":"module"}');
await import(pathToFileURL(path.join(output, 'tests', 'game.test.js')).href);

await import(pathToFileURL(path.join(output, 'tests', 'i18n.test.js')).href);
await import(pathToFileURL(path.join(output, 'tests', 'campaign.test.js')).href);
await import(pathToFileURL(path.join(output, 'tests', 'combatPolish.test.js')).href);
await import(pathToFileURL(path.join(output, 'tests', 'commerce.test.js')).href);
