import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import nunjucks from 'nunjucks';

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

const COMPONENTS = page('./src/components');
const DATA = page('./src/data');

/* Шаблоны страниц. Каждая HTML-страница в корне — это шаблон Nunjucks:
   она наследует макет (layouts/Base) и собирается из макросов-компонентов
   (src/components/<слой>/<Имя>/<Имя>.njk). Тексты и списки лежат в JSON
   (src/data): site.json — общее для всех страниц (меню, контакты),
   <страница>.json — содержимое страницы. В шаблоне они видны как `site`
   и `page`. Плагин отдаёт Vite уже готовый HTML, поэтому ссылки на
   картинки и стили дальше обрабатываются как обычно. */

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(COMPONENTS, { noCache: true }), {
  autoescape: true,
  trimBlocks: true,
  lstripBlocks: true,
  throwOnUndefined: false,
});

// перевод строки в данных — <br /> в разметке, остальное экранируется
env.addFilter('nl2br', (value) => {
  const escaped = nunjucks.lib.escape(String(value ?? ''));
  return new nunjucks.runtime.SafeString(escaped.replace(/\n/g, '<br />'));
});

const readJson = (file) => JSON.parse(readFileSync(join(DATA, file), 'utf8'));

const loadData = () =>
  Object.fromEntries(
    readdirSync(DATA)
      .filter((file) => extname(file) === '.json')
      .map((file) => [basename(file, '.json'), readJson(file)]),
  );

const nunjucksPages = () => ({
  name: 'supros:nunjucks-pages',
  transformIndexHtml: {
    order: 'pre',
    handler(html, ctx) {
      const data = loadData();
      const name = basename(ctx.filename, '.html');
      return env.renderString(html, { site: data.site, page: data[name] ?? {} });
    },
  },
  // правка шаблона или данных — полная перезагрузка страницы
  handleHotUpdate({ file, server }) {
    if (file.startsWith(COMPONENTS) || file.startsWith(DATA)) {
      server.ws.send({ type: 'full-reload' });
      return [];
    }
  },
});

// все HTML-страницы в корне проекта — точки входа сборки
const pages = Object.fromEntries(
  readdirSync(page('./'))
    .filter((file) => extname(file) === '.html')
    .map((file) => [basename(file, '.html'), page(`./${file}`)]),
);

export default defineConfig({
  plugins: [nunjucksPages()],
  build: {
    /* Знаки услуг весят по 4 КБ и попадали в CSS как data-URI, раздувая
       критический файл втрое. Порог опущен: мелкие svg-маски по-прежнему
       вшиваются, растровые знаки уезжают отдельными файлами. */
    assetsInlineLimit: 2048,

    rollupOptions: {
      input: pages,
    },
  },
});
