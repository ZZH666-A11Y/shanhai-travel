/* booking.html —— 三步预订：套餐/房型/门票/体验来自 MySQL，支付为纯模拟 */
(function () {
  var state = {
    catalog: null,
    destination: null,
    pkg: null,
    tickets: [],
    rooms: [],
    addons: [],
    guests: 2,
    roomCount: 1,
    selectedRoom: null,
    selectedTickets: [],
    selectedAddons: [],
    nights: 2,
    checkIn: '',
    checkOut: '',
    discount: 0,
    total: 0
  };

  var dateInputs = Array.prototype.slice.call(document.querySelectorAll('.booking-date'));
  var guestSelect = document.getElementById('guestSelect');
  var form = document.getElementById('travelerForm');

  function money(n) { return SH.money(n); }
  function pad(v) { return String(v).padStart(2, '0'); }
  function parseDate(key) {
    var p = String(key).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayKey() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function daysUntil(key) { return daysBetween(todayKey(), key); }
  function splitDays(start, end) {
    var days = [];
    if (!start || !end || start < todayKey() || daysBetween(start, end) > 30) return days;
    var cur = parseDate(start);
    var last = parseDate(end);
    while (cur < last && days.length < 30) { days.push(dateKey(cur)); cur.setDate(cur.getDate() + 1); }
    return days;
  }

  /* ---------------- 步骤切换 ---------------- */
  var currentStep = 1;

  function updateStepUI() {
    document.querySelectorAll('.step-item').forEach(function (item) {
      var index = Number(item.dataset.stepItem);
      var dot = item.querySelector('.step-dot');
      var label = item.querySelector('.step-label');
      var active = index <= currentStep;
      dot.classList.toggle('bg-pine', active);
      dot.classList.toggle('text-cream', active);
      dot.classList.toggle('bg-sand', !active);
      dot.classList.toggle('text-ink/40', !active);
      dot.classList.toggle('border', !active);
      dot.classList.toggle('border-line', !active);
      label.classList.toggle('text-ink', active);
      label.classList.toggle('font-semibold', active);
      label.classList.toggle('text-ink/35', !active);
      label.classList.toggle('font-medium', !active);
    });
    document.querySelectorAll('.step-line').forEach(function (line, index) {
      var active = currentStep > index + 1;
      line.classList.toggle('bg-pine', active);
      line.classList.toggle('bg-line', !active);
    });
  }

  window.goToStep = function (step) {
    currentStep = step;
    document.querySelectorAll('.booking-step').forEach(function (panel) {
      panel.classList.toggle('hidden', panel.id !== 'step-' + step);
    });
    updateStepUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.continueToPayment = function () {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (!SH.isLogged()) { SH.requireLogin('booking.html' + location.search); return; }
    goToStep(3);
  };

  window.closeSuccessModal = function () {
    var modal = document.getElementById('successModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  function openSuccessModal() {
    var modal = document.getElementById('successModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  /* ---------------- 虚拟库存（按套餐 + 日期，仅本机演示） ---------------- */
  function stockSeed(key, id) {
    var hash = 0;
    var text = key + ':' + id;
    for (var i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 997;
    return 2 + (hash % 7);
  }

  function stockKey(day) { return 'sh_stock_' + (state.pkg ? state.pkg.id : 0) + '_' + day; }

  function getStock(day) {
    try {
      var stored = localStorage.getItem(stockKey(day));
      if (stored !== null) return Number(stored);
    } catch (err) { /* 忽略 */ }
    return stockSeed(day, state.pkg ? state.pkg.id : 0);
  }

  function takeStock(day) {
    var left = Math.max(0, getStock(day) - state.roomCount);
    try { localStorage.setItem(stockKey(day), String(left)); } catch (err) { /* 忽略 */ }
    return left;
  }

  /* ---------------- 退款档位 ---------------- */
  function refundFor(days) {
    if (days >= 3) return { label: '距出发 ≥3 天', rate: 1 };
    if (days >= 1) return { label: '距出发 1–2 天', rate: 0.5 };
    return { label: '出发当天', rate: 0 };
  }

  /* ---------------- 价格 ---------------- */
  function computeTotal() {
    if (!state.pkg) return 0;
    var pkgTotal = Number(state.pkg.price) * state.guests;
    var upgrade = 0;
    if (state.selectedRoom) {
      var base = state.rooms.length ? Number(state.rooms[0].price) : 0;
      upgrade = Math.max(0, Number(state.selectedRoom.price) - base) * state.nights * state.roomCount;
    }
    var addonTotal = state.selectedAddons.reduce(function (sum, a) { return sum + Number(a.price); }, 0);
    var ticketTotal = state.selectedTickets.reduce(function (sum, t) { return sum + Number(t.price) * state.guests; }, 0);
    var days = state.checkIn ? daysUntil(state.checkIn) : 0;
    state.discount = state.pkg && days >= 14 ? 200 : 0;
    state.total = Math.max(0, pkgTotal + upgrade + addonTotal + ticketTotal - state.discount);
    return { pkgTotal: pkgTotal, upgrade: upgrade, addonTotal: addonTotal, ticketTotal: ticketTotal, total: state.total };
  }

  function renderSummary() {
    if (!state.pkg) return;
    var sums = computeTotal();
    setText('summaryGuestCount', '× ' + state.guests);
    setText('packagePriceTotal', money(sums.pkgTotal));
    setText('roomUpgradePrice', money(sums.upgrade));
    setText('addonTotal', money(sums.addonTotal));
    setText('ticketTotal', money(sums.ticketTotal));
    setText('discountTotal', '- ' + money(state.discount));
    setText('addonNames', state.selectedAddons.length ? state.selectedAddons.map(function (a) { return a.name; }).join('、') : '暂未选择');
    setText('summaryTotal', money(sums.total));
    setText('payButtonAmount', money(sums.total));
    setText('summaryGuests', state.guests + ' 位成人 · ' + state.roomCount + ' 间房');
    setText('summaryRoom', state.selectedRoom ? state.selectedRoom.name : '标准房型');
    setText('summaryNights', state.nights + ' 晚');
    if (state.checkIn && state.checkOut) {
      setText('summaryDates', state.checkIn.replace(/-/g, '.') + ' - ' + state.checkOut.replace(/-/g, '.'));
    }
    setText('discountHint', state.discount > 0 ? '已使用早鸟优惠 ' + money(state.discount) : '提前 14 天以上预订可减 ¥200（当前不满足）');
  }

  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  /* ---------------- 库存与退款预览 ---------------- */
  function renderAvailability() {
    var board = document.getElementById('stockBoard');
    var days = splitDays(state.checkIn, state.checkOut);
    state.nights = days.length;
    renderRooms();
    setText('stockGuests', state.guests + ' 位');
    if (!days.length) {
      document.getElementById('nextStepButton').disabled = true;
      setText('stockStatus', '可选今天起的行程，入住时长为 1 至 30 晚。');
      board.innerHTML = '<p class="text-[10px] text-ink/45">请选择有效入住与退房日期（1 至 30 晚）。</p>';
      setText('summaryNights', '0 晚');
      renderSummary();
      updateRefundPreview();
      return;
    }
    var minStock = Infinity;
    var blockedDay = '';
    board.innerHTML = days.map(function (day) {
      var left = getStock(day);
      minStock = Math.min(minStock, left);
      if (left < state.roomCount && !blockedDay) blockedDay = day;
      var parts = day.split('-');
      var soldOut = left < state.roomCount;
      return '<div class="flex items-center justify-between rounded-xl border px-3 py-2 ' + (soldOut ? 'border-coral/40 bg-[#F8EAE4]' : 'border-line bg-white') + '">' +
        '<span class="text-[10px] ' + (soldOut ? 'text-coral' : 'text-ink/60') + '">' + Number(parts[1]) + ' 月 ' + Number(parts[2]) + ' 日' + (soldOut ? ' · 已订满' : '') + '</span>' +
        '<span class="text-[9px] font-semibold ' + (soldOut ? 'text-coral' : 'text-pine') + '">该日剩余 ' + left + ' 间</span></div>';
    }).join('');
    var status = document.getElementById('stockStatus');
    var nextBtn = document.getElementById('nextStepButton');
    if (blockedDay) {
      status.textContent = '所选日期中含已订满的房型，请更换入住日期后再继续。';
      status.className = 'flex items-start gap-2 rounded-[16px] border border-coral/40 bg-[#F8EAE4] px-4 py-3 text-[9px] leading-5 text-coral';
      nextBtn.disabled = true;
      nextBtn.className = 'flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-ink/20 px-7 text-[11px] font-semibold text-cream sm:w-auto';
    } else {
      status.textContent = '该日剩余 ' + minStock + ' 间，可继续预订；库存为虚拟库存，下单仅扣减虚拟库存。';
      status.className = 'flex items-start gap-2 rounded-[16px] border border-pine/20 bg-[#E7F0E8] px-4 py-3 text-[9px] leading-5 text-pine';
      nextBtn.disabled = false;
      nextBtn.className = 'flex h-11 w-full items-center justify-center gap-2 rounded-full bg-pine px-7 text-[11px] font-semibold text-cream transition hover:bg-ink sm:w-auto';
    }
    renderSummary();
    updateRefundPreview();
  }

  function updateRefundPreview() {
    var box = document.getElementById('refundPreview');
    if (!box || !state.pkg) return;
    var days = state.checkIn ? daysUntil(state.checkIn) : 0;
    var rule = refundFor(days);
    var amount = (Math.round(state.total * rule.rate * 100) / 100);
    box.innerHTML = '<p class="text-[10px] font-semibold text-ink">按出行日期试算（今天 ' + todayKey() + '）</p>' +
      '<p class="mt-1 text-[9px] leading-5 text-ink/55">距出发 ' + Math.max(days, 0) + ' 天 · ' + rule.label + ' · 可退 ' + Math.round(rule.rate * 100) + '% · 退款 ' + money(amount) + '</p>' +
      '<p class="mt-1 text-[8px] leading-4 text-ink/35">无真实支付、无真实资金流转，金额仅用于页面演示。</p>';
    document.querySelectorAll('[data-refund-tiers]').forEach(function (el) {
      el.textContent = days < 0 ? '所选出行日期已过去，按「出发当天」档位演示。' : '当前为「' + rule.label + '」档：可退 ' + Math.round(rule.rate * 100) + '%';
    });
  }

  /* ---------------- 渲染行程/门票/房型/体验 ---------------- */
  function renderPackage() {
    var pkg = state.pkg;
    var dest = state.destination || {};
    if (!pkg) {
      setText('packageTitle', '暂无可预订的行程');
      return;
    }
    var cover = document.getElementById('packageCover');
    if (cover && pkg.cover_image) cover.src = SH.img(pkg.cover_image);
    var asideCover = document.getElementById('asideCover');
    if (asideCover && (pkg.cover_image || dest.cover_image)) asideCover.src = SH.img(pkg.cover_image || dest.cover_image);

    setText('packageTitle', dest.name ? dest.name + ' ' + pkg.title : pkg.title);
    setText('packageSummary', pkg.includes || dest.summary || '');
    setText('packagePrice', money(pkg.price));
    setText('packageNo', '行程编号 ' + String(pkg.id).padStart(4, '0') + '-' + pkg.days + 'D');
    setText('asideRegion', (dest.region_label || '目的地') + ' · ' + (dest.name || ''));
    setText('asideTitle', pkg.title + ' · ' + pkg.days + ' 天');
    var crumb = document.getElementById('crumbDestination');
    if (crumb) { crumb.textContent = dest.name || '目的地'; crumb.href = 'destination-detail.html?id=' + (dest.id || ''); }
    document.title = '预订 ' + pkg.title + '｜山海行';
  }

  function renderTickets() {
    var host = document.getElementById('ticketGrid');
    if (!host) return;
    if (!state.tickets.length) {
      host.innerHTML = '<p class="text-[9px] text-ink/40">该目的地暂无需加购的门票。</p>';
      return;
    }
    host.innerHTML = state.tickets.map(function (t) {
      return '<label class="flex cursor-pointer items-start gap-2 rounded-xl border border-line bg-white p-3 has-[:checked]:border-pine">' +
        '<input class="ticket-option mt-0.5 h-3.5 w-3.5 accent-[#0E5A52]" data-ticket="' + t.id + '" type="checkbox">' +
        '<span class="min-w-0 flex-1"><span class="block text-[10px] font-semibold">' + SH.esc(t.name) + '</span>' +
        '<span class="mt-0.5 block text-[8px] text-ink/40">' + SH.esc(t.ticket_type || '标准票') + ' · 按人计</span></span>' +
        '<span class="text-[9px] font-semibold text-pine">' + money(t.price) + '</span></label>';
    }).join('');
    host.querySelectorAll('[data-ticket]').forEach(function (input) {
      input.addEventListener('change', function () {
        var id = Number(input.dataset.ticket);
        state.selectedTickets = state.tickets.filter(function (t) {
          var node = host.querySelector('[data-ticket="' + t.id + '"]');
          return node && node.checked;
        });
        void id;
        renderSummary();
      });
    });
  }

  function renderRooms() {
    var host = document.getElementById('roomList');
    if (!host) return;
    if (!state.rooms.length) {
      host.innerHTML = '<p class="text-[9px] text-ink/40">该城市暂无房型数据，将按套餐标准房安排。</p>';
      return;
    }
    var base = Number(state.rooms[0].price);
    state.selectedRoom = state.selectedRoom || state.rooms[0];
    host.innerHTML = state.rooms.map(function (room, index) {
      var upgrade = Math.max(0, Number(room.price) - base) * state.nights * state.roomCount;
      var active = room.id === state.selectedRoom.id;
      return '<label class="room-option flex cursor-pointer items-center gap-4 rounded-[20px] border-' + (active ? '2 border-pine bg-[#FBF8F1]' : ' border-line bg-white') + ' p-3 transition" data-room="' + room.id + '">' +
        '<input ' + (active ? 'checked="" ' : '') + 'class="sr-only" name="room" type="radio" value="' + room.id + '">' +
        '<div class="h-20 w-24 shrink-0 overflow-hidden rounded-[14px] bg-[#B3A58D]"></div>' +
        '<div class="min-w-0 flex-1"><div class="flex items-center gap-2"><h3 class="text-[12px] font-semibold">' + SH.esc(room.name) + '</h3>' +
        (index === 0 ? '<span class="rounded bg-[#E7F0E8] px-1.5 py-0.5 text-[7px] text-pine">推荐</span>' : '') + '</div>' +
        '<p class="mt-1 text-[9px] text-ink/40">可住 ' + (room.capacity || 2) + ' 人 · ' + (room.breakfast ? '含早餐' : '不含早餐') + ' · 剩余 ' + (room.stock || 0) + ' 间</p>' +
        '<p class="mt-1.5 text-[8px] text-ink/35">' + money(room.price) + ' / 晚</p></div>' +
        '<div class="shrink-0 text-right"><p class="text-[9px] text-ink/35">' + (index === 0 ? '已含在套餐' : state.nights + ' 晚升级') + '</p>' +
        '<p class="mt-1 text-[11px] font-semibold text-pine">+ ' + money(upgrade) + '</p></div></label>';
    }).join('');
    host.querySelectorAll('[data-room]').forEach(function (label) {
      label.addEventListener('click', function () {
        state.selectedRoom = state.rooms.find(function (r) { return r.id === Number(label.dataset.room); }) || state.rooms[0];
        host.querySelectorAll('[data-room]').forEach(function (node) {
          var isActive = node === label;
          node.className = 'room-option flex cursor-pointer items-center gap-4 rounded-[20px] p-3 transition ' +
            (isActive ? 'border-2 border-pine bg-[#FBF8F1]' : 'border border-line bg-white hover:border-pine/40');
        });
        renderSummary();
      });
    });
  }

  function renderAddons() {
    var host = document.getElementById('addonGrid');
    if (!host) return;
    if (!state.addons.length) {
      host.innerHTML = '<p class="text-[9px] text-ink/40">暂无附加体验。</p>';
      return;
    }
    var icons = ['mdi:car-estate', 'mdi:camera-outline', 'mdi:bike', 'mdi:food-apple-outline'];
    host.innerHTML = state.addons.map(function (addon, index) {
      return '<label class="addon-card cursor-pointer rounded-[18px] border border-line bg-white p-4 transition hover:border-pine/40">' +
        '<div class="flex items-start justify-between gap-2"><span class="grid h-8 w-8 place-items-center rounded-full bg-sand text-pine"><iconify-icon class="text-[18px]" icon="' + icons[index % icons.length] + '"></iconify-icon></span>' +
        '<input class="addon-input mt-0.5 h-3.5 w-3.5 accent-[#0E5A52]" data-addon="' + addon.id + '" type="checkbox"></div>' +
        '<h3 class="mt-3 text-[11px] font-semibold">' + SH.esc(addon.name) + '</h3>' +
        '<p class="mt-1 text-[8px] leading-4 text-ink/40">' + SH.esc(addon.description || '') + '</p>' +
        '<p class="mt-2 text-[10px] font-semibold text-pine">+ ' + money(addon.price) + '</p></label>';
    }).join('');
    host.querySelectorAll('[data-addon]').forEach(function (input) {
      input.addEventListener('change', function () {
        state.selectedAddons = state.addons.filter(function (a) {
          var node = host.querySelector('[data-addon="' + a.id + '"]');
          return node && node.checked;
        });
        renderSummary();
      });
    });
  }

  /* ---------------- 表单 → 订单 ---------------- */
  function travelerInfo() {
    return {
      name: (document.getElementById('travelerName') || {}).value || '',
      phone: (document.getElementById('travelerPhone') || {}).value || '',
      email: (document.getElementById('travelerEmail') || {}).value || '',
      idNo: (document.getElementById('travelerId') || {}).value || ''
    };
  }

  function paymentMethod() {
    var input = document.querySelector('input[name="payment"]:checked');
    var value = input ? input.value : 'alipay';
    return { alipay: 'mock-alipay', wechat: 'mock-wechat', card: 'mock-card' }[value] || 'mock-alipay';
  }

  var attempts = new Map();
  var submitting = false;

  async function checkoutAttempt(body) {
    var fingerprint = JSON.stringify([SH.user() && SH.user().id, body]);
    var cacheName = null;
    if (crypto.subtle) {
      var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fingerprint));
      cacheName = 'sh_checkout_' + hex(new Uint8Array(digest));
    }
    var key = attempts.get(fingerprint);
    try { if (!key && cacheName) key = sessionStorage.getItem(cacheName); } catch (_) {}
    if (!key) key = hex(crypto.getRandomValues(new Uint8Array(16)));
    attempts.set(fingerprint, key);
    try { if (cacheName) sessionStorage.setItem(cacheName, key); } catch (_) {}
    return { key: key, clear: function () {
      attempts.delete(fingerprint);
      try { if (cacheName) sessionStorage.removeItem(cacheName); } catch (_) {}
    }};
  }

  function hex(bytes) {
    return Array.from(bytes, function (value) { return value.toString(16).padStart(2, '0'); }).join('');
  }

  window.confirmPayment = async function () {
    if (submitting) return;
    if (!SH.isLogged()) { SH.requireLogin('booking.html' + location.search); return; }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (!state.pkg) { SH.toast('行程数据尚未载入，请刷新页面', 'error'); return; }
    var days = splitDays(state.checkIn, state.checkOut);
    if (!days.length) { goToStep(1); renderAvailability(); SH.toast('退房日期需晚于入住日期', 'warn'); return; }
    if (days.some(function (day) { return getStock(day) < state.roomCount; })) {
      goToStep(1); renderAvailability(); SH.toast('所选日期已订满，无法下单', 'warn'); return;
    }

    var button = document.querySelector('#step-3 button[onclick="confirmPayment()"]');
    submitting = true;
    if (button) { button.disabled = true; button.style.opacity = '.6'; }

    var info = travelerInfo();
    var items = [{ itemType: 'package', itemId: state.pkg.id }];
    if (state.selectedRoom) items.push({ itemType: 'room', itemId: state.selectedRoom.id });
    state.selectedTickets.forEach(function (t) { items.push({ itemType: 'ticket', itemId: t.id }); });
    state.selectedAddons.forEach(function (a) { items.push({ itemType: 'addon', itemId: a.id }); });

    try {
      var payload = {
        orderType: 'package',
        destinationId: state.destination ? state.destination.id : null,
        title: (state.destination ? state.destination.name + ' ' : '') + state.pkg.title,
        checkIn: state.checkIn,
        checkOut: state.checkOut,
        guests: state.guests,
        roomCount: state.roomCount,
        items: items,
        contactName: info.name,
        contactPhone: info.phone,
        remark: null
      };
      var attempt = await checkoutAttempt(payload);
      payload.requestKey = attempt.key;
      var order = await SH.API.createOrder(payload);
      if (order.status !== 'paid' && order.status !== 'pending') {
        attempt.clear();
        throw new Error('原订单已关闭，请重新确认行程。');
      }
      var paid = order.status === 'paid' ? order : await SH.API.payOrder(order.id, paymentMethod());

      days.forEach(function (day) { takeStock(day); });

      var refundDays = daysUntil(state.checkIn);
      var rule = refundFor(refundDays);
      setText('orderNoValue', order.order_no);
      setText('successCheckin', state.checkIn.replace(/-/g, '.') + ' - ' + state.checkOut.slice(5).replace('-', '.'));
      setText('successGuests', state.guests + ' 位成人 · ' + state.nights + ' 晚');
      setText('successStock', '该日剩余 ' + getStock(state.checkIn) + ' 间（虚拟库存已扣减）');
      setText('orderRefundText', '距出发 ' + Math.max(refundDays, 0) + ' 天，可退 ' + Math.round(rule.rate * 100) + '%，退款 ' + money(Math.round(Number(paid.amount) * rule.rate * 100) / 100));
      setText('modalTotal', money(paid.amount));
      var note = document.getElementById('modalPayNote');
      if (note) note.textContent = '模拟支付完成（' + (paid.pay_method || 'mock-alipay') + '），订单状态：已支付 · 未发生任何真实资金往来。';
      renderAvailability();
      openSuccessModal();
      attempt.clear();
    } catch (err) {
      SH.toast(err.message, 'error');
    } finally {
      submitting = false;
      if (button) { button.disabled = false; button.style.opacity = ''; }
    }
  };

  /* ---------------- 初始化 ---------------- */
  function initDates() {
    var checkin = SH.query('checkin');
    var tomorrow = parseDate(todayKey());
    tomorrow.setDate(tomorrow.getDate() + 1);
    var valid = /^\d{4}-\d{2}-\d{2}$/.test(checkin || '') && dateKey(parseDate(checkin)) === checkin && checkin >= todayKey();
    var start = valid ? checkin : dateKey(tomorrow);
    dateInputs[0].min = todayKey();
    var startDate = parseDate(start);
    var endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + (state.pkg && state.pkg.days > 1 ? state.pkg.days - 1 : 2));
    dateInputs[0].value = start;
    dateInputs[1].value = dateKey(endDate);
    state.checkIn = dateInputs[0].value;
    state.checkOut = dateInputs[1].value;
  }

  dateInputs.forEach(function (input) {
    input.addEventListener('change', function () {
      if (dateInputs[0].value) {
        var end = parseDate(dateInputs[0].value);
        end.setDate(end.getDate() + (state.pkg && state.pkg.days > 1 ? state.pkg.days - 1 : 2));
        var endKey = dateKey(end);
        if (dateInputs[1].value !== endKey && dateInputs[1].value <= dateInputs[0].value) dateInputs[1].value = endKey;
      }
      state.checkIn = dateInputs[0].value;
      state.checkOut = dateInputs[1].value;
      renderAvailability();
    });
  });

  document.querySelectorAll('[data-refund-days]').forEach(function (button) {
    button.addEventListener('click', function () {
      var end = parseDate(todayKey());
      end.setDate(end.getDate() + Number(button.dataset.refundDays));
      dateInputs[0].value = dateKey(end);
      end.setDate(end.getDate() + 2);
      dateInputs[1].value = dateKey(end);
      state.checkIn = dateInputs[0].value;
      state.checkOut = dateInputs[1].value;
      document.querySelectorAll('[data-refund-days]').forEach(function (item) {
        var active = item === button;
        item.classList.toggle('bg-pine', active);
        item.classList.toggle('text-cream', active);
        item.classList.toggle('border-pine', active);
        item.classList.toggle('bg-white', !active);
        item.classList.toggle('text-ink/60', !active);
      });
      renderAvailability();
    });
  });

  document.getElementById('roomCount').addEventListener('change', function (event) {
    state.roomCount = Number(event.target.value);
    renderAvailability();
    renderSummary();
  });
  if (guestSelect) {
    guestSelect.addEventListener('change', function () {
      state.guests = Number(guestSelect.value) || 1;
      renderAvailability();
    });
  }

  var nextButton = document.getElementById('nextStepButton');
  if (nextButton) {
    nextButton.addEventListener('click', function () {
      if (nextButton.disabled) { SH.toast('所选日期已订满，请更换入住日期', 'warn'); return; }
      if (state.checkIn && daysUntil(state.checkIn) < 0) { SH.toast('入住日期不能早于今天', 'warn'); return; }
      goToStep(2);
    });
  }

  var invoice = document.getElementById('invoiceCheck');
  if (invoice) {
    invoice.addEventListener('change', function () {
      var fields = document.getElementById('invoiceFields');
      fields.classList.toggle('hidden', !invoice.checked);
      fields.classList.toggle('grid', invoice.checked);
    });
  }

  document.querySelectorAll('.payment-option').forEach(function (option) {
    option.addEventListener('click', function () {
      document.querySelectorAll('.payment-option').forEach(function (node) {
        node.className = 'payment-option flex cursor-pointer items-center gap-4 rounded-[16px] p-4 ' +
          (node === option ? 'border-2 border-pine bg-[#FBF8F1]' : 'border border-line bg-white');
      });
    });
  });

  var modal = document.getElementById('successModal');
  if (modal) {
    modal.addEventListener('click', function (event) { if (event.target === modal) window.closeSuccessModal(); });
  }

  async function boot() {
    updateStepUI();
    try {
      var catalog = await SH.API.catalog();
      state.catalog = catalog;
      var destinationId = Number(SH.query('destinationId')) || null;
      var packageId = Number(SH.query('packageId')) || null;
      var packages = catalog.packages || [];
      var pkg = packageId ? packages.find(function (p) { return p.id === packageId; }) : null;
      if (!pkg && destinationId) pkg = packages.find(function (p) { return p.destination_id === destinationId; });
      if (!pkg) pkg = packages[0];
      state.pkg = pkg || null;

      if (state.pkg) {
        state.destination = (catalog.destinations || []).find(function (d) { return d.id === state.pkg.destination_id; }) || null;
        state.tickets = (catalog.tickets || []).filter(function (t) { return t.destination_id === state.pkg.destination_id; });
        var hotels = (catalog.hotels || []).filter(function (h) { return state.destination && h.city === state.destination.city; });
        var hotelIds = hotels.map(function (h) { return h.id; });
        state.rooms = (catalog.rooms || []).filter(function (r) { return hotelIds.indexOf(r.hotel_id) >= 0; })
          .sort(function (a, b) { return Number(a.price) - Number(b.price); })
          .slice(0, 3);
        state.addons = (catalog.addons || []).slice(0, 4);
      }

      renderPackage();
      renderTickets();
      renderRooms();
      renderAddons();
      initDates();
      renderAvailability();
    } catch (err) {
      SH.toast('预订数据加载失败：' + err.message, 'error');
    }
  }

  boot();
})();
