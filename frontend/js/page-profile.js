/* profile.html —— 个人中心：全部数据来自 Node + MySQL */
(function () {
  if (window.SH && SH.site && SH.site.guard) SH.site.guard('user');

  var STATUS_MAP = {
    pending: { text: '待支付', cls: 'bg-[#F8EAE4] text-coral' },
    paid: { text: '待出行', cls: 'bg-[#E7F0E8] text-pine' },
    cancelled: { text: '已取消', cls: 'bg-sand text-ink/45' },
    refunded: { text: '已退款', cls: 'bg-sand text-ink/45' }
  };

  function statusInfo(status) { return STATUS_MAP[status] || { text: status || '未知', cls: 'bg-sand text-ink/45' }; }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    var target = new Date(String(dateStr).replace(/-/g, '/') + ' 00:00:00');
    if (isNaN(target.getTime())) return null;
    var now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round((target - now) / 86400000);
  }

  function dateRange(order) {
    if (!order.check_in && !order.check_out) return '日期待确认';
    var from = order.check_in ? String(order.check_in).slice(0, 10) : '';
    var to = order.check_out ? String(order.check_out).slice(0, 10) : '';
    if (from && to) return from + ' – ' + to;
    return from || to;
  }

  /* ---------------- 标签页 ---------------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.account-tab'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.account-panel'));

  window.switchAccountTab = function (name) {
    tabs.forEach(function (tab) {
      var active = tab.dataset.accountTab === name;
      tab.classList.toggle('bg-pine', active);
      tab.classList.toggle('text-cream', active);
      tab.classList.toggle('font-semibold', active);
      tab.classList.toggle('text-ink/55', !active);
      tab.classList.toggle('font-medium', !active);
    });
    panels.forEach(function (panel) { panel.classList.toggle('hidden', panel.id !== 'panel-' + name); });
    if (name === 'orders') loadOrders(currentStatus);
    if (name === 'stories') loadStories();
    if (name === 'favorites') loadFavorites();
  };
  tabs.forEach(function (tab) { tab.addEventListener('click', function () { switchAccountTab(tab.dataset.accountTab); }); });

  /* ---------------- 顶部概览 ---------------- */
  function setStat(key, value) {
    var node = document.querySelector('[data-stat="' + key + '"]');
    if (!node) return;
    var unit = { orders: '笔', favorites: '项', posts: '篇' }[key] || '';
    node.innerHTML = SH.esc(String(value)) + ' <span class="font-sans text-[9px] font-normal text-ink/35">' + unit + '</span>';
  }

  function renderNextTrip(order) {
    var host = document.getElementById('nextTripCard');
    if (!host) return;
    if (!order) {
      host.innerHTML = '<div class="rounded-[26px] border border-dashed border-ink/15 bg-cream p-8 text-center">' +
        '<iconify-icon class="text-[30px] text-pine/60" icon="mdi:bag-suitcase-outline"></iconify-icon>' +
        '<p class="mt-3 font-display text-[20px] font-semibold">还没有即将出发的行程</p>' +
        '<p class="mt-1 text-[9px] text-ink/40">挑一个目的地，开始计划下一次出发。</p>' +
        '<a class="mt-4 inline-flex h-9 items-center rounded-full bg-pine px-4 text-[9px] font-semibold text-cream" href="destinations.html">去发现目的地</a></div>';
      return;
    }
    var info = statusInfo(order.status);
    var days = daysUntil(order.check_in);
    var countdown = (days !== null && days >= 0) ? String(days).padStart(2, '0') : '—';
    var countdownLabel = (days !== null && days > 0) ? days + ' 天后出发' : (days === 0 ? '今天出发' : '行程进行中');
    host.innerHTML = '<div class="grid overflow-hidden rounded-[26px] bg-pine text-cream md:grid-cols-[0.9fr_1.1fr]">' +
      '<div class="relative min-h-[230px] bg-[#809A8D]">' +
      (order.destination_cover ? '<img alt="" class="absolute inset-0 h-full w-full object-cover" src="' + SH.img(order.destination_cover) + '">' : '') +
      '<div class="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent"></div>' +
      '<span class="absolute left-5 top-5 rounded-full bg-cream/90 px-3 py-1.5 text-[8px] font-semibold text-ink">' + SH.esc(info.text) + '</span>' +
      '<div class="absolute bottom-5 left-5 text-white"><p class="text-[8px] uppercase tracking-[0.2em] text-white/60">' + SH.esc(order.destination_name || 'Shanhai Travel') + '</p>' +
      '<p class="mt-1 font-display text-[25px] font-semibold">' + SH.esc(order.title) + '</p>' +
      '<p class="mt-1 text-[9px] text-white/65">' + SH.esc(dateRange(order)) + ' · ' + (order.guests || 1) + ' 位成人</p></div></div>' +
      '<div class="flex flex-col justify-center p-6">' +
      '<div class="flex items-center justify-between"><span class="text-[9px] uppercase tracking-[0.2em] text-sun">出发倒计时</span><span class="rounded-full bg-white/10 px-2.5 py-1 text-[8px] text-cream/65">订单 ' + SH.esc(order.order_no) + '</span></div>' +
      '<div class="mt-4 flex items-end gap-2"><p class="font-display text-[44px] font-semibold leading-none">' + countdown + '</p><p class="pb-1 text-[10px] text-cream/50">' + SH.esc(countdownLabel) + '</p></div>' +
      '<p class="mt-3 text-[10px] leading-5 text-cream/55">' + SH.money(order.amount) + ' · ' + (order.items || []).length + ' 个项目 · 下单于 ' + SH.fmtDate(order.created_at) + '</p>' +
      '<div class="mt-5 flex flex-wrap gap-2">' +
      '<button class="flex h-9 items-center gap-1.5 rounded-full bg-cream px-4 text-[9px] font-semibold text-ink transition hover:bg-sun" data-goto-orders type="button">查看行程 <iconify-icon icon="mdi:arrow-right"></iconify-icon></button>' +
      '<button class="flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-[9px] font-semibold text-cream/70 transition hover:border-sun hover:text-sun" data-call-host type="button">联系管家</button>' +
      '</div></div></div>';
    var goOrders = host.querySelector('[data-goto-orders]');
    if (goOrders) goOrders.addEventListener('click', function () { switchAccountTab('orders'); });
    host.querySelectorAll('[data-call-host]').forEach(function (button) {
      button.addEventListener('click', function () { SH.toast('（模拟）旅行管家会在 10 分钟内联系你'); });
    });
  }

  function favoriteCard(item) {
    var isDest = item.target_type === 'destination';
    var title = isDest ? item.dest_name : (item.guide_title || item.post_title || '已下架内容');
    var cover = isDest ? item.dest_cover : (item.guide_cover || item.post_cover);
    var href = isDest
      ? 'destination-detail.html?id=' + item.target_id
      : (item.target_type === 'post' ? 'post-detail.html?id=' + item.target_id : 'guide-detail.html?id=' + item.target_id);
    var meta = isDest ? ((item.dest_region || '') + ' · 目的地') : (item.target_type === 'guide' ? '攻略' : '游记');
    return '<a class="group overflow-hidden rounded-[18px] border border-line bg-cream transition hover:shadow-card" href="' + href + '">' +
      '<div class="h-32 overflow-hidden bg-[#A8B49A]">' + (cover ? '<img alt="" class="h-full w-full object-cover transition group-hover:scale-105" src="' + SH.img(cover) + '">' : '') + '</div>' +
      '<div class="p-3"><p class="text-[8px] text-ink/35">' + SH.esc(meta) + '</p><h3 class="mt-1 font-display text-[16px] font-semibold">' + SH.esc(title) + '</h3></div></a>';
  }

  function renderRecentFavorites(items) {
    var host = document.getElementById('recentFavoriteGrid');
    if (!host) return;
    if (!items.length) {
      host.innerHTML = '<div class="md:col-span-3 rounded-[18px] border border-dashed border-ink/15 bg-cream p-6 text-center text-[9px] text-ink/40">还没有收藏。去目的地或游记里点一下心形即可收藏。</div>';
      return;
    }
    host.innerHTML = items.slice(0, 3).map(favoriteCard).join('');
  }

  function fillProfileStats(stats) {
    var posts = Number(stats.posts || 0);
    var likes = Number(stats.likes || 0);
    var favs = Number(stats.favorites || 0);
    var cities = Number(stats.cities || 0);
    var comments = Number(stats.comments || 0);
    var points = Number(stats.totalOrders || 0) * 100 + posts * 80 + comments * 10 + favs * 5;
    var level = Math.min(6, 1 + Math.floor(points / 300));
    var next = level >= 6 ? points : level * 300;
    var remain = Math.max(0, next - points);

    var set = function (id, value) { var el = document.getElementById(id); if (el) el.textContent = value; };
    set('statPosts', posts);
    set('statLikes', likes);
    set('statFavs', favs);
    set('statCities', cities);
    set('heroCities', cities);
    set('storySummaryPosts', posts);
    set('storySummaryLikes', likes);
    set('levelText', 'Lv.' + level);
    set('levelHint', level >= 6 ? '已达到最高等级' : '距 Lv.' + (level + 1) + ' 还差 ' + remain + ' 足迹');
    var bar = document.getElementById('levelBar');
    if (bar) bar.style.width = (level >= 6 ? 100 : Math.round(((points % 300) / 300) * 100)) + '%';

    var user = SH.session.user() || {};
    set('heroUsername', user.username || 'traveler');

    var badge = document.getElementById('orderBadge');
    if (badge) {
      var pending = stats.byStatus && stats.byStatus.pending ? Number(stats.byStatus.pending) : 0;
      badge.textContent = pending;
      badge.classList.toggle('hidden', pending === 0);
    }
  }

  function fillTags(destinations) {
    var host = document.getElementById('profileTags');
    if (!host) return;
    var regions = [];
    (destinations || []).forEach(function (item) {
      var region = item.dest_region || '';
      if (region && regions.indexOf(region) < 0) regions.push(region);
    });
    if (!regions.length) {
      host.innerHTML = '<span class="text-[8px] text-ink/30">收藏目的地后会自动生成兴趣标签</span>';
      return;
    }
    host.innerHTML = regions.slice(0, 4).map(function (region) {
      return '<span class="rounded-full bg-sand px-2.5 py-1 text-[8px] text-ink/45">#' + SH.esc(region) + '</span>';
    }).join('');
  }

  async function loadOverview() {
    var todayNode = document.getElementById('todayText');
    if (todayNode) {
      var now = new Date();
      todayNode.textContent = '今天是 ' + now.getFullYear() + ' 年 ' + (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日';
    }
    try {
      var stats = await SH.API.myStats();
      setStat('orders', stats.totalOrders);
      setStat('favorites', stats.favorites);
      setStat('posts', stats.posts);
      fillProfileStats(stats);
      var ordersRes = await SH.API.orders();
      var orders = ordersRes.items || [];
      var upcoming = orders
        .filter(function (o) { return o.status === 'paid'; })
        .sort(function (a, b) { return String(a.check_in || '9999').localeCompare(String(b.check_in || '9999')); })
        .filter(function (o) { var d = daysUntil(o.check_in); return d === null || d >= 0; })[0] || null;
      renderNextTrip(upcoming);
      var favRes = await SH.API.favorites();
      var favItems = favRes.items || [];
      renderRecentFavorites(favItems);
      fillTags(favItems.filter(function (i) { return i.target_type === 'destination'; }));
    } catch (err) {
      SH.toast(err.message, 'error');
    }
  }

  /* ---------------- 我的订单 ---------------- */
  var currentStatus = 'all';

  function orderCard(order) {
    var info = statusInfo(order.status);
    var items = order.items || [];
    var summary = items.slice(0, 2).map(function (i) { return i.item_name + ' ×' + i.quantity; }).join(' · ');
    var actions = '';
    if (order.status === 'pending') {
      actions = '<button class="h-8 rounded-full border border-ink/15 px-3 text-[8px] text-ink/50" data-cancel="' + order.id + '" type="button">取消</button>' +
        '<button class="flex h-8 items-center rounded-full bg-coral px-3 text-[8px] font-semibold text-white" data-pay="' + order.id + '" type="button">去支付</button>';
    } else if (order.status === 'paid') {
      actions = '<button class="h-8 rounded-full border border-ink/15 px-3 text-[8px] text-ink/50" data-refund="' + order.id + '" type="button">申请退订</button>' +
        '<a class="flex h-8 items-center rounded-full bg-pine px-3 text-[8px] font-semibold text-cream" href="' + (order.destination_id ? 'destination-detail.html?id=' + order.destination_id : 'destinations.html') + '">查看行程</a>';
    } else {
      actions = '<a class="flex h-8 items-center rounded-full border border-ink/15 px-3 text-[8px] text-ink/50" href="' + (order.destination_id ? 'destination-detail.html?id=' + order.destination_id : 'destinations.html') + '">再次预订</a>' +
        '<button class="h-8 rounded-full bg-pine px-3 text-[8px] font-semibold text-cream" data-remove="' + order.id + '" type="button">写游记</button>';
    }
    return '<article class="overflow-hidden rounded-[22px] border border-line bg-cream" data-order="' + order.id + '" data-status="' + SH.esc(order.status) + '">' +
      '<div class="flex items-center justify-between border-b border-line px-5 py-3"><div class="flex flex-wrap items-center gap-3 text-[8px] text-ink/35"><span>订单号 ' + SH.esc(order.order_no) + '</span><span>' + SH.fmtDate(order.created_at) + ' 下单</span></div>' +
      '<span class="rounded-full px-2.5 py-1 text-[8px] font-semibold ' + info.cls + '">' + SH.esc(info.text) + '</span></div>' +
      '<div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">' +
      '<div class="h-24 w-full shrink-0 overflow-hidden rounded-[16px] bg-[#91A79A] sm:w-36">' + (order.destination_cover ? '<img alt="" class="h-full w-full object-cover" src="' + SH.img(order.destination_cover) + '">' : '') + '</div>' +
      '<div class="flex-1"><p class="text-[8px] text-ink/35">' + SH.esc(order.destination_name || '山海行') + '</p>' +
      '<h3 class="mt-1 font-display text-[20px] font-semibold">' + SH.esc(order.title) + '</h3>' +
      '<p class="mt-1.5 text-[9px] text-ink/40">' + SH.esc(dateRange(order)) + ' · ' + (order.guests || 1) + ' 位成人</p>' +
      '<p class="mt-1 text-[9px] text-ink/40">' + SH.esc(summary || '无附加项目') + '</p></div>' +
      '<div class="flex items-end justify-between gap-4 sm:block sm:text-right"><p class="font-display text-[22px] font-semibold text-coral">' + SH.money(order.amount) + '</p>' +
      '<div class="mt-2 flex gap-2 sm:justify-end">' + actions + '</div></div></div></article>';
  }

  function bindOrderActions(host) {
    host.querySelectorAll('[data-pay]').forEach(function (button) {
      button.addEventListener('click', async function () {
        button.disabled = true;
        try {
          await SH.API.payOrder(button.dataset.pay, 'mock-alipay');
          SH.toast('支付成功（模拟支付，未发生真实转账）');
          loadOrders(currentStatus);
        } catch (err) { SH.toast(err.message, 'error'); button.disabled = false; }
      });
    });
    host.querySelectorAll('[data-cancel]').forEach(function (button) {
      button.addEventListener('click', async function () {
        if (!window.confirm('确定取消这笔订单吗？')) return;
        try { await SH.API.cancelOrder(button.dataset.cancel); SH.toast('订单已取消'); loadOrders(currentStatus); }
        catch (err) { SH.toast(err.message, 'error'); }
      });
    });
    host.querySelectorAll('[data-refund]').forEach(function (button) {
      button.addEventListener('click', async function () {
        if (!window.confirm('申请退订后订单将标记为已退款（模拟），确定吗？')) return;
        try { await SH.API.cancelOrder(button.dataset.refund); SH.toast('已提交退订（模拟退款）'); loadOrders(currentStatus); }
        catch (err) { SH.toast(err.message, 'error'); }
      });
    });
    host.querySelectorAll('[data-remove]').forEach(function (button) {
      button.addEventListener('click', function () { location.href = 'publish.html'; });
    });
  }

  async function loadOrders(status) {
    currentStatus = status || 'all';
    var list = document.getElementById('orderList');
    var empty = document.getElementById('orderEmpty');
    if (!list) return;
    try {
      var data = await SH.API.orders(currentStatus === 'all' ? undefined : currentStatus);
      var items = data.items || [];
      list.innerHTML = items.map(orderCard).join('');
      bindOrderActions(list);
      if (empty) {
        empty.classList.toggle('hidden', items.length > 0);
        empty.classList.toggle('flex', items.length === 0);
      }
    } catch (err) {
      SH.toast(err.message, 'error');
    }
  }

  var orderFilters = Array.prototype.slice.call(document.querySelectorAll('.order-filter'));
  orderFilters.forEach(function (filter) {
    filter.addEventListener('click', function () {
      orderFilters.forEach(function (item) {
        var active = item === filter;
        item.classList.toggle('bg-pine', active);
        item.classList.toggle('text-cream', active);
        item.classList.toggle('font-semibold', active);
        item.classList.toggle('bg-cream', !active);
        item.classList.toggle('border', !active);
        item.classList.toggle('border-ink/10', !active);
        item.classList.toggle('text-ink/50', !active);
      });
      loadOrders(filter.dataset.orderStatus);
    });
  });

  /* ---------------- 我的游记 ---------------- */
  async function loadStories() {
    var host = document.getElementById('storyGrid');
    if (!host) return;
    try {
      var data = await SH.API.posts({ mine: 1 });
      var items = data.items || [];
      var cards = items.map(function (post) {
        var isDraft = post.status === 'draft';
        return '<article class="group overflow-hidden rounded-[22px] border border-line bg-cream">' +
          '<a href="publish.html?id=' + post.id + '"><div class="relative h-40 overflow-hidden bg-[#A5B39F]">' +
          (post.cover_image ? '<img alt="" class="h-full w-full object-cover transition group-hover:scale-105" src="' + SH.img(post.cover_image) + '">' : '') +
          '<span class="absolute left-3 top-3 rounded-full bg-cream/90 px-2.5 py-1 text-[8px] font-semibold">' + (isDraft ? '草稿' : '已发布') + '</span></div></a>' +
          '<div class="p-4"><p class="text-[8px] text-ink/35">' + SH.fmtDate(post.created_at) + (post.destination_name ? ' · ' + SH.esc(post.destination_name) : '') + '</p>' +
          '<h3 class="mt-1 font-display text-[18px] font-semibold leading-7">' + SH.esc(post.title) + '</h3>' +
          '<div class="mt-3 flex items-center justify-between border-t border-line pt-3 text-[8px] text-ink/35">' +
          '<span>阅读 ' + (post.views || 0) + ' · 点赞 ' + (post.likes || 0) + '</span>' +
          '<div class="flex gap-2"><a class="font-semibold text-pine" href="publish.html?id=' + post.id + '">编辑</a>' +
          '<button class="font-semibold text-coral" data-del-post="' + post.id + '" type="button">删除</button></div></div></div></article>';
      }).join('');
      host.innerHTML = cards + '<a class="flex min-h-[280px] flex-col items-center justify-center rounded-[22px] border border-dashed border-ink/20 bg-cream/50 text-center transition hover:border-pine hover:bg-cream" href="publish.html"><span class="grid h-12 w-12 place-items-center rounded-full bg-sand text-pine"><iconify-icon class="text-[24px]" icon="mdi:plus"></iconify-icon></span><p class="mt-3 font-display text-[18px] font-semibold">写下下一段故事</p><p class="mt-1 text-[9px] text-ink/35">旅行结束后，记忆值得被认真安放。</p></a>';
      host.querySelectorAll('[data-del-post]').forEach(function (button) {
        button.addEventListener('click', async function () {
          if (!window.confirm('删除后无法恢复，确定删除这篇游记吗？')) return;
          try { await SH.API.deletePost(button.dataset.delPost); SH.toast('游记已删除'); loadStories(); loadOverview(); }
          catch (err) { SH.toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      SH.toast(err.message, 'error');
    }
  }

  /* ---------------- 我的收藏 ---------------- */
  async function loadFavorites() {
    var grid = document.getElementById('favoriteGrid');
    var list = document.getElementById('favoriteList');
    if (!grid || !list) return;
    try {
      var data = await SH.API.favorites();
      var items = data.items || [];
      var destinations = items.filter(function (i) { return i.target_type === 'destination'; });
      var others = items.filter(function (i) { return i.target_type !== 'destination'; });

      grid.innerHTML = destinations.length
        ? destinations.map(favoriteCard).join('')
        : '<div class="sm:col-span-3 rounded-[18px] border border-dashed border-ink/15 bg-cream p-6 text-center text-[9px] text-ink/40">还没有收藏目的地。<a class="font-semibold text-pine" href="destinations.html">去发现</a></div>';

      list.innerHTML = others.length
        ? others.map(function (item) {
          var title = item.guide_title || item.post_title || '已下架内容';
          var cover = item.guide_cover || item.post_cover;
          var typeText = item.target_type === 'guide' ? '攻略' : '游记';
          var detailHref = item.target_type === 'post'
            ? 'post-detail.html?id=' + item.target_id
            : 'guide-detail.html?id=' + item.target_id;
          return '<div class="group flex items-center gap-4 rounded-[18px] border border-line bg-cream p-3 transition hover:shadow-card">' +
            '<a class="h-20 w-24 shrink-0 overflow-hidden rounded-[13px] bg-[#B29B7F]" href="' + detailHref + '">' +
            (cover ? '<img alt="" class="h-full w-full object-cover" src="' + SH.img(cover) + '">' : '') + '</a>' +
            '<div class="min-w-0 flex-1"><p class="text-[8px] text-ink/35">' + typeText + '</p>' +
            '<a class="mt-1 block font-display text-[17px] font-semibold" href="' + detailHref + '">' + SH.esc(title) + '</a>' +
            '<p class="mt-1 text-[8px] text-ink/35">' + SH.fmtDate(item.created_at) + ' 收藏</p></div>' +
            '<button class="mr-2 text-ink/25 transition hover:text-coral" data-unfav="' + item.target_type + ':' + item.target_id + '" type="button"><iconify-icon icon="mdi:heart-off-outline"></iconify-icon></button></div>';
        }).join('')
        : '<div class="rounded-[18px] border border-dashed border-ink/15 bg-cream p-6 text-center text-[9px] text-ink/40">还没有收藏攻略或游记。</div>';

      var counts = { destination: destinations.length, guide: 0, total: items.length };
      others.forEach(function (i) { if (i.target_type === 'guide') counts.guide += 1; });
      document.querySelectorAll('[data-fav-count]').forEach(function (node) {
        var key = node.dataset.favCount;
        if (counts[key] !== undefined) node.textContent = counts[key];
      });

      [grid, list].forEach(function (host) {
        host.querySelectorAll('[data-unfav]').forEach(function (button) {
          button.addEventListener('click', async function () {
            var parts = button.dataset.unfav.split(':');
            try {
              await SH.API.toggleFavorite(parts[0], Number(parts[1]));
              SH.toast('已取消收藏');
              loadFavorites();
              loadOverview();
            } catch (err) { SH.toast(err.message, 'error'); }
          });
        });
      });
    } catch (err) {
      SH.toast(err.message, 'error');
    }
  }

  /* ---------------- 账号设置 ---------------- */
  var AVATARS = ['🌿', '🏔️', '🌊', '🌾', '🐫', '🏮', '🧭', '🍵'];

  function fillSettings(user) {
    if (!user) return;
    document.querySelectorAll('[data-profile-name-text]').forEach(function (n) { n.textContent = user.displayName || user.username; });
    document.querySelectorAll('[data-profile-name]').forEach(function (n) { n.textContent = user.displayName || user.username; });
    document.querySelectorAll('[data-profile-initial]').forEach(function (n) { n.textContent = (user.displayName || user.username).slice(0, 1); });
    document.querySelectorAll('[data-profile-bio]').forEach(function (n) { n.textContent = user.bio || '这位旅人还没有写下简介。'; });
    var cityNode = document.getElementById('heroCity');
    if (cityNode) cityNode.textContent = user.city || '未填写所在地';
    var roleTag = document.getElementById('heroRoleTag');
    if (roleTag) roleTag.textContent = user.role === 'admin' ? '管理员' : '旅人';
    var roleBadge = document.getElementById('roleBadge');
    if (roleBadge) roleBadge.innerHTML = '<iconify-icon icon="mdi:account-outline"></iconify-icon>' + (user.role === 'admin' ? '管理员' : '普通用户');
    var adminEntry = document.getElementById('adminEntry');
    if (adminEntry) {
      adminEntry.classList.toggle('hidden', user.role !== 'admin');
      adminEntry.classList.toggle('flex', user.role === 'admin');
    }
    var fields = { nickname: user.displayName, city: user.city, bio: user.bio, phone: user.phone, email: user.email };
    Object.keys(fields).forEach(function (key) {
      var input = document.querySelector('[data-profile-field="' + key + '"]');
      if (input) input.value = fields[key] || '';
    });
    var avatarOptions = document.getElementById('avatarOptions');
    if (avatarOptions) {
      avatarOptions.innerHTML = AVATARS.map(function (emoji) {
        var active = (user.avatar || '') === emoji;
        return '<button class="grid h-8 w-8 place-items-center rounded-full bg-sand text-[15px] ' + (active ? 'ring-2 ring-pine' : 'ring-1 ring-line') + '" data-avatar-emoji="' + emoji + '" type="button">' + emoji + '</button>';
      }).join('');
      avatarOptions.querySelectorAll('[data-avatar-emoji]').forEach(function (button) {
        button.addEventListener('click', function () {
          avatarOptions.querySelectorAll('[data-avatar-emoji]').forEach(function (b) { b.classList.remove('ring-2', 'ring-pine'); b.classList.add('ring-1', 'ring-line'); });
          button.classList.add('ring-2', 'ring-pine');
          button.classList.remove('ring-1', 'ring-line');
          pendingAvatar = button.dataset.avatarEmoji;
        });
      });
    }
    var saveButton = document.getElementById('profileSave');
    if (saveButton) saveButton.dataset.avatar = user.avatar || '';
  }

  var pendingAvatar = null;

  async function bootSettings() {
    try {
      var user = await SH.API.me();
      SH.session.save(SH.session.token(), user);
      fillSettings(user);
      var lastLogin = document.getElementById('lastLoginHint');
      if (lastLogin) lastLogin.textContent = '注册于 ' + SH.fmtDate(user.createdAt) + ' · 登录状态保存在本机浏览器（7 天）';
    } catch (err) {
      SH.toast(err.message, 'error');
    }
  }

  var saveButton = document.getElementById('profileSave');
  if (saveButton) {
    saveButton.addEventListener('click', async function () {
      var payload = {};
      document.querySelectorAll('[data-profile-field]').forEach(function (input) {
        payload[{ nickname: 'displayName' }[input.dataset.profileField] || input.dataset.profileField] = input.value.trim();
      });
      if (pendingAvatar) payload.avatar = pendingAvatar;
      try {
        var user = await SH.API.updateMe(payload);
        SH.session.save(SH.session.token(), user);
        pendingAvatar = null;
        fillSettings(user);
        SH.toast('资料已保存');
      } catch (err) { SH.toast(err.message, 'error'); }
    });
  }

  var resetButton = document.getElementById('profileReset');
  if (resetButton) {
    resetButton.addEventListener('click', async function () {
      try { var user = await SH.API.me(); fillSettings(user); pendingAvatar = null; SH.toast('已恢复为数据库中的资料'); }
      catch (err) { SH.toast(err.message, 'error'); }
    });
  }

  var passwordToggle = document.getElementById('passwordToggle');
  var passwordForm = document.getElementById('passwordForm');
  if (passwordToggle && passwordForm) {
    passwordToggle.addEventListener('click', function () {
      var hidden = passwordForm.classList.contains('hidden');
      passwordForm.classList.toggle('hidden', !hidden);
      passwordForm.classList.toggle('grid', hidden);
      passwordToggle.textContent = hidden ? '收起' : '修改密码';
    });
    passwordForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var oldPassword = document.getElementById('oldPassword').value;
      var newPassword = document.getElementById('newPassword').value;
      if (newPassword.length < 6) { SH.toast('新密码至少 6 位', 'warn'); return; }
      try {
        await SH.API.changePassword({ oldPassword: oldPassword, newPassword: newPassword });
        SH.toast('密码已更新');
        passwordForm.reset();
        passwordForm.classList.add('hidden');
        passwordForm.classList.remove('grid');
        passwordToggle.textContent = '修改密码';
      } catch (err) { SH.toast(err.message, 'error'); }
    });
  }

  /* ---------------- AI 行程助手 ---------------- */
  var aiSend = document.getElementById('aiSend');
  if (aiSend) {
    aiSend.addEventListener('click', async function () {
      var input = document.getElementById('aiInput');
      var result = document.getElementById('aiResult');
      var message = (input.value || '').trim();
      if (!message) { SH.toast('先说说你想去哪、去几天', 'warn'); return; }
      aiSend.disabled = true;
      aiSend.textContent = '生成中…';
      try {
        var data = await SH.API.aiPlan({ message: message });
        var plans = data.plans || [];
        result.innerHTML = '<p class="text-[10px] leading-6 text-ink/60">' + SH.esc(data.reply || '') + '</p>' +
          '<div class="mt-3 grid gap-3 sm:grid-cols-3">' + plans.map(function (plan) {
            var d = plan.destination || {};
            return '<a class="rounded-[16px] border border-coral/25 bg-white/80 p-3 transition hover:border-coral" href="destination-detail.html?id=' + d.id + '">' +
              '<p class="text-[8px] text-ink/35">' + SH.money(d.price_from) + ' 起 · ' + (d.days_suggest || '-') + ' 天</p>' +
              '<p class="mt-1 font-display text-[16px] font-semibold">' + SH.esc(d.name || '推荐目的地') + '</p>' +
              '<p class="mt-1 text-[8px] leading-5 text-ink/45">' + SH.esc(plan.suggestion || '') + '</p></a>';
          }).join('') + '</div>';
        result.classList.remove('hidden');
      } catch (err) {
        SH.toast(err.message, 'error');
      } finally {
        aiSend.disabled = false;
        aiSend.textContent = '生成建议';
      }
    });
  }

  /* ---------------- 通知偏好（存库） ---------------- */
  async function bootNotifications() {
    var map = { setNotifyOrder: 'notifyOrder', setNotifyPromo: 'notifyPromo', setNotifyComment: 'notifyComment' };
    try {
      var data = await SH.API.settings();
      Object.keys(map).forEach(function (id) {
        var input = document.getElementById(id);
        if (input) input.checked = Boolean(data[map[id]]);
      });
      if (data && data.coverImage) {
        var cover = document.getElementById('profileCover');
        if (cover) cover.setAttribute('src', SH.img(data.coverImage));
      }
    } catch (err) { /* 未登录时由 guard 处理 */ }

    Object.keys(map).forEach(function (id) {
      var input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('change', async function () {
        var payload = {};
        payload[map[id]] = input.checked;
        try { await SH.API.saveSettings(payload); SH.toast('通知偏好已保存'); }
        catch (err) { SH.toast(err.message, 'error'); }
      });
    });
  }

  /* ---------------- 封面 / 分享（U46：按钮不再无反应） ---------------- */
  var coverButton = document.getElementById('coverButton');
  if (coverButton) {
    var coverInput = document.createElement('input');
    coverInput.type = 'file';
    coverInput.accept = 'image/jpeg,image/png,image/webp,image/gif';
    coverInput.className = 'hidden';
    document.body.appendChild(coverInput);
    coverButton.addEventListener('click', function () { coverInput.click(); });
    coverInput.addEventListener('change', async function () {
      var file = coverInput.files && coverInput.files[0];
      coverInput.value = '';
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { SH.toast('图片不能超过 5MB', 'warn'); return; }
      coverButton.disabled = true;
      try {
        var uploaded = await SH.API.upload([file]);
        var url = uploaded && uploaded.urls && uploaded.urls[0];
        if (!url) throw new Error('上传未返回图片地址');
        var cover = document.getElementById('profileCover');
        if (cover) cover.setAttribute('src', SH.img(url));
        await SH.API.saveSettings({ coverImage: url });
        SH.toast('封面已更新');
      } catch (err) {
        SH.toast((err && err.message) || '封面上传失败', 'error');
      } finally {
        coverButton.disabled = false;
      }
    });
  }
  var shareProfile = document.getElementById('shareProfile');
  if (shareProfile) {
    shareProfile.addEventListener('click', async function () {
      var url = location.href;
      try {
        if (navigator.share) { await navigator.share({ title: '山海行 · 旅人主页', url: url }); return; }
        await navigator.clipboard.writeText(url);
        SH.toast('主页链接已复制');
      } catch (err) { SH.toast('复制失败，请手动复制地址栏链接', 'warn'); }
    });
  }

  /* ---------------- 启动 ---------------- */
  if (window.SH && SH.site && SH.site.guard) {
    if (SH.site.guard('user') === false) return; // 未登录，site.js 已跳转登录页
  }
  fillSettings(SH.session.user());
  bootSettings();
  loadOverview();
  loadOrders('all');
  bootNotifications();
})();
