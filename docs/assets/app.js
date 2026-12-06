// AI 항해단 교육 자료 — 해시 라우팅 한 장짜리 사이트
//   #/            홈(차시 목록)
//   #/02          2차시 페이지 (docs/lessons/02/page.md)
//   #/02/prompts  2차시 하위 페이지 (docs/lessons/02/prompts.md)
//   #/new         새 페이지 만들기 (GitHub에서 파일을 만드는 방식)
(function () {
  "use strict";

  var REPO = "Jlim01/coast_guard_project1";
  var BRANCH = "main";
  var GH = "https://github.com/" + REPO;
  var FILE_EXT = /\.(pptx?|pdf|docx?|xlsx?|hwpx?|zip|csv|txt|png|jpe?g|gif|mp4)$/i;
  var DRAFT_KEY = "lesson-draft-v1";

  var view = document.getElementById("view");
  var crumbs = document.getElementById("crumbs");
  var actions = document.getElementById("top-actions");
  var navLessons = document.getElementById("nav-lessons");
  var sidebar = document.getElementById("sidebar");
  var scrim = document.getElementById("scrim");
  var menuBtn = document.getElementById("menu-btn");

  var lessons = null; // lessons.json
  var lessonsPromise = null;

  // ---------- 편집 비밀번호 ----------
  // 편집·파일 올리기·새 페이지 앞에 묻는 비밀번호. 저장소가 공개라 비밀번호 자체가 아니라 해시만 둔다.
  // 실제로 저장할 수 있는지는 GitHub 계정 권한이 정하고, 이 확인은 사이트에서 한 번 더 막는 단계다.
  // 비밀번호를 바꾸려면: python -c "import hashlib;print(hashlib.sha256(b'ai-voyagers-lessons:새비밀번호').hexdigest())"
  var EDIT_HASH = "df4cfd5f1632a057da4ed3c7796a1467402c34cc0180ed8345df6c2ce7c1189a";
  var EDIT_SALT = "ai-voyagers-lessons:";
  var EDIT_HINT = "w~!";
  var UNLOCK_KEY = "editor-unlocked-v1";
  var UNLOCK_MS = 30 * 60 * 1000; // 한 번 맞히면 이 탭에서 30분 동안 다시 묻지 않음

  // 클릭 처리 안에서 바로 새 창을 열 수 있도록 동기식 SHA-256 (crypto.subtle은 비동기라 팝업이 막힐 수 있음)
  function sha256(str) {
    var bytes = unescape(encodeURIComponent(str)), K = [], H = [], i, j;
    var isPrime = function (n) { for (var f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; };
    for (var n = 2, c = 0; c < 64; n++) if (isPrime(n)) {
      if (c < 8) H[c] = (Math.pow(n, 1 / 2) * 4294967296) | 0;
      K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0;
    }
    var words = [], len = bytes.length * 8;
    for (i = 0; i < bytes.length; i++) words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    words[len >> 5] |= 0x80 << (24 - (len % 32));
    words[(((len + 64) >> 9) << 4) + 15] = len;
    var rotr = function (x, r) { return (x >>> r) | (x << (32 - r)); };
    for (i = 0; i < words.length; i += 16) {
      var w = [], a = H[0], b = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        if (j < 16) w[j] = words[i + j] | 0;
        else {
          var s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
          var s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
          w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
        }
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[j] + w[j]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & cc) ^ (b & cc))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }

  function isUnlocked() {
    try { var t = Number(sessionStorage.getItem(UNLOCK_KEY)); return t && Date.now() - t < UNLOCK_MS; } catch (e) { return false; }
  }
  function setUnlocked() { try { sessionStorage.setItem(UNLOCK_KEY, String(Date.now())); } catch (e) {} }

  // 비밀번호 창. 맞히면 onOk()를 클릭 처리 안에서 바로 부른다.
  function askPassword(purpose, onOk) {
    if (isUnlocked()) { onOk(); return; }
    var input = el("input", { id: "pw-input", type: "password", autocomplete: "current-password", required: "" });
    var err = el("p", { class: "pw-error", role: "alert" });
    var cancel = el("button", { type: "button", class: "pill", text: "취소" });
    var form = el("form", { class: "pw-form" }, [
      el("h2", { text: "편집 비밀번호" }),
      el("p", { class: "hint", text: purpose + " 비밀번호를 입력해 주세요." }),
      el("label", { for: "pw-input", class: "pw-label", text: "비밀번호" }), input,
      el("p", { class: "hint", text: "힌트: " + EDIT_HINT }),
      err,
      el("div", { class: "pw-actions" }, [cancel, el("button", { type: "submit", class: "pill primary", text: "확인" })])
    ]);
    var dlg = el("dialog", { class: "pw-dialog", "aria-labelledby": "pw-title" }, [form]);
    form.querySelector("h2").id = "pw-title";
    document.body.append(dlg);
    var close = function () { dlg.close(); dlg.remove(); };
    cancel.addEventListener("click", close);
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sha256(EDIT_SALT + input.value) === EDIT_HASH) { setUnlocked(); close(); onOk(); }
      else { err.textContent = "비밀번호가 맞지 않습니다. 다시 입력해 주세요."; input.select(); }
    });
    dlg.showModal();
    input.focus();
  }

  // data-guard가 붙은 링크(편집, 파일 올리기, GitHub에 저장)는 비밀번호를 맞힌 뒤에 연다
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-guard]");
    if (!a || isUnlocked()) return;
    e.preventDefault();
    askPassword(a.getAttribute("data-guard"), function () {
      if (a.target === "_blank") window.open(a.href, "_blank", "noopener");
      else location.href = a.href;
    });
  }, true);

  // ---------- 공통 ----------
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c != null) n.append(c); });
    return n;
  }
  function pad(id) { return String(id).padStart(2, "0"); }
  function lessonLabel(id) { return Number(id) + "차시"; }
  function fmtSize(b) {
    if (b == null) return "";
    if (b < 1024) return b + " B";
    if (b < 1048576) return Math.round(b / 1024) + " KB";
    return (b / 1048576).toFixed(1) + " MB";
  }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    return m ? m[1] + "년 " + Number(m[2]) + "월 " + Number(m[3]) + "일" : d || "";
  }
  function today() {
    var d = new Date(), z = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; }
  }

  function parseFrontmatter(text) {
    text = text.replace(/^﻿/, "");
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    var data = {};
    if (!m) return { data: data, body: text };
    m[1].split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(":");
      if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    });
    return { data: data, body: text.slice(m[0].length) };
  }

  // lessons.json에 아직 없는 차시 폴더(사이트의 "새 페이지"로 막 만든 것)를 GitHub에서 찾아 덧붙인다.
  // 결과는 10분 동안 이 탭에 보관해 GitHub API 호출 한도(시간당 60회)를 아낀다.
  function discoverNew(known) {
    var KEY = "lesson-dirs-v1", cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { cached = null; }
    var dirsP = cached && Date.now() - cached.t < 600000 ? Promise.resolve(cached.dirs)
      : fetch("https://api.github.com/repos/" + REPO + "/contents/docs/lessons?ref=" + BRANCH)
          .then(function (r) { if (!r.ok) throw 0; return r.json(); })
          .then(function (items) {
            var dirs = items.filter(function (i) { return i.type === "dir"; }).map(function (i) { return i.name; });
            try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), dirs: dirs })); } catch (e) {}
            return dirs;
          });
    return dirsP.then(function (dirs) {
      var missing = dirs.filter(function (d) { return /^\d{1,3}$/.test(d) && known.indexOf(d) < 0; });
      return Promise.all(missing.map(function (id) {
        return fetch("lessons/" + id + "/page.md", { cache: "no-cache" })
          .then(function (r) { if (!r.ok) throw 0; return r.text(); })
          .then(function (t) {
            var fm = parseFrontmatter(t).data;
            return { id: id, title: fm.title || lessonLabel(id), date: fm.date || "", summary: fm.summary || "", files: [], subpages: [] };
          })
          .catch(function () { return null; }); // 아직 Pages에 반영되지 않은 폴더
      }));
    }).then(function (extra) { return extra.filter(Boolean); }).catch(function () { return []; });
  }

  function loadLessons(force) {
    if (lessonsPromise && !force) return lessonsPromise;
    lessonsPromise = fetch("lessons/lessons.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        lessons = j.lessons || [];
        renderNav();
        // 목록은 바로 보여 주고, 새 차시는 찾는 대로 덧붙인다
        discoverNew(lessons.map(function (l) { return l.id; })).then(function (extra) {
          if (!extra.length) return;
          lessons = lessons.concat(extra).sort(function (a, b) { return Number(a.id) - Number(b.id); });
          renderNav();
          if (routeKey() === "home") renderHome();
        });
        return lessons;
      })
      .catch(function () { lessons = []; renderNav(true); return lessons; });
    return lessonsPromise;
  }
  function findLesson(id) { return (lessons || []).filter(function (l) { return l.id === id; })[0]; }
  function nextId() {
    var max = (lessons || []).reduce(function (m, l) { return Math.max(m, Number(l.id) || 0); }, 0);
    return pad(max + 1);
  }

  // ---------- 사이드바 ----------
  function renderNav(failed) {
    navLessons.replaceChildren();
    if (failed) { navLessons.append(el("span", { class: "nav-empty", text: "목록을 불러오지 못했습니다" })); return; }
    if (!lessons.length) { navLessons.append(el("span", { class: "nav-empty", text: "아직 페이지가 없습니다" })); return; }
    lessons.forEach(function (l) {
      navLessons.append(el("a", { class: "nav-item", href: "#/" + l.id, "data-route": l.id }, [
        el("span", { class: "ni-num", text: l.id }), el("span", { class: "t", text: l.title })
      ]));
      (l.subpages || []).forEach(function (s) {
        navLessons.append(el("a", { class: "nav-item nav-sub", href: "#/" + l.id + "/" + s.slug, "data-route": l.id + "/" + s.slug }, [
          el("span", { class: "t", text: s.title })
        ]));
      });
    });
    markActive();
  }
  function markActive() {
    var r = routeKey();
    sidebar.querySelectorAll("[data-route]").forEach(function (a) {
      var on = a.getAttribute("data-route") === r;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  function setDrawer(open) {
    sidebar.classList.toggle("open", open);
    scrim.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
  }
  menuBtn.addEventListener("click", function () { setDrawer(!sidebar.classList.contains("open")); });
  scrim.addEventListener("click", function () { setDrawer(false); });

  // ---------- 상단 바 ----------
  function setCrumbs(parts) {
    crumbs.replaceChildren();
    parts.forEach(function (p, i) {
      if (i) crumbs.append(el("span", { class: "sep", text: "/" }));
      crumbs.append(el("a", { href: p.href, text: p.text }));
    });
  }
  function setActions(nodes) { actions.replaceChildren.apply(actions, nodes || []); }

  // ---------- 마크다운 → 노션식 블록 ----------
  function renderMarkdown(md, base, lessonId) {
    var html = window.marked ? marked.parse(md) : "<pre>" + md.replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }) + "</pre>";
    var tpl = document.createElement("template");
    tpl.innerHTML = html;
    var root = tpl.content;
    root.querySelectorAll("script,iframe,style,object,embed").forEach(function (n) { n.remove(); });

    // 상대 경로를 차시 폴더 기준으로
    root.querySelectorAll("img[src]").forEach(function (img) {
      var s = img.getAttribute("src");
      if (!/^[a-z]+:|^\//i.test(s)) img.setAttribute("src", base + s);
      img.loading = "lazy";
    });

    var lesson = lessonId ? findLesson(lessonId) : null;
    var sizes = {};
    if (lesson) (lesson.files || []).forEach(function (f) { sizes[f.path] = f.size; });

    // 링크 하나만 있는 문단 → 파일 / 하위 페이지 / 북마크 블록
    root.querySelectorAll("p").forEach(function (p) {
      var kids = Array.prototype.filter.call(p.childNodes, function (n) { return !(n.nodeType === 3 && !n.textContent.trim()); });
      if (kids.length !== 1 || kids[0].nodeName !== "A") return;
      var a = kids[0], href = a.getAttribute("href") || "", label = a.textContent.trim();
      var external = /^https?:\/\//i.test(href);
      if (!external && /\.md$/i.test(href) && lessonId) {
        var slug = href.replace(/^\.\//, "").replace(/\.md$/i, "");
        p.replaceWith(el("a", { class: "subpage", href: "#/" + lessonId + "/" + slug }, [
          el("span", { class: "sp-icon", "aria-hidden": "true" }),
          el("span", { class: "fb-meta" }, [el("div", { class: "fb-name", text: label }), el("div", { class: "fb-sub", text: "하위 페이지" })])
        ]));
      } else if (!external && FILE_EXT.test(href)) {
        var rel = href.replace(/^\.\//, "");
        var url = base + rel;
        var ext = (href.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
        var size = sizes[rel];
        var dlName = label.replace(/\s*\((PPTX|PDF|DOCX|XLSX|HWP|ZIP)\)\s*$/i, "") + "." + ext;
        var acts = [el("a", { class: "pill primary", href: url, download: dlName, text: "내려받기" })];
        if (ext === "pdf" || /^(png|jpe?g|gif|mp4)$/.test(ext)) acts.unshift(el("a", { class: "pill", href: url, target: "_blank", rel: "noopener", text: "열기" }));
        p.replaceWith(el("div", { class: "file-block" }, [
          el("span", { class: "ext " + ext, text: ext.toUpperCase() }),
          el("span", { class: "fb-meta" }, [el("div", { class: "fb-name", text: label }), el("div", { class: "fb-sub", text: [ext.toUpperCase(), fmtSize(size)].filter(Boolean).join(" · ") })]),
          el("span", { class: "fb-actions" }, acts)
        ]));
      } else if (external && (label === href || label.replace(/\/$/, "") === href.replace(/\/$/, ""))) {
        var u; try { u = new URL(href); } catch (e) { return; }
        p.replaceWith(el("a", { class: "bookmark", href: href, target: "_blank", rel: "noopener" }, [
          el("span", { class: "bm-icon", "aria-hidden": "true", text: "↗" }),
          el("span", { class: "fb-meta" }, [el("div", { class: "fb-name", text: u.hostname }), el("div", { class: "fb-sub", text: href })])
        ]));
      }
    });

    root.querySelectorAll("a[href]").forEach(function (a) {
      var h = a.getAttribute("href");
      if (/^https?:\/\//i.test(h)) { a.target = "_blank"; a.rel = "noopener"; }
    });
    root.querySelectorAll("table").forEach(function (t) { var w = el("div", { class: "table-wrap" }); t.replaceWith(w); w.append(t); });

    var wrap = el("div", { class: "blocks" });
    wrap.append(root);
    return wrap;
  }

  // ---------- 화면 ----------
  function show(nodes, opts) {
    opts = opts || {};
    document.body.classList.toggle("no-cover", !opts.cover);
    view.replaceChildren.apply(view, nodes);
    window.scrollTo(0, 0);
  }
  function cover(short) { return el("div", { class: "cover" + (short ? " short" : ""), "aria-hidden": "true" }); }
  function message(cls, text) { return el("div", { class: "doc" }, [el("p", { class: cls, text: text })]); }

  function renderHome() {
    document.title = "AI 항해단 교육 자료";
    setCrumbs([{ href: "#/", text: "교육 자료" }]);
    setActions([]);
    var list = lessons || [];

    var table = el("table", { class: "db-table" }, [
      el("thead", null, [el("tr", null, [
        el("th", { class: "c-num", text: "차시" }), el("th", { text: "제목" }), el("th", { class: "c-date", text: "날짜" }), el("th", { class: "c-files", text: "자료" })
      ])]),
      el("tbody", null, list.map(function (l) {
        var tr = el("tr", { class: "row" }, [
          el("td", { class: "c-num" }, [el("span", { class: "ni-num", text: l.id })]),
          el("td", { class: "db-title" }, [el("a", { href: "#/" + l.id, text: l.title }), l.summary ? el("p", { text: l.summary }) : null]),
          el("td", { class: "c-date", text: l.date }),
          el("td", { class: "c-files", text: (l.files || []).length + "개" })
        ]);
        tr.addEventListener("click", function (e) { if (e.target.tagName !== "A") location.hash = "#/" + l.id; });
        return tr;
      }))
    ]);
    var cards = el("div", { class: "cards" }, list.map(function (l) {
      return el("a", { class: "card", href: "#/" + l.id }, [
        el("span", { class: "top" }, [el("span", { class: "ni-num", text: l.id }), el("span", { text: l.date })]),
        el("b", { text: l.title }), l.summary ? el("p", { text: l.summary }) : null
      ]);
    }));

    show([
      cover(),
      el("div", { class: "doc" }, [
        el("div", { class: "page-icon", "aria-hidden": "true", text: "AI" }),
        el("h1", { class: "title", text: "교육 자료" }),
        el("p", { class: "lede", text: "AI 항해단 정기 교육의 차시별 자료입니다. 발표 자료와 실습 결과물을 내려받고, 각 차시에서 무엇을 했는지 확인할 수 있습니다." }),
        el("section", { class: "db", "aria-labelledby": "db-h" }, [
          el("div", { class: "db-head" }, [el("h2", { id: "db-h", text: "차시 목록" }), el("span", { class: "db-count", text: "총 " + list.length + "개" })]),
          list.length ? table : el("p", { class: "empty", text: "아직 등록된 차시가 없습니다." }),
          cards,
          el("a", { class: "add-row", href: "#/new" }, [el("span", { "aria-hidden": "true", text: "+" }), el("span", { text: "새 페이지" })])
        ])
      ])
    ], { cover: true });
  }

  function renderLesson(id, slug) {
    var lesson = findLesson(id);
    if (!lesson) { setCrumbs([{ href: "#/", text: "교육 자료" }]); setActions([]); show([message("error", "이 차시 페이지를 찾을 수 없습니다. 왼쪽 목록에서 다시 골라 주세요.")]); return; }
    var base = "lessons/" + id + "/";
    var file = slug ? slug + ".md" : "page.md";
    var sub = slug ? (lesson.subpages || []).filter(function (s) { return s.slug === slug; })[0] : null;

    var trail = [{ href: "#/", text: "교육 자료" }, { href: "#/" + id, text: lessonLabel(id) + " · " + lesson.title }];
    if (slug) trail.push({ href: "#/" + id + "/" + slug, text: sub ? sub.title : slug });
    setCrumbs(trail);
    var editUrl = GH + "/edit/" + BRANCH + "/docs/lessons/" + id + "/" + file;
    var acts = [el("a", { class: "ghost-btn", href: editUrl, target: "_blank", rel: "noopener", title: "GitHub에서 이 페이지 고치기", "data-guard": "페이지를 편집하려면", text: "편집" })];
    if (!slug) acts.push(el("a", { class: "ghost-btn", href: GH + "/upload/" + BRANCH + "/docs/lessons/" + id, target: "_blank", rel: "noopener", title: "GitHub에 자료 파일 올리기", "data-guard": "파일을 올리려면", text: "파일 올리기" }));
    else acts.push(el("a", { class: "ghost-btn", href: base + file, download: (sub ? sub.title : slug) + ".md", text: "MD 내려받기" }));
    setActions(acts);
    show([message("loading", "불러오는 중…")]);

    fetch(base + file, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (text) {
        if (routeKey() !== (slug ? id + "/" + slug : id)) return;
        var fm = parseFrontmatter(text);
        var body = fm.body;
        var title = fm.data.title || (sub && sub.title) || lesson.title;
        if (slug) body = body.replace(/^\s*#\s+.+\r?\n/, ""); // 제목은 위에 따로 크게
        document.title = title + " · AI 항해단 교육 자료";

        var head = [];
        if (!slug) {
          head.push(el("div", { class: "page-icon", "aria-hidden": "true" }, [document.createTextNode(id), el("small", { text: "차시" })]));
          head.push(el("h1", { class: "title", text: title }));
          head.push(el("dl", { class: "props" }, [
            el("dt", { text: "차시" }), el("dd", { text: lessonLabel(id) }),
            fm.data.date ? el("dt", { text: "날짜" }) : null, fm.data.date ? el("dd", { text: fmtDate(fm.data.date) }) : null,
            el("dt", { text: "자료" }), el("dd", { text: (lesson.files || []).length + "개" })
          ]));
        } else {
          head.push(el("h1", { class: "title", text: title }));
        }
        show([cover(!!slug), el("div", { class: "doc" }, head.concat([renderMarkdown(body, base, id)]))], { cover: true });
      })
      .catch(function () { show([message("error", "페이지를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.")]); });
  }

  // ---------- 새 페이지 ----------
  function template(id, title) {
    return [
      "이번 차시에서 배운 내용을 한두 문장으로 소개해 주세요.",
      "",
      "## 수업 자료",
      "",
      "[" + (title || "발표 자료") + " (PPTX)](slides.pptx)",
      "",
      "[" + (title || "발표 자료") + " (PDF)](slides.pdf)",
      "",
      "## 오늘 다룬 내용",
      "",
      "- 첫 번째 주제",
      "- 두 번째 주제",
      "",
      "## 바로가기",
      "",
      "https://example.com",
      "",
      "> 기억할 점이나 주의할 점을 적어 두세요.",
      ""
    ].join("\n");
  }

  function renderNew() {
    document.title = "새 페이지 · AI 항해단 교육 자료";
    setCrumbs([{ href: "#/", text: "교육 자료" }, { href: "#/new", text: "새 페이지" }]);
    setActions([]);

    var draft = {};
    try { draft = JSON.parse(store(DRAFT_KEY) || "{}") || {}; } catch (e) { draft = {}; }
    var id0 = draft.id && !findLesson(pad(draft.id)) ? pad(draft.id) : nextId();

    var fId = el("input", { id: "f-id", type: "number", min: "1", max: "99", value: String(Number(id0)), inputmode: "numeric" });
    var fTitle = el("input", { id: "f-title", type: "text", placeholder: "예: 데이터 분석 자동화", value: draft.title || "" });
    var fDate = el("input", { id: "f-date", type: "date", value: draft.date || today() });
    var fSummary = el("input", { id: "f-summary", type: "text", placeholder: "목록에 보일 한 줄 소개", value: draft.summary || "" });
    var fBody = el("textarea", { id: "f-body", spellcheck: "false" });
    fBody.value = draft.body || template(id0, draft.title);

    var idWarn = el("p", { class: "hint", role: "status" });
    var preview = el("div", { class: "preview" });
    var createBtn = el("a", { class: "pill primary", target: "_blank", rel: "noopener", "data-guard": "페이지를 만들려면", text: "GitHub에서 페이지 만들기" });
    var uploadBtn = el("a", { class: "pill", target: "_blank", rel: "noopener", "data-guard": "파일을 올리려면", text: "GitHub에 자료 파일 올리기" });
    var resetBtn = el("button", { type: "button", class: "ghost-btn", text: "초안 지우기" });

    function current() {
      var id = pad(Math.max(1, Math.min(99, parseInt(fId.value, 10) || 1)));
      return { id: id, title: fTitle.value.trim(), date: fDate.value, summary: fSummary.value.trim(), body: fBody.value };
    }
    function pageText(c) {
      return "---\ntitle: " + (c.title || lessonLabel(c.id)) + "\ndate: " + c.date + "\nsummary: " + c.summary + "\n---\n\n" + c.body.replace(/\s+$/, "") + "\n";
    }
    var timer = null;
    function update() {
      var c = current();
      store(DRAFT_KEY, JSON.stringify(c));
      var exists = !!findLesson(c.id);
      idWarn.textContent = exists ? lessonLabel(c.id) + " 페이지가 이미 있습니다. 다른 번호를 쓰거나, 그 페이지에서 \"편집\"을 눌러 고쳐 주세요." : "docs/lessons/" + c.id + "/page.md 로 만들어집니다.";
      createBtn.href = GH + "/new/" + BRANCH + "?filename=" + encodeURIComponent("docs/lessons/" + c.id + "/page.md") + "&value=" + encodeURIComponent(pageText(c));
      createBtn.setAttribute("aria-disabled", String(exists));
      createBtn.style.pointerEvents = exists ? "none" : "";
      createBtn.style.opacity = exists ? ".5" : "";
      uploadBtn.href = GH + "/upload/" + BRANCH + "/docs/lessons/" + c.id;
      clearTimeout(timer);
      timer = setTimeout(function () {
        preview.replaceChildren(
          el("div", { class: "page-icon", "aria-hidden": "true" }, [document.createTextNode(c.id), el("small", { text: "차시" })]),
          el("h1", { class: "title", text: c.title || "제목 없음" }),
          c.summary ? el("p", { class: "lede", text: c.summary }) : "",
          renderMarkdown(c.body, "lessons/" + c.id + "/", null)
        );
      }, 150);
    }
    [fId, fTitle, fDate, fSummary, fBody].forEach(function (f) { f.addEventListener("input", update); });
    resetBtn.addEventListener("click", function () {
      store(DRAFT_KEY, null);
      fId.value = String(Number(nextId())); fTitle.value = ""; fDate.value = today(); fSummary.value = "";
      fBody.value = template(nextId());
      update();
    });

    var tabWrite = el("button", { type: "button", class: "tab", role: "tab", "aria-selected": "true", text: "작성" });
    var tabPrev = el("button", { type: "button", class: "tab", role: "tab", "aria-selected": "false", text: "미리보기" });
    var writePane = el("div", { class: "field" }, [el("label", { for: "f-body", text: "본문 (마크다운)" }), fBody,
      el("p", { class: "hint", text: "링크만 있는 줄은 블록이 됩니다: 올린 파일(slides.pptx 등)은 내려받기 카드, https 주소는 북마크, .md 파일은 하위 페이지." })]);
    var prevPane = el("div", { hidden: "" }, [preview]);
    function selectTab(w) {
      tabWrite.setAttribute("aria-selected", String(w)); tabPrev.setAttribute("aria-selected", String(!w));
      writePane.hidden = !w; prevPane.hidden = w;
    }
    tabWrite.addEventListener("click", function () { selectTab(true); });
    tabPrev.addEventListener("click", function () { selectTab(false); });

    show([el("div", { class: "doc" }, [
      el("div", { class: "page-icon", "aria-hidden": "true", text: "+" }),
      el("h1", { class: "title", text: "새 페이지" }),
      el("p", { class: "lede", text: "새 차시 페이지를 작성하고 GitHub에 저장합니다. 저장하면 1~2분 뒤 왼쪽 목록에 나타납니다. 작성 중인 내용은 이 브라우저에 자동으로 보관됩니다." }),
      el("div", { class: "editor" }, [
        el("div", { class: "row2" }, [
          el("div", { class: "field" }, [el("label", { for: "f-id", text: "차시" }), fId]),
          el("div", { class: "field f-title" }, [el("label", { for: "f-title", text: "제목" }), fTitle]),
          el("div", { class: "field" }, [el("label", { for: "f-date", text: "날짜" }), fDate])
        ]),
        idWarn,
        el("div", { class: "field" }, [el("label", { for: "f-summary", text: "한 줄 소개" }), fSummary]),
        el("div", { class: "tabs", role: "tablist" }, [tabWrite, tabPrev]),
        writePane, prevPane,
        el("ol", { class: "steps" }, [
          el("li", null, [el("div", { class: "sx" }, [
            el("p", null, [el("b", { text: "페이지 만들기" })]),
            el("p", { class: "hint", text: "GitHub 새 파일 화면이 열리고 작성한 내용이 채워져 있습니다. 아래쪽 \"Commit changes\"를 누르면 저장됩니다. (저장소 관리자 계정으로 로그인 필요)" }),
            createBtn])]),
          el("li", null, [el("div", { class: "sx" }, [
            el("p", null, [el("b", { text: "자료 파일 올리기" })]),
            el("p", { class: "hint", text: "1번을 마친 뒤 PPTX·PDF 파일을 끌어다 놓고 \"Commit changes\"를 누르세요. 본문 링크의 파일 이름(예: slides.pptx)과 올리는 파일 이름을 맞춰 주세요." }),
            uploadBtn])]),
          el("li", null, [el("div", { class: "sx" }, [
            el("p", null, [el("b", { text: "사이트에서 확인" })]),
            el("p", { class: "hint", text: "1~2분 뒤 이 사이트를 새로고침하면 왼쪽 목록에 새 차시가 보입니다." }),
            resetBtn])])
        ])
      ])
    ])]);
    update();
  }

  // 비밀번호 전의 "새 페이지" 화면
  function renderLocked() {
    document.title = "새 페이지 · AI 항해단 교육 자료";
    setCrumbs([{ href: "#/", text: "교육 자료" }, { href: "#/new", text: "새 페이지" }]);
    setActions([]);
    var btn = el("button", { type: "button", class: "pill primary", text: "비밀번호 입력" });
    btn.addEventListener("click", function () { askPassword("새 페이지를 만들려면", renderNew); });
    show([el("div", { class: "doc" }, [
      el("div", { class: "page-icon", "aria-hidden": "true", text: "+" }),
      el("h1", { class: "title", text: "새 페이지" }),
      el("p", { class: "lede", text: "새 차시 페이지는 운영진만 만들 수 있습니다. 편집 비밀번호를 입력해 주세요." }),
      el("p", null, [btn])
    ])]);
    askPassword("새 페이지를 만들려면", renderNew);
  }

  // ---------- 라우터 ----------
  function routeKey() {
    var h = location.hash.replace(/^#\/?/, "").replace(/\/$/, "");
    if (!h) return "home";
    return decodeURIComponent(h);
  }
  function route() {
    setDrawer(false);
    var key = routeKey();
    loadLessons().then(function () {
      markActive();
      if (key === "home") return renderHome();
      if (key === "new") return isUnlocked() ? renderNew() : renderLocked();
      var parts = key.split("/");
      if (/^\d{1,3}$/.test(parts[0])) return renderLesson(parts[0], parts[1] || null);
      renderHome();
    });
  }
  window.addEventListener("hashchange", route);
  route();
})();
