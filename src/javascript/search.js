/**
 * Поиск по сайту. Лупа в шапке открывает панель O_Search, поле сразу в
 * фокусе. Индекс (search-index.json своего языка: название, адрес,
 * описание и тексты страницы) загружается при первом открытии. Ищутся
 * все слова запроса без учёта регистра и «ё»; выше страницы, где слово
 * есть в названии, потом в описании, потом в тексте. Под названием —
 * отрывок вокруг первого найденного слова с подсветкой.
 *
 * Esc, крестик и клик мимо шапки закрывают панель и возвращают фокус на
 * лупу. Enter открывает первый результат.
 */

const panel = document.querySelector('.O_Search');
const toggles = [...document.querySelectorAll('.A_SearchToggle')];

if (panel && toggles.length) {
  const header = panel.closest('.O_Header');
  const form = panel.querySelector('.M_SearchForm');
  const input = panel.querySelector('.A_SearchInput');
  const status = panel.querySelector('.A_SearchStatus');
  const list = panel.querySelector('.M_SearchResults');
  const close = panel.querySelector('.A_SearchClose');
  const navToggle = document.querySelector('.A_NavToggle');

  const LIMIT = 8;
  const SNIPPET = 70;
  let index = null;
  let opener = null;
  let timer = 0;

  const normalize = (text) => text.toLowerCase().replace(/ё/g, 'е').replace(/\u00a0/g, ' ');

  const load = () => {
    index ??= fetch(form.dataset.index)
      .then((response) => response.json())
      .then((pages) => pages.map((page) => ({ ...page, nt: normalize(page.t), nd: normalize(page.d), nx: normalize(page.x) })))
      .catch(() => []);
    return index;
  };

  const isOpen = () => !panel.hidden;

  const setOpen = (open, from) => {
    if (open === isOpen()) return;
    panel.hidden = !open;
    toggles.forEach((toggle) => toggle.setAttribute('aria-expanded', String(open)));
    if (open) {
      opener = from ?? toggles[0];
      // открытое мобильное меню и выпадающие разделы уступают поиску
      if (navToggle?.getAttribute('aria-expanded') === 'true') navToggle.click();
      header.querySelectorAll('details[open]').forEach((group) => (group.open = false));
      load();
      input.focus();
    } else if (opener && opener.offsetParent) {
      opener.focus();
    }
  };

  // текст с подсвеченными словами: <mark> вокруг каждого вхождения
  const highlight = (target, text, words) => {
    const lower = normalize(text);
    const marks = [];
    words.forEach((word) => {
      let at = lower.indexOf(word);
      while (at !== -1) {
        marks.push([at, at + word.length]);
        at = lower.indexOf(word, at + word.length);
      }
    });
    marks.sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    marks.forEach(([start, end]) => {
      if (start < cursor) return;
      target.append(text.slice(cursor, start));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(start, end);
      target.append(mark);
      cursor = end;
    });
    target.append(text.slice(cursor));
  };

  // отрывок вокруг первого найденного слова: из описания, иначе из текста
  const snippet = (page, words) => {
    for (const [source, lower] of [[page.d, page.nd], [page.x, page.nx]]) {
      const at = Math.min(...words.map((word) => lower.indexOf(word)).filter((pos) => pos !== -1));
      if (!Number.isFinite(at)) continue;
      const start = Math.max(0, source.lastIndexOf(' ', Math.max(0, at - SNIPPET)) + 1);
      const end = source.indexOf(' ', at + SNIPPET);
      return `${start > 0 ? '… ' : ''}${source.slice(start, end === -1 ? undefined : end)}${end === -1 ? '' : ' …'}`;
    }
    return page.d;
  };

  const render = (pages, words) => {
    list.replaceChildren(
      ...pages.map((page) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = page.u;
        const title = document.createElement('span');
        title.className = 'Body Body--l mBody';
        highlight(title, page.t, words);
        const text = document.createElement('span');
        text.className = 'A_SearchSnippet Note';
        highlight(text, snippet(page, words), words);
        link.append(title, text);
        item.append(link);
        return item;
      }),
    );
  };

  const search = async () => {
    const query = normalize(input.value).trim();
    const words = query.split(/\s+/).filter(Boolean);
    if (!words.length) {
      list.replaceChildren();
      status.textContent = '';
      return;
    }
    const pages = await load();
    if (normalize(input.value).trim() !== query) return;

    const found = pages
      .map((page) => {
        let score = 0;
        for (const word of words) {
          if (page.nt.includes(word)) score += 10;
          else if (page.nd.includes(word)) score += 4;
          else if (page.nx.includes(word)) score += 1;
          else return null;
        }
        return { page, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, LIMIT)
      .map(({ page }) => page);

    render(found, words);
    status.textContent = found.length ? form.dataset.count.replace('{n}', found.length) : form.dataset.empty;
  };

  toggles.forEach((toggle) => toggle.addEventListener('click', () => setOpen(!isOpen(), toggle)));
  close.addEventListener('click', () => setOpen(false));

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(search, 120);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const first = list.querySelector('a');
    if (first) window.location.href = first.href;
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) setOpen(false);
  });

  document.addEventListener('click', (event) => {
    if (isOpen() && !header.contains(event.target)) setOpen(false);
  });
}
