/* =========================================================================
 * ShanHai-Travel Ver4.0 · 站点通用交互
 * 依赖 js/api.js（window.SH）。负责：登录态渲染、退出、页面守卫、导航高亮。
 * ========================================================================= */
(function (global) {
  'use strict';
  if (!global.SH) return;
  var SH = global.SH;

  var AVATAR_STYLE = 'display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:999px;background:#E4DDCF;font-size:14px;line-height:1;';

  /** 顶部/底部的“登录 / 注册”入口 → 已登录时变成头像 + 昵称 + 退出 */
  function renderSessionLinks() {
    var user = SH.user();
    var links = document.querySelectorAll('a[data-session-login]');
    if (!links.length) return;

    Array.prototype.forEach.call(links, function (link) {
      if (!user) {
        link.setAttribute('href', 'login.html');
        if (!link.getAttribute('data-sh-blank')) link.textContent = link.textContent.indexOf('/') > -1 ? '登录 / 注册' : '登录';
        return;
      }

      // 已经渲染过就不再重复插入
      var holderId = link.getAttribute('data-sh-holder');
      if (holderId && document.getElementById(holderId)) return;

      var wrap = document.createElement('span');
      wrap.id = 'sh-session-' + Math.random().toString(36).slice(2, 8);
      wrap.className = 'flex items-center gap-2';
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;';

      var avatar = document.createElement('span');
      avatar.setAttribute('style', AVATAR_STYLE);
      avatar.textContent = user.avatar || '🌿';

      var profile = document.createElement('a');
      profile.href = 'profile.html';
      profile.className = (link.className || '') + ' flex items-center gap-1.5';
      profile.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
      profile.appendChild(avatar);
      var nameSpan = document.createElement('span');
      nameSpan.textContent = user.displayName || user.username;
      profile.appendChild(nameSpan);

      var logout = document.createElement('button');
      logout.type = 'button';
      logout.setAttribute('data-sh-logout', '1');
      logout.className = 'cursor-pointer border-0 bg-transparent text-[11px] text-ink/40 transition hover:text-coral';
      logout.textContent = '退出';

      wrap.appendChild(profile);
      if (user.role === 'admin') {
        var adminLink = document.createElement('a');
        adminLink.href = 'admin.html';
        adminLink.className = 'text-[11px] font-semibold text-pine transition hover:text-coral';
        adminLink.textContent = '管理后台';
        wrap.appendChild(adminLink);
      }
      wrap.appendChild(logout);

      link.setAttribute('data-sh-holder', wrap.id);
      link.style.display = 'none';
      link.parentNode.insertBefore(wrap, link.nextSibling);
    });
  }

  /** 退出登录 */
  function bindLogout() {
    document.addEventListener('click', function (event) {
      var btn = event.target.closest && event.target.closest('[data-sh-logout]');
      if (!btn) return;
      event.preventDefault();
      SH.API.logout().then(function () {
        SH.session.clear();
        var here = global.location.pathname.split('/').pop() || 'home.html';
        global.location.href = here + '?bye=1';
      });
    });
  }

  /** 页面守卫：role = 'user' | 'admin' */
  function guard(role) {
    if (!SH.isLogged()) {
      SH.requireLogin();
      return false;
    }
    if (role === 'admin' && !SH.isAdmin()) {
      SH.toast('该页面需要管理员权限', 'error');
      setTimeout(function () { global.location.href = 'home.html'; }, 900);
      return false;
    }
    return true;
  }

  /** 把服务器上的最新资料同步到本地（失败静默） */
  function syncProfile() {
    if (!SH.isLogged()) return Promise.resolve(null);
    return SH.API.refresh().then(function (user) {
      if (user) renderSessionLinks();
      return user;
    });
  }

  function init() {
    renderSessionLinks();
    bindLogout();
    syncProfile();

    // 地址栏带 ?bye=1 时提示已退出
    if (SH.query('bye') === '1') {
      SH.toast('已退出登录');
      try {
        var clean = global.location.href.replace(/([?&])bye=1&?/, '$1').replace(/[?&]$/, '');
        global.history.replaceState(null, '', clean);
      } catch (e) { /* ignore */ }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SH.site = {
    mountSession: renderSessionLinks,
    refreshSession: syncProfile,
    guard: guard,
    /** 各页面脚本加载完后调用，确保头条登录态与数据一致 */
    ready: function () { return syncProfile(); }
  };
})(window);
