/* =========================================================================
 * ShanHai-Travel Ver5.1 · 目的地列表页
 * 依赖 js/api.js（window.SH）。筛选 / 排序 / 分页全部由服务端完成。
 * ========================================================================= */
(function (global) {
  'use strict';
  if (!global.SH) return;
  var SH = global.SH;

  var PAGE_SIZE = 6;

  var state = {
    region: 'all',
    category: 'all',
    q: '',
    sort: 'default',
    from: '',
    to: '',
    page: 1,
    pages: 1,
    seq: 0
  };

  var el = {};
  var regionChips = [];
  var categoryChips = [];
  var searchTimer = null;

  function $(id) { return document.getElementById(id); }

  /* 把筛选条件写进地址栏，刷新/分享后能还原（U15） */
  function readUrlState() {
    var params = new URLSearchParams(location.search);
    var q = params.get('q');
    var from = params.get('from');
    var to = params.get('to');
    var region = params.get('region');
    var category = params.get('category');
    var sort = params.get('sort');
    var page = Number(params.get('page'));
    if (q) state.q = q;
    if (/^\d{4}-\d{2}-\d{2}$/.test(from || '')) state.from = from;
    if (/^\d{4}-\d{2}-\d{2}$/.test(to || '')) state.to = to;
    if (region) state.region = region;
    if (category) state.category = category;
    if (sort) state.sort = sort;
    if (page > 0) state.page = page;
  }

  function syncUrl() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.from) params.set('from', state.from);
    if (state.to) params.set('to', state.to);
    if (state.region !== 'all') params.set('region', state.region);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.sort !== 'default') params.set('sort', state.sort);
    if (state.page > 1) params.set('page', String(state.page));
    var query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
  }

  function cacheEls() {
    el.grid = $('destinationGrid');
    el.regionFilters = $('regionFilters');
    el.categoryFilters = $('categoryFilters');
    el.search = $('destinationSearch');
    el.sort = $('sortDestinations');
    el.dateFrom = $('dateFrom');
    el.dateTo = $('dateTo');
    el.dateHint = $('dateHint');
    el.reset = $('resetFilters');
    el.resultCount = $('resultCount');
    el.emptyState = $('emptyState');
    el.pagination = $('pagination');
    el.pageCurrent = $('pageCurrent');
    el.pageTotal = $('pageTotal');
    el.pagePrev = $('pagePrev');
    el.pageNext = $('pageNext');
    el.pageNumbers = $('pageNumbers');
  }

  /* ---------------------------- 渲染工具 ---------------------------- */

  /** theme_color 直接进 style，先做一次颜色白名单校验，避免拼接注入 */
  function themed(item) {
    var color = String((item && item.theme_color) || '');
    return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#7B8B84';
  }

  function countText(value) {
    var num = Number(value || 0);
    return isFinite(num) ? num.toLocaleString('zh-CN') : '0';
  }

  function icon(name, cls) {
    return '<iconify-icon class="' + (cls || '') + '" icon="' + name + '"></iconify-icon>';
  }

  /** 大卡：跨两列，抄 .html 里原有大卡 class 组合 */
  function featuredCard(item) {
    var theme = themed(item);
    var id = Number(item.id) || 0;
    var media = '<div class="absolute inset-0 grid place-items-center"><span class="px-8 text-center font-display text-[26px] font-semibold text-white/85">' + SH.esc(item.name) + '</span></div>';
    var src = SH.img(item.cover_image);
    if (src) {
      media += '<img alt="' + SH.escapeAttr(item.name) + '" class="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" data-dest-img src="' + SH.escapeAttr(src) + '">';
    }
    var badge = item.badge
      ? '<div class="absolute left-6 top-6 flex gap-2"><span class="rounded-full bg-cream/90 px-3 py-1.5 text-[9px] font-semibold backdrop-blur">' + SH.esc(item.badge) + '</span></div>'
      : '';

    return '<article class="group relative min-h-[440px] overflow-hidden rounded-[30px] bg-[#76958A] md:col-span-2 xl:col-span-2" style="background-color:' + theme + '">'
      + media
      + '<div class="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/15 to-transparent"></div>'
      + badge
      + '<div class="absolute inset-x-7 bottom-7 text-white">'
      + '<div class="flex items-center gap-2 text-[10px] uppercase tracking-[0.24em] text-white/65">' + icon('mdi:map-marker', 'text-sun') + SH.esc(item.subtitle) + '</div>'
      + '<h2 class="mt-2 font-display text-[36px] font-semibold">' + SH.esc(item.name) + '</h2>'
      + '<p class="mt-2 max-w-[460px] text-[12px] leading-6 text-white/70">' + SH.esc(item.summary) + '</p>'
      + '<div class="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-4">'
      + '<div class="flex items-center gap-5 text-[11px] text-white/70">'
      + '<span class="flex items-center gap-1">' + icon('mdi:star', 'text-sun') + SH.esc(item.rating) + '（' + countText(item.review_count) + ' 条）</span>'
      + (item.temperature ? '<span>' + SH.esc(item.temperature) + '</span>' : '')
      + (item.days_suggest ? '<span>' + SH.esc(item.days_suggest) + '</span>' : '')
      + '</div>'
      + '<div class="flex items-center gap-4">'
      + '<span class="font-display text-[24px] font-semibold text-cream">' + SH.money(item.price_from) + '<span class="font-sans text-[9px] font-normal text-white/50">起</span></span>'
      + '<a class="flex h-10 items-center gap-2 rounded-full bg-cream px-5 text-[11px] font-semibold text-ink transition hover:bg-sun" href="destination-detail.html?id=' + id + '">查看目的地 ' + icon('mdi:arrow-right') + '</a>'
      + '</div>'
      + '</div>'
      + '</div>'
      + '</article>';
  }

  /** 普通卡：抄 .html 里原有普通卡 class 组合 */
  function normalCard(item) {
    var theme = themed(item);
    var id = Number(item.id) || 0;
    var media = '<div class="absolute inset-0 grid place-items-center"><span class="px-6 text-center font-display text-[18px] font-semibold text-white/85">' + SH.esc(item.name) + '</span></div>';
    var src = SH.img(item.cover_image);
    if (src) {
      media += '<img alt="' + SH.escapeAttr(item.name) + '" class="h-full w-full object-cover transition duration-700 group-hover:scale-105" data-dest-img src="' + SH.escapeAttr(src) + '">';
    }
    var badge = item.badge
      ? '<span class="absolute left-4 top-4 rounded-full bg-cream/90 px-3 py-1.5 text-[9px] font-semibold backdrop-blur">' + SH.esc(item.badge) + '</span>'
      : '';
    var rating = '<span class="absolute bottom-4 right-4 rounded-full bg-ink/35 px-3 py-1.5 text-[9px] text-white backdrop-blur">' + icon('mdi:star', 'mr-0.5 text-sun') + SH.esc(item.rating) + ' · ' + countText(item.review_count) + ' 条</span>';

    return '<a class="group flex flex-col overflow-hidden rounded-[28px] border border-line bg-cream transition hover:-translate-y-1 hover:shadow-card" href="destination-detail.html?id=' + id + '">'
      + '<div class="relative h-[215px] overflow-hidden bg-[#B99B7D]" style="background-color:' + theme + '">'
      + media + badge + rating
      + '</div>'
      + '<div class="flex flex-1 flex-col p-5">'
      + '<div class="flex items-start justify-between gap-3"><div>'
      + '<p class="text-[9px] uppercase tracking-[0.2em] text-ink/35">' + SH.esc(item.subtitle) + '</p>'
      + '<h2 class="mt-1 font-display text-[23px] font-semibold">' + SH.esc(item.name) + '</h2>'
      + '</div>'
      + '<span class="font-display text-[20px] font-semibold text-pine">' + SH.money(item.price_from) + '<span class="font-sans text-[9px] font-normal text-ink/35">起</span></span>'
      + '</div>'
      + '<p class="mt-2 text-[11px] leading-5 text-ink/48">' + SH.esc(item.summary) + '</p>'
      + '<div class="mt-auto flex items-center justify-between border-t border-line pt-3 text-[9px] text-ink/40">'
      + '<span>' + SH.esc(item.days_suggest) + '</span>'
      + '<span>' + SH.esc(item.temperature) + '</span>'
      + icon('mdi:arrow-top-right', 'text-[16px] text-ink/30 transition group-hover:text-coral')
      + '</div>'
      + '</div>'
      + '</a>';
  }

  /** 图片加载失败时移除 <img>，露出下层的 theme_color + 名称占位 */
  function bindImageFallback() {
    Array.prototype.forEach.call(el.grid.querySelectorAll('img[data-dest-img]'), function (img) {
      var drop = function () {
        if (img.parentNode) img.parentNode.removeChild(img);
      };
      // 已经加载失败（命中缓存）的图不会再触发 error，这里补一次判断
      if (img.complete && img.naturalWidth === 0) { drop(); return; }
      img.addEventListener('error', drop, { once: true });
    });
  }

  /* ---------------------------- 分页 / 空态 ---------------------------- */

  function renderPageNumbers(page, pages) {
    if (!el.pageNumbers) return;
    el.pageNumbers.innerHTML = '';
    var end = Math.min(pages, Math.max(1, page - 2) + 4);
    var start = Math.max(1, end - 4);
    for (var index = start; index <= end; index += 1) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = String(index);
      button.setAttribute('data-page', String(index));
      button.className = index === page
        ? 'h-9 w-9 rounded-full bg-pine text-[10px] font-semibold text-cream'
        : 'h-9 w-9 rounded-full border border-ink/15 text-[10px] text-ink/50 transition hover:border-pine hover:text-pine';
      el.pageNumbers.appendChild(button);
    }
  }

  function render(data) {
    var items = (data && data.items) || [];
    var page = Number(data && data.page) || 1;
    var pages = Math.max(1, Number(data && data.pages) || 1);
    var total = Number(data && data.total) || 0;

    state.page = page;
    state.pages = pages;

    if (el.resultCount) el.resultCount.textContent = String(total);
    el.grid.innerHTML = items.map(function (item) {
      return Number(item.featured) ? featuredCard(item) : normalCard(item);
    }).join('');
    bindImageFallback();

    var isEmpty = total === 0 || items.length === 0;
    el.emptyState.classList.toggle('hidden', !isEmpty);
    el.emptyState.classList.toggle('flex', isEmpty);
    el.pagination.classList.toggle('hidden', isEmpty);

    el.pageCurrent.textContent = String(page);
    el.pageTotal.textContent = String(pages);
    el.pagePrev.disabled = page <= 1;
    el.pageNext.disabled = page >= pages;
    renderPageNumbers(page, pages);
  }

  function setLoading(on) {
    if (!el.grid) return;
    el.grid.style.transition = 'opacity .25s ease';
    el.grid.style.opacity = on ? '0.45' : '1';
    el.grid.style.pointerEvents = on ? 'none' : '';
    el.grid.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  /* ---------------------------- 请求 ---------------------------- */

  function buildParams() {
    var params = { page: state.page, pageSize: PAGE_SIZE, sort: state.sort };
    if (state.region !== 'all') params.region = state.region;
    if (state.category !== 'all') params.category = state.category;
    if (state.q) params.q = state.q;
    if (state.from) params.from = state.from;
    if (state.to) params.to = state.to;
    return params;
  }

  function validateDates() {
    var today = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var min = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
    [el.dateFrom, el.dateTo].forEach(function (input) { if (input) input.min = min; });

    if (state.from && state.from < min) { state.from = min; if (el.dateFrom) el.dateFrom.value = min; SH.toast('出发日期不能早于今天，已调整为今天', 'warn'); }
    if (state.from && state.to && state.to < state.from) {
      state.to = state.from;
      if (el.dateTo) el.dateTo.value = state.from;
      SH.toast('返程日期不能早于出发日期，已自动对齐', 'warn');
    }
  }

  function load() {
    validateDates();
    syncUrl();
    var seq = state.seq += 1;
    setLoading(true);
    SH.API.destinations(buildParams()).then(function (data) {
      if (seq !== state.seq) return; // 丢弃过期响应
      setLoading(false);
      if (data && Number(data.page) > Number(data.pages) && Number(data.pages) >= 1) {
        state.page = Number(data.pages);
        load();
        return;
      }
      render(data);
    }).catch(function (err) {
      if (seq !== state.seq) return;
      setLoading(false);
      SH.toast((err && err.message) || '目的地加载失败', 'error');
    });
  }

  /* ---------------------------- 筛选交互 ---------------------------- */

  /** 选中 / 未选中：与页面原有两套 class 组合保持一致 */
  function toggleChip(chip, active) {
    chip.classList.toggle('bg-pine', active);
    chip.classList.toggle('text-cream', active);
    chip.classList.toggle('font-semibold', active);
    chip.classList.toggle('border', !active);
    chip.classList.toggle('border-ink/10', !active);
    chip.classList.toggle('bg-cream', !active);
    chip.classList.toggle('text-ink/60', !active);
  }

  function setActiveChips(chips, key, value) {
    chips.forEach(function (chip) {
      toggleChip(chip, chip.getAttribute(key) === value);
    });
  }

  function bindChips(host, attr) {
    if (!host) return [];
    var chips = Array.prototype.slice.call(host.querySelectorAll('[data-' + attr + ']'));
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var value = chip.getAttribute('data-' + attr);
        if (!value || value === state[attr]) return;
        state[attr] = value;
        setActiveChips(chips, 'data-' + attr, value);
        state.page = 1;
        load();
      });
    });
    return chips;
  }

  function updateDateHint() {
    if (!el.dateHint) return;
    var calendarIcon = icon('mdi:calendar-check-outline', 'text-[14px] text-coral');
    if (!state.from || !state.to) {
      el.dateHint.innerHTML = calendarIcon + '<span>选择出发与返程日期，筛选该时段内开放预订的目的地</span>';
      return;
    }
    var fromText = state.from.slice(5).replace('-', ' 月 ');
    var toText = state.to.slice(5).replace('-', ' 月 ');
    el.dateHint.innerHTML = calendarIcon
      + '<span>展示开放预订区间与 ' + fromText + ' 日 - ' + toText + ' 日有交集的目的地</span>'
      + '<span class="rounded-full bg-[#E7F0E8] px-2 py-0.5 font-medium text-pine">' + SH.esc(state.from) + ' → ' + SH.esc(state.to) + '</span>';
  }

  function syncDates() {
    state.from = (el.dateFrom && el.dateFrom.value) || '';
    state.to = (el.dateTo && el.dateTo.value) || '';
  }

  function bindEvents() {
    regionChips = bindChips(el.regionFilters, 'region');
    categoryChips = bindChips(el.categoryFilters, 'category');

    if (el.search) {
      el.search.addEventListener('input', function () {
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          var keyword = el.search.value.trim();
          if (keyword === state.q) return;
          state.q = keyword;
          state.page = 1;
          load();
        }, 300);
      });
    }

    if (el.sort) {
      el.sort.addEventListener('change', function () {
        state.sort = el.sort.value || 'default';
        state.page = 1;
        load();
      });
    }

    [el.dateFrom, el.dateTo].forEach(function (input) {
      if (!input) return;
      input.addEventListener('change', function () {
        syncDates();
        updateDateHint();
        state.page = 1;
        load();
      });
    });

    if (el.reset) {
      el.reset.addEventListener('click', function () {
        state.region = 'all';
        state.category = 'all';
        state.q = '';
        state.sort = 'default';
        state.from = '';
        state.to = '';
        state.page = 1;
        if (el.search) el.search.value = '';
        if (el.sort) el.sort.value = 'default';
        if (el.dateFrom) el.dateFrom.value = '';
        if (el.dateTo) el.dateTo.value = '';
        setActiveChips(regionChips, 'data-region', 'all');
        setActiveChips(categoryChips, 'data-category', 'all');
        updateDateHint();
        load();
      });
    }

    if (el.pagePrev) {
      el.pagePrev.addEventListener('click', function () {
        if (state.page <= 1) return;
        state.page -= 1;
        load();
      });
    }

    if (el.pageNext) {
      el.pageNext.addEventListener('click', function () {
        if (state.page >= state.pages) return;
        state.page += 1;
        load();
      });
    }

    if (el.pageNumbers) {
      el.pageNumbers.addEventListener('click', function (event) {
        var target = event.target.closest ? event.target.closest('button[data-page]') : null;
        if (!target) return;
        var page = Number(target.getAttribute('data-page'));
        if (!page || page === state.page) return;
        state.page = page;
        load();
      });
    }
  }

  function init() {
    cacheEls();
    if (!el.grid) return;
    readUrlState();
    if (el.search && state.q) el.search.value = state.q;
    if (el.sort && state.sort) el.sort.value = state.sort;
    if (el.dateFrom && state.from) el.dateFrom.value = state.from;
    if (el.dateTo && state.to) el.dateTo.value = state.to;
    bindEvents();
    setActiveChips(regionChips, 'data-region', state.region);
    setActiveChips(categoryChips, 'data-category', state.category);
    syncDates();
    updateDateHint();
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
