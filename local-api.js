/* 照搬版本地 API 模拟器：在 Vue 加载前定义全局函数，彻底替代原站接口 */
(function () {
  var CACHE_URL = new URL('data/cache_site.json', document.baseURI).href;
  var LOCAL_CACHE = null;

  function loadCache() {
    if (LOCAL_CACHE) return Promise.resolve(LOCAL_CACHE);
    return fetch(CACHE_URL).then(function (r) { return r.json(); }).then(function (j) {
      LOCAL_CACHE = j;
      return j;
    });
  }

  // 直接返回业务数据对象（组件期望 axios 响应拦截器剥离后的结构：{code,message,data}）
  function resp(data) {
    return Promise.resolve(data);
  }

  function sites() {
    return (LOCAL_CACHE && LOCAL_CACHE.data && LOCAL_CACHE.data.sites) || [];
  }

  function parseArticles(site) {
    if (!site || !site.articles) return [];
    try {
      var arr = JSON.parse(site.articles);
      if (Array.isArray(arr)) return arr.map(function (x) { return x.article || x; });
    } catch (e) {}
    return [];
  }

  // 根据 type_id / 路由 code 找出应显示的文章列表
  function collectArticles(type_id) {
    var all = sites();
    var list = [];

    // 1) 按 type_id 精确匹配站点
    var matched = null;
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].id) === String(type_id)) { matched = all[i]; break; }
    }
    if (matched) {
      list = parseArticles(matched);
      if (list.length) return list;
      // 父栏目：聚合所有子栏目文章
      var kids = all.filter(function (s) { return String(s.parent_id) === String(matched.id); });
      kids.forEach(function (k) { list = list.concat(parseArticles(k)); });
      if (list.length) return list;
    }

    // 2) 回退：按文章 type_id 聚合
    for (var k2 = 0; k2 < all.length; k2++) {
      parseArticles(all[k2]).forEach(function (art) {
        if (String(art.type_id) === String(type_id)) list.push(art);
      });
    }
    if (list.length) return list;

    // 3) 回退：用当前路由 code 找站点（#/site/xxx）
    var hash = location.hash || '';
    var m = hash.match(/\/site\/([^/?]+)/);
    if (m) {
      var code = m[1];
      var routeSite = all.filter(function (s) { return s.code === code; })[0];
      if (routeSite) {
        list = parseArticles(routeSite);
        if (!list.length) {
          var children = all.filter(function (s) { return String(s.parent_id) === String(routeSite.id); });
          children.forEach(function (c) { list = list.concat(parseArticles(c)); });
        }
        if (list.length) return list;
      }
    }
    return [];
  }

  function articles(type_id, page, size, complex) {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    var list = collectArticles(type_id);
    if (complex) {
      var kw = String(complex).toLowerCase();
      list = list.filter(function (a) {
        return String(a.name || '').toLowerCase().indexOf(kw) > -1;
      });
    }
    var count = list.length;
    var start = (page - 1) * size;
    // 组件直接使用扁平文章对象（name / img_url / create_time / summary）
    var data = list.slice(start, start + size);
    return resp({ code: '1000', message: 'success', data: { count: count, data: data } });
  }

  function articleById(id) {
    var all = sites();
    for (var i = 0; i < all.length; i++) {
      var arr = parseArticles(all[i]);
      for (var j = 0; j < arr.length; j++) {
        if (String(arr[j].id) === String(id)) {
          return resp({ code: '1000', message: 'success', data: arr[j] });
        }
      }
    }
    return resp({ code: '1000', message: 'success', data: {} });
  }

  function localRequest(url, body, params) {
    body = body || {};
    params = params || {};
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    return loadCache().then(function () {
      if (url.indexOf('data_cache_site') > -1) return resp(LOCAL_CACHE);
      if (url.indexOf('/api/guest/articles') > -1) {
        return articles(body.type_id || params.type_id, body.page || params.page,
          body.size || params.size, body.complex || params.complex);
      }
      if (url.indexOf('/api/guest/article/') > -1) {
        var id = url.split('/api/guest/article/')[1].split('?')[0];
        return articleById(id);
      }
      if (url.indexOf('/api/guest/actis') > -1) {
        return resp({ code: '1000', message: 'success', data: { count: 0, data: [] } });
      }
      // 其余接口返回空成功，避免 Network Error 弹窗
      return resp({ code: '1000', message: 'success', data: { count: 0, data: [] } });
    });
  }

  window.__localRequest = localRequest;
  window.__loadCache = loadCache;
})();
