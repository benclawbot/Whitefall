import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const relative = path => new URL(path, import.meta.url);
const [html, styles, menuArt] = await Promise.all([
  readFile(relative('./index.html'), 'utf8'),
  readFile(relative('./game.css'), 'utf8'),
  readFile(relative('./materials/whitefall-menu.webp'))
]);
const css = styles.replace('MENU_ART', `data:image/webp;base64,${menuArt.toString('base64')}`);
const families = [
  ['Barlow Condensed', 'barlow-condensed', 700],
  ['DM Sans', 'dm-sans', 400],
  ['DM Sans', 'dm-sans', 700]
];
const fonts = await Promise.all(families.map(async ([name, packageName, weight]) => {
  const data = await readFile(relative(`../node_modules/@fontsource/${packageName}/files/${packageName}-latin-${weight}-normal.woff2`));
  return `@font-face{font-family:"${name}";font-weight:${weight};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${data.toString('base64')}) format("woff2")}`;
}));
const result = await build({
  entryPoints: [fileURLToPath(relative('./game.mjs'))],
  bundle: true, write: false, minify: true, format: 'iife', target: 'es2022', legalComments: 'inline',
  loader: { '.jpg': 'dataurl', '.png': 'dataurl' }
});
const game = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const noticePaths = ['three/LICENSE', '@fontsource/barlow-condensed/LICENSE', '@fontsource/dm-sans/LICENSE'];
const notices = await Promise.all(noticePaths.map(path => readFile(relative(`../node_modules/${path}`), 'utf8')));
const resultHtml = html.replace('/* STYLE */', () => css.replace('/* FONTS */', () => fonts.join('\n')))
  .replace('/* GAME */', () => game)
  .replace('</html>', () => `<!-- Third-party notices\n${notices.join('\n\n')}\n-->\n</html>`);
const output = resolve(process.argv[2] ?? 'dist/index.html');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, resultHtml);
