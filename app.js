/* 刚哥应用库 —— 顶部标题栏 + Banner + 分类标签 + 内容列表 框架（完全离线） */
(function () {
  'use strict';

  var CATS_KEY = 'pa_cats_v1', SET_KEY = 'pa_settings_v1', REC_KEY = 'pa_records_v1';
  var DB_NAME = 'pocketark', DB_VER = 1;
  var EMOJIS = ['📁','📦','🚀','🎮','🎬','🎵','📄','🖼️','📚','🧰','🔧','💡','⭐','🔥','🎯','🧩','🗂️','📌','🔒','🧠','🌐','🎨','🏷️','🛠️'];

  var DEFAULT_LINES = [
    { n: 1, title: '1号线路', url: 'https://37o49opz4lbcd85y9ew.traesite.cn' },
    { n: 2, title: '2号线路', url: 'https://37o49rk7ixbq3gn7okc.traesite.cn' },
    { n: 3, title: '3号线路', url: 'https://37o49ssx6iq3606awe8.traesite.cn' },
    { n: 4, title: '4号线路', url: 'https://37o49u270s51lgfoz8e.traesite.cn' }
  ];
  var BACKUP_URL = 'https://shiyangang.github.io/gangge-applib/';

  var cats = [];
  var settings = {
    theme: 'auto',
    announcement: '欢迎使用刚哥应用库。\n1. 点击下方分类标签切换内容；\n2. 点击条目进入详情，可下载并安装；\n3. 长按分类标签可编辑或删除。',
    serviceQQ: '100000000',
    lines: null,
    backupTitle: '备用线路',
    backupUrl: ''
  };
  var fileMetas = [], records = [], activeTab = '', route = { name: 'home' };
  var db = null, urlCache = new Map(), bannerUrls = [], carouselTimer = null;

  /* ---------- 工具 ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' K';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' M';
    return (n / 1073741824).toFixed(2) + ' G';
  }
  function relTime(t) {
    var d = Date.now() - (t || 0), m = Math.floor(d / 60000);
    if (m < 1) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    var h = Math.floor(m / 60); if (h < 24) return h + ' 小时前';
    var day = Math.floor(h / 24);
    if (day === 1) return '昨天'; if (day === 2) return '前天'; if (day < 7) return day + ' 天前';
    var dt = new Date(t), p = function (x) { return x < 10 ? '0' + x : '' + x; };
    return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
  }
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('on'); }, 2100);
  }
  function haptic() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {} }

  /* ---------- 设置/数据 ---------- */
  function loadSettings() {
    try { var r = localStorage.getItem(SET_KEY); if (r) settings = Object.assign(settings, JSON.parse(r) || {}); } catch (e) {}
    if (settings.linesVersion !== 3) {
      if (!settings.lines || !settings.lines.length) {
        settings.lines = DEFAULT_LINES.map(function (l) { return { n: l.n, title: l.title, url: l.url }; });
      }
      settings.backupTitle = '备用线路';
      settings.backupUrl = BACKUP_URL;
      settings.linesVersion = 3;
      saveSettings();
    }
  }
  function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {} }
  function loadRecords() { try { records = JSON.parse(localStorage.getItem(REC_KEY) || '[]') || []; } catch (e) { records = []; } }
  function saveRecords() { try { localStorage.setItem(REC_KEY, JSON.stringify(records.slice(0, 100))); } catch (e) {} }
  function applyTheme() {
    var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var dark = settings.theme === 'dark' || (settings.theme === 'auto' && sysDark);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#171b23' : '#ffffff');
  }
  function loadCats() { try { cats = JSON.parse(localStorage.getItem(CATS_KEY) || '[]') || []; } catch (e) { cats = []; } }
  function saveCats() { try { localStorage.setItem(CATS_KEY, JSON.stringify(cats)); } catch (e) { toast('保存失败：空间不足'); } }
  function sortedCats() { return cats.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
  function catById(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i]; return null; }
  function seed() {
    if (localStorage.getItem('pa_seeded') === '1') return;
    if (!cats.length) {
      cats = [
        { id: uid(), name: '软件指南', emoji: '🧭', order: 1 },
        { id: uid(), name: '影视软件', emoji: '🎬', order: 2 },
        { id: uid(), name: '实用工具', emoji: '🧰', order: 3 },
        { id: uid(), name: '休闲游戏', emoji: '🎮', order: 4 }
      ];
      saveCats();
    }
    localStorage.setItem('pa_seeded', '1');
  }

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = function (e) {
        var d = e.target.result;
        if (!d.objectStoreNames.contains('meta')) {
          var s = d.createObjectStore('meta', { keyPath: 'id' });
          s.createIndex('catId', 'catId', { unique: false });
        }
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs', { keyPath: 'id' });
      };
      r.onsuccess = function (e) { db = e.target.result; res(); };
      r.onerror = function (e) { rej(e.target.error); };
    });
  }
  function txDone(t) {
    return new Promise(function (res, rej) {
      t.oncomplete = function () { res(); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error || new Error('abort')); };
    });
  }
  function putFile(meta, blob) {
    var t = db.transaction(['meta', 'blobs'], 'readwrite');
    t.objectStore('meta').put(meta);
    t.objectStore('blobs').put({ id: meta.id, blob: blob });
    return txDone(t);
  }
  function putMeta(meta) {
    var t = db.transaction('meta', 'readwrite');
    t.objectStore('meta').put(meta); return txDone(t);
  }
  function getBlob(id) {
    return new Promise(function (res, rej) {
      var r = db.transaction('blobs', 'readonly').objectStore('blobs').get(id);
      r.onsuccess = function () { res(r.result ? r.result.blob : null); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function deleteRec(id) {
    var t = db.transaction(['meta', 'blobs'], 'readwrite');
    t.objectStore('meta').delete(id); t.objectStore('blobs').delete(id); return txDone(t);
  }
  function clearDB() {
    var t = db.transaction(['meta', 'blobs'], 'readwrite');
    t.objectStore('meta').clear(); t.objectStore('blobs').clear(); return txDone(t);
  }
  function loadAll() {
    return new Promise(function (res, rej) {
      var r = db.transaction('meta', 'readonly').objectStore('meta').getAll();
      r.onsuccess = function () {
        fileMetas = r.result || [];
        fileMetas.forEach(function (m) { if (!m.kind) m.kind = 'file'; });
        fileMetas.sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); });
        res();
      };
      r.onerror = function () { rej(r.error); };
    });
  }
  function filesOf(catId) {
    return fileMetas.filter(function (m) { return m.catId === catId; })
      .sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); });
  }
  function byId(id) { for (var i = 0; i < fileMetas.length; i++) if (fileMetas[i].id === id) return fileMetas[i]; return null; }
  function totalSize() { return fileMetas.reduce(function (s, m) { return s + (m.size || 0); }, 0); }

  /* ---------- 文件类型 ---------- */
  function kindOf(mime, name) {
    mime = mime || '';
    var ext = (name || '').split('.').pop().toLowerCase();
    if (mime.indexOf('image/') === 0) return 'image';
    if (mime.indexOf('audio/') === 0) return 'audio';
    if (mime.indexOf('video/') === 0) return 'video';
    if (mime.indexOf('text/') === 0) return 'text';
    if (['png','jpg','jpeg','gif','webp','bmp','heic'].indexOf(ext) > -1) return 'image';
    if (['mp3','wav','m4a','ogg','flac','aac'].indexOf(ext) > -1) return 'audio';
    if (['mp4','mov','webm','mkv','3gp'].indexOf(ext) > -1) return 'video';
    if (['txt','md','json','csv','log','xml','html','js','css'].indexOf(ext) > -1) return 'text';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'apk') return 'apk';
    return 'other';
  }
  function iconOf(k) { return { image: '🖼️', audio: '🎵', video: '🎬', text: '📄', pdf: '📕', apk: '🤖', other: '📎' }[k] || '📎'; }
  function urlOf(m) { return urlCache.get(m.id) || ''; }
  function ensureUrl(m) { return ensureUrlById(m.id); }
  function ensureUrlById(id) {
    if (urlCache.has(id)) return Promise.resolve(urlCache.get(id));
    return getBlob(id).then(function (b) {
      if (!b) return '';
      var u = URL.createObjectURL(b); urlCache.set(id, u); return u;
    });
  }
  function robotSvg() {
    return '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.2 5.5L6 4.3a.7.7 0 0 1 1-1l1.4 1.4A7 7 0 0 1 12 4.2c1.3 0 2.5.3 3.6.5L17 3.3a.7.7 0 0 1 1 1l-1.2 1.2A5.6 5.6 0 0 1 20.5 11h-17a5.6 5.6 0 0 1 3.7-5.5zM6.5 12.5h11a2 2 0 0 1 2 2v4a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-4a2 2 0 0 1 2-2zm1.9 2.7a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm7.2 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>';
  }
  function revokeUrl(id) { if (urlCache.has(id)) { try { URL.revokeObjectURL(urlCache.get(id)); } catch (e) {} urlCache.delete(id); } }

  /* ---------- 弹层 ---------- */
  function openSheet(html, mount) {
    $('#sheet').innerHTML = html; $('#sheetMask').classList.add('on');
    if (mount) mount($('#sheet'));
  }
  function closeSheet() { $('#sheetMask').classList.remove('on'); }
  function confirmDlg(title, text, okText, danger) {
    return new Promise(function (res) {
      openSheet('<h3>' + esc(title) + '</h3><div class="hint">' + esc(text || '') + '</div><div class="actions" style="padding:0">' +
        '<button class="btn ghost" data-x="no">取消</button><button class="btn ' + (danger ? 'danger' : '') + '" data-x="yes">' +
        esc(okText || '确定') + '</button></div>', function (root) {
        $('[data-x="no"]', root).onclick = function () { closeSheet(); res(false); };
        $('[data-x="yes"]', root).onclick = function () { closeSheet(); res(true); };
      });
    });
  }
  function promptDlg(title, label, value, ph) {
    return new Promise(function (res) {
      openSheet('<h3>' + esc(title) + '</h3><div class="field"><label>' + esc(label) + '</label>' +
        '<input id="pd" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"></div>' +
        '<div class="actions" style="padding:0"><button class="btn ghost" data-x="no">取消</button>' +
        '<button class="btn" data-x="yes">保存</button></div>', function (root) {
        var i = $('#pd', root); i.focus();
        $('[data-x="no"]', root).onclick = function () { closeSheet(); res(null); };
        $('[data-x="yes"]', root).onclick = function () {
          var v = i.value.trim(); if (!v) { toast('不能为空'); return; } closeSheet(); res(v);
        };
      });
    });
  }

  /* ---------- 分类编辑 ---------- */
  function editCat(cat) {
    var emoji = cat ? (cat.emoji || '📁') : '📁';
    openSheet('<h3>' + (cat ? '编辑分类' : '新建分类') + '</h3><div class="hint">分类会显示为顶部标签</div>' +
      '<div class="field"><label>名称</label><input id="cn" maxlength="12" value="' + esc(cat ? cat.name : '') + '" placeholder="如：影视软件"></div>' +
      '<div class="field"><label>图标</label><div class="emoji-pick" id="ce">' + EMOJIS.map(function (e) {
        return '<button data-e="' + e + '" class="' + (e === emoji ? 'on' : '') + '">' + e + '</button>';
      }).join('') + '</div></div>' +
      '<div class="actions" style="padding:4px 0 0"><button class="btn ghost" data-x="c">取消</button>' +
      '<button class="btn" data-x="ok">' + (cat ? '保存' : '创建') + '</button></div>', function (root) {
      $('#ce', root).onclick = function (e) {
        var b = e.target.closest('[data-e]'); if (!b) return;
        emoji = b.getAttribute('data-e');
        $$('#ce button', root).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on');
      };
      $('[data-x="c"]', root).onclick = closeSheet;
      $('[data-x="ok"]', root).onclick = function () {
        var n = $('#cn', root).value.trim(); if (!n) { toast('请输入名称'); return; }
        if (cat) { cat.name = n; cat.emoji = emoji; }
        else { cats.push({ id: uid(), name: n, emoji: emoji, order: cats.length + 1 }); }
        saveCats(); closeSheet(); toast('已保存'); render();
      };
    });
  }

  /* ---------- 图文发布 ---------- */
  function postEditor(catId, post) {
    var coverId = post ? (post.coverId || '') : '';
    var coverUrl = coverId ? (urlCache.get(coverId) || '') : '';
    openSheet('<h3>' + (post ? '编辑图文' : '发布图文') + '</h3><div class="hint">图文会出现在当前栏目的列表中</div>' +
      '<div class="field"><label>标题</label><input id="pt" maxlength="60" value="' + esc(post ? post.title : '') + '" placeholder="例如：软件安装帮助指南"></div>' +
      '<div class="field"><label>正文</label><textarea id="pb" rows="7" placeholder="输入说明文字，可换行">' + esc(post ? post.body : '') + '</textarea></div>' +
      '<div class="field"><label>封面图（可选）</label><div id="pcWrap">' +
      (coverUrl ? '<img src="' + coverUrl + '" style="width:100%;border-radius:10px;display:block">' : '') +
      '</div><button class="btn ghost" id="pcPick" style="margin-top:8px">选择图片</button></div>' +
      '<div class="actions" style="padding:0"><button class="btn ghost" data-x="c">取消</button>' +
      '<button class="btn" data-x="ok">保存</button></div>', function (root) {
      var newCover = coverId;
      $('#pcPick', root).onclick = function () {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function () {
          var f = inp.files && inp.files[0]; if (!f) return;
          var id = 'cv' + Date.now().toString(36);
          var t = db.transaction('blobs', 'readwrite');
          t.objectStore('blobs').put({ id: id, blob: f });
          txDone(t).then(function () {
            newCover = id;
            var u = URL.createObjectURL(f); urlCache.set(id, u);
            $('#pcWrap', root).innerHTML = '<img src="' + u + '" style="width:100%;border-radius:10px;display:block">';
          });
        };
        inp.click();
      };
      $('[data-x="c"]', root).onclick = closeSheet;
      $('[data-x="ok"]', root).onclick = function () {
        var title = $('#pt', root).value.trim();
        if (!title) { toast('请输入标题'); return; }
        var body = $('#pb', root).value.trim();
        if (post) {
          post.title = title; post.body = body; post.coverId = newCover;
          putMeta(post).then(function () { closeSheet(); toast('已保存'); render(); });
        } else {
          var meta = { id: uid(), catId: catId, kind: 'post', title: title, body: body, coverId: newCover, addedAt: Date.now() };
          putMeta(meta).then(function () { closeSheet(); toast('已发布'); render(); });
        }
      };
    });
  }

  /* ---------- 上传 ---------- */
  function pickUpload() {
    if (route.name !== 'cat') { toast('请先进入一个分类'); return; }
    var inp = document.createElement('input');
    inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var fs = Array.prototype.slice.call(inp.files || []); document.body.removeChild(inp);
      if (fs.length) upload(fs, route.id);
    };
    inp.click();
  }
  function upload(files, catId) {
    var ok = 0, fail = 0, chain = Promise.resolve();
    files.forEach(function (f) {
      chain = chain.then(function () {
        var meta = { id: uid(), catId: catId, name: f.name, mime: f.type || '', size: f.size, addedAt: Date.now(), note: '' };
        return putFile(meta, f).then(function () { ok++; }).catch(function () { fail++; });
      });
    });
    toast('正在保存 ' + files.length + ' 个文件…');
    chain.then(loadAll).then(function () { toast('已添加 ' + ok + ' 个' + (fail ? '，失败 ' + fail : '')); haptic(); render(); });
  }
  function pickBanner() { manageBanners(); }
  function manageBanners() {
    var items = (settings.banners || []).map(function (k, i) {
      var u = bannerUrls[i] || '';
      return '<div class="bn-item"><div class="bn-thumb"' + (u ? ' style="background-image:url(' + u + ')"' : '') + '></div>' +
        '<span>轮播图 ' + (i + 1) + '</span>' +
        '<button class="bn-del" data-bn-del="' + esc(k) + '">移除</button></div>';
    }).join('');
    openSheet('<h3>轮播图管理</h3><div class="hint">添加的图片会在首页自动轮播</div>' +
      '<div class="bn-list">' + (items || '<div class="empty" style="padding:20px 0">还没有轮播图，点下方添加</div>') + '</div>' +
      '<div class="actions"><button class="btn ghost" data-x="c">关闭</button><button class="btn" data-x="add">＋ 添加图片</button></div>',
      function (root) {
        $('[data-x="c"]', root).onclick = closeSheet;
        $('[data-x="add"]', root).onclick = function () {
          var inp = document.createElement('input');
          inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
          document.body.appendChild(inp);
          inp.onchange = function () {
            var fs = inp.files ? Array.prototype.slice.call(inp.files) : [];
            document.body.removeChild(inp);
            if (!fs.length) return;
            var chain = Promise.resolve();
            fs.forEach(function (f) { chain = chain.then(function () { return addBanner(f); }); });
            chain.then(function () { toast('已添加 ' + fs.length + ' 张'); render(); manageBanners(); });
          };
          inp.click();
        };
        Array.prototype.forEach.call(root.querySelectorAll('[data-bn-del]'), function (btn) {
          btn.onclick = function () {
            var k = btn.getAttribute('data-bn-del');
            removeBanner(k).then(function () { render(); manageBanners(); });
          };
        });
      });
  }
  function addBanner(blob) {
    var key = 'bn_' + uid();
    var t = db.transaction('blobs', 'readwrite');
    t.objectStore('blobs').put({ id: key, blob: blob });
    return txDone(t).then(function () {
      settings.banners = settings.banners || [];
      settings.banners.push(key);
      saveSettings();
      return loadBanners();
    });
  }
  function removeBanner(key) {
    var t = db.transaction('blobs', 'readwrite');
    t.objectStore('blobs').delete(key);
    return txDone(t).then(function () {
      settings.banners = (settings.banners || []).filter(function (k) { return k !== key; });
      saveSettings();
      return loadBanners();
    });
  }
  function loadBanners() {
    var keys = settings.banners && settings.banners.length ? settings.banners.slice() : [];
    return Promise.all(keys.map(function (k) { return getBlob(k); })).then(function (blobs) {
      bannerUrls.forEach(function (u) { if (u) URL.revokeObjectURL(u); });
      bannerUrls = [];
      blobs.forEach(function (b) { if (b) bannerUrls.push(URL.createObjectURL(b)); });
      if (!bannerUrls.length) {
        return getBlob('__banner').then(function (old) { if (old) return addBanner(old); });
      }
    });
  }

  /* ---------- 下载 / 安装 ---------- */
  function blobToBase64(b) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result || ''); var i = s.indexOf(','); res(i > -1 ? s.slice(i + 1) : ''); };
      fr.onerror = function () { rej(fr.error); }; fr.readAsDataURL(b);
    });
  }
  function addRecord(m, ok, note) {
    records.unshift({ id: uid(), name: m.name, size: m.size, time: Date.now(), ok: !!ok, note: note || '' });
    saveRecords();
  }
  function saveBase64(name, mime, b64) {
    if (window.PA && window.PA.saveFile) {
      var r = window.PA.saveFile(name, mime || 'application/octet-stream', b64);
      if (r && r.indexOf('OK') === 0) return r;
      return 'ERR ' + (r || '未知错误');
    }
    try {
      var bin = atob(b64), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var blob = new Blob([arr], { type: mime || 'application/octet-stream' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return 'OK 浏览器下载';
    } catch (e) { return 'ERR ' + e.message; }
  }
  function download(m, install) {
    toast(install ? '正在准备安装…' : '正在导出…');
    getBlob(m.id).then(function (b) {
      if (!b) { toast('文件内容已丢失'); return; }
      return blobToBase64(b).then(function (b64) {
        var kind = kindOf(m.mime, m.name);
        var r;
        if (install && kind === 'apk' && window.PA && window.PA.installApk) {
          r = window.PA.installApk(m.name, m.mime || 'application/vnd.android.package-archive', b64);
        } else {
          r = saveBase64(m.name, m.mime, b64);
        }
        var ok = r && r.indexOf('OK') === 0;
        addRecord(m, ok, ok ? String(r).slice(3) : String(r).slice(4));
        toast(ok ? (install ? '已调起安装，请在系统弹窗确认' : '已保存：' + String(r).slice(3)) : '失败：' + String(r).slice(4));
      });
    });
  }

  /* ---------- 预览 ---------- */
  function preview(m) {
    var kind = kindOf(m.mime, m.name), mask = $('#previewMask');
    mask.innerHTML = '<div class="preview-top"><button class="abtn" data-x="c" style="color:#fff">✕</button>' +
      '<div class="ttl">' + esc(m.name) + '</div></div><div class="preview-body" id="pb">' +
      '<div style="color:#8b909a;font-size:13px">加载中…</div></div>';
    mask.classList.add('on');
    $('[data-x="c"]', mask).onclick = closePreview;
    var body = $('#pb', mask);
    ensureUrl(m).then(function (u) {
      if (!u) { body.innerHTML = '<div style="color:#8b909a">内容已丢失</div>'; return; }
      if (kind === 'image') body.innerHTML = '<img src="' + u + '">';
      else if (kind === 'audio') body.innerHTML = '<audio controls src="' + u + '"></audio>';
      else if (kind === 'video') body.innerHTML = '<video controls playsinline src="' + u + '"></video>';
      else if (kind === 'text') getBlob(m.id).then(function (b) {
        var fr = new FileReader();
        fr.onload = function () { body.innerHTML = '<pre>' + esc(fr.result) + '</pre>'; };
        fr.readAsText(b.slice(0, 300 * 1024));
      });
      else body.innerHTML = '<div style="text-align:center;color:#9aa3b5"><div style="font-size:52px;margin-bottom:8px">' +
        iconOf(kind) + '</div><div style="font-size:13px">此格式不支持预览，请在详情页下载</div></div>';
    });
  }
  function closePreview() { var m = $('#previewMask'); m.classList.remove('on'); m.innerHTML = ''; }

  /* ---------- 菜单 ---------- */
  function shareApp() {
    var lines = getLines();
    var link = (lines && lines[0] && lines[0].url) ? lines[0].url : 'https://shiyangang.github.io/gangge-applib/';
    var text = '刚哥应用库\n装下所有好用的应用与资料\n' + link;
    try {
      if (window.PA && typeof window.PA.shareApp === 'function') { window.PA.shareApp(text); return; }
      if (window.PAHost && typeof window.PAHost.shareApp === 'function') { window.PAHost.shareApp(text); return; }
    } catch (e) {}
    try {
      var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove(); toast('已复制分享文案，去QQ/微信粘贴发送');
    } catch (err) { toast('分享失败，请手动复制：' + link); }
  }
  function mainMenu() {
    openSheet('<h3>菜单</h3><div class="hint">刚哥应用库 · 本地收纳</div>' +
      '<div class="menu-item" data-a="share"><div class="ic">↗️</div>分享软件到QQ/微信</div>' +
      '<div class="menu-item" data-a="records"><div class="ic">🕘</div>下载记录</div>' +
      '<div class="menu-item" data-a="notice"><div class="ic">📢</div>公告与客服</div>' +
      '<div class="menu-item" data-a="cats"><div class="ic">🗂️</div>分类管理</div>' +
      '<div class="menu-item" data-a="banner"><div class="ic">🖼️</div>轮播图管理</div>' +
      '<div class="menu-item" data-a="settings"><div class="ic">⚙️</div>设置</div>' +
      '<div class="menu-item" data-a="help"><div class="ic">📖</div>使用说明</div>', function (root) {
      root.onclick = function (e) {
        var it = e.target.closest('[data-a]'); if (!it) return;
        var a = it.getAttribute('data-a'); closeSheet();
        if (a === 'share') shareApp();
        if (a === 'records') location.hash = '#/records';
        if (a === 'notice') location.hash = '#/notice';
        if (a === 'cats') location.hash = '#/cats';
        if (a === 'banner') pickBanner();
        if (a === 'settings') location.hash = '#/settings';
        if (a === 'help') location.hash = '#/help';
      };
    });
  }
  function catMenu(cat) {
    openSheet('<h3>' + (cat.emoji || '📁') + ' ' + esc(cat.name) + '</h3><div class="hint">' +
      filesOf(cat.id).length + ' 个文件</div>' +
      '<div class="menu-item" data-a="upload"><div class="ic">⬆️</div>上传文件到本分类</div>' +
      '<div class="menu-item" data-a="post"><div class="ic">📝</div>发布图文</div>' +
      '<div class="menu-item" data-a="edit"><div class="ic">✏️</div>编辑分类</div>' +
      '<div class="menu-item danger" data-a="del"><div class="ic">🗑️</div>删除分类及文件</div>', function (root) {
      root.onclick = function (e) {
        var it = e.target.closest('[data-a]'); if (!it) return;
        var a = it.getAttribute('data-a'); closeSheet();
        if (a === 'upload') { route = { name: 'cat', id: cat.id }; location.hash = '#/cat/' + encodeURIComponent(cat.id); setTimeout(pickUpload, 260); }
        if (a === 'post') { route = { name: 'cat', id: cat.id }; location.hash = '#/cat/' + encodeURIComponent(cat.id); setTimeout(function () { postEditor(cat.id, null); }, 260); }
        if (a === 'edit') editCat(cat);
        if (a === 'del') {
          var ids = filesOf(cat.id).map(function (m) { return m.id; });
          confirmDlg('删除分类', '「' + cat.name + '」及 ' + ids.length + ' 个文件将被删除，不可恢复。', '确认删除', true).then(function (y) {
            if (!y) return;
            Promise.all(ids.map(deleteRec)).then(function () {
              ids.forEach(revokeUrl);
              cats = cats.filter(function (c) { return c.id !== cat.id; });
              saveCats(); if (activeTab === cat.id) activeTab = ''; return loadAll();
            }).then(function () { toast('已删除'); render(); });
          });
        }
      };
    });
  }
  function itemMenu(m) {
    if (m.kind === 'post') {
      openSheet('<h3>' + esc(m.title || '图文') + '</h3><div class="hint">' + relTime(m.addedAt) + '</div>' +
        '<div class="menu-item" data-a="detail"><div class="ic">📖</div>阅读全文</div>' +
        '<div class="menu-item" data-a="postedit"><div class="ic">✏️</div>编辑图文</div>' +
        '<div class="menu-item danger" data-a="del"><div class="ic">🗑️</div>删除</div>', function (root) {
        root.onclick = function (e) {
          var it = e.target.closest('[data-a]'); if (!it) return;
          var a = it.getAttribute('data-a'); closeSheet();
          if (a === 'detail') location.hash = '#/item/' + m.id;
          if (a === 'postedit') postEditor(m.catId, m);
          if (a === 'del') deleteItem(m);
        };
      });
      return;
    }
    openSheet('<h3>' + esc(m.name) + '</h3><div class="hint">' + fmtBytes(m.size) + ' · ' + relTime(m.addedAt) + '</div>' +
      '<div class="menu-item" data-a="detail"><div class="ic">ℹ️</div>查看详情</div>' +
      '<div class="menu-item" data-a="download"><div class="ic">⬇️</div>下载到手机</div>' +
      '<div class="menu-item" data-a="rename"><div class="ic">✏️</div>重命名</div>' +
      '<div class="menu-item danger" data-a="del"><div class="ic">🗑️</div>删除</div>', function (root) {
      root.onclick = function (e) {
        var it = e.target.closest('[data-a]'); if (!it) return;
        var a = it.getAttribute('data-a'); closeSheet();
        if (a === 'detail') location.hash = '#/item/' + m.id;
        if (a === 'download') download(m, false);
        if (a === 'rename') promptDlg('重命名', '文件名', m.name).then(function (v) {
          if (v) putMeta(Object.assign(m, { name: v })).then(function () { toast('已重命名'); render(); });
        });
        if (a === 'del') deleteItem(m);
      };
    });
  }
  function deleteItem(m) {
    var label = m.name || m.title || '该内容';
    confirmDlg('删除', '确定删除「' + label + '」？删除后不可恢复。', '删除', true).then(function (y) {
      if (!y) return;
      var coverId = m.coverId;
      deleteRec(m.id).then(function () {
        if (coverId) {
          var t = db.transaction('blobs', 'readwrite');
          t.objectStore('blobs').delete(coverId);
          return txDone(t);
        }
      }).then(function () { revokeUrl(m.id); return loadAll(); })
        .then(function () { toast('已删除'); render(); });
    });
  }

  /* ---------- 页面 ---------- */
  function appbar(title, isHome) {
    return '<div class="appbar">' +
      (isHome ? '<div class="ttl">' + esc(title) + '</div>' :
        '<button class="abtn" data-act="back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg></button>' +
        '<div class="ttl">' + esc(title) + '</div>') +
      '<button class="abtn" data-act="menu"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button>' +
      '</div>';
  }
  function viewHome() {
    if (!activeTab || !catById(activeTab)) { var s = sortedCats(); activeTab = s.length ? s[0].id : ''; }
    var html = appbar('刚哥应用库', true) + '<main>';
    var slides = bannerSlides();
    var dots = slides.map(function (_, i) { return '<i class="' + (i === 0 ? 'on' : '') + '"></i>'; }).join('');
    html += '<div class="carousel" data-act="bannerClick"><div class="carousel-track" id="ctrack">' + slides.join('') + '</div>' +
      '<div class="carousel-dots" id="ldots">' + dots + '</div></div>';
    html += '<div class="tabs-wrap"><div class="tabs">' +
      sortedCats().map(function (c) {
        return '<div class="tab ' + (c.id === activeTab ? 'on' : '') + '" data-tab="' + c.id + '">' + esc(c.name) + '</div>';
      }).join('') + '</div><button class="tab-add" data-act="newCat">＋</button></div>';

    var list = activeTab ? filesOf(activeTab) : [];
    if (!list.length) {
      html += '<div class="empty"><div class="big">📦</div>这个分类还没有内容<br>长按顶部标签可上传文件或发布图文</div>';
    } else {
      html += '<div class="list">' + list.map(function (m) { return m.kind === 'post' ? postCard(m) : fileRow(m); }).join('') + '</div>';
    }
    html += '</main>';
    return html;
  }
  function bannerSlides() {
    var slides = [];
    bannerUrls.forEach(function (u) { slides.push('<div class="slide"><img src="' + u + '" alt=""></div>'); });
    if (!slides.length) {
      slides.push('<div class="slide ph1"><div class="ph"><div class="b1">SOFTWARE POCKET</div><div class="b2">刚哥应用库</div><div class="b3">装下所有好用的应用与资料</div></div></div>');
      slides.push('<div class="slide ph2"><div class="ph"><div class="b1">SOFTWARE GUIDE</div><div class="b2">软件使用指南</div><div class="b3">点击查看图文教程与最新公告</div></div></div>');
    }
    return slides;
  }
  function postCard(m) {
    var cover = m.coverId ? (urlCache.get(m.coverId) || '') : '';
    var body = esc(m.body || '').replace(/\n/g, '<br>');
    return '<div class="post-card" data-file="' + m.id + '">' +
      (cover ? '<div class="post-cover"><img src="' + cover + '" alt=""></div>' : '') +
      '<div class="post-body">' +
      '<div class="post-title">' + esc(m.title || '未命名图文') + '</div>' +
      (body ? '<div class="post-text">' + body + '</div>' : '') +
      '<div class="post-meta">' + relTime(m.addedAt) + '</div>' +
      '</div></div>';
  }
  function stopCarousel() {
    if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
  }
  function startCarousel() {
    stopCarousel();
    var track = $('#ctrack');
    if (!track) return;
    var slides = track.children.length;
    if (slides <= 1) return;
    var dots = $('#ldots');
    var idx = 0, touchX = 0;
    function go(i) {
      idx = (i + slides) % slides;
      track.style.transform = 'translateX(' + (-idx * 100) + '%)';
      if (dots) Array.prototype.forEach.call(dots.children, function (d, di) { d.className = (di === idx ? 'on' : ''); });
    }
    if (dots) {
      Array.prototype.forEach.call(dots.children, function (d, di) {
        d.onclick = function (ev) { ev.stopPropagation(); go(di); arm(); };
      });
    }
    track.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; stopCarousel(); }, { passive: true });
    track.addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 30) go(idx + (dx < 0 ? 1 : -1));
      arm();
    }, { passive: true });
    function arm() { stopCarousel(); carouselTimer = setInterval(function () { go(idx + 1); }, 4000); }
    arm();
  }
  function fileRow(m) {
    if (m.kind === 'post') {
      var cover = m.coverId ? (urlCache.get(m.coverId) || '') : '';
      var av = cover ? '<img src="' + cover + '">' : '<span style="font-size:21px">📝</span>';
      var sum = (m.body || '').replace(/\s+/g, ' ').slice(0, 26);
      return '<div class="row" data-file="' + m.id + '">' +
        '<div class="avatar"' + (cover ? '' : ' style="background:#eef1ff"') + '>' + av + '</div>' +
        '<div class="rmain"><div class="rtitle">' + esc(m.title || '未命名图文') + '</div>' +
        '<div class="rmeta">' + (sum ? esc(sum) + ' · ' : '') + relTime(m.addedAt) + '</div></div>' +
        '<span class="chev">›</span></div>';
    }
    var kind = kindOf(m.mime, m.name), u = urlOf(m), av;
    if (kind === 'apk') av = robotSvg();
    else if (kind === 'image' && u) av = '<img src="' + u + '">';
    else av = '<span>' + iconOf(kind) + '</span>';
    return '<div class="row" data-file="' + m.id + '"><div class="avatar">' + av + '</div>' +
      '<div class="rmain"><div class="rtitle">' + esc(m.name) + '</div>' +
      '<div class="rmeta">' + fmtBytes(m.size) + (kind === 'apk' ? '' : ' · ' + relTime(m.addedAt)) + '</div></div>' +
      '<button class="dl" data-dl="' + m.id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg></button></div>';
  }
  function viewCat(id) {
    var c = catById(id); if (!c) { location.hash = '#/'; return ''; }
    activeTab = id;
    var list = filesOf(id);
    var html = appbar(c.name, false) + '<main>';
    html += '<div class="sec">' + list.length + ' 个文件 · ' + fmtBytes(list.reduce(function (s, m) { return s + m.size; }, 0)) + '</div>';
    html += '<div class="list" style="margin-top:0">' +
      (list.length ? list.map(fileRow).join('') : '<div class="empty" style="padding:34px 10px"><div class="big">📂</div>暂无文件</div>') + '</div>';
    html += '<div style="padding:14px 12px 90px;display:flex;gap:10px">' +
      '<button class="btn" data-act="upload" style="flex:1">上传文件</button>' +
      '<button class="btn ghost" data-act="newPost" style="flex:1">发布图文</button></div>';
    html += '</main>';
    return html;
  }
  function viewDetail(id) {
    var m = byId(id); if (!m) { location.hash = '#/'; return ''; }
    var cat = catById(m.catId);
    if (m.kind === 'post') {
      var cover = m.coverId ? (urlCache.get(m.coverId) || '') : '';
      var html2 = appbar('图文详情', false) + '<main>';
      if (cover) html2 += '<img src="' + cover + '" style="width:100%;display:block">';
      html2 += '<div class="card"><div style="font-size:18px;font-weight:700;line-height:1.45">' + esc(m.title) + '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin:8px 0 12px">' + (cat ? esc(cat.name) + ' · ' : '') + relTime(m.addedAt) + '</div>' +
        '<p>' + esc(m.body || '暂无正文') + '</p></div>';
      html2 += '<div class="actions"><button class="btn ghost" data-act="editPost">编辑图文</button>' +
        '<button class="btn danger" data-act="delete">删除</button></div></main>';
      return html2;
    }
    var kind = kindOf(m.mime, m.name), u = urlOf(m);
    var av = kind === 'image' && u ? '<img src="' + u + '">' : iconOf(kind);
    var cat = catById(m.catId);
    var html = appbar('详情', false) + '<main>';
    html += '<div class="detail-head"><div class="dhead-ic">' + av + '</div><div style="min-width:0">' +
      '<div class="dhead-name">' + esc(m.name) + '</div>' +
      '<div class="dhead-meta">' + fmtBytes(m.size) + ' · ' + relTime(m.addedAt) + (cat ? ' · ' + esc(cat.name) : '') + '</div></div></div>';
    html += '<div class="card"><h4>介绍</h4><p>' + esc(m.note || '暂无介绍，点击右侧「编辑介绍」补充。') + '</p></div>';
    html += '<div class="card" style="display:flex;gap:10px">' +
      '<button class="btn ghost" data-act="editNote">编辑介绍</button>' +
      '<button class="btn ghost" data-act="preview">预览</button></div>';
    html += '<div class="actions">' +
      (kind === 'apk'
        ? '<button class="btn" data-act="install">下载并安装</button><button class="btn ghost" data-act="save">仅下载</button>'
        : '<button class="btn" data-act="save">下载到手机</button>') +
      '<button class="btn danger" data-act="delete">删除</button></div>';
    html += '</main>';
    return html;
  }
  function viewRecords() {
    var html = appbar('下载记录', false) + '<main>';
    if (!records.length) html += '<div class="empty"><div class="big">🕘</div>还没有下载记录</div>';
    else {
      html += '<div class="list">' + records.map(function (r) {
        return '<div class="row"><div class="avatar"><span>' + (r.ok ? '✅' : '⚠️') + '</span></div>' +
          '<div class="rmain"><div class="rtitle">' + esc(r.name) + '</div>' +
          '<div class="rmeta">' + relTime(r.time) + ' · ' + fmtBytes(r.size) + '</div></div>' +
          '<span style="font-size:11.5px;color:var(--muted)">' + (r.ok ? '成功' : '失败') + '</span></div>';
      }).join('') + '</div>' +
        '<div style="padding:14px 12px 90px"><button class="btn ghost" data-act="clearRec">清空下载记录</button></div>';
    }
    html += '</main>';
    return html;
  }
  function viewNotice() {
    var html = appbar('公告与客服', false) + '<main>';
    html += '<div class="notice-hero"><h3>专区公告</h3><p>' + esc(settings.announcement || '暂无公告') + '</p></div>';
    html += '<div class="notice-body">如需帮助或反馈，请联系客服：' + esc(settings.serviceQQ || '未设置') + '</div>';
    html += '<button class="route" data-act="copyQQ">复制客服联系方式</button>';
    html += '<button class="route alt" data-act="records">查看我的下载记录</button>';
    html += '<div style="height:80px"></div></main>';
    return html;
  }
  function viewCats() {
    var html = appbar('分类管理', false) + '<main>';
    html += '<div class="list" style="margin-top:12px">' + sortedCats().map(function (c) {
      return '<div class="row"><div class="avatar"><span>' + (c.emoji || '📁') + '</span></div>' +
        '<div class="rmain"><div class="rtitle">' + esc(c.name) + '</div>' +
        '<div class="rmeta">' + filesOf(c.id).length + ' 个文件</div></div>' +
        '<button class="dl" data-editcat="' + c.id + '" style="border-color:var(--line);color:var(--muted)">✎</button>' +
        '<button class="dl" data-delcat="' + c.id + '" style="border-color:rgba(240,69,95,.3);color:var(--danger)">🗑</button></div>';
    }).join('') + '</div>';
    html += '<div style="padding:14px 12px 90px"><button class="btn" data-act="newCat">＋ 新建分类</button></div></main>';
    return html;
  }
  function viewSettings() {
    var html = appbar('设置', false) + '<main>';
    html += '<div class="sec">外观</div><div class="list" style="margin-top:0"><div class="srow"><div>主题</div><div class="seg">' +
      ['auto','light','dark'].map(function (t) {
        var nm = { auto: '跟随系统', light: '浅色', dark: '深色' }[t];
        return '<button data-theme="' + t + '" class="' + (settings.theme === t ? 'on' : '') + '">' + nm + '</button>';
      }).join('') + '</div></div></div>';
    html += '<div class="sec">内容</div><div class="list" style="margin-top:0">' +
      '<div class="menu-item" data-act="editAnn"><div class="ic">📢</div>编辑公告</div>' +
      '<div class="menu-item" data-act="editQQ"><div class="ic">💬</div>客服联系方式</div>' +
      '<div class="menu-item" data-act="lines"><div class="ic">🧭</div>线路管理</div>' +
      '<div class="menu-item" data-act="banner"><div class="ic">🖼️</div>更换首页横幅</div></div>';
    html += '<div class="sec">数据</div><div class="list" style="margin-top:0">' +
      '<div class="menu-item" data-act="backup"><div class="ic">📤</div>导出备份</div>' +
      '<div class="menu-item" data-act="restore"><div class="ic">📥</div>导入备份</div>' +
      '<div class="menu-item danger" data-act="clear"><div class="ic">🗑️</div>清空全部数据</div></div>';
    html += '<div class="sec">关于</div><div class="list" style="margin-top:0">' +
      '<div class="srow"><div>版本</div><span style="color:var(--muted)">1.1.0</span></div>' +
      '<div class="srow"><div>存储</div><span style="color:var(--muted)">' + fileMetas.length + ' 个文件 · ' + fmtBytes(totalSize()) + '</span></div></div>';
    html += '<div style="height:80px"></div></main>';
    return html;
  }
  function viewHelp() {
    var html = appbar('使用说明', false) + '<main>';
    html += '<div class="card"><h4>框架</h4><p>顶部标题栏（右侧 ⋮ 菜单）→ 横幅 → 横向分类标签 → 内容列表。点条目进详情，点右侧圆形按钮直接下载。</p></div>';
    html += '<div class="card"><h4>分类</h4><p>点标签末尾「＋」新建；长按标签可上传、编辑、删除。删除分类会连同文件一起删除。</p></div>';
    html += '<div class="card"><h4>上传与删除</h4><p>进入分类后点「上传文件到本分类」可多选；长按条目或进详情可删除、重命名。</p></div>';
    html += '<div class="card"><h4>安装 APK</h4><p>在分类列表点 APK 右侧按钮会直接下载并调起安装；详情页可选择「仅下载」。首次安装需在系统设置中允许本应用安装未知应用。</p></div>';
    html += '<div class="card"><h4>下载记录 / 客服</h4><p>右上角 ⋮ → 下载记录；公告与客服页可复制客服联系方式。</p></div>';
    html += '<div class="card"><h4>备份</h4><p>设置 → 导出备份（含全部文件内容），换机后用「导入备份」恢复。</p></div>';
    html += '<div style="height:80px"></div></main>';
    return html;
  }

  /* ---------- 路由 ---------- */
  function parse() {
    var h = location.hash || '#/';
    if (h.indexOf('#/cat/') === 0) return { name: 'cat', id: decodeURIComponent(h.slice(6)) };
    if (h.indexOf('#/item/') === 0) return { name: 'item', id: decodeURIComponent(h.slice(7)) };
    if (h === '#/records') return { name: 'records' };
    if (h === '#/notice') return { name: 'notice' };
    if (h === '#/cats') return { name: 'cats' };
    if (h === '#/settings') return { name: 'settings' };
    if (h === '#/help') return { name: 'help' };
    return { name: 'home' };
  }
  function render() {
    if (!splashDone) return;
    stopCarousel();
    route = parse();
    var html;
    if (route.name === 'cat') html = viewCat(route.id);
    else if (route.name === 'item') html = viewDetail(route.id);
    else if (route.name === 'records') html = viewRecords();
    else if (route.name === 'notice') html = viewNotice();
    else if (route.name === 'cats') html = viewCats();
    else if (route.name === 'settings') html = viewSettings();
    else if (route.name === 'help') html = viewHelp();
    else html = viewHome();
    if (!html) return;
    $('#app').innerHTML = html;
    bind(); hydrate();
  }
  function hydrate() {
    $$('[data-file]').forEach(function (el) {
      var m = byId(el.getAttribute('data-file'));
      if (!m) return;
      var id = null;
      if (m.kind === 'post') { if (m.coverId && !urlCache.has(m.coverId)) id = m.coverId; }
      else if (kindOf(m.mime, m.name) === 'image' && !urlOf(m)) id = m.id;
      if (!id) return;
      ensureUrlById(id).then(function (u) {
        if (!u) return;
        var a = el.querySelector('.avatar');
        if (a && !a.querySelector('img')) a.innerHTML = '<img src="' + u + '">';
      });
    });
  }

  /* ---------- 事件 ---------- */
  function bind() {
    var app = $('#app');
    app.onclick = function (e) {
      var ln = e.target.closest('[data-line]');
      if (ln) { openLine(ln.getAttribute('data-line')); return; }
      var dl = e.target.closest('[data-dl]');
      if (dl) { e.stopPropagation(); var m1 = byId(dl.getAttribute('data-dl')); if (m1) download(m1, kindOf(m1.mime, m1.name) === 'apk'); return; }
      var ec = e.target.closest('[data-editcat]');
      if (ec) { var c1 = catById(ec.getAttribute('data-editcat')); if (c1) editCat(c1); return; }
      var dc = e.target.closest('[data-delcat]');
      if (dc) { var c2 = catById(dc.getAttribute('data-delcat')); if (c2) catMenu(c2); return; }
      var tab = e.target.closest('[data-tab]');
      if (tab) { activeTab = tab.getAttribute('data-tab'); render(); return; }
      var act = e.target.closest('[data-act]');
      if (act) {
        var a = act.getAttribute('data-act');
        if (a === 'back') { location.hash = '#/'; return; }
        if (a === 'menu') { mainMenu(); return; }
        if (a === 'bannerClick') { location.hash = '#/notice'; return; }
        if (a === 'newCat') { editCat(null); return; }
        if (a === 'upload') { pickUpload(); return; }
        if (a === 'newPost' && route.name === 'cat') { postEditor(route.id, null); return; }
        if (a === 'editPost' && route.name === 'item') { var mp = byId(route.id); if (mp) postEditor(mp.catId, mp); return; }
        if (a === 'banner') { pickBanner(); return; }
        if (a === 'install' && route.name === 'item') { var m2 = byId(route.id); if (m2) download(m2, true); return; }
        if (a === 'save' && route.name === 'item') { var m3 = byId(route.id); if (m3) download(m3, false); return; }
        if (a === 'preview' && route.name === 'item') { var m4 = byId(route.id); if (m4) preview(m4); return; }
        if (a === 'delete' && route.name === 'item') { var m5 = byId(route.id); if (m5) deleteItem(m5); return; }
        if (a === 'editNote' && route.name === 'item') {
          var m6 = byId(route.id);
          promptDlg('编辑介绍', '这段文字会显示在详情页', m6.note || '').then(function (v) {
            if (v == null) return;
            m6.note = v; putMeta(m6).then(function () { toast('已保存'); render(); });
          });
          return;
        }
        if (a === 'editAnn') {
          openSheet('<h3>编辑公告</h3><div class="field"><label>公告内容</label><textarea id="ann" rows="5">' + esc(settings.announcement || '') + '</textarea></div>' +
            '<div class="actions" style="padding:0"><button class="btn ghost" data-x="c">取消</button><button class="btn" data-x="ok">保存</button></div>',
            function (root) {
              $('[data-x="c"]', root).onclick = closeSheet;
              $('[data-x="ok"]', root).onclick = function () {
                settings.announcement = $('#ann', root).value.trim(); saveSettings(); closeSheet(); toast('公告已更新'); render();
              };
            });
          return;
        }
        if (a === 'editQQ') {
          promptDlg('客服联系方式', 'QQ / 微信 / 群号', settings.serviceQQ || '').then(function (v) {
            if (v == null) return;
            settings.serviceQQ = v; saveSettings(); toast('已保存'); render();
          });
          return;
        }
        if (a === 'lines') { openLinesManager(); return; }
        if (a === 'copyQQ') {
          try {
            var ta = document.createElement('textarea'); ta.value = settings.serviceQQ || ''; document.body.appendChild(ta);
            ta.select(); document.execCommand('copy'); ta.remove(); toast('已复制客服联系方式');
          } catch (err) { toast('复制失败，请手动记录：' + (settings.serviceQQ || '')); }
          return;
        }
        if (a === 'clearRec') { records = []; saveRecords(); render(); toast('已清空'); return; }
        if (a === 'backup') { exportBackup(); return; }
        if (a === 'restore') { importBackup(); return; }
        if (a === 'clear') { clearAll(); return; }
      }
      var f = e.target.closest('[data-file]');
      if (f) { location.hash = '#/item/' + f.getAttribute('data-file'); return; }
      var th = e.target.closest('[data-theme]');
      if (th) { settings.theme = th.getAttribute('data-theme'); saveSettings(); applyTheme(); render(); return; }
    };

    var timer = null, lp = false;
    app.addEventListener('touchstart', function (e) {
      var el = e.target.closest('[data-tab]') || e.target.closest('[data-file]');
      if (!el) return;
      lp = false;
      timer = setTimeout(function () {
        lp = true; haptic();
        if (el.hasAttribute('data-tab')) { var c = catById(el.getAttribute('data-tab')); if (c) catMenu(c); }
        else { var m = byId(el.getAttribute('data-file')); if (m) itemMenu(m); }
        timer = null;
      }, 520);
    }, { passive: true });
    var clr = function () { if (timer) { clearTimeout(timer); timer = null; } };
    app.addEventListener('touchend', clr);
    app.addEventListener('touchmove', clr, { passive: true });
    app.addEventListener('touchcancel', clr);
    app.addEventListener('click', function (e) {
      if (lp) { lp = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
    startCarousel();
  }

  /* ---------- 备份 ---------- */
  function exportBackup() {
    toast('正在打包备份…');
    var list = fileMetas.slice(), out = [], chain = Promise.resolve(), done = 0;
    list.forEach(function (m) {
      chain = chain.then(function () {
        return getBlob(m.id).then(function (b) {
          if (!b) return;
          return blobToBase64(b).then(function (b64) {
            out.push({ id: m.id, catId: m.catId, name: m.name, mime: m.mime, size: m.size, addedAt: m.addedAt, note: m.note || '', data: b64 });
            done++; if (done % 5 === 0) toast('已处理 ' + done + '/' + list.length);
          });
        });
      });
    });
    chain.then(function () {
      var payload = { app: 'pocketark', version: 1, exportedAt: Date.now(), categories: cats, files: out };
      var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      var r = saveBase64('gangge-applib-backup-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json', b64);
      toast(r.indexOf('OK') === 0 ? '备份已保存' : '备份失败');
    });
  }
  function importBackup() {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; document.body.removeChild(inp); if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var d; try { d = JSON.parse(fr.result); } catch (e) { toast('格式不正确'); return; }
        if (!d || d.app !== 'pocketark' || !Array.isArray(d.files)) { toast('不是有效备份'); return; }
        confirmDlg('导入备份', '将用 ' + d.files.length + ' 个文件与 ' + (d.categories || []).length + ' 个分类替换当前数据。', '导入并覆盖', true)
          .then(function (y) {
            if (!y) return;
            clearDB().then(function () {
              cats = (d.categories || []).map(function (c) {
                return { id: c.id || uid(), name: c.name || '未命名', emoji: c.emoji || '📁', order: c.order || 0 };
              });
              saveCats();
              var chain = Promise.resolve(), ok = 0;
              d.files.forEach(function (f2) {
                chain = chain.then(function () {
                  var bin = atob(f2.data || ''), arr = new Uint8Array(bin.length);
                  for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                  var blob = new Blob([arr], { type: f2.mime || '' });
                  var meta = { id: f2.id || uid(), catId: f2.catId, name: f2.name || '未命名', mime: f2.mime || '', size: f2.size || blob.size, addedAt: f2.addedAt || Date.now(), note: f2.note || '' };
                  return putFile(meta, blob).then(function () { ok++; });
                });
              });
              return chain.then(loadAll).then(function () { toast('导入完成：' + ok + ' 个文件'); render(); });
            });
          });
      };
      fr.readAsText(f);
    };
    inp.click();
  }
  function clearAll() {
    confirmDlg('清空全部数据', '分类与文件将全部删除，无法恢复。建议先导出备份。', '确认清空', true).then(function (y) {
      if (!y) return;
      var ids = fileMetas.map(function (m) { return m.id; });
      clearDB().then(function () {
        ids.forEach(revokeUrl); cats = []; saveCats(); activeTab = '';
        localStorage.setItem('pa_seeded', '1'); return loadAll();
      }).then(function () { toast('已清空'); render(); });
    });
  }

  /* ---------- 线路选择页（第 2 页） ---------- */
  var linesDone = false;

  function defaultLines() {
    var a = [];
    for (var i = 1; i <= 4; i++) a.push({ n: i, title: i + '号路线', url: '' });
    return a;
  }
  function getLines() {
    if (!settings.lines || !settings.lines.length) settings.lines = defaultLines();
    return settings.lines;
  }
  function hostOf(u) {
    try { return String(u).replace(/^https?:\/\//i, '').split('/')[0] || u; } catch (e) { return u; }
  }
  function normUrl(u) {
    u = (u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u;
  }

  function viewLines() {
    var lines = getLines();
    var html = '<main class="lines">' +
      '<div class="lines-hero"><span class="lh-tag">WELCOME</span><h2>选择线路进入</h2>' +
      '<p>为保障顺利进入，请任选一条线路。<br>线路均为独立入口，打不开时可切换下一条。</p>' +
      '<div class="lh-dots"><i></i><i></i><i></i></div></div>' +
      '<div class="lines-ps">PS：默认请选择 1 号路线；如 1 号打不开，可依次尝试 2、3、4 号路线，或使用底部备用线路。</div>' +
      '<div class="lines-title">全部线路</div>' +
      lines.map(function (l, i) {
        var ok = !!l.url;
        return '<div class="route-card r' + (i + 1) + '" data-line="' + l.n + '">' +
          '<div class="num">' + l.n + '</div>' +
          '<div class="rc-main"><div class="rc-t">' + esc(l.title) +
          '<span class="rc-state' + (ok ? '' : ' off') + '">' + (ok ? '已配置' : '待配置') + '</span></div>' +
          '<div class="rc-s">' + esc(ok ? hostOf(l.url) : '未配置，点击填写网址') + '</div></div>' +
          '<span class="go">›</span></div>';
      }).join('') +
      '<div class="backup" data-line="backup">以上线路都打不开？点我使用备用线路' +
      '<div style="font-size:11px;margin-top:4px;opacity:.75">' +
      esc(settings.backupUrl ? hostOf(settings.backupUrl) : '未配置，点击设置') + '</div></div>' +
      '<div class="lines-foot">刚哥应用库 · v1.1.0</div></main>';
    return html;
  }
  function renderLines() { $('#app').innerHTML = viewLines(); bind(); }

  function openLine(key) {
    var item = null;
    if (key === 'backup') item = { title: settings.backupTitle || '备用线路', url: settings.backupUrl || '' };
    else {
      var lines = getLines();
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].n) === String(key)) { item = lines[i]; break; }
      }
    }
    if (!item) return;
    if (!item.url) { lineEditor(key); return; }
    $('#connectText').textContent = '正在打开 ' + (item.title || '线路') + '…';
    $('#connect').classList.add('on');
    setTimeout(function () {
      $('#connect').classList.remove('on');
      if (window.PA && window.PA.openUrl) window.PA.openUrl(item.url, item.title || '刚哥应用库');
      else { try { window.open(item.url, '_blank'); } catch (e) {} }
      linesDone = true;
      render();
    }, 450);
  }

  function saveLine(key, title, url) {
    if (key === 'backup') {
      settings.backupUrl = url;
      settings.backupTitle = title || '备用线路';
    } else {
      var lines = getLines();
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].n) === String(key)) {
          lines[i].title = title || lines[i].title;
          lines[i].url = url;
          break;
        }
      }
    }
    saveSettings();
  }

  function lineEditor(key) {
    var item = null;
    if (key === 'backup') item = { title: settings.backupTitle || '备用线路', url: settings.backupUrl || '' };
    else {
      var lines = getLines();
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].n) === String(key)) { item = lines[i]; break; }
      }
    }
    if (!item) return;
    openSheet('<h3>线路设置</h3><div class="hint">这条线路点击后打开的网址</div>' +
      '<div class="field"><label>名称</label><input id="ln" maxlength="20" value="' + esc(item.title || '') + '"></div>' +
      '<div class="field"><label>网址</label><input id="lu" placeholder="https://example.com" value="' + esc(item.url || '') + '"></div>' +
      '<div class="actions" style="padding:0"><button class="btn ghost" data-x="c">取消</button>' +
      '<button class="btn ghost" data-x="clr">清除</button><button class="btn" data-x="ok">保存</button></div>',
      function (root) {
        $('[data-x="c"]', root).onclick = closeSheet;
        $('[data-x="clr"]', root).onclick = function () {
          saveLine(key, item.title, ''); closeSheet(); toast('已清除');
          if (!linesDone) renderLines(); else if (route.name === 'settings') render();
        };
        $('[data-x="ok"]', root).onclick = function () {
          var t = $('#ln', root).value.trim();
          var u = normUrl($('#lu', root).value);
          if (u && !/^https?:\/\/[^\s]+$/i.test(u)) { toast('网址格式不正确'); return; }
          saveLine(key, t, u); closeSheet(); toast('已保存');
          if (!linesDone) renderLines(); else if (route.name === 'settings') render();
        };
      });
  }

  function openLinesManager() {
    var rows = getLines().map(function (l) {
      return '<div class="menu-item" data-lk="' + l.n + '"><div class="ic">' + l.n + '</div>' +
        '<div style="flex:1;min-width:0"><div>' + esc(l.title) + '</div>' +
        '<div style="font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
        esc(l.url ? hostOf(l.url) : '未配置') + '</div></div></div>';
    }).join('');
    rows += '<div class="menu-item" data-lk="backup"><div class="ic">🛟</div>' +
      '<div style="flex:1;min-width:0"><div>' + esc(settings.backupTitle || '备用线路') + '</div>' +
      '<div style="font-size:11px;color:var(--muted)">' +
      esc(settings.backupUrl ? hostOf(settings.backupUrl) : '未配置') + '</div></div></div>';
    openSheet('<h3>线路管理</h3><div class="hint">点击一条线路修改名称与网址</div>' + rows, function (root) {
      root.onclick = function (e) {
        var it = e.target.closest('[data-lk]'); if (!it) return;
        var k = it.getAttribute('data-lk'); closeSheet(); lineEditor(k);
      };
    });
  }

  /* ---------- 开屏画面 ---------- */
  var splashTimer = null, splashDone = false, splashLeft = 5;

  function splashHtml() {
    return '<div class="splash">' +
      '<img class="bg" src="splash.jpg" alt="">' +
      '<div class="skip" id="cd">5s</div>' +
      '<div class="ver">v1.1.0 · 本地离线</div></div>';
  }

  function showSplash() {
    // 网页副本（经线路在内置浏览器打开，无 PA 桥）：不显示开屏倒计时，直接进内容
    if (!window.PA) {
      splashDone = true;
      linesDone = true;
      render();
      return;
    }
    splashDone = false; splashLeft = 5;
    $('#app').innerHTML = splashHtml();
    var finish = function () {
      if (splashDone) return;
      splashDone = true;
      if (splashTimer) { clearInterval(splashTimer); splashTimer = null; }
      if (linesDone) render(); else renderLines();
    };
    splashTimer = setInterval(function () {
      splashLeft--;
      if (splashLeft <= 0) { finish(); return; }
      var cd = $('#cd');
      if (cd) cd.textContent = splashLeft + 's';
    }, 1000);
  }

  /* ---------- 返回键 ---------- */
  window.paBack = function () {
    if (!splashDone) return true;
    if (!linesDone) return true;
    if ($('#previewMask').classList.contains('on')) { closePreview(); return true; }
    if ($('#sheetMask').classList.contains('on')) { closeSheet(); return true; }
    if (route.name !== 'home') { location.hash = '#/'; return true; }
    return false;
  };

  /* ---------- 初始化 ---------- */
  var inited = false;
  function init() {
    if (inited) return; inited = true;
    loadSettings(); loadRecords(); applyTheme(); loadCats(); seed();
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var cb = function () { if (settings.theme === 'auto') applyTheme(); };
      if (mq.addEventListener) mq.addEventListener('change', cb); else if (mq.addListener) mq.addListener(cb);
    }
    window.addEventListener('hashchange', render);
    $('#sheetMask').addEventListener('click', function (e) { if (e.target.id === 'sheetMask') closeSheet(); });
    showSplash();
    openDB().then(function () { return Promise.all([loadAll(), loadBanners()]); }).then(function () {
      if (splashDone && linesDone) render();
    }).catch(function (err) {
      if (splashDone && linesDone) render();
      toast('存储初始化失败：' + (err && err.message ? err.message : '未知错误'));
    });
  }
  document.addEventListener('DOMContentLoaded', init);
  if (document.readyState === 'interactive' || document.readyState === 'complete') init();
})();

