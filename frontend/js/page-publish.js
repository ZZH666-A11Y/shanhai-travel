/* publish.html —— 写游记：草稿/发布/图片上传/标签，全部落 MySQL */
(function () {
  if (window.SH && SH.site && SH.site.guard) {
    if (SH.site.guard('user') === false) return; // 未登录已跳转登录页
  }

  var storyTitle = document.getElementById('storyTitle');
  var storyContent = document.getElementById('storyContent');
  var wordCount = document.getElementById('wordCount');
  var readTime = document.getElementById('readTime');
  var saveStatus = document.getElementById('saveStatus');
  var autoSaveLabel = document.getElementById('autoSaveLabel');
  var editorPlaceholder = document.getElementById('editorPlaceholder');
  var destSelect = document.getElementById('storyDestination');
  var coverImage = document.getElementById('coverImage');
  var coverFileName = document.getElementById('coverFileName');
  var photoGrid = document.getElementById('photoGrid');
  var photoInput = document.getElementById('photoInput');
  var coverInput = document.getElementById('coverInput');
  var photoCount = document.getElementById('photoCount');
  var tagHint = document.getElementById('tagHint');
  var tagCheck = document.getElementById('tagCheck');

  var postId = Number(SH.query('id')) || null;
  // 不再预置示例封面与照片：没选就是没选，避免“默认 3 张图被一起发布”（U38）
  var coverUrl = '';
  var photoUrls = [];
  var saving = false;

  function toast(message, type) { SH.toast(message, type); }

  /* ---------- 字数与阅读时长 ---------- */
  function currentText() {
    return (storyContent.innerText || '').replace(/\u00a0/g, ' ').trim();
  }

  function updateCounters() {
    var text = currentText();
    var count = text.replace(/\s/g, '').length;
    wordCount.textContent = count;
    readTime.textContent = Math.max(1, Math.ceil(count / 400));
    editorPlaceholder.classList.toggle('hidden', text.length > 0);
    updateChecklist();
    updateDraftState();
  }

  function updateDraftState() {
    if (!saveStatus) return;
    var hasInput = currentText().length > 0 || storyTitle.value.trim().length > 0;
    if (!hasInput) {
      saveStatus.classList.add('hidden');
      saveStatus.classList.remove('flex');
      saveStatus.style.display = 'none';
      return;
    }
    saveStatus.classList.remove('hidden');
    saveStatus.classList.add('flex');
    saveStatus.style.display = '';
    saveStatus.innerHTML = '<iconify-icon class="text-[15px] text-pine" icon="mdi:cloud-sync-outline"></iconify-icon>本地已缓存，点“保存草稿”写入数据库';
    if (autoSaveLabel) autoSaveLabel.textContent = '编辑中 ' + new Date().toTimeString().slice(0, 5);
  }

  storyContent.addEventListener('input', updateCounters);
  storyContent.addEventListener('blur', updateCounters);

  storyTitle.addEventListener('input', function () {
    updatePreviewMeta();
    updateChecklist();
  });

  function updatePreviewMeta() {
    var option = destSelect && destSelect.selectedOptions[0];
    var destination = option && option.dataset ? (option.dataset.label || '') : '';
    var count = currentText().replace(/\s/g, '').length;
    var title = storyTitle.value.trim();
    var titleEl = document.getElementById('previewTitle');
    titleEl.textContent = title || '你的标题会显示在这里';
    titleEl.classList.toggle('text-ink/40', !title);
    var capEl = document.getElementById('coverCaption');
    if (capEl) capEl.textContent = title || '你的游记标题';
    document.getElementById('previewMeta').textContent =
      (destination ? destination + ' · ' : '选择目的地后显示 · ') + '约 ' + Math.max(1, Math.ceil(count / 400)) + ' 分钟阅读';
  }

  function renderPreviewCover() {
    var box = document.getElementById('previewCoverBox');
    var img = document.getElementById('previewCover');
    var hint = document.getElementById('previewCoverHint');
    if (!box || !img) return;
    if (coverUrl) {
      img.src = SH.img(coverUrl);
      img.classList.remove('hidden');
      if (hint) hint.classList.add('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      if (hint) hint.classList.remove('hidden');
    }
  }

  /* 发布清单按真实状态勾选，用户把内容填完才会变成 4 / 4 */
  function updateChecklist() {
    var items = [
      { el: document.getElementById('checkTitle'), done: storyTitle.value.trim().length > 0 },
      { el: document.getElementById('checkCover'), done: !!coverUrl },
      { el: document.getElementById('checkBody'), done: currentText().replace(/\s/g, '').length >= 30 },
      { el: document.getElementById('tagCheck'), done: selectedTags().length > 0 }
    ];
    var done = 0;
    items.forEach(function (item) {
      if (!item.el) return;
      if (item.done) done += 1;
      item.el.classList.toggle('text-pine', item.done);
      item.el.classList.toggle('text-ink/30', !item.done);
      var icon = item.el.querySelector('iconify-icon');
      if (icon) icon.setAttribute('icon', item.done ? 'mdi:check-circle' : 'mdi:circle-outline');
    });
    var progress = document.getElementById('checkProgress');
    if (progress) progress.textContent = done + ' / 4';
  }

  /* ---------- 富文本工具栏 ---------- */
  window.formatText = function (command, value) {
    storyContent.focus();
    document.execCommand(command, false, value || null);
    updateCounters();
  };

  /* ---------- 目的地下拉（来自数据库） ---------- */
  var REGION_LABEL = { southwest: '西南', east: '华东', south: '华南', northwest: '西北', north: '华北' };

  function destinationLabel(d) {
    return (REGION_LABEL[d.region] || '中国') + ' · ' + d.name;
  }

  function fillDestinations(items) {
    if (!destSelect) return;
    var current = destSelect.value;
    var placeholder = '<option data-label="" value="">选择目的地（可选）</option>';
    destSelect.innerHTML = placeholder + items.map(function (d) {
      return '<option data-label="' + SH.escapeAttr(destinationLabel(d)) + '" value="' + d.id + '">' + SH.esc(destinationLabel(d)) + '</option>';
    }).join('');
    if (current) destSelect.value = current;
    if (destSelect.selectedIndex < 0) destSelect.selectedIndex = 0; // 旧静态项对不上时回到"选择目的地"
    updatePreviewMeta();
  }

  SH.API.destinations({ pageSize: 24 }).then(function (data) {
    fillDestinations(data.items || []);
  }).catch(function () { /* 忽略：下拉保留静态项 */ });

  /* ---------- 封面 ---------- */
  if (coverInput) {
    coverInput.addEventListener('change', async function () {
      var file = coverInput.files && coverInput.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { toast('图片不能超过 5MB', 'warn'); return; }
      coverFileName.textContent = '正在上传 ' + file.name + ' …';
      try {
        var data = await SH.API.upload([file]);
        coverUrl = (data.urls || [])[0] || '';
        if (coverUrl && coverImage) {
          coverImage.src = SH.img(coverUrl);
          coverImage.classList.remove('hidden');
          var ph = document.getElementById('coverPlaceholder');
          if (ph) ph.classList.add('hidden');
        }
        coverFileName.textContent = '当前封面：' + file.name + '（已保存到服务器）';
        renderPreviewCover();
        updateChecklist();
        toast('封面已上传');
      } catch (err) {
        coverFileName.textContent = '上传失败：' + err.message;
        toast(err.message, 'error');
      }
    });
  }

  /* ---------- 旅途照片 ---------- */
  function renderPhotos() {
    if (!photoGrid) return;
    var cards = photoUrls.map(function (url, index) {
      return '<div class="group relative h-28 overflow-hidden rounded-[16px] bg-[#A9B7A2]">' +
        '<img alt="" class="h-full w-full object-cover" src="' + SH.img(url) + '">' +
        '<button aria-label="删除照片" class="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-ink/40 text-white backdrop-blur transition" data-remove-photo="' + index + '" type="button"><iconify-icon class="text-[13px]" icon="mdi:close"></iconify-icon></button></div>';
    }).join('');
    var adder = '<button class="flex h-28 flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-ink/20 bg-[#FBF8F1] text-ink/35 transition hover:border-pine hover:text-pine" id="addPhotoButton" type="button"><iconify-icon class="text-[24px]" icon="mdi:plus"></iconify-icon><span class="text-[8px]">添加照片</span></button>';
    photoGrid.innerHTML = cards + (photoUrls.length < 9 ? adder : '');
    photoCount.textContent = photoUrls.length + ' / 9';
    var adderButton = document.getElementById('addPhotoButton');
    if (adderButton) adderButton.addEventListener('click', function () { photoInput.click(); });
    photoGrid.querySelectorAll('[data-remove-photo]').forEach(function (button) {
      button.addEventListener('click', function () {
        photoUrls.splice(Number(button.dataset.removePhoto), 1);
        renderPhotos();
      });
    });
  }

  if (photoInput) {
    photoInput.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(photoInput.files || []);
      if (!files.length) return;
      if (photoUrls.length + files.length > 9) { toast('最多上传 9 张照片', 'warn'); return; }
      toast('正在上传 ' + files.length + ' 张照片…');
      try {
        var data = await SH.API.upload(files);
        photoUrls = photoUrls.concat(data.urls || []);
        renderPhotos();
        toast('已添加 ' + (data.urls || []).length + ' 张照片');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        photoInput.value = '';
      }
    });
  }

  /* ---------- 标签 ---------- */
  var tagButtons = Array.prototype.slice.call(document.querySelectorAll('.story-tag'));
  tagButtons.forEach(function (tag) {
    if (!tag.dataset.tag) tag.dataset.tag = (tag.textContent || '').trim();
    if (tag.dataset.selected !== 'true') tag.dataset.selected = 'false';
  });

  function selectedTags() {
    return tagButtons.filter(function (tag) { return tag.dataset.selected === 'true'; })
      .map(function (tag) { return tag.dataset.tag; });
  }

  function syncTagUi() {
    var picked = selectedTags().length;
    tagHint.textContent = '已选 ' + picked + ' 个，还可以选择 ' + Math.max(0, 5 - picked) + ' 个';
    updateChecklist();
  }

  tagButtons.forEach(function (tag) {
    tag.addEventListener('click', function () {
      var wasSelected = tag.dataset.selected === 'true';
      if (!wasSelected && selectedTags().length >= 5) { toast('最多选择 5 个标签', 'warn'); return; }
      tag.dataset.selected = String(!wasSelected);
      tag.classList.toggle('bg-pine', !wasSelected);
      tag.classList.toggle('text-cream', !wasSelected);
      tag.classList.toggle('border', wasSelected);
      tag.classList.toggle('border-ink/10', wasSelected);
      tag.classList.toggle('bg-white', wasSelected);
      tag.classList.toggle('text-ink/50', wasSelected);
      syncTagUi();
    });
  });

  function applyTags(tags) {
    var wanted = (tags || []).map(function (t) { return String(t).trim(); });
    tagButtons.forEach(function (tag) {
      var selected = wanted.indexOf(tag.dataset.tag) >= 0;
      tag.dataset.selected = String(selected);
      tag.classList.toggle('bg-pine', selected);
      tag.classList.toggle('text-cream', selected);
      tag.classList.toggle('border', !selected);
      tag.classList.toggle('border-ink/10', !selected);
      tag.classList.toggle('bg-white', !selected);
      tag.classList.toggle('text-ink/50', !selected);
    });
    syncTagUi();
  }

  /* ---------- 保存 ---------- */
  function payload(status) {
    // 只存纯文本，避免把 contenteditable 的 HTML 直接塞进数据库后到处显示标签（U39）
    var text = currentText();
    var visibilityEl = document.getElementById('visibilitySelect');
    var policyEl = document.getElementById('commentPolicy');
    return {
      title: storyTitle.value.trim(),
      content: text,
      destinationId: destSelect && destSelect.value ? Number(destSelect.value) : null,
      tags: selectedTags(),
      images: (coverUrl ? [coverUrl] : []).concat(photoUrls),
      status: status,
      visibility: visibilityEl ? visibilityEl.value : 'public',
      commentsEnabled: policyEl ? policyEl.value === 'open' : true
    };
  }

  async function save(status) {
    if (saving) return null;
    var title = storyTitle.value.trim();
    if (!title) { storyTitle.focus(); toast('先给故事起一个标题吧', 'warn'); return null; }
    var text = currentText();
    if (status === 'published' && text.length < 30) {
      storyContent.focus();
      toast('再多写一点（至少 30 字），让故事更完整', 'warn');
      return null;
    }
    if (text.length < 10 && status === 'draft') { toast('正文太短，先写几行再存草稿', 'warn'); return null; }
    saving = true;
    try {
      var body = payload(status);
      var result = postId ? await SH.API.updatePost(postId, body) : await SH.API.createPost(body);
      postId = postId || (result && result.id) || null;
      saveStatus.classList.remove('hidden');
      saveStatus.classList.add('flex');
      saveStatus.style.display = '';
      saveStatus.innerHTML = '<iconify-icon class="text-[15px] text-pine" icon="mdi:cloud-check-outline"></iconify-icon>' +
        (status === 'draft' ? '草稿已保存到数据库' : '已发布');
      if (autoSaveLabel) autoSaveLabel.textContent = '保存于 ' + new Date().toTimeString().slice(0, 5);
      history.replaceState(null, '', 'publish.html?id=' + postId);
      return result;
    } catch (err) {
      toast(err.message, 'error');
      return null;
    } finally {
      saving = false;
    }
  }

  var draftButton = document.getElementById('draftButton');
  if (draftButton) {
    draftButton.addEventListener('click', async function () {
      draftButton.disabled = true;
      var result = await save('draft');
      draftButton.disabled = false;
      if (result) toast('草稿已保存，可随时回来继续');
    });
  }

  /* ---------- 发布 ---------- */
  window.openPublishModal = async function () {
    var result = await save('published');
    if (!result) return;
    document.getElementById('modalStoryTitle').textContent = storyTitle.value.trim();
    var modal = document.getElementById('publishModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    var viewLink = document.getElementById('modalViewLink');
    if (viewLink && postId) viewLink.href = 'post-detail.html?id=' + postId;
  };

  window.closePublishModal = function () {
    var modal = document.getElementById('publishModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  var modalHost = document.getElementById('publishModal');
  if (modalHost) {
    modalHost.addEventListener('click', function (event) {
      if (event.target.id === 'publishModal') window.closePublishModal();
    });
  }

  /* ---------- 编辑既有游记 ---------- */
  async function loadExisting() {
    if (!postId) return;
    try {
      var post = await SH.API.post(postId);
      storyTitle.value = post.title || '';
      storyContent.innerHTML = post.content || '';
      coverUrl = post.cover_image || '';
      if (coverUrl && coverImage) {
        coverImage.src = SH.img(coverUrl);
        coverImage.classList.remove('hidden');
        var ph = document.getElementById('coverPlaceholder');
        if (ph) ph.classList.add('hidden');
      }
      var visibilityEl = document.getElementById('visibilitySelect');
      if (visibilityEl && post.visibility) visibilityEl.value = post.visibility;
      var policyEl = document.getElementById('commentPolicy');
      if (policyEl) policyEl.value = Number(post.comments_enabled) === 0 ? 'closed' : 'open';
      if (destSelect && post.destination_id) destSelect.value = String(post.destination_id);
      photoUrls = (post.images || []).filter(function (url) { return url !== coverUrl; }).slice(0, 9);
      if (post.status === 'published') {
        document.getElementById('modalStoryTitle').textContent = post.title || '';
      }
      applyTags(post.tagList || post.tags || []);
      renderPhotos();
      renderPreviewCover();
      updateCounters();
      updatePreviewMeta();
      document.getElementById('previewTitle').textContent = post.title || '未命名旅行故事';
      saveStatus.innerHTML = '<iconify-icon class="text-[15px] text-pine" icon="mdi:pencil-outline"></iconify-icon>' +
        (post.status === 'draft' ? '正在编辑草稿' : '正在编辑已发布游记');
    } catch (err) {
      toast('这篇游记加载失败：' + err.message, 'error');
    }
  }

  /* ---------- 启动 ---------- */
  syncTagUi();
  renderPhotos();
  renderPreviewCover();
  updateCounters();
  updatePreviewMeta();
  loadExisting();
})();

