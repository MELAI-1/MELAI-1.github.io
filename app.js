/* =========================================================================
   Astride Melvin Fokam Ninyim — personal site
   Vanilla JS front-end: loads data.json, renders every section in FR / EN,
   handles theme, language, project filters, case-study modal and timeline.
   ========================================================================= */
(() => {
  'use strict';

  const LANGS = ['fr', 'en'];
  const LOCALES = { fr: 'fr-FR', en: 'en-US' };
  const state = {
    data: null,
    lang: 'fr',
    projectFilter: 'all',
    showAllProjects: false,
    showAllPublications: false,
    timelineFilter: 'all',
    openProject: null
  };

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^(https?:|mailto:|cv\/|\.\/|#)/i.test(u || '') ? u : '');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
  };
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const L = () => state.data[state.lang];
  const t = (key) => get(L().ui, key) ?? get(state.data.en.ui, key) ?? key;

  /** Formats "YYYY", "YYYY-MM" or "YYYY-MM-DD" in the active locale (UTC-safe). */
  function fmtDate(s) {
    if (!s) return '';
    const m = String(s).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
    if (!m) return esc(s);
    const [, y, mo, d] = m;
    if (!mo) return y;
    const date = new Date(Date.UTC(+y, +mo - 1, d ? +d : 1));
    const opts = d ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { month: 'short', year: 'numeric', timeZone: 'UTC' };
    return new Intl.DateTimeFormat(LOCALES[state.lang], opts).format(date);
  }
  const sortKey = (s) => String(s || '0000').padEnd(10, '-99');

  /* ---------- icons ---------- */
  const ICONS = {
    github: '<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" fill="currentColor"/>',
    linkedin: '<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V21h-4z" fill="currentColor"/>',
    orcid: '<circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 7.6a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zM7.3 10.6h1.4v6.6H7.3zM10.7 10.6h3c2.6 0 3.9 1.6 3.9 3.3 0 1.8-1.4 3.3-3.9 3.3h-3zm1.4 1.2v4.2h1.5c1.8 0 2.6-1 2.6-2.1 0-1.1-.8-2.1-2.6-2.1z" fill="currentColor"/>',
    zenodo: '<path d="M5 6h14L6 18h13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    scholar: '<path d="M12 3 1 9l11 6 9-4.9V17h2V9zM5 13.2V17l7 4 7-4v-3.8L12 17z" fill="currentColor"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    doc: '<path d="M7 3h7l5 5v13H7z M14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    play: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m10 8.5 5 3.5-5 3.5z" fill="currentColor"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  const icon = (name, cls = 'h-4 w-4') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.link}</svg>`;

  /* ---------- static i18n (data-i18n attributes) ---------- */
  function applyStaticI18n() {
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
    document.documentElement.lang = state.lang;
    document.title = t('meta_title');
    const md = $('meta[name="description"]');
    if (md) md.setAttribute('content', t('meta_description'));
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  }

  /* ---------- HERO ---------- */
  function renderHero() {
    const p = L().profile;
    $('#heroName').textContent = p.name;
    $('#heroRole').textContent = p.role;
    $('#heroHeadline').textContent = p.headline;
    $('#heroBio').textContent = p.bio;
    $('#heroLocation').textContent = p.location;
    const avatar = $('#avatar');
    if (state.data.meta?.avatar) avatar.src = state.data.meta.avatar;
    avatar.alt = p.name;

    ['#cvBtn', '#cvBtn2'].forEach((id) => {
      const a = $(id);
      a.href = safeUrl(p.cv) || '#';
      a.setAttribute('hreflang', state.lang);
      a.setAttribute('download', p.cv.split('/').pop());
    });

    $('#heroLinks').innerHTML = p.links.map((l) => `
      <li><a class="inline-flex items-center gap-1.5 transition hover:text-accent" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">
        ${icon(l.id, 'h-3.5 w-3.5')}<span>${esc(l.label)}</span></a></li>`).join('') +
      `<li><a class="inline-flex items-center gap-1.5 transition hover:text-accent" href="mailto:${esc(p.email)}">${icon('mail', 'h-3.5 w-3.5')}<span>${esc(p.email)}</span></a></li>`;

    // Floating highlight badges around the portrait
    const BADGE_POS = [
      { cls: '-left-5 top-6 sm:-left-14', depth: 22, dur: 6.5, delay: 0 },
      { cls: '-right-4 top-[64%] sm:top-[38%] sm:-right-12', depth: -18, dur: 7.5, delay: -2 },
      { cls: '-left-3 bottom-20 sm:-left-16', depth: 14, dur: 8, delay: -4 },
      { cls: 'hidden sm:block -right-2 -top-5 sm:-right-6', depth: -26, dur: 7, delay: -1 }
    ];
    $('#floatBadges').innerHTML = (p.highlights || []).slice(0, 4).map((h, i) => {
      const pos = BADGE_POS[i];
      return `
      <li class="parallax absolute ${pos.cls}" data-depth="${pos.depth}">
        <div class="floaty badge-float max-w-[9.5rem] sm:max-w-[11rem] rounded-xl border border-line px-3.5 py-2.5 shadow-[0_14px_30px_-18px_rgba(17,24,39,.5)]" style="--dur:${pos.dur}s;--delay:${pos.delay}s">
          <p class="flex items-center gap-1.5 font-serif text-[15px] font-semibold leading-tight">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full ${i % 2 ? 'bg-amber-500' : 'bg-accent'}"></span>${esc(h.value)}</p>
          <p class="mt-0.5 text-[11px] leading-snug text-muted">${esc(h.label)}</p>
        </div>
      </li>`;
    }).join('');

    // Animated counters (computed from data.json, so they stay accurate after every content edit)
    const D = L();
    const stats = [
      ['projects', D.projects.length],
      ['publications', D.publications.length],
      ['honors', D.timeline.filter((e) => e.type === 'honor').length],
      ['languages', D.languages.length]
    ];
    $('#stats').innerHTML = stats.map(([k, n]) => `
      <div class="bg-paper px-2 py-4 text-center">
        <dd class="font-serif text-3xl font-medium leading-none"><span data-count="${n}">${n}</span></dd>
        <dt class="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">${esc(t('stats.' + k))}</dt>
      </div>`).join('');

    // Affiliations marquee (list duplicated for a seamless loop)
    const aff = p.affiliations || [];
    const row = aff.map((a) => `<li class="flex items-center gap-10">${esc(a)}<span class="h-1 w-1 rounded-full bg-accent/60" aria-hidden="true"></span></li>`).join('');
    $('#marquee').innerHTML = row + row.replace(/<li /g, '<li aria-hidden="true" ');

    $('#interests').innerHTML = (p.interests || []).map((i) => `
      <li class="rounded-full border border-line bg-surface/70 px-3 py-1 text-[13px] text-ink/80">${esc(i)}</li>`).join('');
  }

  /* ---------- NEWS ---------- */
  function renderNews() {
    const items = [...L().news].sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)));
    $('#newsList').innerHTML = items.map((n, i) => `
      <li class="reveal grid gap-2 border-t border-line py-6 first:border-t-0 first:pt-0 sm:grid-cols-[9rem_1fr] sm:gap-6" style="--rd:${Math.min(i, 8) * 40}ms">
        <div class="flex items-center gap-3 sm:block">
          <time class="font-mono text-xs text-muted" datetime="${esc(n.date)}">${fmtDate(n.date)}</time>
          ${n.tag ? `<span class="inline-block rounded bg-accent-soft px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent sm:mt-2">${esc(n.tag)}</span>` : ''}
        </div>
        <div>
          <h3 class="font-serif text-xl font-medium leading-snug sm:text-2xl">
            ${n.link ? `<a class="decoration-accent/40 underline-offset-4 hover:underline" href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)}
          </h3>
          <p class="mt-2 leading-relaxed text-muted">${esc(n.text)}</p>
        </div>
      </li>`).join('');
  }

  /* ---------- PROJECTS ---------- */
  function sortedProjects() {
    return [...L().projects]
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (Number(!!b.p.featured) - Number(!!a.p.featured)) || a.i - b.i)
      .map((x) => x.p);
  }

  function renderProjects() {
    const filtered = sortedProjects().filter((p) => state.projectFilter === 'all' || p.category === state.projectFilter);
    const limit = 6;
    const list = state.projectFilter === 'all' && !state.showAllProjects ? filtered.slice(0, limit) : filtered;
    $$('#projectFilters [data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === state.projectFilter)));
    $('#projectGrid').innerHTML = list.map((p, i) => {
      const isR = p.category === 'research';
      const visual = p.image
        ? `<img class="absolute inset-0 h-full w-full object-cover" src="${esc(safeUrl(p.image))}" alt="" loading="lazy">`
        : `<div class="absolute inset-0 bg-[radial-gradient(circle_at_75%_25%,rgba(147,175,250,.95),transparent_28%),linear-gradient(135deg,#17233d_0%,#344d80_58%,#b8c7eb_58%,#e8edfa_100%)] ${isR ? '' : 'saturate-[.72]'}"></div>
           <div class="absolute inset-0 opacity-25 [background-image:linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] [background-size:24px_24px]"></div>
           <span class="absolute bottom-4 left-5 font-mono text-[10px] uppercase tracking-[.18em] text-white/85">${esc((p.tags || [isR ? 'Research' : 'Venture'])[0])}</span>`;
      return `
      <article class="reveal card-spot group relative overflow-hidden rounded-2xl border border-line bg-surface hover:border-ink/40 hover:shadow-[0_18px_40px_-24px_rgba(17,24,39,.35)]" style="--rd:${Math.min(i, 8) * 35}ms">
        <div class="relative aspect-[16/7] overflow-hidden">${visual}</div>
        <div class="flex flex-col p-6">
          <div class="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
            <span class="inline-flex items-center gap-1.5 ${isR ? 'text-accent' : 'text-amber-700 dark:text-amber-400'}">
              <span class="h-1.5 w-1.5 rounded-full ${isR ? 'bg-accent' : 'bg-amber-600 dark:bg-amber-400'}"></span>${esc(t(isR ? 'cat_research' : 'cat_venture'))}
            </span>
            <span class="text-muted">${esc(p.year)}</span>
          </div>
          <h3 class="mt-4 font-serif text-[1.4rem] font-medium leading-tight">
            <button type="button" class="text-left after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent" data-open="${esc(p.id)}" aria-haspopup="dialog">${esc(p.title)}</button>
          </h3>
          <p class="mt-3 text-[15px] leading-relaxed text-muted">${esc(p.summary)}</p>
          ${p.status ? `<p class="mt-4 font-mono text-[11px] text-ink/70">${esc(p.status)}</p>` : ''}
          <ul class="mt-4 flex flex-wrap gap-1.5">${(p.tags || []).map((tg) => `<li class="rounded border border-line px-2 py-0.5 font-mono text-[10.5px] text-muted">${esc(tg)}</li>`).join('')}</ul>
          <span class="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">${esc(t('read_case'))}${icon('arrow', 'h-4 w-4 transition group-hover:translate-x-0.5')}</span>
        </div>
      </article>`;
    }).join('');
    const more = $('#projectMore');
    const showMore = state.projectFilter === 'all' && filtered.length > limit;
    more.classList.toggle('hidden', !showMore);
    more.textContent = t(state.showAllProjects ? 'show_less' : 'show_all_projects');
    more.setAttribute('aria-expanded', String(state.showAllProjects));
  }

  /* ---------- CASE STUDY MODAL ---------- */
  const modal = () => $('#caseModal');

  function renderCase(id) {
    const p = L().projects.find((x) => x.id === id);
    if (!p) return false;
    const isR = p.category === 'research';
    $('#caseMeta').innerHTML = `${esc(t(isR ? 'cat_research' : 'cat_venture'))} · ${esc(p.year)}${p.status ? ' · ' + esc(p.status) : ''}`;
    const section = (n, key, body) => `
      <section class="grid gap-2 border-t border-line py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
        <h3 class="font-mono text-xs uppercase tracking-wider text-muted"><span class="text-accent">0${n}</span> — ${esc(t(key))}</h3>
        <p class="font-serif text-[1.08rem] leading-relaxed text-ink/90">${esc(body)}</p>
      </section>`;
    const links = [
      ['github', 'link_github', 'github'],
      ['demo', 'link_demo', 'play'],
      ['paper', 'link_paper', 'doc']
    ].filter(([k]) => p.links && p.links[k]).map(([k, label, ic]) => `
      <a class="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium transition hover:border-ink" href="${esc(safeUrl(p.links[k]))}" target="_blank" rel="noopener">
        ${icon(ic)}<span>${esc(t(label))}</span>${icon('external', 'h-3.5 w-3.5 text-muted')}</a>`).join('');

    $('#caseBody').innerHTML = `
      <h2 id="caseTitle" class="font-serif text-3xl font-medium leading-tight tracking-tight sm:text-4xl">${esc(p.title)}</h2>
      <p class="mt-4 text-lg leading-relaxed text-muted">${esc(p.summary)}</p>
      <div class="mt-8">
        ${section(1, 'case_problem', p.case?.problem)}
        ${section(2, 'case_method', p.case?.method)}
        ${section(3, 'case_results', p.case?.results)}
        ${p.stack?.length ? `
        <section class="grid gap-2 border-t border-line py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
          <h3 class="font-mono text-xs uppercase tracking-wider text-muted"><span class="text-accent">04</span> — ${esc(t('case_stack'))}</h3>
          <ul class="flex flex-wrap gap-1.5">${p.stack.map((s) => `<li class="rounded-md bg-line/60 px-2.5 py-1 font-mono text-xs">${esc(s)}</li>`).join('')}</ul>
        </section>` : ''}
        ${links ? `
        <section class="grid gap-3 border-t border-line pt-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
          <h3 class="font-mono text-xs uppercase tracking-wider text-muted"><span class="text-accent">05</span> — ${esc(t('case_links'))}</h3>
          <div class="flex flex-wrap gap-2">${links}</div>
        </section>` : ''}
      </div>`;
    return true;
  }

  function openCase(id, push = true) {
    if (!renderCase(id)) return;
    state.openProject = id;
    const m = modal();
    if (!m.open) state.lastFocus = document.activeElement;
    if (!m.open) m.showModal();
    $('#caseBody').scrollTop = 0;
    document.body.style.overflow = 'hidden';
    if (push) history.replaceState(null, '', `#project=${encodeURIComponent(id)}`);
  }

  function closeCase() {
    const m = modal();
    if (m.open) m.close();
  }

  /* ---------- PUBLICATIONS ---------- */
  function renderPublications() {
    const pubs = [...L().publications].map((p, i) => ({ p, i }))
      .sort((a, b) => String(b.p.year).localeCompare(String(a.p.year)) || a.i - b.i).map((x) => x.p);
    const limit = 6;
    const visible = state.showAllPublications ? pubs : pubs.slice(0, limit);
    $('#pubList').innerHTML = visible.map((p) => `
      <li class="grid gap-2 py-6 sm:grid-cols-[5rem_1fr] sm:gap-6">
        <div class="flex items-center gap-3 sm:block">
          <span class="font-mono text-sm text-ink">${esc(p.year)}</span>
          <span class="inline-block rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted sm:mt-2">${esc(t('pub_types.' + p.type))}</span>
        </div>
        <div>
          <h3 class="font-serif text-xl font-medium leading-snug">
            ${p.link ? `<a class="decoration-accent/40 underline-offset-4 hover:underline" href="${esc(safeUrl(p.link))}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}
          </h3>
          <p class="mt-1.5 text-sm text-ink/80">${esc(p.authors)}</p>
          <p class="mt-0.5 font-serif text-[15px] italic text-muted">${esc(p.venue)}</p>
          ${p.note ? `<p class="mt-2 font-mono text-[11px] text-accent">${esc(p.note)}</p>` : ''}
        </div>
      </li>`).join('');
    const more = $('#pubMore');
    more.classList.toggle('hidden', pubs.length <= limit);
    more.textContent = t(state.showAllPublications ? 'show_less' : 'show_all_publications');
    more.setAttribute('aria-expanded', String(state.showAllPublications));
  }

  /* ---------- TIMELINE ---------- */
  const TL_ORDER = ['experience', 'education', 'honor', 'leadership'];
  const TL_DOT = {
    experience: 'bg-accent',
    education: 'bg-ink',
    honor: 'bg-amber-500',
    leadership: 'bg-emerald-600'
  };

  function period(e) {
    const single = e.type === 'honor';
    if (single || (e.end && e.end === e.start)) return fmtDate(e.start);
    const end = e.end ? fmtDate(e.end) : t('present');
    return `${fmtDate(e.start)} – ${end}`;
  }

  function renderTimeline() {
    const filters = ['all', ...TL_ORDER];
    $('#timelineFilters').innerHTML = filters.map((f) => `
      <button type="button" class="chip rounded-full border border-line px-4 py-2 text-sm transition hover:border-ink" data-tl="${f}" aria-pressed="${f === state.timelineFilter}">
        ${esc(f === 'all' ? t('tl_all') : t('tl_types.' + f))}</button>`).join('');

    const items = [...L().timeline]
      .filter((e) => state.timelineFilter === 'all' || e.type === state.timelineFilter)
      .sort((a, b) => sortKey(b.start).localeCompare(sortKey(a.start)));

    $('#timeline').innerHTML = items.map((e, i) => `
      <li class="reveal relative pb-10 last:pb-0" style="--rd:${Math.min(i, 8) * 25}ms">
        <span class="absolute -left-[1.84rem] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-paper sm:-left-[2.34rem] ${TL_DOT[e.type] || 'bg-muted'}" aria-hidden="true"></span>
        <p class="font-mono text-xs text-muted sm:absolute sm:-left-[11rem] sm:top-0.5 sm:w-[8rem] sm:text-right">${period(e)}</p>
        <p class="mt-1 font-mono text-[10.5px] uppercase tracking-wider text-muted sm:mt-0">${esc(t('tl_types.' + e.type))}</p>
        <h3 class="mt-1 font-serif text-xl font-medium leading-snug">${esc(e.title)}</h3>
        <p class="mt-0.5 text-sm font-medium text-ink/80">${esc(e.org)}${e.place ? ` <span class="font-normal text-muted">· ${esc(e.place)}</span>` : ''}</p>
        ${e.text ? `<p class="mt-2 max-w-3xl text-[15px] leading-relaxed text-muted">${esc(e.text)}</p>` : ''}
      </li>`).join('');
  }

  /* ---------- SKILLS & LANGUAGES ---------- */
  function renderSkills() {
    $('#skills').innerHTML = L().skills.map((g) => `
      <div>
        <h4 class="font-mono text-xs uppercase tracking-wider text-accent">${esc(g.group)}</h4>
        <ul class="mt-3 flex flex-wrap gap-1.5">${g.items.map((s) => `<li class="rounded-md border border-line bg-surface px-2.5 py-1 text-[13px]">${esc(s)}</li>`).join('')}</ul>
      </div>`).join('');
    $('#languages').innerHTML = L().languages.map((l) => `
      <li class="flex items-baseline justify-between gap-4 py-3">
        <span class="font-serif text-lg">${esc(l.name)}</span>
        <span class="text-right font-mono text-xs text-muted">${esc(l.level)}</span>
      </li>`).join('');
  }

  /* ---------- CONTACT ---------- */
  function renderContact() {
    const p = L().profile;
    const c = L().contact;
    $('#contactIntro').textContent = c.intro;
    const mail = `mailto:${p.email}`;
    $('#emailLink').href = mail;
    $('#emailLink').textContent = p.email;
    $('#emailBtn').href = mail;
    $('#contactLinks').innerHTML = p.links.map((l) => `
      <li><a class="inline-flex items-center gap-1.5 transition hover:opacity-100" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${icon(l.id, 'h-3.5 w-3.5')}${esc(l.label)}</a></li>`).join('');
    $('#contactCards').innerHTML = c.cards.map((card, i) => `
      <div class="bg-ink p-6 sm:p-7 dark:bg-surface">
        <p class="font-mono text-[11px] text-[rgb(147_175_250)] dark:text-accent">0${i + 1}</p>
        <h3 class="mt-3 font-serif text-2xl font-medium">${esc(card.title)}</h3>
        <p class="mt-2 text-[15px] leading-relaxed opacity-75">${esc(card.text)}</p>
      </div>`).join('');
  }

  function renderFooter() {
    $('#year').textContent = new Date().getFullYear();
    const u = state.data.meta?.last_updated;
    $('#lastUpdated').textContent = u ? fmtDate(u) : '';
    if (u) $('#lastUpdated').setAttribute('datetime', u);
  }

  /* ---------- render all ---------- */
  function render() {
    applyStaticI18n();
    renderHero();
    renderNews();
    renderProjects();
    renderPublications();
    renderTimeline();
    renderSkills();
    renderContact();
    renderFooter();
    if (state.openProject && modal().open) renderCase(state.openProject);
    refreshMotion();
  }

  /* =======================================================================
     MOTION LAYER — living graph, floating objects, parallax, reveals,
     counters, card spotlight, scroll progress. Honors reduced motion.
     ======================================================================= */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  let revealObserver = null;
  let counterObserver = null;

  function refreshMotion() {
    // Mark generic blocks for reveal (static headers, publications, contact cards, skills)
    $$('main section header, #pubList > li, #contactCards > div, #skills > div, #languages > li, #stats')
      .forEach((el) => el.classList.add('reveal'));
    if (reduceMotion || !('IntersectionObserver' in window)) {
      $$('.reveal').forEach((el) => el.classList.add('is-visible'));
    } else {
      revealObserver ??= new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) { en.target.classList.add('is-visible'); revealObserver.unobserve(en.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
      $$('.reveal:not(.is-visible)').forEach((el) => revealObserver.observe(el));
    }

    // Counters
    const counters = $$('[data-count]');
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    counterObserver ??= new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        counterObserver.unobserve(en.target);
        const el = en.target;
        const end = +el.dataset.count;
        const t0 = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - t0) / 1200);
          el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    counters.forEach((c) => counterObserver.observe(c));
  }

  /** Hero background: a slowly drifting knowledge graph that reacts to the cursor. */
  function initGraph() {
    const canvas = $('#heroGraph');
    const hero = $('#top');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, nodes = [], running = false, visible = true, raf = 0;
    const mouse = { x: -9999, y: -9999 };
    let colors = { ink: '17,24,39', accent: '29,78,216' };

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = {
        ink: cs.getPropertyValue('--ink').trim().split(/\s+/).join(','),
        accent: cs.getPropertyValue('--accent').trim().split(/\s+/).join(',')
      };
    };

    const resize = () => {
      const r = hero.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.max(22, Math.min(70, Math.round((w * h) / 17000)));
      while (nodes.length < target) {
        nodes.push({
          x: Math.random() * w, y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
          r: Math.random() * 1.4 + 0.9, hub: Math.random() < 0.14
        });
      }
      nodes.length = target;
      if (!running) draw();
    };

    const LINK = 128;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
          if (d < LINK) {
            const hub = a.hub || b.hub;
            ctx.strokeStyle = `rgba(${hub ? colors.accent : colors.ink},${(1 - d / LINK) * (hub ? 0.28 : 0.14)})`;
            ctx.lineWidth = hub ? 0.9 : 0.6;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < 170) {
          ctx.strokeStyle = `rgba(${colors.accent},${(1 - md / 170) * 0.45})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
      }
      for (const n of nodes) {
        ctx.fillStyle = `rgba(${n.hub ? colors.accent : colors.ink},${n.hub ? 0.75 : 0.32})`;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.hub ? n.r + 1.1 : n.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    function tick() {
      if (!running) return;
      for (const n of nodes) {
        const dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.hypot(dx, dy);
        if (d < 170 && d > 1) { n.vx += (dx / d) * 0.006; n.vy += (dy / d) * 0.006; }
        n.vx *= 0.995; n.vy *= 0.995;
        const sp = Math.hypot(n.vx, n.vy);
        if (sp < 0.06) { n.vx += (Math.random() - 0.5) * 0.02; n.vy += (Math.random() - 0.5) * 0.02; }
        n.x += n.vx; n.y += n.vy;
        if (n.x < -10) n.x = w + 10; else if (n.x > w + 10) n.x = -10;
        if (n.y < -10) n.y = h + 10; else if (n.y > h + 10) n.y = -10;
      }
      draw();
      raf = requestAnimationFrame(tick);
    }
    const start = () => { if (!running && visible && !document.hidden && !reduceMotion) { running = true; raf = requestAnimationFrame(tick); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    readColors();
    resize();
    new ResizeObserver(resize).observe(hero);
    new MutationObserver(() => { readColors(); if (!running) draw(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(hero);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
    start();
  }

  /** Mouse parallax for floating objects + 3D tilt / spotlight on project cards. */
  function initPointerEffects() {
    if (reduceMotion || !finePointer) return;
    const hero = $('#top');
    let px = 0, py = 0, queued = false;
    hero.addEventListener('pointermove', (e) => {
      px = e.clientX / window.innerWidth - 0.5;
      py = e.clientY / window.innerHeight - 0.5;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        $$('#top .parallax').forEach((el) => {
          const d = +el.dataset.depth || 0;
          el.style.transform = `translate3d(${(px * d).toFixed(1)}px, ${(py * d).toFixed(1)}px, 0)`;
        });
      });
    });
    hero.addEventListener('pointerleave', () => $$('#top .parallax').forEach((el) => { el.style.transform = ''; }));

    const grid = $('#projectGrid');
    grid.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.card-spot');
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
      card.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 5).toFixed(2)}deg) rotateY(${((x - 0.5) * 6).toFixed(2)}deg) translateY(-3px)`;
    });
    grid.addEventListener('pointerout', (e) => {
      const card = e.target.closest('.card-spot');
      if (card && !card.contains(e.relatedTarget)) card.style.transform = '';
    });
  }

  /** Reading-progress bar and back-to-top button. */
  function initScrollUI() {
    const bar = $('#progress');
    const top = $('#toTop');
    let queued = false;
    const update = () => {
      queued = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const k = max > 0 ? window.scrollY / max : 0;
      bar.style.transform = `scaleX(${k})`;
      top.classList.toggle('show', window.scrollY > window.innerHeight * 0.8);
    };
    window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  /* ---------- language & theme ---------- */
  function detectLang() {
    const saved = store.get('lang');
    if (LANGS.includes(saved)) return saved;
    const nav = (navigator.languages || [navigator.language || 'en']).map((l) => l.toLowerCase());
    return nav.find((l) => l.startsWith('fr') || l.startsWith('en'))?.slice(0, 2) || 'en';
  }

  function setLang(lang) {
    if (!LANGS.includes(lang) || lang === state.lang) return;
    state.lang = lang;
    store.set('lang', lang);
    render();
  }

  function toggleTheme() {
    const dark = document.documentElement.classList.toggle('dark');
    store.set('theme', dark ? 'dark' : 'light');
  }

  /* ---------- events ---------- */
  function bindEvents() {
    $$('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    $('#themeToggle').addEventListener('click', toggleTheme);

    const menuBtn = $('#menuToggle');
    const mobileNav = $('#mobileNav');
    menuBtn.addEventListener('click', () => {
      const open = menuBtn.getAttribute('aria-expanded') === 'true';
      menuBtn.setAttribute('aria-expanded', String(!open));
      mobileNav.classList.toggle('hidden', open);
    });
    $$('#mobileNav a').forEach((a) => a.addEventListener('click', () => {
      menuBtn.setAttribute('aria-expanded', 'false');
      mobileNav.classList.add('hidden');
    }));

    $('#projectFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      state.projectFilter = b.dataset.filter;
      renderProjects();
      refreshMotion();
    });
    $('#projectMore').addEventListener('click', () => {
      state.showAllProjects = !state.showAllProjects;
      renderProjects();
      refreshMotion();
    });
    $('#pubMore').addEventListener('click', () => {
      state.showAllPublications = !state.showAllPublications;
      renderPublications();
      refreshMotion();
    });
    $('#projectGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-open]');
      if (b) openCase(b.dataset.open);
    });
    $('#timelineFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tl]');
      if (!b) return;
      state.timelineFilter = b.dataset.tl;
      renderTimeline();
      refreshMotion();
    });

    const m = modal();
    $('#caseClose').addEventListener('click', closeCase);
    m.addEventListener('click', (e) => { if (e.target === m) closeCase(); });
    m.addEventListener('close', () => {
      state.openProject = null;
      document.body.style.overflow = '';
      if (location.hash.startsWith('#project=')) history.replaceState(null, '', '#projects');
      if (state.lastFocus && document.contains(state.lastFocus)) state.lastFocus.focus({ preventScroll: true });
    });

    $('#copyEmail').addEventListener('click', async () => {
      const email = L().profile.email;
      try {
        await navigator.clipboard.writeText(email);
        const lbl = $('#copyLabel');
        lbl.textContent = t('copied');
        setTimeout(() => { lbl.textContent = t('copy_email'); }, 1800);
      } catch { location.href = `mailto:${email}`; }
    });

    // Active section highlight in the nav
    const links = $$('.nav-link');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${en.target.id}`)));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['news', 'projects', 'publications', 'journey', 'contact'].forEach((id) => { const s = document.getElementById(id); if (s) io.observe(s); });

    window.addEventListener('hashchange', openFromHash);
  }

  function openFromHash() {
    const m = location.hash.match(/^#project=(.+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      document.getElementById('projects')?.scrollIntoView();
      openCase(id, false);
    } else if (modal().open) {
      closeCase();
    }
  }

  /* ---------- boot ---------- */
  async function init() {
    state.lang = detectLang();
    try {
      const res = await fetch('data.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      state.data = await res.json();
    } catch (err) {
      console.error(err);
      $('#heroHeadline').textContent = state.lang === 'fr' ? 'Impossible de charger les données du site.' : 'Could not load site data.';
      return;
    }
    render();
    bindEvents();
    initGraph();
    initPointerEffects();
    initScrollUI();
    const sectionId = location.hash.slice(1);
    if (/^[a-z]+$/.test(sectionId)) document.getElementById(sectionId)?.scrollIntoView();
    openFromHash();
  }

  init();
})();
