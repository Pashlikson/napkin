// Збирає src/ в один автономний index.html. Без залежностей: node build.js
'use strict';
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, 'src');
const read = f => fs.readFileSync(path.join(src, f), 'utf8').replace(/\r\n/g, '\n');
const files = fs.readdirSync(path.join(src, 'js')).filter(f => f.endsWith('.js')).sort();
const js = "(function () {\n'use strict';\n" + files.map(f => `// ---- ${f} ----\n${read('js/' + f)}`).join('\n') + '\n})();';
if (/<\/(script|style)/i.test(js) || /<!--/.test(js)) throw new Error('Небезпечний для inline-скрипта рядок у src/js');
const css = read('styles.css');
if (/@import|url\(/i.test(css)) throw new Error('Зовнішній ресурс у CSS');
new Function(js); // перевірка синтаксису
const html = read('index.html').replace('FAVICON', () => encodeURIComponent(read('favicon.svg').trim())).replace('<!--LOGO-->', () => read('logo.svg').trim()).replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log(`index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB · ${files.length} модулів`);
