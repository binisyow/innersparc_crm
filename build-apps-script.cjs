const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const output = path.join(__dirname, 'apps-script-build');
let html = read('index.html');

const assets = [
  ['<script src="tailwind-config.js"></script>', 'tailwind-config.js', 'script'],
  ['<link rel="stylesheet" href="styles.css">', 'styles.css', 'style'],
  ['<script src="app.js"></script>', 'app.js', 'script']
];

for (const [reference, file, tag] of assets) {
  if (!html.includes(reference)) throw new Error('Missing asset reference for ' + file);
  const source = read(file);
  if (source.toLowerCase().includes('</' + tag)) throw new Error('Unsafe inline closing tag in ' + file);
  html = html.replace(reference, () => '<' + tag + '>\n' + source + '\n</' + tag + '>');
}

fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.html'), html);
fs.copyFileSync(path.join(__dirname, 'Code.gs'), path.join(output, 'Code.gs'));
console.log('Apps Script files generated in ' + output);
