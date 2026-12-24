import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';
import nunjucks from 'nunjucks';

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

const COMPONENTS = page('./src/components');
const DATA = page('./src/data');
const ROOT = page('./');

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

/* Языковые версии. Английская лежит в корне, русская и казахская — в /ru/ и /kz/.
   Страница языка — заглушка ru/<имя>.html: шаблон берётся из корня, а тексты —
   из src/data/<папка>/<имя>.json поверх английских (чего нет в переводе,
   остаётся по-английски). */
const LOCALES = [
  { code: 'en', lang: 'en', prefix: '' },
  { code: 'ru', lang: 'ru', prefix: '/ru' },
  { code: 'kk', lang: 'kk', prefix: '/kz' },
];
const LOCALE_DIRS = LOCALES.filter((locale) => locale.prefix).map((locale) => locale.prefix.slice(1));

// объекты сливаются по ключам, массивы — по индексам
const merge = (base, over) => {
  if (Array.isArray(base) && Array.isArray(over)) return base.map((item, i) => (i in over ? merge(item, over[i]) : item));
  if (base && over && typeof base === 'object' && typeof over === 'object' && !Array.isArray(base) && !Array.isArray(over)) {
    return Object.fromEntries(Object.keys(base).map((key) => [key, key in over ? merge(base[key], over[key]) : base[key]]));
  }
  return over ?? base;
};

const jsonFiles = (dir) => readdirSync(dir).filter((file) => extname(file) === '.json');

const loadData = (locale) => {
  const data = Object.fromEntries(jsonFiles(DATA).map((file) => [basename(file, '.json'), readJson(file)]));
  if (!locale.prefix) return data;
  const dir = join(DATA, locale.prefix.slice(1));
  if (!existsSync(dir)) return data;
  for (const file of jsonFiles(dir)) {
    const name = basename(file, '.json');
    data[name] = merge(data[name] ?? {}, readJson(join(locale.prefix.slice(1), file)));
  }
  return data;
};

/* Типографика: короткое слово (предлог, союз, частица) не висит в
   конце строки, тире не начинает строку, число не отрывается от единицы.
   Меняем только текст между тегами: атрибуты, <script>, <style>, <textarea>
   и <pre> не трогаем. */
const NBSP = '\u00a0';
const LETTERS = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі';
const shortWord = (word) => new RegExp(`(?<=^|[\\s(«„"'${NBSP}])(${word})[ \\t]+(?=[^\\s<])`, 'g');
// в русском и казахском — слова до трёх букв; в английском только до двух и артикль the
const SHORT_WORD = {
  en: shortWord('[A-Za-z]{1,2}|[Tt]he'),
  ru: shortWord(`[${LETTERS}]{1,3}`),
  kk: shortWord(`[${LETTERS}]{1,3}`),
};
const BEFORE_DASH = /[ \t]+(?=[—–][ \t])/g;
const NUMBER_UNIT = new RegExp(`(?<=\\d)[ \\t]+(?=[${LETTERS}%°″]+)`, 'g');
const RAW = /^<(script|style|textarea|pre)\b/i;

const typograph = (html, lang) => {
  let raw = null;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        const open = part.match(RAW);
        if (open) raw = open[1].toLowerCase();
        else if (raw && part.toLowerCase().startsWith(`</${raw}`)) raw = null;
        return part;
      }
      if (raw) return part;
      return part.replace(SHORT_WORD[lang], `$1${NBSP}`).replace(BEFORE_DASH, NBSP).replace(NUMBER_UNIT, NBSP);
    })
    .join('');
};

// ссылки на страницы сайта получают префикс языка; переключатель языка (hreflang) не трогаем
const PAGE_LINK = /\s(href|action)="(\/(?:[\w-]+\.html)?(?:#[\w-]*)?)"/g;
const localizeLinks = (html, prefix) =>
  prefix
    ? html.replace(/<(a|form)\b[^>]*>/g, (tag) =>
        /\shreflang=/.test(tag) ? tag : tag.replace(PAGE_LINK, (m, attr, href) => ` ${attr}="${prefix}${href}"`),
      )
    : html;

const nunjucksPages = () => ({
  name: 'supros:nunjucks-pages',
  transformIndexHtml: {
    order: 'pre',
    handler(html, ctx) {
      const [first, file] = relative(ROOT, ctx.filename).split(sep);
      const dir = file ? first : '';
      const locale = LOCALES.find((item) => item.prefix.slice(1) === dir) ?? LOCALES[0];
      const name = basename(ctx.filename, '.html');
      const template = locale.prefix ? readFileSync(join(ROOT, `${name}.html`), 'utf8') : html;

      const data = loadData(locale);
      const page = data[name] ?? {};
      const path = page.path === '/index.html' ? '/' : page.path ?? `/${name}.html`;
      const languages = data.site.languages.map((language) => {
        const target = LOCALES.find((item) => item.code === language.code);
        return { ...language, href: `${target.prefix}${path}`, current: language.code === locale.code };
      });
      const site = { ...data.site, languages };

      env.addGlobal('ui', site.ui);
      const rendered = env.renderString(template, { site, page, locale: { ...locale, path } });
      return typograph(localizeLinks(rendered, locale.prefix), locale.lang);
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

// все HTML-страницы в корне проекта и в папках языков — точки входа сборки
const htmlIn = (dir) =>
  existsSync(join(ROOT, dir))
    ? readdirSync(join(ROOT, dir))
        .filter((file) => extname(file) === '.html')
        .map((file) => [join(dir, basename(file, '.html')), join(ROOT, dir, file)])
    : [];
const pages = Object.fromEntries([...htmlIn(''), ...LOCALE_DIRS.flatMap(htmlIn)]);

/* Индекс поиска по сайту: на каждый язык — search-index.json с названием,
   адресом, описанием и всеми текстами страницы из её JSON (служебные поля
   и скрытые блоки пропускаются). В dev отдаётся на лету, при сборке
   кладётся файлом рядом со страницами языка. Ищет по нему search.js. */
const SEARCH_SKIP = new Set([
  'src', 'href', 'path', 'scripts', 'icon', 'tone', 'mods', 'width', 'height', 'id', 'bleed', 'type',
  'name', 'autocomplete', 'action', 'poster', 'sources', 'variant', 'count', 'mobileOnly', 'match',
  'alias', 'wide', 'required', 'rows', 'copies', 'logos', 'slides', 'video', 'image', 'images', 'photos',
  'illustration',
]);
const searchText = (value, out = []) => {
  if (typeof value === 'string') out.push(value.replace(/\s+/g, ' ').trim());
  else if (Array.isArray(value)) value.forEach((item) => searchText(item, out));
  else if (value && typeof value === 'object' && !value.hidden) {
    for (const [key, item] of Object.entries(value)) if (!SEARCH_SKIP.has(key)) searchText(item, out);
  }
  return out;
};
const searchIndex = (locale) => {
  const data = loadData(locale);
  return htmlIn('')
    .map(([name]) => [name, data[name]])
    .filter(([, page]) => page?.title)
    .map(([name, page]) => {
      const path = page.path === '/index.html' ? '/' : page.path ?? `/${name}.html`;
      return {
        t: page.title.replace(/\s+—\s+SUPROS$/, ''),
        u: `${locale.prefix}${path}`,
        d: page.description ?? '',
        // название и описание страницы лежат отдельно, в тексте их не повторяем
        x: [...new Set(searchText({ ...page, title: undefined, description: undefined }))].filter(Boolean).join(' · '),
      };
    });
};
const SEARCH_FILE = /^\/(?:(ru|kz)\/)?search-index\.json(?:\?.*)?$/;

const siteSearch = () => ({
  name: 'supros:site-search',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const match = req.url.match(SEARCH_FILE);
      if (!match) return next();
      const locale = LOCALES.find((item) => item.prefix === (match[1] ? `/${match[1]}` : '')) ?? LOCALES[0];
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(searchIndex(locale)));
    });
  },
  generateBundle() {
    for (const locale of LOCALES) {
      const dir = locale.prefix.slice(1);
      this.emitFile({ type: 'asset', fileName: `${dir ? `${dir}/` : ''}search-index.json`, source: JSON.stringify(searchIndex(locale)) });
    }
  },
});

export default defineConfig({
  plugins: [nunjucksPages(), siteSearch()],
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
