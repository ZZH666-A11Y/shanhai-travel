/* =========================================================================
 * ShanHai-Travel Ver5.1 · 前端公共 API 客户端
 * 所有页面都先加载本文件，再加载 js/site.js（页面通用交互），最后加载各自页面脚本。
 * ========================================================================= */
(function (global) {
  'use strict';

  var TOKEN_KEY = 'sh_token';
  var USER_KEY = 'sh_user';

  /* ---------------------------- 会话存储 ---------------------------- */

  var session = {
    _read: function (key) {
      try { return localStorage.getItem(key) || sessionStorage.getItem(key) || ''; } catch (e) { return ''; }
    },
    token: function () { return session._read(TOKEN_KEY); },
    user: function () {
      try { return JSON.parse(session._read(USER_KEY) || 'null'); } catch (e) { return null; }
    },
    /** remember=false 时只写入 sessionStorage，关闭标签页即失效（缺陷 U62） */
    save: function (token, user, remember) {
      try {
        var store = remember === false ? sessionStorage : localStorage;
        var other = remember === false ? localStorage : sessionStorage;
        if (token) { store.setItem(TOKEN_KEY, token); other.removeItem(TOKEN_KEY); }
        if (user) { store.setItem(USER_KEY, JSON.stringify(user)); other.removeItem(USER_KEY); }
      } catch (e) { /* 隐私模式下忽略 */ }
    },
    clear: function () {
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
        // 清掉 Ver3.0 遗留的演示态键，避免与新登录态混淆
        localStorage.removeItem('sh_role');
        sessionStorage.removeItem('sh_demo_role');
        sessionStorage.removeItem('用户名');
      } catch (e) { /* ignore */ }
    }
  };

  /* ---------------------------- 请求封装 ---------------------------- */

  function ApiError(message, status, code) {
    this.name = 'ApiError';
    this.message = message;
    this.status = status || 0;
    this.code = code || 'ERROR';
  }
  ApiError.prototype = Object.create(Error.prototype);

  function buildQuery(params) {
    if (!params) return '';
    var parts = [];
    Object.keys(params).forEach(function (key) {
      var value = params[key];
      if (value === undefined || value === null || value === '') return;
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
    });
    return parts.length ? '?' + parts.join('&') : '';
  }

  function request(path, options) {
    var opts = options || {};
    var url = path.indexOf('/api/') === 0 ? path : '/api' + (path.charAt(0) === '/' ? path : '/' + path);
    url += buildQuery(opts.query);

    var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    var token = session.token();
    if (token && opts.auth !== false) headers.Authorization = 'Bearer ' + token;

    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body instanceof FormData) {
      init.body = opts.body; // 浏览器自动带 boundary
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      init.body = JSON.stringify(opts.body);
    }

    return fetch(url, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (payload) {
        if (!res.ok || payload.ok === false) {
          if (res.status === 401) session.clear();
          throw new ApiError(payload.message || ('请求失败（' + res.status + '）'), res.status, payload.code);
        }
        return payload.data;
      });
    }, function (err) {
      throw new ApiError('无法连接服务器，请确认后端已启动（' + (err && err.message ? err.message : '网络错误') + '）', 0, 'NETWORK');
    });
  }

  /* ---------------------------- 工具函数 ---------------------------- */

  function esc(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(value) {
    var num = Number(value || 0);
    return '¥' + num.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
  }

  /** 把数据里的相对图片路径统一成站点根路径 */
  function img(path, fallback) {
    if (!path) return fallback || '';
    if (/^(https?:)?\/\//.test(path) || path.indexOf('/') === 0) return path;
    return '/' + path.replace(/^\.?\//, '');
  }

  function fmtDate(value, withTime) {
    if (!value) return '';
    var text = String(value).replace('T', ' ').replace(/\.\d+Z?$/, '').replace(/Z$/, '');
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ ](\d{2}:\d{2}))?/.exec(text);
    if (!m) return text;
    return withTime && m[4] ? m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] : m[1] + '-' + m[2] + '-' + m[3];
  }

  function query(name) {
    var params = new URLSearchParams(global.location.search);
    return params.get(name);
  }

  function escapeAttr(value) { return String(value === undefined || value === null ? '' : value).replace(/"/g, '&quot;'); }

  /** 轻提示（不依赖任何 UI 库） */
  function toast(message, type) {
    var host = document.getElementById('sh-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'sh-toast-host';
      host.style.cssText = 'position:fixed;z-index:9999;left:50%;top:22px;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;';
      document.body.appendChild(host);
    }
    var el = document.createElement('div');
    var bg = type === 'error' ? '#B4432F' : (type === 'warn' ? '#B98A2E' : '#12312E');
    el.style.cssText = 'pointer-events:auto;max-width:78vw;border-radius:999px;padding:10px 20px;font-size:12px;line-height:1.5;color:#FFFCF6;background:' + bg + ';box-shadow:0 12px 30px rgba(18,49,46,.22);opacity:0;transform:translateY(-6px);transition:all .22s ease;';
    el.textContent = message;
    host.appendChild(el);
    requestAnimationFrame(function () { el.style.opacity = '1'; el.style.transform = 'translateY(0)'; });
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      setTimeout(function () { el.remove(); }, 260);
    }, type === 'error' ? 3600 : 2400);
  }

  /** 需要登录的页面调用：未登录则跳去登录页，登录后回到当前地址 */
  function requireLogin(next) {
    if (session.token()) return true;
    var target = next || (global.location.pathname.split('/').pop() + global.location.search);
    global.location.href = 'login.html?next=' + encodeURIComponent(target);
    return false;
  }

  /* ---------------------------- 会话接口 ---------------------------- */

  var API = {
    register: function (payload) { return request('/auth/register', { method: 'POST', body: payload, auth: false }); },
    /* 两种调用方式都支持：login(user, pass) 与 login({username, password}) */
    login: function (username, password, remember) {
      var body = (username && typeof username === 'object')
        ? { username: username.username || username.account || username.email, password: username.password }
        : { username: username, password: password };
      var persist = (username && typeof username === 'object') ? username.remember : remember;
      return request('/auth/login', { method: 'POST', body: body, auth: false })
        .then(function (data) { session.save(data.token, data.user, persist); return data; });
    },
    me: function () { return request('/auth/me'); },
    updateMe: function (payload) { return request('/auth/me', { method: 'PUT', body: payload }); },
    changePassword: function (payload) { return request('/auth/password', { method: 'PUT', body: payload }); },
    logout: function () {
      return request('/auth/logout', { method: 'POST' }).catch(function () { /* 忽略 */ });
    },

    /** 用服务器返回的最新用户信息刷新本地缓存 */
    refresh: function () {
      if (!session.token()) return Promise.resolve(null);
      return API.me().then(function (user) { session.save(null, user, session._read(TOKEN_KEY) ? localStorage.getItem(TOKEN_KEY) === session._read(TOKEN_KEY) : true); return user; })
        .catch(function () { return null; });
    },

    home: function () { return request('/home'); },
    destinations: function (params) { return request('/destinations', { query: params }); },
    destination: function (id) { return request('/destinations/' + id); },
    commentDestination: function (id, payload) { return request('/destinations/' + id + '/comments', { method: 'POST', body: payload }); },
    guides: function (params) { return request('/guides', { query: params }); },
    guide: function (id) { return request('/guides/' + id); },
    commentGuide: function (id, payload) { return request('/guides/' + id + '/comments', { method: 'POST', body: payload }); },
    likeGuide: function (id) { return request('/guides/' + id + '/like', { method: 'POST' }); },
    followAuthor: function (id) { return request('/authors/' + id + '/follow', { method: 'POST' }); },
    deleteComment: function (id) { return request('/comments/' + id, { method: 'DELETE' }); },
    settings: function () { return request('/me/settings'); },
    saveSettings: function (payload) { return request('/me/settings', { method: 'PUT', body: payload }); },
    catalog: function () { return request('/catalog', { auth: false }); },
    aiPlan: function (payload) { return request('/ai/plan', { method: 'POST', body: payload }); },

    posts: function (params) { return request('/posts', { query: params }); },
    post: function (id) { return request('/posts/' + id); },
    createPost: function (payload) { return request('/posts', { method: 'POST', body: payload }); },
    updatePost: function (id, payload) { return request('/posts/' + id, { method: 'PUT', body: payload }); },
    deletePost: function (id) { return request('/posts/' + id, { method: 'DELETE' }); },
    commentPost: function (id, payload) { return request('/posts/' + id + '/comments', { method: 'POST', body: payload }); },
    likePost: function (id) { return request('/posts/' + id + '/like', { method: 'POST' }); },
    request: request,

    favorites: function (type) { return request('/favorites', { query: { type: type } }); },
    toggleFavorite: function (targetType, targetId) {
      return request('/favorites/toggle', { method: 'POST', body: { targetType: targetType, targetId: targetId } });
    },

    orders: function (status) { return request('/orders', { query: { status: status } }); },
    createOrder: function (payload) { return request('/orders', { method: 'POST', body: payload }); },
    payOrder: function (id, payMethod) { return request('/orders/' + id + '/pay', { method: 'POST', body: { payMethod: payMethod } }); },
    cancelOrder: function (id) { return request('/orders/' + id + '/cancel', { method: 'POST' }); },

    myStats: function () { return request('/me/stats'); },
    myComments: function () { return request('/me/comments'); },

    adminOverview: function () { return request('/admin/overview'); },
    adminUsers: function (q, page) { return request('/admin/users', { query: { q: q, page: page } }); },
    adminUpdateUser: function (id, payload) { return request('/admin/users/' + id, { method: 'PUT', body: payload }); },
    adminDestinations: function (page, q) { return request('/admin/destinations', { query: { page: page, q: q } }); },
    adminCreateDestination: function (payload) { return request('/admin/destinations', { method: 'POST', body: payload }); },
    adminUpdateDestination: function (id, payload) { return request('/admin/destinations/' + id, { method: 'PUT', body: payload }); },
    adminDeleteDestination: function (id) { return request('/admin/destinations/' + id, { method: 'DELETE' }); },
    adminGuides: function () { return request('/admin/guides'); },
    adminUpdateGuide: function (id, payload) { return request('/admin/guides/' + id, { method: 'PUT', body: payload }); },
    adminDeleteGuide: function (id) { return request('/admin/guides/' + id, { method: 'DELETE' }); },
    adminPosts: function () { return request('/admin/posts'); },
    adminUpdatePost: function (id, payload) { return request('/admin/posts/' + id, { method: 'PUT', body: payload }); },
    adminDeletePost: function (id) { return request('/admin/posts/' + id, { method: 'DELETE' }); },
    adminNotices: function () { return request('/admin/notices'); },
    adminCreateNotice: function (payload) { return request('/admin/notices', { method: 'POST', body: payload }); },
    adminUpdateNotice: function (id, payload) { return request('/admin/notices/' + id, { method: 'PUT', body: payload }); },
    adminDeleteNotice: function (id) { return request('/admin/notices/' + id, { method: 'DELETE' }); },
    insights: function (range) { return request('/insights/overview', { query: { range: range } }); },

    upload: function (files) {
      var form = new FormData();
      Array.prototype.forEach.call(files, function (file) { form.append('files', file); });
      return request('/upload', { method: 'POST', body: form });
    }
  };

  global.SH = {
    api: request,
    request: request,
    ApiError: ApiError,
    API: API,
    session: session,
    esc: esc,
    escapeAttr: escapeAttr,
    money: money,
    img: img,
    fmtDate: fmtDate,
    query: query,
    toast: toast,
    requireLogin: requireLogin,
    isLogged: function () { return Boolean(session.token()); },
    user: function () { return session.user(); },
    isAdmin: function () { var u = session.user(); return Boolean(u && u.role === 'admin'); }
  };
})(window);
