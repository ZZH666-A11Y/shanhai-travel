/* booking.html —— 三步预订：套餐/房型/门票/体验来自 MySQL，支付为纯模拟
 * 2026-12 修复：日期默认不再写死过去时间（U23）；房型按城市前缀匹配（U24）；
 * 房间数/人数可选（U27/U29）；保险按人数×晚数（U32）；门票按张数（U19）；
 * 金额与库存以服务端为准（X1/X3/U33/U50）。
 */
(function () {
  var state = {
    catalog: null,
    destination: null,
    pkg: null,
    tickets: [],
    rooms: [],
    addons: [],
    guests: 2,
    rooms1: 1,
    selectedRoom: null,
    selectedTickets: [], // [{ ticket, quantity }]
    selectedAddons: [],
    nights: 2,
    checkIn: '',
    checkOut: '',
    discount: 0,
    total: 0
  };

  var dateInputs = Array.prototype.slice.call(document.querySelectorAll('.booking-date'));
  var guestSelect = document.getElementById('guestSelect');
  var roomSelect = document.getElementById('roomCountSelect');
  var form = document.getElementById('travelerForm');

  function money(n) { return SH.money(n); }
  function pad(v) { return String(v).padStart(2, '0'); }
  function parseDate(key) {
    var p = String(key).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayKey() { return dateKey(new Date()); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function daysUntil(key) { return daysBetween(todayKey(), key); }
  function cityOf(name) { return String(name || '').split('·')[0].trim(); }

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

  /* ---------------- 退款档位 ---------------- */
  function refundFor(days) {
    if (days >= 3) return { label: '距出发 ≥3 天', rate: 1 };
    if (days >= 1) return { label: '距出发 1–2 天', rate: 0.5 };
    return { label: '出发当天', rate: 0 };
  }

  /* ---------------- 价格 ---------------- */
  function roomBase() {
    if (!state.rooms.length) return 0;
    return Math.min.apply(null, state.rooms.map(function (r) { return Number(r.price); }));
  }

  function addonQuantity(addon) {
    var unit = String(addon.unit || '');
    if (unit.indexOf('人/天') >= 0 || unit.indexOf('人／天') >= 0) return state.guests * Math.max(1, state.nights);
    if (unit === '人') return state.guests;
    return 1;
  }

  function computeTotal() {
    if (!state.pkg) return { pkgTotal: 0, upgrade: 0, addonTotal: 0, ticketTotal: 0, total: 0 };
    var pkgTotal = Number(state.pkg.price) * state.guests;
    var upgrade = 0;
    if (state.selectedRoom) {
      upgrade = Math.max(0, Number(state.selectedRoom.price) - roomBase()) * state.nights * state.rooms1;
    }
    var addonTotal = state.selectedAddons.reduce(function (sum, a) {
      return sum + Number(a.price) * addonQuantity(a);
    }, 0);
    var ticketTotal = state.selectedTickets.reduce(function (sum, row) {
      return sum + Number(row.ticket.price) * row.quantity;
    }, 0);
    var days = state.checkIn ? daysUntil(state.checkIn) : 0;
    state.discount = days >= 14 ? 200 : 0;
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
    setText('modalTotal', money(sums.total));
    setText('summaryGuests', state.guests + ' 位成人 · ' + state.rooms1 + ' 间房');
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

  /* ---------------- 房态（服务端库存，U33） ---------------- */
  function renderAvailability() {
    var board = document.getElementById('stockBoard');
    var status = document.getElementById('stockStatus');
    var nextBtn = document.getElementById('nextStepButton');
    if (!board) return;

    state.nights = (state.checkIn && state.checkOut) ? daysBetween(state.checkIn, state.checkOut) : 0;
    if (state.nights <= 0) {
      board.innerHTML = '<p class="text-[10px] text-ink/45">退房日期需晚于入住日期，请重新选择。</p>';
      if (status) status.textContent = '请选择正确的入住与退房日期。';
      if (nextBtn) nextBtn.disabled = true;
      renderSummary();
      updateRefundPreview();
      return;
    }

    if (!state.selectedRoom) {
      board.innerHTML = '<p class="text-[10px] text-ink/45">该目的地暂无可订房型，可先按套餐标准房安排。</p>';
      if (status) {
        status.textContent = '房型库存由服务端统一管理，下单时锁定；如不足会提示更换日期。';
        status.className = 'flex items-start gap-2 rounded-[16px] border border-pine/20 bg-[#E7F0E8] px-4 py-3 text-[9px] leading-5 text-pine';
      }
      if (nextBtn) nextBtn.disabled = false;
      renderSummary();
      updateRefundPreview();
      return;
    }

    var stock = Number(state.selectedRoom.stock || 0);
    var enough = stock >= state.rooms1;
    board.innerHTML =
      '<div class="flex items-center justify-between rounded-xl border px-3 py-2 ' + (enough ? 'border-line bg-white' : 'border-coral/40 bg-[#F8EAE4]') + '">' +
      '<span class="text-[10px] text-ink/60">' + SH.esc(state.selectedRoom.name) + '</span>' +
      '<span class="text-[9px] font-semibold ' + (enough ? 'text-pine' : 'text-coral') + '">剩余 ' + stock + ' 间 · 需 ' + state.rooms1 + ' 间</span>' +
      '</div>';

    if (status) {
      status.textContent = enough
        ? '库存由服务端统一扣减，下单时才会锁定；取消订单会自动恢复库存。'
        : '所选房型库存不足，请减少房间数或更换房型。';
      status.className = 'flex items-start gap-2 rounded-[16px] border px-4 py-3 text-[9px] leading-5 ' +
        (enough ? 'border-pine/20 bg-[#E7F0E8] text-pine' : 'border-coral/40 bg-[#F8EAE4] text-coral');
    }
    if (nextBtn) {
      nextBtn.disabled = !enough;
      nextBtn.className = 'flex h-11 w-full items-center justify-center gap-2 rounded-full px-7 text-[11px] font-semibold text-cream sm:w-auto ' +
        (enough ? 'bg-pine transition hover:bg-ink' : 'cursor-not-allowed bg-ink/20');
    }
    renderSummary();
    updateRefundPreview();
  }

  function updateRefundPreview() {
    var box = document.getElementById('refundPreview');
    if (!box || !state.pkg) return;
    var days = state.checkIn ? daysUntil(state.checkIn) : 0;
    var rule = refundFor(days);
    var amount = Math.floor(state.total * rule.rate);
    box.innerHTML = '<p class="text-[10px] font-semibold text-ink">按出行日期试算（今天 ' + todayKey() + '）</p>' +
      '<p class="mt-1 text-[9px] leading-5 text-ink/55">距出发 ' + Math.max(days, 0) + ' 天 · ' + rule.label + ' · 可退 ' + Math.round(rule.rate * 100) + '% · 退款 ' + money(amount) + '</p>' +
      '<p class="mt-1 text-[8px] leading-4 text-ink/35">无真实支付、无真实资金流转，金额仅用于页面演示。</p>';
    document.querySelectorAll('[data-refund-tiers]').forEach(function (el) {
      el.textContent = days < 0 ? '所选出行日期已过去，请重新选择。' : '当前为「' + rule.label + '」档：可退 ' + Math.round(rule.rate * 100) + '%';
    });
  }

  /* ---------------- 渲染行程/门票/房型/体验 ---------------- */
  function renderPackage() {
    var pkg = state.pkg;
    var dest = state.destination || {};
    if (!pkg) {
      setText('packageTitle', '该目的地暂未开放套餐预订');
      setText('packageSummary', '可以先浏览目的地详情或攻略，选择其他目的地。');
      setText('packagePrice', '—');
      setText('packageNo', '暂无可订行程');
      setText('summaryTotal', money(0));
      setText('payButtonAmount', money(0));
      return;
    }
    var cover = document.getElementById('packageCover');
    if (cover && pkg.cover_image) cover.src = SH.img(pkg.cover_image);
    var asideCover = document.getElementById('asideCover');
    if (asideCover && (pkg.cover_image || dest.cover_image)) asideCover.src = SH.img(pkg.cover_image || dest.cover_image);

    var city = cityOf(dest.name);
    var title = String(pkg.title || '');
    setText('packageTitle', city && title.indexOf(city) < 0 ? city + ' · ' + title : title);
    setText('packageSummary', pkg.includes || dest.summary || '');
    setText('packagePrice', money(pkg.price));
    var dayCount = (String(pkg.days || '').match(/\d+/) || ['3'])[0];
    setText('packageNo', '行程编号 ' + String(pkg.id).padStart(4, '0') + '-' + dayCount + 'D');
    setText('asideRegion', (dest.region_label || '目的地') + ' · ' + (dest.name || ''));
    setText('asideTitle', pkg.title);
    var crumb = document.getElementById('crumbDestination');
    if (crumb) { crumb.textContent = dest.name || '目的地'; crumb.href = 'destination-detail.html?id=' + (dest.id || ''); }
    var ticketLink = document.getElementById('ticketRuleLink');
    if (ticketLink && dest.id) ticketLink.href = 'destination-detail.html?id=' + dest.id + '#tickets';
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
      return '<div class="rounded-xl border border-line bg-white p-3">' +
        '<label class="flex cursor-pointer items-start gap-2">' +
        '<input class="ticket-option mt-0.5 h-3.5 w-3.5 accent-[#0E5A52]" data-ticket="' + t.id + '" type="checkbox">' +
        '<span class="min-w-0 flex-1"><span class="block text-[10px] font-semibold">' + SH.esc(t.name) + '</span>' +
        '<span class="mt-0.5 block text-[8px] text-ink/40">' + SH.esc(t.ticket_type || '标准票') + ' · 剩余 ' + Number(t.stock || 0) + ' 张</span></span>' +
        '<span class="text-[9px] font-semibold text-pine">' + money(t.price) + '</span></label>' +
        '<div class="mt-2 flex items-center justify-end gap-2 text-[9px] text-ink/45">张数' +
        '<input class="ticket-qty h-7 w-14 rounded-lg border border-line px-2 text-right text-[10px] outline-none focus:border-pine" data-qty="' + t.id + '" disabled min="1" max="10" type="number" value="1"></div>' +
        '</div>';
    }).join('');

    function sync() {
      state.selectedTickets = [];
      host.querySelectorAll('[data-ticket]').forEach(function (input) {
        var id = Number(input.dataset.ticket);
        var ticket = state.tickets.find(function (t) { return t.id === id; });
        var qtyInput = host.querySelector('[data-qty="' + id + '"]');
        if (!ticket) return;
        qtyInput.disabled = !input.checked;
        if (input.checked) {
          var qty = Math.max(1, Math.min(10, Number(qtyInput.value) || 1));
          qtyInput.value = qty;
          state.selectedTickets.push({ ticket: ticket, quantity: qty });
        }
      });
      renderSummary();
    }
    host.querySelectorAll('[data-ticket]').forEach(function (input) { input.addEventListener('change', sync); });
    host.querySelectorAll('[data-qty]').forEach(function (input) { input.addEventListener('change', sync); });

    /* 从详情页带着已选门票跳过来时，恢复勾选与张数（U20） */
    var raw = SH.query('tickets');
    if (raw) {
      String(raw).split(',').forEach(function (pair) {
        var parts = String(pair).split(':');
        var id = Number(parts[0]);
        var qty = Math.max(1, Math.min(10, Number(parts[1]) || 1));
        var box = host.querySelector('[data-ticket="' + id + '"]');
        var qtyInput = host.querySelector('[data-qty="' + id + '"]');
        if (!box) return;
        box.checked = true;
        if (qtyInput) qtyInput.value = String(qty);
      });
      sync();
    }
  }

  function renderRooms() {
    var host = document.getElementById('roomList');
    if (!host) return;
    if (!state.rooms.length) {
      state.selectedRoom = null;
      host.innerHTML = '<p class="text-[9px] text-ink/40">该目的地暂未录入房型，将按套餐标准房安排。</p>';
      return;
    }
    var base = roomBase();
    state.selectedRoom = state.selectedRoom && state.rooms.some(function (r) { return r.id === state.selectedRoom.id; })
      ? state.selectedRoom
      : state.rooms[0];

    host.innerHTML = state.rooms.map(function (room) {
      var upgrade = Math.max(0, Number(room.price) - base) * (state.nights || 1) * state.rooms1;
      var active = state.selectedRoom && room.id === state.selectedRoom.id;
      return '<label class="room-option flex cursor-pointer items-center gap-4 rounded-[20px] border-' + (active ? '2 border-pine bg-[#FBF8F1]' : ' border-line bg-white') + ' p-3 transition" data-room="' + room.id + '">' +
        '<input ' + (active ? 'checked="" ' : '') + 'class="sr-only" name="room" type="radio" value="' + room.id + '">' +
        '<div class="h-20 w-24 shrink-0 overflow-hidden rounded-[14px] bg-[#B3A58D]"></div>' +
        '<div class="min-w-0 flex-1"><div class="flex items-center gap-2"><h3 class="text-[12px] font-semibold">' + SH.esc(room.name) + '</h3>' +
        (room.id === state.rooms[0].id ? '<span class="rounded bg-[#E7F0E8] px-1.5 py-0.5 text-[7px] text-pine">最低价</span>' : '') + '</div>' +
        '<p class="mt-1 text-[9px] text-ink/40">可住 ' + (room.capacity || 2) + ' 人 · ' + (room.breakfast ? '含早餐' : '不含早餐') + ' · 剩余 ' + Number(room.stock || 0) + ' 间</p>' +
        '<p class="mt-1.5 text-[8px] text-ink/35">' + money(room.price) + ' / 晚</p></div>' +
        '<div class="shrink-0 text-right"><p class="text-[9px] text-ink/35">' + (upgrade > 0 ? state.nights + ' 晚 × ' + state.rooms1 + ' 间升级' : '已含在套餐') + '</p>' +
        '<p class="mt-1 text-[11px] font-semibold text-pine">+ ' + money(upgrade) + '</p></div></label>';
    }).join('');

    host.querySelectorAll('[data-room]').forEach(function (label) {
      label.addEventListener('click', function () {
        state.selectedRoom = state.rooms.find(function (r) { return r.id === Number(label.dataset.room); }) || state.rooms[0];
        renderRooms();
        renderAvailability();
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
      var qty = addonQuantity(addon);
      var unitText = String(addon.unit || '') === '人' ? ' × ' + state.guests + ' 人'
        : (String(addon.unit || '').indexOf('人/天') >= 0 ? ' × ' + state.guests + ' 人 × ' + state.nights + ' 天' : '');
      return '<label class="addon-card cursor-pointer rounded-[18px] border border-line bg-white p-4 transition hover:border-pine/40">' +
        '<div class="flex items-start justify-between gap-2"><span class="grid h-8 w-8 place-items-center rounded-full bg-sand text-pine"><iconify-icon class="text-[18px]" icon="' + icons[index % icons.length] + '"></iconify-icon></span>' +
        '<input class="addon-input mt-0.5 h-3.5 w-3.5 accent-[#0E5A52]" data-addon="' + addon.id + '" type="checkbox"></div>' +
        '<h3 class="mt-3 text-[11px] font-semibold">' + SH.esc(addon.name) + '</h3>' +
        '<p class="mt-1 text-[8px] leading-4 text-ink/40">' + SH.esc(addon.description || '') + '</p>' +
        '<p class="mt-2 text-[10px] font-semibold text-pine">+ ' + money(Number(addon.price) * qty) + unitText + '</p></label>';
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

  window.confirmPayment = async function () {
    if (!SH.isLogged()) { SH.requireLogin('booking.html' + location.search); return; }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (!state.pkg) { SH.toast('该目的地暂未开放套餐预订', 'warn'); return; }
    if (state.nights <= 0) { goToStep(1); renderAvailability(); SH.toast('退房日期需晚于入住日期', 'warn'); return; }
    if (state.checkIn < todayKey()) { goToStep(1); SH.toast('入住日期不能早于今天', 'warn'); return; }

    var button = document.querySelector('#step-3 button[onclick="confirmPayment()"]');
    if (button) { button.disabled = true; button.style.opacity = '.6'; }

    var info = travelerInfo();
    var items = [{ itemType: 'package', itemId: state.pkg.id }];
    if (state.selectedRoom && Number(state.selectedRoom.price) > roomBase()) {
      items.push({ itemType: 'room', itemId: state.selectedRoom.id });
    }
    state.selectedTickets.forEach(function (row) {
      items.push({ itemType: 'ticket', itemId: row.ticket.id, quantity: row.quantity });
    });
    state.selectedAddons.forEach(function (a) {
      items.push({ itemType: 'addon', itemId: a.id });
    });

    try {
      var order = await SH.API.createOrder({
        orderType: 'package',
        destinationId: state.destination ? state.destination.id : null,
        checkIn: state.checkIn,
        checkOut: state.checkOut,
        guests: state.guests,
        rooms: state.rooms1,
        items: items,
        contactName: info.name,
        contactPhone: info.phone,
        contactEmail: info.email,
        contactId: info.idNo
      });
      var paid = await SH.API.payOrder(order.id, paymentMethod());

      // 服务端已扣库存，这里同步本地展示（不写 localStorage）
      if (state.selectedRoom && Number(state.selectedRoom.price) > roomBase()) {
        state.selectedRoom.stock = Math.max(0, Number(state.selectedRoom.stock || 0) - state.rooms1);
      }

      var refundDays = daysUntil(state.checkIn);
      var rule = refundFor(refundDays);
      setText('orderNoValue', order.order_no);
      setText('successCheckin', state.checkIn.replace(/-/g, '.') + ' - ' + state.checkOut.slice(5).replace('-', '.'));
      setText('successGuests', state.guests + ' 位成人 · ' + state.nights + ' 晚 · ' + state.rooms1 + ' 间房');
      setText('successStock', '库存已由服务端锁定' + (state.selectedRoom ? '，' + state.selectedRoom.name + ' 剩余 ' + state.selectedRoom.stock + ' 间' : ''));
      setText('orderRefundText', '距出发 ' + Math.max(refundDays, 0) + ' 天，可退 ' + Math.round(rule.rate * 100) + '%，退款 ' + money(Math.floor(paid.amount * rule.rate)));
      setText('modalTotal', money(paid.amount));
      var note = document.getElementById('modalPayNote');
      if (note) note.textContent = '模拟支付完成（' + (paid.pay_method || 'mock-alipay') + '），订单状态：已支付 · 未发生任何真实资金往来。';
      renderRooms();
      renderAvailability();
      openSuccessModal();
    } catch (err) {
      SH.toast(err.message, 'error');
    } finally {
      if (button) { button.disabled = false; button.style.opacity = ''; }
    }
  };

  /* ---------------- 初始化 ---------------- */
  function initDates() {
    var today = new Date();
    var minKey = dateKey(today);
    dateInputs.forEach(function (input) { input.min = minKey; });

    var wanted = SH.query('checkin') || SH.query('checkIn');
    var start;
    if (/^\d{4}-\d{2}-\d{2}$/.test(wanted || '') && wanted >= minKey) {
      start = wanted;
    } else {
      var soon = new Date(today);
      soon.setDate(soon.getDate() + 9);
      start = dateKey(soon);
    }
    var startDate = parseDate(start);
    var nights = state.pkg && state.pkg.days > 1 ? Number(state.pkg.days) - 1 : 2;
    var endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + nights);

    dateInputs[0].value = start;
    dateInputs[1].value = dateKey(endDate);
    dateInputs[1].min = dateKey(new Date(startDate.getTime() + 86400000));
    state.checkIn = dateInputs[0].value;
    state.checkOut = dateInputs[1].value;
    state.nights = nights;
  }

  dateInputs.forEach(function (input) {
    input.addEventListener('change', function () {
      if (dateInputs[0].value) {
        dateInputs[1].min = dateKey(new Date(parseDate(dateInputs[0].value).getTime() + 86400000));
        if (!dateInputs[1].value || dateInputs[1].value <= dateInputs[0].value) {
          var end = parseDate(dateInputs[0].value);
          end.setDate(end.getDate() + (state.pkg && state.pkg.days > 1 ? Number(state.pkg.days) - 1 : 2));
          dateInputs[1].value = dateKey(end);
        }
      }
      state.checkIn = dateInputs[0].value;
      state.checkOut = dateInputs[1].value;
      renderRooms();
      renderAvailability();
    });
  });

  if (guestSelect) {
    guestSelect.addEventListener('change', function () {
      state.guests = Number(guestSelect.value) || 1;
      renderAddons();
      renderRooms();
      renderAvailability();
    });
  }

  if (roomSelect) {
    roomSelect.addEventListener('change', function () {
      state.rooms1 = Number(roomSelect.value) || 1;
      renderRooms();
      renderAvailability();
    });
  }

  var nextButton = document.getElementById('nextStepButton');
  if (nextButton) {
    nextButton.addEventListener('click', function () {
      if (nextButton.disabled) { SH.toast('所选房型库存不足，请调整日期或房间数', 'warn'); return; }
      if (state.nights <= 0) { SH.toast('退房日期需晚于入住日期', 'warn'); return; }
      if (state.checkIn < todayKey()) { SH.toast('入住日期不能早于今天', 'warn'); return; }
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
    var guestsParam = Number(SH.query('guests'));
    if (guestsParam >= 1 && guestsParam <= 8) {
      state.guests = guestsParam;
      if (guestSelect) guestSelect.value = String(guestsParam);
    }
    try {
      var catalog = await SH.API.catalog();
      state.catalog = catalog;
      var destinationId = Number(SH.query('destinationId')) || null;
      var packageId = Number(SH.query('packageId')) || null;
      var packages = catalog.packages || [];
      var pkg = packageId ? packages.find(function (p) { return p.id === packageId; }) : null;
      if (!pkg && destinationId) pkg = packages.find(function (p) { return p.destination_id === destinationId; });
      // 只有完全没指定目的地时才用默认套餐，避免“点阿勒泰却下大理单”（U35）
      if (!pkg && !destinationId && !packageId) pkg = packages[0];
      state.pkg = pkg || null;

      if (state.pkg) {
        state.destination = (catalog.destinations || []).find(function (d) { return d.id === state.pkg.destination_id; }) || null;
        state.tickets = (catalog.tickets || []).filter(function (t) { return t.destination_id === state.pkg.destination_id; });
        var city = state.destination ? cityOf(state.destination.name) : '';
        var hotels = (catalog.hotels || []).filter(function (h) { return h.city === city; });
        var hotelIds = hotels.map(function (h) { return h.id; });
        state.rooms = (catalog.rooms || []).filter(function (r) { return hotelIds.indexOf(r.hotel_id) >= 0; })
          .sort(function (a, b) { return Number(a.price) - Number(b.price); })
          .slice(0, 5);
        state.addons = (catalog.addons || []).slice(0, 4);
      } else if (destinationId) {
        state.destination = (catalog.destinations || []).find(function (d) { return d.id === destinationId; }) || null;
      }

      renderPackage();
      renderTickets();
      initDates();
      renderRooms();
      renderAddons();
      renderAvailability();
      if (!state.pkg) SH.toast('该目的地暂未开放套餐预订', 'warn');
    } catch (err) {
      SH.toast('预订数据加载失败：' + err.message, 'error');
    }
  }

  boot();
})();