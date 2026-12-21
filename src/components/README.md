# Компоненты сайта

Сайт собирается из шаблонов [Nunjucks](https://mozilla.github.io/nunjucks/) при сборке Vite (плагин в `vite.config.js`). На выходе обычные статические HTML-страницы.

## Устройство

```
src/
├── components/
│   ├── atoms/       Button, Icon, LinkLine, Badge, Tag, Image, Field, Consent, Logo,
│   │                Chip, Illustration (svg-рисунки), Eyebrow, Mark, Upload
│   ├── molecules/   SectionHead, CardHead, MenuSections, LangSwitch, Marquee, Card (только CSS),
│   │                Stat, ServiceCard, ChainStep, SocialCard, SupplyFact, ProductStack,
│   │                ContactCard, ProjectCard, RequestForm, HeroCaptions,
│   │                Breadcrumbs, Fact, PromoCard, TrustCard, ScopeCard, SystemRow, InfoTile,
│   │                ContactChip, StatTile, FeatureCard, SpecRow, SectionDiagram, HeadTile,
│   │                NumberedRow, QuoteTile, FileRow, ProjectTile, DeptCard, DirectionTile, CatalogCard
│   ├── organisms/   Loader, Header, Footer, Hero, About, Numbers, Clients, Band, Disciplines,
│   │                Chain, Training, Materials, Social, Projects, Contact,
│   │                внутренние страницы: ServiceHero, PageHero (на фото), PageHead (белая шапка),
│   │                ServiceIntro, SplitIntro, Scope, Systems, AllServices, ContactSection,
│   │                StatBand, FeatureRow, PhotoPair, CaseExample, HeadRows, Statement,
│   │                ValuesGrid, ClientStrip, Quotes, Partners, TeamBlock, FileList, FileGroups,
│   │                ProjectsGrid, CaseSplit, DeptCards, MapBlock, Directions, MarkStatement,
│   │                Pillars, TopicList, Audience, ProjectRequest, Catalog
│   └── layouts/     Base: <head>, шапка, футер, скрипты
├── data/
│   ├── site.json    общее для всех страниц: меню, футер, контакты, форма заявки
│   └── <page>.json  содержимое страницы <page>.html
├── stylesheets/     reset, vars (токены), fonts, typekit (кегли), base, grid, motion, utilities
└── style.css        точка входа стилей: @import в порядке каскада
```

Один компонент — одна папка: `<Имя>.njk` (макрос с тем же именем) и `<Имя>.css`. Правила компонента для планшета и телефона лежат в конце его CSS-файла.

## Правила

- **Текст и списки — только в `src/data/*.json`.** В шаблонах нет текста страниц. Перевод строки в данных (`\n`) превращается в `<br />` фильтром `nl2br`.
- **Цвета, отступы, размеры — только токены из `vars.css`.** Кегли — только классы из `typekit.css`.
- **Порядок `@import` в `style.css` — это порядок каскада.** Новый компонент добавляется в свой слой: атомы → молекулы → секции. После переноса проверяется попиксельно.

## Страницы

Главная `index.html`; услуги — `industrial-insulation`, `refractory-services`, `passive-fire-protection`,
`protective-coatings`, `engineering`, `materials-supply`, `fabrication`; About — `about` (Company),
`quality-hse`, `careers`, `trainings`; `projects`, `project-tco-fgp`; Social — `social-responsibility`,
`sustainability`, `internships`, `idea-hub`, `education-science-sports`; `contacts`, `documents`, `privacy`.

Форма заявки внизу страницы — `ContactSection(site.contactSection, page.contact)`: в `page.contact`
только то, чем копия отличается в макете (заголовок, лид, последнее поле, кнопка, `contacts: false`).

## Новая страница

1. `about.html` в корне проекта:
   ```njk
   {% extends "layouts/Base/Base.njk" %}
   {% from "organisms/Hero/Hero.njk" import Hero %}
   {% block content %}
   {{ Hero(page.hero) }}
   {% endblock %}
   ```
2. `src/data/about.json` с полями `title`, `description`, `path`, `scripts` и содержимым секций.
3. Сборка подхватывает все `*.html` из корня сама.
