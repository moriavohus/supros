/**
 * Плавный переход к якорю: мягкий разгон и торможение, чем дальше раздел,
 * тем дольше, но не дольше MAX.
 *
 * Якорь на другой странице: она открывается с начала, без #, чтобы браузер
 * не перескочил сам, а раздел передаётся через sessionStorage — после
 * загрузки страница доезжает до него, и # возвращается в адрес.
 *
 * Цель пересчитывается каждый кадр: картинки по пути могут догрузиться.
 * Вниз раздел встаёт к верху окна (шапка спрятана), вверх — под шапку.
 * Колесо, касание и клавиши прерывают движение. При prefers-reduced-motion
 * переход остаётся браузерным.
 */

import { ready } from './loader.js';

const MIN = 500;
const MAX = 1100;
const KEY = 'anchor';
const BREAKS = ['wheel', 'touchstart', 'keydown', 'mousedown'];

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const header = document.querySelector('.O_Header');

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

let frame = 0;

const stop = () => {
  cancelAnimationFrame(frame);
  frame = 0;
  BREAKS.forEach((type) => window.removeEventListener(type, stop));
};

const scrollToSection = (section) => {
  stop();

  const from = window.scrollY;
  const isUp = section.getBoundingClientRect().top < 0;
  const offset = isUp && header ? header.offsetHeight : 0;

  const goal = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top + window.scrollY - offset;
    return Math.min(Math.max(top, 0), max);
  };

  const screens = Math.abs(goal() - from) / window.innerHeight;
  const duration = Math.min(MIN + screens * 150, MAX);
  let start = 0;

  const tick = (time) => {
    start ||= time;
    const progress = Math.min((time - start) / duration, 1);
    window.scrollTo(0, from + (goal() - from) * ease(progress));
    if (progress < 1) frame = requestAnimationFrame(tick);
    else stop();
  };

  BREAKS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  frame = requestAnimationFrame(tick);
};

// хостинг может отдавать страницу и без .html
const pagePath = (path) => path.replace(/(index)?\.html$/, '');

const findSection = (hash) => hash && document.getElementById(decodeURIComponent(hash.slice(1)));

const goTo = (section) => {
  // Tab после перехода продолжается с раздела, а не со ссылки
  if (!section.hasAttribute('tabindex')) {
    section.setAttribute('tabindex', '-1');
    section.addEventListener('blur', () => section.removeAttribute('tabindex'), { once: true });
  }
  section.focus({ preventScroll: true, focusVisible: false });

  scrollToSection(section);
};

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || reducedMotion.matches) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const link = event.target.closest('a[href*="#"]');
  if (!link || link.target === '_blank') return;

  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.hash) return;

  if (url.pathname !== location.pathname) {
    event.preventDefault();
    sessionStorage.setItem(KEY, pagePath(url.pathname) + url.hash);
    location.href = url.pathname + url.search;
    return;
  }

  const section = findSection(url.hash);
  if (!section) return;

  event.preventDefault();
  if (url.hash !== location.hash) history.pushState(null, '', url.hash);

  goTo(section);
});

// пришли по ссылке с другой страницы
const saved = sessionStorage.getItem(KEY);
sessionStorage.removeItem(KEY);

const here = pagePath(location.pathname);

if (saved?.startsWith(`${here}#`)) {
  const hash = saved.slice(here.length);
  const section = findSection(hash);

  if (section) {
    history.replaceState(null, '', hash);
    const loaded = new Promise((resolve) => {
      if (document.readyState === 'complete') resolve();
      else window.addEventListener('load', resolve, { once: true });
    });

    Promise.all([ready, loaded]).then(() => {
      if (window.scrollY === 0) goTo(section); // человек уже листает сам — не мешаем
    });
  }
}
