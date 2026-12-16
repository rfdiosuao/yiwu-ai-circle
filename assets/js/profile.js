/* ==========================================================================
   义乌AI圈 · 个人主页
   每位圈友一张可装扮的名片：封面、头像、联系、在做的事、相册。
   ========================================================================== */
(function () {
  "use strict";

  var A = window.YW.auth;
  var U = window.YW.ui;
  function english() { return Boolean(window.YW && window.YW.i18n && window.YW.i18n.language() === "en"); }
  var PKEY = "ywai.profiles.v1";
  var DAY = 86400000;
  var MAX_GALLERY = 6;

  var params = new URLSearchParams(location.search);
  var session = A.getSession();
  var publicId = (location.pathname.match(/^\/(\d+)$/)||[])[1] || "";
  var byId = publicId || params.get("id") || "";
  var phone = params.get("u") || "";

  var profile = null;
  var isOwner = false;
  var serverPosts = [];
  var serverLikes = 0;

  var state = { draft: null, theme: "paper", tone: 1 };

  var entry = document.querySelector("[data-auth-entry]");
  if (entry) {
    entry.href = "login.html?redirect=" +
      encodeURIComponent(phone ? "profile.html?u=" + phone : "profile.html");
  }

  /* ---------------- utils ---------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function $(s) { return document.querySelector(s); }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function daysSince(d) {
    var t = new Date(d + "T00:00:00").getTime();
    if (isNaN(t)) return 1;
    return Math.max(1, Math.round((Date.now() - t) / DAY));
  }

  function toast(msg) { U.toast(msg); }

  /* ---------------- seed ---------------- */
  function seedProfiles() {
    return {
      "13800138000": {
        nickname: "义乌阿岚", role: "跨境选品 / 中东市场", city: "义乌 · 北苑",
        tagline: "把义乌的小商品，卖到中东的货架上。",
        bio: "在义乌做了六年跨境。现在一个人跑选品、拍内容、发货，AI 是唯一的同事。\n白天在商贸城，晚上在青口，凌晨回消息。",
        theme: "paper", tone: 1, avatar: "",
        phone: "", wechat: "", joined: "2026-07-11",
        tags: ["中东专线", "家居小件", "TikTok Shop", "AI 选品"],
        doing: [
          { t: "中东家居小件选品", d: "每周跑两趟商贸城二区，专挑能进沙特家庭的小件，客单 30-80 元。" },
          { t: "TikTok Shop 美区 / 中东区", d: "自营 4 个店铺，主做短视频带货，月出两万单左右。" },
          { t: "帮工厂做出海内容", d: "给三家义乌工厂做阿拉伯语素材，收固定服务费。" }
        ],
        gallery: [
          { label: "二区档口", glyph: "档", tone: "ink" },
          { label: "本周样品", glyph: "样", tone: "red" },
          { label: "夜班直播", glyph: "播", tone: "teal" }
        ]
      },
      "13911112222": {
        nickname: "阿灿", role: "跨境内容 / 短视频", city: "义乌 · 稠城",
        tagline: "一条视频，顶一个业务员。",
        bio: "拍过 3000 条带货视频，跑通过 12 个类目。现在只接能长期合作的工厂。",
        theme: "ink", tone: 2, avatar: "",
        phone: "", wechat: "", joined: "2026-04-20",
        tags: ["TikTok 内容", "美区", "脚本模板", "工厂出海"],
        doing: [
          { t: "短视频代运营", d: "从脚本、拍摄到投流，按条或按月结算，不做纯剪辑。" },
          { t: "内容陪跑", d: "带义乌工厂自己的运营团队，两个月跑出稳定更新节奏。" }
        ],
        gallery: [
          { label: "拍摄现场", glyph: "拍", tone: "ink" },
          { label: "脚本墙", glyph: "稿", tone: "red" },
          { label: "数据复盘", glyph: "数", tone: "teal" }
        ]
      },
      "13755551203": {
        nickname: "朱哥尾货", role: "尾货清仓 / 一件代发", city: "义乌 · 北下朱",
        tagline: "北下朱没有卖不掉的货，只有不对的价。",
        bio: "在北下朱守了九年仓。谁的货压手了，可以来找我看看。",
        theme: "red", tone: 1, avatar: "",
        phone: "", wechat: "", joined: "2025-12-30",
        tags: ["尾货", "一件代发", "直播供货", "9.9 包邮"],
        doing: [
          { t: "尾货收购与清仓", d: "库存、尾单、断码都收，现金结算，量大的可以上门。" },
          { t: "直播间供货", d: "现成货盘，支持一件代发，新手主播可以先拿样。" }
        ],
        gallery: [
          { label: "B-12 仓", glyph: "仓", tone: "ink" },
          { label: "本周货盘", glyph: "盘", tone: "red" },
          { label: "打包现场", glyph: "包", tone: "teal" }
        ]
      },
      "13655556666": {
        nickname: "哈桑在中国", role: "中东采购 / 驻义乌", city: "义乌 · 江东",
        tagline: "替中东客户，在义乌把好每一道关。",
        bio: "来自利雅得，在义乌七年。中文、阿拉伯语、英语都能谈。帮客户验货、盯船期。",
        theme: "teal", tone: 3, avatar: "",
        phone: "", wechat: "", joined: "2026-02-14",
        tags: ["SASO 合规", "验货", "阿语翻译", "中东渠道"],
        doing: [
          { t: "采购代理与验货", d: "按客户清单跑市场、比价、验货，出货前拍完整视频。" },
          { t: "SASO 标签合规", d: "阿拉伯语标签与认证字段核对，减少清关退运。" }
        ],
        gallery: [
          { label: "验货现场", glyph: "验", tone: "teal" },
          { label: "阿语标签", glyph: "签", tone: "ink" },
          { label: "装柜", glyph: "柜", tone: "red" }
        ]
      },
      "13733335518": {
        nickname: "金师傅", role: "非遗红糖 / 文创礼盒", city: "义乌 · 佛堂",
        tagline: "老手艺，也能做成年轻人愿意送人的礼物。",
        bio: "佛堂做红糖第三代。现在把红糖做成礼盒、伴手礼和联名款。",
        theme: "paper", tone: 4, avatar: "",
        phone: "", wechat: "", joined: "2026-01-08",
        tags: ["非遗工艺", "礼盒定制", "内容电商", "佛堂"],
        doing: [
          { t: "红糖文创礼盒", d: "节气礼盒、企业定制、婚庆伴手礼，起订 20 盒。" },
          { t: "小红书内容", d: "拍古法熬糖，做非遗叙事，给礼盒带自然流量。" }
        ],
        gallery: [
          { label: "熬糖", glyph: "糖", tone: "red" },
          { label: "礼盒", glyph: "礼", tone: "ink" },
          { label: "古镇店", glyph: "店", tone: "teal" }
        ]
      },
      "13000000000": {
        nickname: "圈助手", role: "官方账号", city: "义乌AI圈",
        tagline: "每天整理一条对你有用的义乌情报。",
        bio: "义乌AI圈官方账号。政策、行情、线下活动，先在这里发。",
        theme: "ink", tone: 2, avatar: "",
        phone: "", wechat: "", joined: "2025-11-16",
        tags: ["政策速递", "官方", "圈子运营"],
        doing: [
          { t: "政策与行情整理", d: "每天扫一遍政府与平台公告，挑出影响发货和结汇的部分。" },
          { t: "线下据点运营", d: "青口、北下朱、商贸城的据点排期与活动。" }
        ],
        gallery: [
          { label: "政策速递", glyph: "政", tone: "ink" },
          { label: "线下活动", glyph: "活", tone: "red" },
          { label: "档口走访", glyph: "访", tone: "teal" }
        ]
      }
    };
  }

  function persist(draft) {
    return A.api("PUT", "/api/profiles/me", { profile: draft });
  }

  function defaultProfile(sess) {
    return {
      nickname: sess.nickname,
      role: "义乌圈友",
      city: "",
      tagline: "",
      bio: "",
      theme: "paper",
      tone: sess.tone || 1,
      avatar: "",
      phone: sess.phone,
      wechat: "",
      joined: today(),
      tags: [],
      doing: [],
      gallery: []
    };
  }

  /* ---------------- derived ---------------- */
  function stats() {
    return {
      posts: serverPosts.length,
      likes: serverLikes,
      days: daysSince(profile.joined),
      photos: profile.gallery ? profile.gallery.length : 0
    };
  }

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /* ---------------- render ---------------- */
  function render() {
    document.title = english() ? profile.nickname + " · Profile · Yiwu AI Circle" : profile.nickname + " · 义乌AI圈";

    var cover = $("#cover");
    cover.dataset.theme = profile.theme || "paper";
    $("#coverMark").textContent = (profile.nickname || "义").slice(0, 1);
    $("#coverSince").textContent = english()
      ? "Joined " + (profile.joined || today()).slice(0, 7).replace("-", " / ")
      : "加入于 " + (profile.joined || today()).slice(0, 7).replace("-", " / ");

    var av = $("#pAvatar");
    av.dataset.tone = String(profile.tone || 1);
    if (profile.avatar) {
      av.innerHTML = '<img src="' + profile.avatar + '" alt="' + esc(english() ? profile.nickname + "'s avatar" : profile.nickname + "的头像") + '">';
    } else {
      av.textContent = (profile.nickname || "义").slice(0, 1);
    }

    $(".import-panel summary").textContent=english()?"Draft from store details":"一键建档 · 粘贴店铺资料";
    $(".import-panel p").textContent=english()?"Paste your store description. Only empty fields are filled. Review before saving.":"粘贴 1688 等店铺的介绍或一段业务描述。仅补空白项，检查后再保存。";
    $("#draftText").textContent=english()?"Create draft":"生成草稿";
    const number=$("#publicNumber");
    number.hidden=!publicId;
    number.textContent="ID "+publicId+"  ⧉";
    number.title=english()?"Copy ID":"复制 ID";
    number.onclick=()=>navigator.clipboard?.writeText(publicId).then(()=>toast(english()?"ID copied":"ID 已复制"),()=>toast(publicId));
    $("#pName").textContent = profile.nickname;
    $("#pRole").textContent = profile.role || "";
    $("#pRole").hidden = !profile.role;
    $("#pTag").textContent = profile.tagline || "";

    $("#pTags").innerHTML = (profile.tags || []).map(function (t) {
      return '<span class="tag">' + esc(t) + "</span>";
    }).join("");

    $("#pEdit").hidden = !isOwner;

    var st = stats();
    $("#pStats").innerHTML =
      statBlock(st.posts, "发帖") +
      statBlock(st.likes, "获赞") +
      statBlock(st.days, "在圈天数") +
      statBlock(st.photos, "相册照片");

    renderBio();
    renderDoing();
    var film = $("#film");
    film.hidden = !profile.video;
    film.textContent = english() ? "▶ Watch video" : "▶ 看宣传片";
    if (profile.video) film.href = profile.video;
    else film.removeAttribute("href");
    var gallerySection = film.closest("section");
    $(".pmain").prepend(gallerySection);
    gallerySection.hidden = !isOwner && !profile.video && !(profile.gallery || []).length;
    $("#pStats").hidden = !st.posts && !st.likes && !st.photos;
    renderGallery();
    renderPosts();
    renderSide();shopPanel();
  }

  function statBlock(n, label, unit) {
    return '<div class="pstat"><b>' + Number(n).toLocaleString(english() ? "en-US" : "zh-CN") +
      (unit ? "<small> " + unit + "</small>" : "") + "</b><span>" + label + "</span></div>";
  }

  function renderBio() {
    var block = $("#pBioBlock");
    if (profile.bio) {
      block.hidden = false;
      $("#pBio").textContent = profile.bio;
    } else {
      block.hidden = true;
    }
  }

  function renderDoing() {
    var list = profile.doing || [];
    var box = $("#pDoing");
    if (!list.length) {
      box.innerHTML = '<div class="pempty"><strong>还没有填写「我在做的事」</strong>' +
        (isOwner ? "点右上角「装扮主页」，写下你正在做的事。" : "这位圈友还没写完自己的介绍。") + "</div>";
      return;
    }
    box.innerHTML = list.map(function (it, i) {
      return '<div class="doing__item">' +
        '<span class="doing__n">' + String(i + 1).padStart(2, "0") + "</span>" +
        "<div><h3>" + esc(it.t) + "</h3>" +
        (it.d ? "<p>" + esc(it.d) + "</p>" : "") + "</div></div>";
    }).join("");
  }

  function renderGallery() {
    var g = profile.gallery || [];
    $("#pCount").textContent = g.length ? (english() ? g.length + " photos" : g.length + " 张") : "";
    var box = $("#pGallery");
    if (!g.length) {
      box.innerHTML = '<div class="pempty" style="grid-column:1/-1"><strong>相册还是空的</strong>' +
        (isOwner ? "在「装扮主页」里上传几张图，可以是档口、样品、打包现场。" : "这位圈友还没有上传照片。") + "</div>";
      return;
    }
    box.innerHTML = g.map(function (item, i) {
      if (item.src) {
        const tile='<button class="tile" type="button" data-photo="' + i + '" aria-label="' + esc(item.label || "照片") + '">' +
          '<img src="' + item.src + '" alt="' + esc(item.label || "相册照片") + '" loading="lazy">' +
          (item.label ? '<span class="tile__cap">' + esc(item.label) + "</span>" : "") + "</button>";
        if(!item.listed||!item.pid||!publicId)return tile;
        return '<div class="product-wrap">'+tile+'<a class="quote-link" href="'+(english()?"/en":"")+"/"+publicId+"/p/"+item.pid+'">'+esc(english()&&item.enName||item.label)+' · '+(english()?"Get quote":"询价")+' ↗</a></div>';
      }
      return '<div class="tile tile--art" data-tone="' + (item.tone || "ink") + '">' +
        "<b>" + esc(item.glyph || "照") + "</b>" +
        (item.label ? '<span class="tile__cap">' + esc(item.label) + "</span>" : "") + "</div>";
    }).join("");
  }

  function renderPosts() {
    var box = $("#pPosts");
    var rows = serverPosts.slice(0, 4).map(function (p) {
      return '<a class="ppost" href="posts.html"><div><strong data-community-text>' + esc(p.title) + "</strong>" +
        "<span>" + esc(p.tag) + " · " + esc(fmtDate(p.at)) + "</span></div><em>查看 →</em></a>";
    });

    if (!rows.length) {
      box.innerHTML = '<div class="pempty"><strong>还没有发过帖</strong>' +
        (isOwner ? "去社区写下第一条，别只当潜水员。" : "这位圈友还在潜水。") + "</div>";
      return;
    }
    box.innerHTML = rows.slice(0, 4).join("");
  }

  // SVG: gilbarbara/logos (CC0), Simple Icons (WeChat). Favicons: feishu.cn and douyin.com.
  const brandIcons={yiwugo:"data:image/png;base64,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",chinagoods:"data:image/x-icon;base64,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7v8lK+7/JSvu+CUr7lAlK+4aJSvu1CUr7v8lK+7/JSvujiYr7gQlK+6iJSvu5CUr7igAAAAAJSvuJiUr7vIlK+6AJSvuCCUr7rIlK+7/JSvu/yUr7r4lK+4MJSvudiUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu+iUr7lYlK+4WJSvu0CUr7v8lK+7/JSvulCYr7gQlK+6cJSvu6CUr7iAlK+42JSvudiUr7gglK+62JSvu/yUr7v8lK+66JSvuCiUr7nwlK+7/JSvu/yUr7v8lK+7/JSvu/yUr7v8lK+6eJSvuqiUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu+iUr7lwlK+4UJSvuzCUr7v8lK+7/JSvumiUr7gQlK+6UJSvuRAAAAAAlK+4KJSvuvCUr7v8lK+7/JSvutCUr7gglK+6CJSvu/yUr7v8lK+7/JSvu/yUr7v8lK+7/JSvumCUr7wIlK+4EJSvupCUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/CUr7mIlK+4QJSvuyCUr7v8lK+7/JSvuoCUs7gIAAAAAJSvuCCUr7sAlK+7/JSvu/yUr7rAlK+4GJSvuiiUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7pAmK+8AAAAAAAAAAAAlLO4CJSvuoCUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/CUr7mglK+4OJSvuxCUr7v8lK+7/JSvupiUr7gIlK+5KJSvu/yUr7v8lK+6qJSvuBiUr7pAlK+7/JSvu/yUr7v8lK+7/JSvu/yUr7v8lK+6KJSzvACUr7gIlK+4eJSvuGigs8QAlK+4CJSvumiUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7m4lK+4MJSvuviUr7v8lK+7/JSvuQiUr7lAlK+7/JSvupiUr7wYlK+6WJSvu/yUr7v8lK+7/JSvu/yUr7v8lK+7/JSvugiUr7gYlK+6AJSvu6iUr7v8lK+7/JSvu3iUr7mgmLO8CJSvuliUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7nQlK+4KJSvuuiUr7v8lK+5MJSvuGiUr7nYlK+4GJSvunCUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr7nwlK+4EJSvuuiUr7v8lK+7/JSvu/yUr7v8lK+7/JSvu/yUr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","x": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTEgMjU2Ij48cGF0aCBkPSJNMTQ5LjA3OSAxMDguMzk5TDI0Mi4zMyAwaC0yMi4wOThsLTgwLjk3IDk0LjEyTDc0LjU5IDBIMGw5Ny43OTYgMTQyLjMyOEwwIDI1NmgyMi4xbDg1LjUwNy05OS4zOTVMMTc1LjkwNSAyNTZoNzQuNTlMMTQ5LjA3MyAxMDguMzk5ek0xMTguODEgMTQzLjU4bC05LjkwOS0xNC4xNzJsLTc4Ljg0LTExMi43NzNoMzMuOTQzbDYzLjYyNSA5MS4wMTFsOS45MDkgMTQuMTczbDgyLjcwNSAxMTguM0gxODYuM2wtNjcuNDktOTYuNTMzeiIvPjwvc3ZnPg==", "telegram": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2Ij48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9IlNWRzZEYU9aY3d0IiB4MT0iNTAlIiB4Mj0iNTAlIiB5MT0iMCUiIHkyPSIxMDAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjMmFhYmVlIi8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjMjI5ZWQ5Ii8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHBhdGggZmlsbD0idXJsKCNTVkc2RGFPWmN3dCkiIGQ9Ik0xMjggMEM5NC4wNiAwIDYxLjQ4IDEzLjQ5NCAzNy41IDM3LjQ5QTEyOC4wNCAxMjguMDQgMCAwIDAgMCAxMjhjMCAzMy45MzQgMTMuNSA2Ni41MTQgMzcuNSA5MC41MUM2MS40OCAyNDIuNTA2IDk0LjA2IDI1NiAxMjggMjU2czY2LjUyLTEzLjQ5NCA5MC41LTM3LjQ5YzI0LTIzLjk5NiAzNy41LTU2LjU3NiAzNy41LTkwLjUxcy0xMy41LTY2LjUxNC0zNy41LTkwLjUxQzE5NC41MiAxMy40OTQgMTYxLjk0IDAgMTI4IDAiLz48cGF0aCBmaWxsPSIjZmZmIiBkPSJNNTcuOTQgMTI2LjY0OHE1NS45OC0yNC4zODQgNzQuNjQtMzIuMTUyYzM1LjU2LTE0Ljc4NiA0Mi45NC0xNy4zNTQgNDcuNzYtMTcuNDQxYzEuMDYtLjAxNyAzLjQyLjI0NSA0Ljk2IDEuNDljMS4yOCAxLjA1IDEuNjQgMi40NyAxLjgyIDMuNDY3Yy4xNi45OTYuMzggMy4yNjYuMiA1LjAzOGMtMS45MiAyMC4yNC0xMC4yNiA2OS4zNTYtMTQuNSA5Mi4wMjZjLTEuNzggOS41OTItNS4zMiAxMi44MDgtOC43NCAxMy4xMjJjLTcuNDQuNjg0LTEzLjA4LTQuOTEyLTIwLjI4LTkuNjNjLTExLjI2LTcuMzg2LTE3LjYyLTExLjk4Mi0yOC41Ni0xOS4xODhjLTEyLjY0LTguMzI4LTQuNDQtMTIuOTA2IDIuNzYtMjAuMzg2YzEuODgtMS45NTggMzQuNjQtMzEuNzQ4IDM1LjI2LTM0LjQ1Yy4wOC0uMzM4LjE2LTEuNTk4LS42LTIuMjYyYy0uNzQtLjY2Ni0xLjg0LS40MzgtMi42NC0uMjU4Yy0xLjE0LjI1Ni0xOS4xMiAxMi4xNTItNTQgMzUuNjg2Yy01LjEgMy41MDgtOS43MiA1LjIxOC0xMy44OCA1LjEyOGMtNC41Ni0uMDk4LTEzLjM2LTIuNTg0LTE5LjktNC43MDhjLTgtMi42MDYtMTQuMzgtMy45ODQtMTMuODItOC40MWMuMjgtMi4zMDQgMy40Ni00LjY2MiA5LjUyLTcuMDcyIi8+PC9zdmc+", "instagram": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2Ij48cGF0aCBmaWxsPSIjMGEwYTA4IiBkPSJNMTI4IDIzLjA2NGMzNC4xNzcgMCAzOC4yMjUuMTMgNTEuNzIyLjc0NWMxMi40OC41NyAxOS4yNTggMi42NTUgMjMuNzY5IDQuNDA4YzUuOTc0IDIuMzIyIDEwLjIzOCA1LjA5NiAxNC43MTcgOS41NzVzNy4yNTMgOC43NDMgOS41NzUgMTQuNzE3YzEuNzUzIDQuNTExIDMuODM4IDExLjI4OSA0LjQwOCAyMy43NjhjLjYxNSAxMy40OTguNzQ1IDE3LjU0Ni43NDUgNTEuNzIzcy0uMTMgMzguMjI2LS43NDUgNTEuNzIzYy0uNTcgMTIuNDgtMi42NTUgMTkuMjU3LTQuNDA4IDIzLjc2OGMtMi4zMjIgNS45NzQtNS4wOTYgMTAuMjM5LTkuNTc1IDE0LjcxOHMtOC43NDMgNy4yNTMtMTQuNzE3IDkuNTc0Yy00LjUxMSAxLjc1My0xMS4yODkgMy44MzktMjMuNzY5IDQuNDA4Yy0xMy40OTUuNjE2LTE3LjU0My43NDYtNTEuNzIyLjc0NnMtMzguMjI4LS4xMy01MS43MjMtLjc0NmMtMTIuNDgtLjU3LTE5LjI1Ny0yLjY1NS0yMy43NjgtNC40MDhjLTUuOTc0LTIuMzIxLTEwLjIzOS01LjA5NS0xNC43MTgtOS41NzRjLTQuNDc5LTQuNDgtNy4yNTMtOC43NDQtOS41NzQtMTQuNzE4Yy0xLjc1My00LjUxLTMuODM5LTExLjI4OC00LjQwOC0yMy43NjhjLS42MTYtMTMuNDk3LS43NDYtMTcuNTQ1LS43NDYtNTEuNzIzcy4xMy0zOC4yMjUuNzQ2LTUxLjcyMmMuNTctMTIuNDggMi42NTUtMTkuMjU4IDQuNDA4LTIzLjc2OWMyLjMyMS01Ljk3NCA1LjA5NS0xMC4yMzggOS41NzQtMTQuNzE3YzQuNDgtNC40OCA4Ljc0NC03LjI1MyAxNC43MTgtOS41NzVjNC41MS0xLjc1MyAxMS4yODgtMy44MzggMjMuNzY4LTQuNDA4YzEzLjQ5Ny0uNjE1IDE3LjU0NS0uNzQ1IDUxLjcyMy0uNzQ1TTEyOCAwQzkzLjIzNyAwIDg4Ljg3OC4xNDcgNzUuMjI2Ljc3Yy0xMy42MjUuNjIyLTIyLjkzIDIuNzg2LTMxLjA3MSA1Ljk1Yy04LjQxOCAzLjI3MS0xNS41NTYgNy42NDgtMjIuNjcyIDE0Ljc2NFM5Ljk5MSAzNS43MzggNi43MiA0NC4xNTVDMy41NTUgNTIuMjk3IDEuMzkyIDYxLjYwMi43NyA3NS4yMjZDLjE0NyA4OC44NzggMCA5My4yMzcgMCAxMjhzLjE0NyAzOS4xMjIuNzcgNTIuNzc0Yy42MjIgMTMuNjI1IDIuNzg1IDIyLjkzIDUuOTUgMzEuMDcxYzMuMjcgOC40MTcgNy42NDcgMTUuNTU2IDE0Ljc2MyAyMi42NzJzMTQuMjU0IDExLjQ5MiAyMi42NzIgMTQuNzYzYzguMTQyIDMuMTY1IDE3LjQ0NiA1LjMyOCAzMS4wNyA1Ljk1YzEzLjY1My42MjMgMTguMDEyLjc3IDUyLjc3NS43N3MzOS4xMjItLjE0NyA1Mi43NzQtLjc3YzEzLjYyNC0uNjIyIDIyLjkyOS0yLjc4NSAzMS4wNy01Ljk1YzguNDE4LTMuMjcgMTUuNTU2LTcuNjQ3IDIyLjY3Mi0xNC43NjNzMTEuNDkzLTE0LjI1NCAxNC43NjQtMjIuNjcyYzMuMTY0LTguMTQyIDUuMzI4LTE3LjQ0NiA1Ljk1LTMxLjA3Yy42MjMtMTMuNjUzLjc3LTE4LjAxMi43Ny01Mi43NzVzLS4xNDctMzkuMTIyLS43Ny01Mi43NzRjLS42MjItMTMuNjI0LTIuNzg2LTIyLjkyOS01Ljk1LTMxLjA3Yy0zLjI3MS04LjQxOC03LjY0OC0xNS41NTYtMTQuNzY0LTIyLjY3MlMyMjAuMjYyIDkuOTkgMjExLjg0NSA2LjcyYy04LjE0Mi0zLjE2NC0xNy40NDctNS4zMjgtMzEuMDcxLTUuOTVDMTY3LjEyMi4xNDcgMTYyLjc2MyAwIDEyOCAwbTAgNjIuMjdjLTM2LjMwMiAwLTY1LjczIDI5LjQzLTY1LjczIDY1LjczczI5LjQyOCA2NS43MyA2NS43MyA2NS43M2MzNi4zMDEgMCA2NS43My0yOS40MjggNjUuNzMtNjUuNzNjMC0zNi4zMDEtMjkuNDI5LTY1LjczLTY1LjczLTY1LjczbTAgMTA4LjM5N2MtMjMuNTY0IDAtNDIuNjY3LTE5LjEwMy00Mi42NjctNDIuNjY3UzEwNC40MzYgODUuMzMzIDEyOCA4NS4zMzNzNDIuNjY3IDE5LjEwMyA0Mi42NjcgNDIuNjY3cy0xOS4xMDMgNDIuNjY3LTQyLjY2NyA0Mi42NjdtODMuNjg2LTExMC45OTRjMCA4LjQ4NC02Ljg3NiAxNS4zNi0xNS4zNiAxNS4zNnMtMTUuMzYtNi44NzYtMTUuMzYtMTUuMzZzNi44NzctMTUuMzYgMTUuMzYtMTUuMzZzMTUuMzYgNi44NzcgMTUuMzYgMTUuMzYiLz48L3N2Zz4=", "tiktok": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjkwIj48cGF0aCBmaWxsPSIjZmYwMDRmIiBkPSJNMTg5LjcyIDEwNC40MjFjMTguNjc4IDEzLjM0NSA0MS41NiAyMS4xOTcgNjYuMjczIDIxLjE5N3YtNDcuNTNhNjcgNjcgMCAwIDEtMTMuOTE4LTEuNDU2djM3LjQxM2MtMjQuNzExIDAtNDcuNTktNy44NTEtNjYuMjcyLTIxLjE5NXY5Ni45OTZjMCA0OC41MjMtMzkuMzU2IDg3Ljg1NS04Ny45IDg3Ljg1NWMtMTguMTEzIDAtMzQuOTQ5LTUuNDczLTQ4LjkzNC0xNC44NmMxNS45NjIgMTYuMzEzIDM4LjIyMiAyNi40MzIgNjIuODQ4IDI2LjQzMmM0OC41NDggMCA4Ny45MDUtMzkuMzMyIDg3LjkwNS04Ny44NTd2LTk2Ljk5NXptMTcuMTctNDcuOTUyYy05LjU0Ni0xMC40MjMtMTUuODE0LTIzLjg5My0xNy4xNy0zOC43ODV2LTYuMTEzaC0xMy4xODljMy4zMiAxOC45MjcgMTQuNjQ0IDM1LjA5NyAzMC4zNTggNDQuODk4TTY5LjY3MyAyMjUuNjA3YTQwIDQwIDAgMCAxLTguMjAzLTI0LjMzYzAtMjIuMTkyIDE4LjAwMS00MC4xODYgNDAuMjEtNDAuMTg2YTQwLjMgNDAuMyAwIDAgMSAxMi4xOTcgMS44ODN2LTQ4LjU5M2MtNC42MS0uNjMxLTkuMjYyLS45LTEzLjkxMi0uODAxdjM3LjgyMmE0MC4zIDQwLjMgMCAwIDAtMTIuMjAzLTEuODgyYy0yMi4yMDggMC00MC4yMDggMTcuOTkyLTQwLjIwOCA0MC4xODdjMCAxNS42OTQgOC45OTcgMjkuMjgxIDIyLjExOSAzNS45Ii8+PHBhdGggZD0iTTE3NS44MDMgOTIuODQ5YzE4LjY4MyAxMy4zNDQgNDEuNTYgMjEuMTk1IDY2LjI3MiAyMS4xOTVWNzYuNjMxYy0xMy43OTQtMi45MzctMjYuMDA1LTEwLjE0MS0zNS4xODYtMjAuMTYyYy0xNS43MTUtOS44MDItMjcuMDM4LTI1Ljk3Mi0zMC4zNTgtNDQuODk4aC0zNC42NDN2MTg5Ljg0M2MtLjA3OSAyMi4xMzItMTguMDQ5IDQwLjA1Mi00MC4yMSA0MC4wNTJjLTEzLjA1OCAwLTI0LjY2LTYuMjIxLTMyLjAwNy0xNS44NmMtMTMuMTItNi42MTgtMjIuMTE4LTIwLjIwNi0yMi4xMTgtMzUuODk4YzAtMjIuMTkzIDE4LTQwLjE4NyA0MC4yMDgtNDAuMTg3YzQuMjU1IDAgOC4zNTYuNjYyIDEyLjIwMyAxLjg4MnYtMzcuODIyYy00Ny42OTIuOTg1LTg2LjA0NyAzOS45MzMtODYuMDQ3IDg3LjgzNGMwIDIzLjkxMiA5LjU1MSA0NS41ODkgMjUuMDUzIDYxLjQyOGMxMy45ODUgOS4zODUgMzAuODIgMTQuODYgNDguOTM0IDE0Ljg2YzQ4LjU0NSAwIDg3LjktMzkuMzM1IDg3LjktODcuODU3eiIvPjxwYXRoIGZpbGw9IiMwMGYyZWEiIGQ9Ik0yNDIuMDc1IDc2LjYzVjY2LjUxNmE2Ni4zIDY2LjMgMCAwIDEtMzUuMTg2LTEwLjA0N2E2Ni40NyA2Ni40NyAwIDAgMCAzNS4xODYgMjAuMTYzTTE3Ni41MyAxMS41N2E2OCA2OCAwIDAgMS0uNzI4LTUuNDU3VjBoLTQ3LjgzNHYxODkuODQ1Yy0uMDc2IDIyLjEzLTE4LjA0NiA0MC4wNS00MC4yMDggNDAuMDVhNDAuMDYgNDAuMDYgMCAwIDEtMTguMDktNC4yODdjNy4zNDcgOS42MzcgMTguOTQ5IDE1Ljg1NyAzMi4wMDcgMTUuODU3YzIyLjE2IDAgNDAuMTMyLTE3LjkxOCA0MC4yMS00MC4wNVYxMS41NzF6TTk5Ljk2NiAxMTMuNTh2LTEwLjc2OWE4OSA4OSAwIDAgMC0xMi4wNjEtLjgxOEMzOS4zNTUgMTAxLjk5MyAwIDE0MS4zMjcgMCAxODkuODQ1YzAgMzAuNDE5IDE1LjQ2NyA1Ny4yMjcgMzguOTcxIDcyLjk5NmMtMTUuNTAyLTE1LjgzOC0yNS4wNTMtMzcuNTE2LTI1LjA1My02MS40MjdjMC00Ny45IDM4LjM1NC04Ni44NDggODYuMDQ4LTg3LjgzMyIvPjwvc3ZnPg==", "whatsapp": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU4Ij48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9IlNWR0szS1pxNDlVIiB4MT0iNTAlIiB4Mj0iNTAlIiB5MT0iMTAwJSIgeTI9IjAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjMWZhZjM4Ii8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjNjBkNjY5Ii8+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9IlNWR2VmTWtvRU9kIiB4MT0iNTAlIiB4Mj0iNTAlIiB5MT0iMTAwJSIgeTI9IjAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjZjlmOWY5Ii8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjZmZmIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHBhdGggZmlsbD0idXJsKCNTVkdLM0tacTQ5VSkiIGQ9Ik01LjQ2MyAxMjcuNDU2Yy0uMDA2IDIxLjY3NyA1LjY1OCA0Mi44NDMgMTYuNDI4IDYxLjQ5OUw0LjQzMyAyNTIuNjk3bDY1LjIzMi0xNy4xMDRhMTIzIDEyMyAwIDAgMCA1OC44IDE0Ljk3aC4wNTRjNjcuODE1IDAgMTIzLjAxOC01NS4xODMgMTIzLjA0Ny0xMjMuMDFjLjAxMy0zMi44NjctMTIuNzc1LTYzLjc3My0zNi4wMDktODcuMDI1Yy0yMy4yMy0yMy4yNS01NC4xMjUtMzYuMDYxLTg3LjA0My0zNi4wNzZjLTY3LjgyMyAwLTEyMy4wMjIgNTUuMTgtMTIzLjA1IDEyMy4wMDQiLz48cGF0aCBmaWxsPSJ1cmwoI1NWR2VmTWtvRU9kKSIgZD0iTTEuMDcgMTI3LjQxNmMtLjAwNyAyMi40NTcgNS44NiA0NC4zOCAxNy4wMTQgNjMuNzA0TDAgMjU3LjE0N2w2Ny41NzEtMTcuNzE3YzE4LjYxOCAxMC4xNTEgMzkuNTggMTUuNTAzIDYwLjkxIDE1LjUxMWguMDU1YzcwLjI0OCAwIDEyNy40MzQtNTcuMTY4IDEyNy40NjQtMTI3LjQyM2MuMDEyLTM0LjA0OC0xMy4yMzYtNjYuMDY1LTM3LjMtOTAuMTVDMTk0LjYzMyAxMy4yODYgMTYyLjYzMy4wMTQgMTI4LjUzNiAwQzU4LjI3NiAwIDEuMDk5IDU3LjE2IDEuMDcxIDEyNy40MTZtNDAuMjQgNjAuMzc2bC0yLjUyMy00LjAwNWMtMTAuNjA2LTE2Ljg2NC0xNi4yMDQtMzYuMzUyLTE2LjE5Ni01Ni4zNjNDMjIuNjE0IDY5LjAyOSA3MC4xMzggMjEuNTIgMTI4LjU3NiAyMS41MmMyOC4zLjAxMiA1NC44OTYgMTEuMDQ0IDc0LjkgMzEuMDZjMjAuMDAzIDIwLjAxOCAzMS4wMSA0Ni42MjggMzEuMDAzIDc0LjkzYy0uMDI2IDU4LjM5NS00Ny41NTEgMTA1LjkxLTEwNS45NDMgMTA1LjkxaC0uMDQyYy0xOS4wMTMtLjAxLTM3LjY2LTUuMTE2LTUzLjkyMi0xNC43NjVsLTMuODctMi4yOTVsLTQwLjA5OCAxMC41MTN6Ii8+PHBhdGggZmlsbD0iI2ZmZiIgZD0iTTk2LjY3OCA3NC4xNDhjLTIuMzg2LTUuMzAzLTQuODk3LTUuNDEtNy4xNjYtNS41MDNjLTEuODU4LS4wOC0zLjk4Mi0uMDc0LTYuMTA0LS4wNzRjLTIuMTI0IDAtNS41NzUuNzk5LTguNDkyIDMuOTg0Yy0yLjkyIDMuMTg4LTExLjE0OCAxMC44OTItMTEuMTQ4IDI2LjU2MXMxMS40MTMgMzAuODEzIDEzLjAwNCAzMi45NGMxLjU5MyAyLjEyMyAyMi4wMzMgMzUuMzA3IDU0LjQwNSA0OC4wNzNjMjYuOTA0IDEwLjYwOSAzMi4zNzkgOC40OTkgMzguMjE4IDcuOTY3YzUuODQtLjUzIDE4Ljg0NC03LjcwMiAyMS40OTctMTUuMTM5YzIuNjU1LTcuNDM2IDIuNjU1LTEzLjgxIDEuODU5LTE1LjE0MmMtLjc5Ni0xLjMyNy0yLjkyLTIuMTI0LTYuMTA1LTMuNzE2cy0xOC44NDQtOS4yOTgtMjEuNzYzLTEwLjM2MWMtMi45Mi0xLjA2Mi01LjA0My0xLjU5Mi03LjE2NyAxLjU5N2MtMi4xMjQgMy4xODQtOC4yMjMgMTAuMzU2LTEwLjA4MiAxMi40OGMtMS44NTcgMi4xMjktMy43MTYgMi4zOTQtNi45LjgwMWMtMy4xODctMS41OTgtMTMuNDQ0LTQuOTU3LTI1LjYxMy0xNS44MDZjLTkuNDY4LTguNDQyLTE1Ljg2LTE4Ljg2Ny0xNy43MTgtMjIuMDU2Yy0xLjg1OC0zLjE4NC0uMTk5LTQuOTEgMS4zOTgtNi40OTdjMS40MzEtMS40MjcgMy4xODYtMy43MTkgNC43OC01LjU3OGMxLjU4OC0xLjg2IDIuMTE4LTMuMTg3IDMuMTgtNS4zMTFjMS4wNjMtMi4xMjYuNTMxLTMuOTg2LS4yNjQtNS41NzljLS43OTgtMS41OTMtNi45ODctMTcuMzQzLTkuODE5LTIzLjY0Ii8+PC9zdmc+", "facebook": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2Ij48cGF0aCBmaWxsPSIjMTg3N2YyIiBkPSJNMjU2IDEyOEMyNTYgNTcuMzA4IDE5OC42OTIgMCAxMjggMFMwIDU3LjMwOCAwIDEyOGMwIDYzLjg4OCA0Ni44MDggMTE2Ljg0MyAxMDggMTI2LjQ0NVYxNjVINzUuNXYtMzdIMTA4Vjk5LjhjMC0zMi4wOCAxOS4xMS00OS44IDQ4LjM0OC00OS44QzE3MC4zNTIgNTAgMTg1IDUyLjUgMTg1IDUyLjVWODRoLTE2LjE0QzE1Mi45NTkgODQgMTQ4IDkzLjg2NyAxNDggMTAzLjk5VjEyOGgzNS41bC01LjY3NSAzN0gxNDh2ODkuNDQ1YzYxLjE5Mi05LjYwMiAxMDgtNjIuNTU2IDEwOC0xMjYuNDQ1Ii8+PHBhdGggZmlsbD0iI2ZmZiIgZD0ibTE3Ny44MjUgMTY1bDUuNjc1LTM3SDE0OHYtMjQuMDFDMTQ4IDkzLjg2NiAxNTIuOTU5IDg0IDE2OC44NiA4NEgxODVWNTIuNVMxNzAuMzUyIDUwIDE1Ni4zNDcgNTBDMTI3LjExIDUwIDEwOCA2Ny43MiAxMDggOTkuOFYxMjhINzUuNXYzN0gxMDh2ODkuNDQ1QTEyOSAxMjkgMCAwIDAgMTI4IDI1NmExMjkgMTI5IDAgMCAwIDIwLTEuNTU1VjE2NXoiLz48L3N2Zz4=", "wechat": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iIzA3Yjc1YiIgZD0iTTguNjkxIDIuMTg4QzMuODkxIDIuMTg4IDAgNS40NzYgMCA5LjUzYzAgMi4yMTIgMS4xNyA0LjIwMyAzLjAwMiA1LjU1YS41OS41OSAwIDAgMSAuMjEzLjY2NWwtLjM5IDEuNDhjLS4wMTkuMDctLjA0OC4xNDEtLjA0OC4yMTNjMCAuMTYzLjEzLjI5NS4yOS4yOTVhLjMzLjMzIDAgMCAwIC4xNjctLjA1NGwxLjkwMy0xLjExNGEuODYuODYgMCAwIDEgLjcxNy0uMDk4YTEwLjIgMTAuMiAwIDAgMCAyLjgzNy40MDNjLjI3NiAwIC41NDMtLjAyNy44MTEtLjA1Yy0uODU3LTIuNTc4LjE1Ny00Ljk3MiAxLjkzMi02LjQ0NmMxLjcwMy0xLjQxNSAzLjg4Mi0xLjk4IDUuODUzLTEuODM4Yy0uNTc2LTMuNTgzLTQuMTk2LTYuMzQ4LTguNTk2LTYuMzQ4TTUuNzg1IDUuOTkxYy42NDIgMCAxLjE2Mi41MjkgMS4xNjIgMS4xOGExLjE3IDEuMTcgMCAwIDEtMS4xNjIgMS4xNzhBMS4xNyAxLjE3IDAgMCAxIDQuNjIzIDcuMTdjMC0uNjUxLjUyLTEuMTggMS4xNjItMS4xOHptNS44MTMgMGMuNjQyIDAgMS4xNjIuNTI5IDEuMTYyIDEuMThhMS4xNyAxLjE3IDAgMCAxLTEuMTYyIDEuMTc4YTEuMTcgMS4xNyAwIDAgMS0xLjE2Mi0xLjE3OGMwLS42NTEuNTItMS4xOCAxLjE2Mi0xLjE4bTUuMzQgMi44NjdjLTEuNzk3LS4wNTItMy43NDYuNTEyLTUuMjggMS43ODZjLTEuNzIgMS40MjgtMi42ODcgMy43Mi0xLjc4IDYuMjJjLjk0MiAyLjQ1MyAzLjY2NiA0LjIyOSA2Ljg4NCA0LjIyOWMuODI2IDAgMS42MjItLjEyIDIuMzYxLS4zMzZhLjcyLjcyIDAgMCAxIC41OTguMDgybDEuNTg0LjkyNmEuMy4zIDAgMCAwIC4xNC4wNDdjLjEzNCAwIC4yNC0uMTExLjI0LS4yNDdjMC0uMDYtLjAyMy0uMTItLjAzOC0uMTc3bC0uMzI3LTEuMjMzYS42LjYgMCAwIDEtLjAyMy0uMTU2YS40OS40OSAwIDAgMSAuMjAxLS4zOThDMjMuMDI0IDE4LjQ4IDI0IDE2LjgyIDI0IDE0Ljk4YzAtMy4yMS0yLjkzMS01LjgzNy02LjY1Ni02LjA4OFY4Ljg5Yy0uMTM1LS4wMS0uMjctLjAyNy0uNDA3LS4wM3ptLTIuNTMgMy4yNzRjLjUzNSAwIC45NjkuNDQuOTY5Ljk4MmEuOTc2Ljk3NiAwIDAgMS0uOTY5Ljk4M2EuOTc2Ljk3NiAwIDAgMS0uOTY5LS45ODNjMC0uNTQyLjQzNC0uOTgyLjk3LS45ODJ6bTQuODQ0IDBjLjUzNSAwIC45NjkuNDQuOTY5Ljk4MmEuOTc2Ljk3NiAwIDAgMS0uOTY5Ljk4M2EuOTc2Ljk3NiAwIDAgMS0uOTY5LS45ODNjMC0uNTQyLjQzNC0uOTgyLjk2OS0uOTgyIi8+PC9zdmc+", "youtube": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMTgwIj48cGF0aCBmaWxsPSJyZWQiIGQ9Ik0yNTAuMzQ2IDI4LjA3NUEzMi4xOCAzMi4xOCAwIDAgMCAyMjcuNjkgNS40MThDMjA3LjgyNCAwIDEyNy44NyAwIDEyNy44NyAwUzQ3LjkxMi4xNjQgMjguMDQ2IDUuNTgyQTMyLjE4IDMyLjE4IDAgMCAwIDUuMzkgMjguMjRjLTYuMDA5IDM1LjI5OC04LjM0IDg5LjA4NC4xNjUgMTIyLjk3YTMyLjE4IDMyLjE4IDAgMCAwIDIyLjY1NiAyMi42NTdjMTkuODY2IDUuNDE4IDk5LjgyMiA1LjQxOCA5OS44MjIgNS40MThzNzkuOTU1IDAgOTkuODItNS40MThhMzIuMTggMzIuMTggMCAwIDAgMjIuNjU3LTIyLjY1N2M2LjMzOC0zNS4zNDggOC4yOTEtODkuMS0uMTY0LTEyMy4xMzQiLz48cGF0aCBmaWxsPSIjZmZmIiBkPSJtMTAyLjQyMSAxMjguMDZsNjYuMzI4LTM4LjQxOGwtNjYuMzI4LTM4LjQxOHoiLz48L3N2Zz4=", "linkedin": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2Ij48cGF0aCBmaWxsPSIjMGE2NmMyIiBkPSJNMjE4LjEyMyAyMTguMTI3aC0zNy45MzF2LTU5LjQwM2MwLTE0LjE2NS0uMjUzLTMyLjQtMTkuNzI4LTMyLjRjLTE5Ljc1NiAwLTIyLjc3OSAxNS40MzQtMjIuNzc5IDMxLjM2OXY2MC40M2gtMzcuOTNWOTUuOTY3aDM2LjQxM3YxNi42OTRoLjUxYTM5LjkxIDM5LjkxIDAgMCAxIDM1LjkyOC0xOS43MzNjMzguNDQ1IDAgNDUuNTMzIDI1LjI4OCA0NS41MzMgNTguMTg2ek01Ni45NTUgNzkuMjdjLTEyLjE1Ny4wMDItMjIuMDE0LTkuODUyLTIyLjAxNi0yMi4wMDlzOS44NTEtMjIuMDE0IDIyLjAwOC0yMi4wMTZjMTIuMTU3LS4wMDMgMjIuMDE0IDkuODUxIDIyLjAxNiAyMi4wMDhBMjIuMDEzIDIyLjAxMyAwIDAgMSA1Ni45NTUgNzkuMjdtMTguOTY2IDEzOC44NThIMzcuOTVWOTUuOTY3aDM3Ljk3ek0yMzcuMDMzLjAxOEgxOC44OUM4LjU4LS4wOTguMTI1IDguMTYxLS4wMDEgMTguNDcxdjIxOS4wNTNjLjEyMiAxMC4zMTUgOC41NzYgMTguNTgyIDE4Ljg5IDE4LjQ3NGgyMTguMTQ0YzEwLjMzNi4xMjggMTguODIzLTguMTM5IDE4Ljk2Ni0xOC40NzRWMTguNDU0Yy0uMTQ3LTEwLjMzLTguNjM1LTE4LjU4OC0xOC45NjYtMTguNDUzIi8+PC9zdmc+", "feishu": "data:image/x-icon;base64,AAABAAEAMDAAAAEAIACoJQAAFgAAACgAAAAwAAAAYAAAAAEAIAAAAAAAACQAABMLAAATCwAAAAAAAAAAAAD///8A////AP///wf///8U////W////4f///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+G////T////yL///8J////AP///wD///8B////D////2n////R////9P////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////9f///+D///92////EP///wH///8N////hv////L////9//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////7////z////hv///wr///9T////8f//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////8P///zj///+s////+v//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+v///6v////x/////v///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////v////H///////////////////////////////////////////////////////////////////////////////////////39///7+f//+vj///v5///9/P///f3////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////9/P//9/P//+/p///s5P//59z//9jI///KtP//ybP//8q0///Xx///2cn//+je///s5P//8uz///f0///+/v//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////9vL//+vj///VxP//uJr//5Vp//+FUv//cjX//3Az//9wM///cDP//3Az//9wM///cDT//3g+//+GU///onv//7mc///dz///7OP///n3//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////Ls///k2f//t5j//4xc//9xNf//bzL//3Ay//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDL//3Az//93Pf//jV3//8Sr///n3P//9/P////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////08P//4dX//6eD//9+SP//cDP//3Ay//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDL//3Az//+FUf//u57//+bc///6+P///////////////////////////////////////////////////////////////////////////////////////////////////v7//+7n//+zk///fkj//3Ay//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wMv//cDP//4ta///Hr///8Or/////////////////////////////////////////////////////////////////////////////////////////////+/n//7KR//9yNv//cDL//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//28y//9xNf//qof//+bc///9/f//////////////////////////////////////////////////////////////////////////////////+PX//41c//9xNf//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//5Zq///Xxv///fz/////////////////////////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9xM///cTT//3E0//9xNP//cTT//3Ez//+FT///1MH///z7////////////////////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9xM///cDP/92ww/+xmLf/lYyv/32Ap/99gKf/hYSr/6GQs//FpL//+g07//9XD///+/v//////////////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9xNP//cTP/9Gov/+hkLP/YXCf/x1Mh/7JIGv+kQRb/mDsS/5c7Ev+cPRT/qEQY/7tNHf/aXSj/74BS///l2f//////////////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9vMv//cTP//G4y/+plLP/eXyn/wlAg/6xFGf+YOxL/mDsS/5k7E/+ZPBP/mjwT/5o8E/+aPBP/mTwT/5k7E/+dPRT/uk4f/+GOa//96eD///7+////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///bzH//20v//t0Ov/hXib/z1Yj/7BHGv+fPhX/mDsS/5k7E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mTsS/6VDGP/am3///vXy////////////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wM///cDP//28y//9uMP//fET//5pv//i0lf/FfFz/nkch/5g6EP+ZPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8FP+mTyn/6cq+//79/f//////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//3Az//9wMv//bjD//3U6//+VZ///wqj//+3l//7////x5eD/0KSR/6xfPf+ZOhH/mjsS/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+bPhb/t3ZZ//fx7v//////////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///cDP//28y//9yNv//j17//7qd///k2P///////////////////////////+DFt/+4d1v/nEAY/5o7E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/nEAY/9u5qv/9/Pv/////////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//3Az//9wM///bzH//39I//+ujP//28z////////////////////////////////////////////v4Nr/w4xw/51FGP+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mz4V/7BmRv/37+v////+////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///cDP//28y//9uMP//kmP//8my///39P////////////////////////////////////////////////////7/5OOn/6yJE/+cRRL/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5xBGf/Ztqb//fz7////////////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9wM///bzL//3g///+vjf//3tD//////////////////////////////////////////////////////////v/5/Ov/zeNL/7jOBf+qign/nEUS/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5s+Ff+uY0L/9u7q/////v//////////////////////////////////+PX//4hV//9xNP//cDP//3Az//9vMf//gkz//7uf///49f////////////////////////////////////////////////////////////7+/P/f7Iv/vNgL/7nWAP+3zgH/qowJ/5xGEv+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+cQBj/17Kh//38+///////////////////////////////////+PX//4hV//9xNP//cDP//3Ay//+SY///z7v///j2/////////////////////////////////////////////////////////////v/9/+31v//B2yD/udYB/7nWAP+51gD/t84B/6uPCf+cRhL/mjsT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+bPhX/rWA///bv6/////7/////////////////////////////+PX//4hV//9xNP//cDP//5lt///dzv////////////////////////////////////////////////////////////////////7/+fzp/83iSf+61gL/udYA/7nWAP+51gD/udYA/7fOAf+rkQj/nUsR/5o6E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mz8W/8eUff/9/Pv/////////////////////////////+PX//4hV//9xNP//mm///+LV///////////////////////////////////////////////////////////////////////+//z/3OuB/7vXCf+51gD/udYA/7nWAP+51gD/udYA/7nWAP+4zwH/rp4H/6NoDf+bPxL/mjoT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/5o8E/+aPBP/mjwT/6BHIf/fwbT//vz8////////////////////////+PX//4hV//+dc///49f//////////////////////////////////////////////////////////////////////////f/n8af/wNob/7nWAf+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udQA/7S7BP+vmhH/o2kN/5o/D/+YNw3/mDgO/5k5D/+ZOhD/mToQ/5k5D/+YOA7/mDgO/6BHIf/CinH/+PHu/////v//////////////////+/r//8Cm///m3P///////////////////////////////////////////////////////////////////////v/9/+31wP/F3Sv/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nYAP+61gb/tb0H/8GtS//JmH7/vYBl/7VvUf+wZ0j/sGdI/7VvUf+9gGX/ypmE/9/BtP/p1Mv//Pj3/////////////////////////v7///bz//////////////////////////////////////////////////////////////////////////7/9vnd/8vhRP+51gH/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/vNkI/+XyoP/38uv/8uXg/+3c1f/q2ND/6tjQ/+3c1f/y5eD/+fLw///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////4++f/0uRb/7vXBv+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/vtkU//f64f////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////j75v/S5V3/u9gK/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+61wX/0+Vg//3+9///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+Pvl/9HkWf+71wn/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+82An/8PbJ//7//f///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////v/3++T/0ORW/7vXCf+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7rXBP/Q41b//P3z//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////f74//P41L/u9cI/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYB/77aFf/w98r//v/9///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+//3/7fW//8vgQv+71wf/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/u9cG/9jpdP/9/vb///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////7++//j75n/xNwn/7rWAv+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+61gP/yN85//f64f////7///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////7/+vzr/9jocv/A2hn/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAP+51gD/udYA/7nWAf/D2yL/8PfI/////f///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////f75/+z0uv/l75//5e+f/+Xvn//l75//5e+f/+Xvn//l75//5e+f/+Xvn//l75//5e+f/+Xvn//l75//5e+f/+Xvn//l75//5e+f/+bwov/1+dn//v/8//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////3++f/9/vf//f73//3+9//9/vf//f73//3+9//9/vf//f73//3+9//9/vf//f73//3+9//9/vf//f73//3+9//9/vf//f73//3+9//////////////////////////////////////////////////////////////////////////////////////////////////////x/////v///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////v////H///+s////+v//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+v///6z///85////8P//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////8f///1L///8K////hf////P////+//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////3////y////hf///w3///8B////EP///3b////g////9f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////+f////n////5////9f///9L///9o////D////wH///8A////AP///wn///8i////T////4b///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+J////if///4n///+H////W////xT///8H////AP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "douyin": "data:image/x-icon;base64,AAABAAEAICAAAAEAIACoEAAAFgAAACgAAAAgAAAAQAAAAAEAIAAAAAAAABAAABMLAAATCwAAAAAAAAAAAAAAAAAAAAAAIAAAAK8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA7wAAAL8AAAAgAAAAAAAAACAAAADvAAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAO8AAAAgAAAAvwAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/BQAQ/woAIP8KACD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAALAAAADvAAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8KACD/MgCg/0YA3/9QAP//UAD//1AA//9LAO//LQCQ/woAIP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/OSBw/62Q7//ez///7+/v///////p3///yK///3xA//9QAP//UAD//yMAcP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/4CAgP///////////////////////////////////////////9O///9mIP//UAD//ygAgP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP+ankD///////////////////////////////////////////////////////Tv//9mIP//UAD//x4AX/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/aW0A/+3vz////////////////////////f7f//f8gP/1+2D/9/1///3+3////////////+nf//9mIP//RgDf/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/x4fAP/0+0D//////////////////////97fz/+JjSD/eH0A/7S7AP/w+gD/8foQ/+zuv////////////72f//9QAP//HgBf/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/eH0A//j8kP////////////////+9n///CgAg/wAAAP8AAAD/AAAA/zw/AP/h6gD/8vog////////////9O///1sQ//8yAJ//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP/DywD/+f2g////////////9O///1EQ3/8AAAD/AAAA/wAAAP8AAAD/AAAA/2ltAP/w+gD/+/6/////////////fED//zwAv/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/+HqAP/q7aD///////////+ykP//PAC//wAAAP8AAAD/AAAA/wAAAP8AAAD/Hh8A//D6AP/7/r////////////+ccP//PAC//wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/8PoA//j8kP///////////6eA//9QAP//CgAg/wAAAP8AAAD/AAAA/wAAAP8AAAD/8PoA//v+v////////////6eA//88AL//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP/h6gD/9PtQ////////////07///1AA//8yAJ//AAAA/wAAAP8AAAD/AAAA/wAAAP/w+gD/+/6/////////////p4D//zwAv/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/6WsAP/w+gD//f7f////////////fED//1AA//88AL//GQBQ/woAIP8KACD/AAAA//D6AP/7/r////////////+ngP//PAC//wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/Wl0A//D6AP/2/GD////////////07///qID//1sQ//9QAP//WxD//zIAn/8AAAD/8PoA//v+v////////////6eA//88AL//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/0toA//D6AP/4/Y////////////////////////////+RYP//MgCf/wAAAP/w+gD/+/6/////////////p4D//zwAv/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8eHwD/0toA//D6AP/4/Y///////////////////////5Fg//8yAJ//AAAA//D6AP/7/r////////////+ngP//PAC//wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8eHwD/0toA//D6AP/z+0D/+/6/////////////kWD//zIAn/8AAAD/8PoA//v+v////////////6eA//88AL//AAAA/wAAAP8UAED/LQCQ/zwAv/9BAM//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8PEAD/eH0A/+HqAP/w+gD/8foQ//L7MP9rXlD/DwAw/wAAAP/w+gD/+/6/////////////p4D//zwAv/8eAGD/ckDf/51v//+9n///nW///1AA//8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/DxAA/zw/AP9aXgD/aW0A/x4fAP8AAAD/AAAA//D6AP/7/r////////////+ngP//jWDv/+nf//////////////////+9n///UAD//wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/8PoA//v+v////////////+nf/////////////////////////////72f//9QAP//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP/w+gD/+/6/////////////////////////////////////////////sp/P/zcAr/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA//D6AP/7/r//////////////////////////////////+v6v/+PrIP94fQD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/8PoA//v+v////////////////////////////52ff/8eHwD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP/w+gD/+/6///////////////////////+Tf7//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA//D6AP/7/r//////////////////so///xQAQP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/8PoA//v+v/////////////Tv//9WEO//AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP/w+gD/+v6v//3+3//9/t//t5/f/zcAr/8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAADvAAAArwAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA//D6AP/w+gD/8PoA//D6AP94fQD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAL8AAAAgAAAA7wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAADvAAAAIAAAAAAAAAAgAAAAvwAAAO8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAA/wAAAP8AAAD/AAAArwAAACAAAAAAgAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAE="};
  function shopPanel(){
    const box=$("#shopPanel"),t=(a,b)=>english()?b:a;
    box.hidden=!isOwner;
    if(!isOwner)return;
    const stamp=String(Date.now())+Math.random();box.dataset.load=stamp;
    A.api("GET","/api/shop/me").then(r=>{
      if(stamp!==box.dataset.load)return;
      if(!r.ok){box.textContent=t("数据暂不可用","Data unavailable");return}
      const x=r.totals,open=r.inbox.filter(m=>!m.done).length;
      const metrics=[[t("主页浏览","Profile views"),x.profile],[t("商品浏览","Product views"),x.product],[t("拨号点击","Call taps"),x.phone],[t("微信复制","WeChat copies"),x.wechat],[t("独立站点击","Website clicks"),x.website],[t("社交点击","Social clicks"),x.social],[t("询价","Inquiries"),x.inquiry]];
      box.innerHTML='<a href="'+(english()?'/en':'')+'/catalog">'+t("档口选品","Products")+' ↗</a><details><summary>'+t("我的生意 · 近 30 天","My business · 30 days")+' · '+open+t(" 条待处理"," open")+'</summary><div class="metrics">'+metrics.map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join("")+'</div><p>'+t("按次数统计，不含本人访问。","Counts exclude your own visits.")+'</p><h3>'+t("询价收件箱","Inquiries")+'</h3></details>';
      const pane=box.querySelector('details');
      pane.open=open>0;
      if(!r.inbox.length)pane.insertAdjacentHTML("beforeend","<p>"+t("在装扮主页中勾选「发布为商品」，客户就能询价。","Select List product in your profile editor to receive inquiries.")+"</p>");
      r.inbox.forEach(m=>{
        const row=document.createElement("article");
        row.innerHTML='<strong>'+esc(m.label)+' × '+m.qty+'</strong> · '+new Date(m.at).toLocaleDateString()+'<p>'+esc(m.contact)+'\n'+esc(m.note)+'</p><button type="button">'+(m.done?t("已处理 · 撤销","Handled · Undo"):t("标记已处理","Mark handled"))+'</button>';
        const btn=row.querySelector("button");
        btn.onclick=async()=>{btn.disabled=true;const result=await A.api("POST","/api/shop/archive",{id:m.id,done:!m.done});if(result.ok)shopPanel();else{btn.disabled=false;toast(t("操作失败","Try again"))}};
        pane.append(row);
      });
    });
  }
  function hit(kind){
    if(!publicId||isOwner)return;
    fetch("/api/shop/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({number:publicId,kind}),keepalive:true}).catch(()=>{});
  }
  $("#pContact").addEventListener("click",e=>{
    const a=e.target.closest("a");if(a)hit(a.protocol==="tel:"?"phone":a.classList.contains("site-link")?"website":"social");
  });
  function listingEditor(holder,item,label){
    if(!item.src)return;
    const box=document.createElement("div"),t=(a,b)=>english()?b:a;
    box.className="listing-edit";
    box.innerHTML='<label><input type="checkbox"> '+t("发布为商品（公开可检索）","List product publicly")+'</label><div><input type="number" min="1" max="99999999" placeholder="'+t("起订量（选填）","Minimum quantity")+'"><textarea maxlength="600" placeholder="'+t("规格、材质、交期","Specifications and lead time")+'"></textarea><button type="button">'+t("生成英文草稿","Draft English version")+'</button><input maxlength="120" placeholder="English product name"><textarea maxlength="1200" placeholder="English description"></textarea></div>';
    const [toggle,moq,desc,btn,name,enDesc]=box.querySelectorAll("input,textarea,button");
    toggle.checked=!!item.listed;
    const fields=box.querySelector("div");fields.hidden=!toggle.checked;
    toggle.onchange=()=>{item.listed=toggle.checked;fields.hidden=!toggle.checked};
    for(const [field,k] of [[moq,"moq"],[desc,"description"],[name,"enName"],[enDesc,"enDesc"]]){
      field.value=item[k]||"";field.oninput=()=>item[k]=field.value.trim();
    }
    btn.onclick=async()=>{
      if(!label.value.trim()){label.focus();return}
      const source=[label.value.trim(),desc.value.trim()];
      btn.disabled=true;
      const r=await A.api("POST","/api/shop/english",{texts:source.filter(Boolean)});
      btn.disabled=false;
      if(!r.ok){toast(t("翻译暂不可用，请手动填写","Translation unavailable"));return}
      if(label.value.trim()!==source[0]||desc.value.trim()!==source[1])return;
      [name,enDesc].forEach((el,i)=>{if(!el.value&&r.texts[i]){el.value=r.texts[i].slice(0,el.maxLength);el.oninput()}});
      toast(t("请核对英文后保存","Review the English before saving"));
    };
    holder.append(box);
  }

  function renderSide() {
    var c = $("#pContact");
    const api=window.ProfileContacts;
    const labels={yiwugo:english()?"Yiwugo":"义乌购",chinagoods:"Chinagoods",linkedin:"LinkedIn",x:"X",youtube:"YouTube",telegram:"Telegram",facebook:"Facebook",feishu:english()?"Lark":"飞书",douyin:english()?"Douyin":"抖音",website:english()?"Visit website":"访问独立站",instagram:"Instagram",tiktok:"TikTok",whatsapp:"WhatsApp",other:english()?"More":"其他平台"};
    const paths={
      website:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
      phone:"M5 3h4l2 5-3 2q2 4 6 6l2-3 5 2v4q0 2-3 2C10 20 4 14 3 6q0-3 2-3Z",
      other:"M14 4h6v6M20 4 9 15M9 5H4v15h15v-5"
    };
    const icon=k=>brandIcons[k]?'<img class="brand-glyph" src="'+brandIcons[k]+'" alt="">':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
    let html="";
    function external(k){
      const url=api.href(k,profile[k]);
      if(!url)return;
      const host=new URL(url).hostname.replace(/^www\./,"");
      const display={"youtube.com":"YouTube","linkedin.com":"LinkedIn","facebook.com":"Facebook","x.com":"X","1688.com":"1688","douyin.com":"抖音"}[host] || host;
      const mark=k==='other'?({'x.com':'x','twitter.com':'x','youtube.com':'youtube','linkedin.com':'linkedin','facebook.com':'facebook','douyin.com':'douyin'}[host]||k):k;
      html+='<a data-brand="'+mark+'" class="channel '+(k==="website"?"site-link":"social-link")+'" target="_blank" rel="noopener noreferrer ugc" href="'+esc(url)+'">'+icon(mark)+'<span>'+esc(k==="other"?display:labels[k])+'</span>'+(k==="website"?'<small>'+esc(host)+'</small>':'')+ '<span class="outbound" aria-hidden="true">↗</span></a>' ;
    }
    external("yiwugo");external("chinagoods");external("website");
    const stores=html;
    html="";
    if(profile.publicPhone && profile.phone)html+='<a class="channel" href="tel:'+esc(profile.phone)+'">'+icon("phone")+'<span>'+(english()?"Call":"拨打电话")+'</span><small>'+esc(profile.phone)+'</small></a>';
    if(profile.publicWechat && profile.wechat)html+='<button type="button" class="channel" data-copy="'+esc(profile.wechat)+'">'+icon("wechat")+'<span>'+(english()?"Copy WeChat ID":"复制微信号")+'</span><small>'+esc(profile.wechat)+'</small></button>';
    ["feishu","telegram","whatsapp","tiktok","instagram","facebook","douyin","linkedin","x","youtube","other"].forEach(external);
    if(stores)html='<div class="shop-front" role="group" aria-label="'+(english()?'Stores':'店铺')+'">'+stores+'</div>'+(html?'<div class="contact-front" role="group" aria-label="'+(english()?'Contact':'联系方式')+'">'+html+'</div>':'');
    if(isOwner && !html)html+='<button type="button" class="row-btn" data-contact-edit>'+(english()?"Edit contacts":"编辑联系方式")+'</button>';
    c.innerHTML=html;
    for(const btn of c.querySelectorAll(".channel")){
      const label=btn.textContent.trim();
      btn.title=label;
      btn.setAttribute("aria-label",label);
    }
    var a = $("#pAbout");
    a.innerHTML = '<div class="scard"><div class="scard__head"><span>File · 档案</span><span>NO. ' +
      esc(publicId || "—") + "</span></div>" +
      '<div class="crow"><span>身份</span><b>' + esc(profile.role || "圈友") + "</b></div>" +
      '<div class="crow"><span>坐标</span><b>' + esc(profile.city || "义乌") + "</b></div>" +
      '<div class="crow"><span>入场</span><b>' + esc(profile.joined || "——") + "</b></div>" +
      '<div class="crow"><span>主页更新</span><b>' + esc(profile.updated || profile.joined || "——") + "</b></div>" +
      "</div>";

    var t = $("#pSideTags");
    t.innerHTML = '<div class="scard"><div class="scard__head"><span>Tags · 标签</span><span>' +
      (profile.tags || []).length + "</span></div>" +
      '<div class="tagcloud">' + (profile.tags || []).map(function (x) {
        return '<span class="tag">' + esc(x) + "</span>";
      }).join("") + "</div></div>";
  }

  document.addEventListener("ywai:languagechange", function () {
    if (profile) render();
  });

  /* ---------------- actions ---------------- */
  document.addEventListener("click", function (e) {
    if(e.target.closest("[data-contact-edit]")){
      openEditor();
      setTimeout(()=>$("#fPhone").scrollIntoView({block:"center"}),150);
      return;
    }
    var copy = e.target.closest("[data-copy]");
    if (copy) {
      var v = copy.dataset.copy;
      const ok=()=>{if(!copy.dataset.contactCopy)hit("wechat");toast(copy.dataset.contactCopy?(english()?"Copied":"已复制"):english()?"WeChat ID copied":"微信号已复制");};
      function manual(){
        const field=document.createElement("textarea");
        field.value=v;field.style.position="fixed";field.style.left="-9999px";
        document.body.appendChild(field);field.select();
        let done=false;
        try{done=document.execCommand("copy");}catch{}
        field.remove();
        if(done)ok();else window.prompt(english()?"Copy manually":"请手动复制",v);
      }
      if(navigator.clipboard && navigator.clipboard.writeText)navigator.clipboard.writeText(v).then(ok,manual);
      else manual();
      return;
    }

    if (e.target.closest("[data-edit]")) { openEditor(); return; }

    var photo = e.target.closest("[data-photo]");
    if (photo) {
      var item = (profile.gallery || [])[Number(photo.dataset.photo)];
      if (item && item.src) {
        $("#lightImg").src = item.src;
        $("#lightbox").classList.add("is-open");
      }
    }
  });

  $("#pEdit").addEventListener("click", openEditor);

  $("#pShare").addEventListener("click", function () {
    var url = publicId ? location.origin+"/"+publicId : !byId ? location.href : new URL("profile.html?id=" + encodeURIComponent(byId), location.href).href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast("主页链接已复制"); }, function () { toast(url); });
    } else {
      toast(url);
    }
  });

  $("#lightbox").addEventListener("click", function (e) {
    if (e.target.id === "lightbox" || e.target.closest(".lightbox__close")) {
      $("#lightbox").classList.remove("is-open");
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      $("#lightbox").classList.remove("is-open");
      closeEditor();
    }
  });

  /* ---------------- editor ---------------- */
  const destinations={yiwugo:"https://www.yiwugo.com/",chinagoods:"https://www.chinagoods.com/",linkedin:"https://www.linkedin.com/in/me/",x:"https://x.com/",youtube:"https://www.youtube.com/",
    instagram:"https://www.instagram.com/",tiktok:"https://www.tiktok.com/",
    whatsapp:"https://web.whatsapp.com/",telegram:"https://web.telegram.org/",
    facebook:"https://www.facebook.com/me/",feishu:"https://www.feishu.cn/",
    douyin:"https://www.douyin.com/user/self"
  };
  function shortcut(url,text){
    const a=document.createElement("a");
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    a.textContent=text+" ↗";
    return a;
  }
  function editorLinks(){
    $("#storeTitle").textContent=english()?"My stores":"我的店铺";
    $("#storeHelp").textContent=english()?"Open the platform, find your store and paste its public link. Leave blank to hide.":"打开平台找到自己的店铺，复制店铺主页链接粘贴到下方。保存后公开，留空隐藏。";
    for(const key of [...window.ProfileContacts.fields,"wechat"]){
      const input=$(key==="wechat"?"#fWechat":"#link-"+key);
      const label=document.querySelector('label[for="'+input.id+'"]');
      if(key==="yiwugo")label.textContent=english()?"Yiwugo store":"义乌购店铺";
      if(key==="chinagoods")label.textContent=english()?"Chinagoods store":"Chinagoods 店铺";
      let row=label.closest(".platform-tools");
      if(!row){
        row=document.createElement("div");row.className="platform-tools";
        label.before(row);row.append(label);
        input.addEventListener("input",editorLinks);
      }
      const shop=key==="yiwugo"||key==="chinagoods";
      if(shop){
        const logo=document.createElement("img");
        logo.src=brandIcons[key];logo.width=20;logo.height=20;logo.alt="";
        label.prepend(logo);
      }
      row.replaceChildren(label);
      const raw=input.value.trim();
      const value=key==="wechat"?raw:window.ProfileContacts.normalize(key,raw);
      const url=key==="wechat"?"":window.ProfileContacts.href(key,raw);
      if(destinations[key]){
        const a=shortcut(destinations[key],shop?(english()?"Find store":"找店铺"):(english()?"Open":"打开"));
        a.setAttribute("aria-label",a.textContent+" "+label.textContent);
        row.append(a);
      }
      if(key==="feishu")row.append(shortcut("https://www.larksuite.com/","Lark"));
      if(!value)continue;
      if(url)row.append(shortcut(url,shop?(english()?"Visit store":"进入店铺"):(english()?"View":"预览")));
      let id=value;
      if(["telegram","facebook"].includes(key)){
        const u=new URL(url);
        id=u.searchParams.get("id")||(/^\/[\w.]+\/?$/.test(u.pathname)?u.pathname.split("/")[1]:url);
      }
      if(["linkedin","x","youtube"].includes(key)){
        const part=new URL(url).pathname.split("/").filter(Boolean).pop();
        try{id=decodeURIComponent(part).replace(/^@/,"");}catch{id=url;}
      }
      const isLink=/^https:/.test(id);
      const btn=document.createElement("button");
      btn.type="button";btn.dataset.copy=id;btn.dataset.contactCopy="1";
      btn.textContent=isLink?(english()?"Copy link":"复制链接"):(english()?"Copy ID":"复制 ID");
      row.append(btn);
    }
  }
  const videoTools=document.createElement("div");
  videoTools.className="platform-tools";
  for(const [name,url] of Object.entries({"1688":"https://www.1688.com/","Douyin":destinations.douyin,"Bilibili":"https://www.bilibili.com/","YouTube":"https://www.youtube.com/"})){
    videoTools.append(shortcut(url,name));
  }
  $("#fVideo").before(videoTools);
  document.addEventListener("ywai:languagechange",()=>{if(state.draft)editorLinks();});

  function openEditor() {
    if (!isOwner) return;
    $("#editSave").disabled=false;
    state.draft = JSON.parse(JSON.stringify(profile));
    state.theme = profile.theme || "paper";
    state.tone = profile.tone || 1;

    $("#fNick").value = profile.nickname || "";
    $("#fTag").value = profile.tagline || "";
    $("#fRole").value = profile.role || "";
    $("#fCity").value = profile.city || "";
    for(const k of window.ProfileContacts.fields) $("#link-"+k).value=profile[k]||"";
    $("#publicPhone").checked=profile.publicPhone===true;
    $("#publicWechat").checked=profile.publicWechat===true;
    $("#fPhone").value = profile.phone || "";
    $("#fWechat").value = profile.wechat || "";
    editorLinks();
    $("#sourceText").value = "";
    $("#draftStatus").textContent = "";
    $("#fVideo").value = profile.video || "";
    $("#fBio").value = profile.bio || "";
    $("#fTags").value = (profile.tags || []).join("、");

    for (var i = 1; i <= 3; i++) {
      var item = (profile.doing || [])[i - 1] || { t: "", d: "" };
      $("#d" + i + "t").value = item.t;
      $("#d" + i + "d").value = item.d;
    }

    paintThemes();
    paintTones();
    paintUploads();
    clearErrors();

    $("#editVeil").classList.add("is-open");
    $("#editPanel").classList.add("is-open");
    $("#editPanel").setAttribute("aria-hidden", "false");
    setTimeout(function () { $("#fNick").focus(); }, 150);
  }

  function closeEditor() {
    if (!$("#editPanel").classList.contains("is-open")) return;
    $("#editVeil").classList.remove("is-open");
    $("#editPanel").classList.remove("is-open");
    $("#editPanel").setAttribute("aria-hidden", "true");
    state.draft = null;
  }

  function paintThemes() {
    Array.prototype.forEach.call(document.querySelectorAll(".theme-sw"), function (b) {
      b.classList.toggle("is-on", b.dataset.t === state.theme);
    });
    var map = { paper: "纸", ink: "墨", red: "朱", teal: "青" };
    $("#themeName").textContent = map[state.theme] || "纸";
  }

  function paintTones() {
    Array.prototype.forEach.call(document.querySelectorAll(".tone-dot"), function (b) {
      b.classList.toggle("is-on", Number(b.dataset.tone) === Number(state.tone));
    });
    var prev = $("#avatarPrev");
    prev.dataset.tone = String(state.tone);
    if (state.draft.avatar) {
      prev.innerHTML = '<img src="' + state.draft.avatar + '" alt="头像预览">';
    } else {
      prev.textContent = (state.draft.nickname || "义").slice(0, 1);
    }
  }

  function paintUploads() {
    var grid = $("#upGrid");
    var g = state.draft.gallery || [];
    grid.innerHTML = g.map(function (item, i) {
      if (item.src) {
        return '<div class="upcell"><img src="' + item.src + '" alt="相册照片">' +
          '<button class="upcell__del" type="button" data-del="' + i + '" aria-label="删除">✕</button></div>';
      }
      return '<div class="upcell" data-tone="' + (item.tone || "ink") + '">' +
        '<span class="mono" style="font-size:8px;color:var(--ink-40)">占位图</span>' +
        '<button class="upcell__del" type="button" data-del="' + i + '" aria-label="删除">✕</button></div>';
    }).join("");
    Array.from(grid.children).forEach(function(cell,i){
      var holder = document.createElement("div");
      holder.className = "photoBox";
      cell.replaceWith(holder);
      holder.append(cell);
      var label = document.createElement("input");
      label.className = "photoName"; label.maxLength = 60;
      label.placeholder = "商品名或规格"; label.setAttribute("aria-label",label.placeholder);
      label.value = g[i].label === "现场照片" ? "" : g[i].label || "";
      label.oninput = function(){g[i].label = label.value;};
      var first = document.createElement("button");
      first.type = "button"; first.dataset.first = i;
      first.disabled = !i; first.textContent = i ? "设为主图" : "主推商品";
      first.onclick = function(){g.unshift(g.splice(i,1)[0]);paintUploads();};
      holder.append(label,first);listingEditor(holder,g[i],label);
    });
    if (g.length < MAX_GALLERY) {
      grid.insertAdjacentHTML('beforeend','<button class="upcell upcell--add" type="button" data-add-photo>＋ 添加<br>照片</button>');
    }
  }

  $("#draftText").onclick = async function(){
    var status = $("#draftStatus"), draft = state.draft;
    var text = $("#sourceText").value.replace(/https?:\/\/\S+|\S+@\S+|1[3-9]\d{9}/g,"").trim();

    var main = (text.match(/(?:主营(?:产品|业务|类目)?|经营范围|品类)[：: ]+([^\n；;]+)/)||[])[1] || "";
    var city = (text.match(/(?:所在地|地区|城市)[：: ]+([^\n；;]+)/)||[])[1] || "";
    if(!main)main=(text.match(/(?:做|经营|生产|销售|供应|专营|主营|specialize in |sell |supply )([^，。；,;！\n]{2,40})/i)||[])[1]||"";
    if(!city&&text.includes("义乌"))city="义乌";
    let shopUrl="";
    for(const url of $("#sourceText").value.match(/https?:\/\/[^\s，。；、]+/gi)||[]){
      const key=["yiwugo","chinagoods"].find(k=>window.ProfileContacts.normalize(k,url))||(/^https:\/\/(?:[a-z0-9-]+\.)*1688\.com\//i.test(url)?"other":"");
      if(!key)continue;
      shopUrl=url;
      const input=$("#link-"+key);
      if(!input.value.trim()&&$("#link-other").value.trim()!==url)input.value=url;
    }
    if(shopUrl)editorLinks();
    if(!text){
      status.textContent=shopUrl?(english()?"Store link recognized. Paste store text to complete your draft.":"已识别店铺链接，请再粘贴介绍正文补全资料。"):(english()?"Paste your store description.":"请粘贴店铺介绍正文。");
      return;
    }
    var bio = text, ai = null, used = false;
    this.disabled = true;$("#editSave").disabled=true;status.textContent="正在整理…";
    try {
      if (window.LanguageModel && await Promise.race([window.LanguageModel.availability(),new Promise(resolve=>setTimeout(()=>resolve("timeout"),800))]) === "available") {
        ai = await window.LanguageModel.create({signal:AbortSignal.timeout(5000)});
        var result = await ai.prompt("把以下商铺资料改写成一段简体中文买家简介，100字以内。仅用原文事实，不加联系方式、承诺、认证或评价。只返回简介。资料："+text,{signal:AbortSignal.timeout(10000)});
        if(result.trim()){bio=result.trim();used=true;}
      }
    } catch (_) {} finally {this.disabled=false;if(state.draft===draft)$("#editSave").disabled=false;if(ai)ai.destroy();}
    if (state.draft !== draft) return;
    var count = 0;
    function put(id,value,n){var el=$(id); if (!el.value.trim() && value.trim()){el.value=value.trim().slice(0,n);count++;}}
    put("#fBio",bio,200); put("#fCity",city,20);
    put("#fTag",main ? (english()?"Products: ":"主营")+main : "",40);
    put("#fTags",main.split(/[、,，;；]/).map(function(x){return x.trim().slice(0,12);}).filter(Boolean).slice(0,8).join("、"),103);
    if(english()){status.textContent=count?"Draft ready. Check before saving.":"Existing details preserved.";return;}
    status.textContent = count ? (used?"本地 AI 润色":"按原文提取")+" · 已补 "+count+" 项，请核对后保存" : "已有内容已保留，可清空需要重填的项目。";
  };

  function clearErrors() {
    Array.prototype.forEach.call(document.querySelectorAll(".perr"), function (e) {
      e.textContent = "";
      e.classList.remove("is-on");
    });
    Array.prototype.forEach.call(document.querySelectorAll(".pfield input, .pfield textarea"), function (e) {
      e.classList.remove("is-error");
    });
  }

  function setErr(id, msg) {
    var input = $("#" + id);
    var err = document.querySelector('[data-err="' + id + '"]');
    if (err) { err.textContent = msg; err.classList.add("is-on"); }
    if (input) input.classList.add("is-error");
  }

  document.addEventListener("click", function (e) {
    var sw = e.target.closest(".theme-sw");
    if (sw) {
      state.theme = sw.dataset.t;
      paintThemes();
      return;
    }
    var dot = e.target.closest(".tone-dot");
    if (dot) {
      state.tone = Number(dot.dataset.tone);
      paintTones();
      return;
    }
    var add = e.target.closest("[data-add-photo]");
    if (add) { $("#fileGallery").click(); return; }

    var del = e.target.closest("[data-del]");
    if (del && state.draft) {
      state.draft.gallery.splice(Number(del.dataset.del), 1);
      paintUploads();
      return;
    }

    var avBtn = e.target.closest("[data-pick-avatar]");
    if (avBtn) { $("#fileAvatar").click(); return; }

    var clr = e.target.closest("[data-clear-avatar]");
    if (clr) {
      state.draft.avatar = "";
      paintTones();
      return;
    }
  });

  $("#editClose").addEventListener("click", closeEditor);
  $("#editCancel").addEventListener("click", closeEditor);
  $("#editVeil").addEventListener("click", closeEditor);

  /* ---------------- image intake ---------------- */
  function fileToDataURL(file, max, cb) {
    if (!/^image\//.test(file.type)) { cb(null); return; }
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height;
        var scale = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * scale));
        c.height = Math.max(1, Math.round(h * scale));
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0,0,c.width,c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        try {
          cb(c.toDataURL("image/jpeg", 0.82));
        } catch (err) {
          cb(null);
        }
      };
      img.onerror = function () { cb(null); };
      img.src = ev.target.result;
    };
    reader.onerror = function () { cb(null); };
    reader.readAsDataURL(file);
  }

  $("#fileAvatar").addEventListener("change", function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (!f || !state.draft) return;
    if (f.size > 8 * 1024 * 1024) { toast("图片超过 8MB，换一张小一点的"); return; }
    fileToDataURL(f, 480, function (url) {
      if (!url) { toast("这张图片读不出来，换一张试试"); return; }
      state.draft.avatar = url;
      paintTones();
    });
  });

  $("#fileGallery").addEventListener("change", function () {
    var files = Array.prototype.slice.call(this.files || []);
    this.value = "";
    if (!state.draft) return;
    var room = MAX_GALLERY - state.draft.gallery.length;
    if (room <= 0) { toast("最多 " + MAX_GALLERY + " 张照片"); return; }
    files.slice(0, room).forEach(function (f) {
      if (f.size > 8 * 1024 * 1024) { toast("「" + f.name + "」超过 8MB，已跳过"); return; }
      fileToDataURL(f, 1100, function (url) {
        if (!url) { toast("有一张图片读不出来，已跳过"); return; }
        state.draft.gallery.push({ src: url, label: "现场照片", glyph: "照", tone: "ink" });
        paintUploads();
      });
    });
  });

  /* ---------------- save ---------------- */
  $("#editSave").addEventListener("click", function () {
    if (!state.draft) return;
    clearErrors();

    var nick = $("#fNick").value.trim();
    var tag = $("#fTag").value.trim();
    var role = $("#fRole").value.trim();
    var city = $("#fCity").value.trim();
    var ph = $("#fPhone").value.trim().replace(/\s|-/g, "");
    var wx = $("#fWechat").value.trim();
    var bio = $("#fBio").value.trim();
    var tags = $("#fTags").value.split(/[、,，]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8);

    var bad = false;
    if (nick.length < 2 || nick.length > 14) { setErr("fNick", "昵称 2-14 个字"); bad = true; }
    if (tag.length > 40) { setErr("fTag", "签名最多 40 个字"); bad = true; }
    for(const k of window.ProfileContacts.fields){
      const field=$("#link-"+k),value=field.value.trim();
      state.draft[k]=window.ProfileContacts.normalize(k,value);
      if(value&&!state.draft[k]){
        setErr(field.id,english()?"Check this link or account":"请检查链接或账号格式");
        if(!bad)field.focus();
        bad=true;
      }
    }
    state.draft.publicPhone=$("#publicPhone").checked && !!ph;
    state.draft.publicWechat=$("#publicWechat").checked && !!wx;
    if (ph && !/^(?:1[3-9]\d{9}|\+[1-9]\d{6,14})$/.test(ph)) { setErr("fPhone", "手机号格式不正确"); bad = true; }
    if (wx.length > 30) { setErr("fWechat", "微信号最多 30 个字符"); bad = true; }
    if (bio.length > 200) { setErr("fBio", "简介最多 200 个字"); bad = true; }
    if (bad) {
      toast("有几处需要改一下");
      return;
    }

    var doing = [];
    for (var i = 1; i <= 3; i++) {
      var t = $("#d" + i + "t").value.trim();
      var d = $("#d" + i + "d").value.trim();
      if (t) doing.push({ t: t.slice(0, 24), d: d.slice(0, 90) });
    }

    document.querySelectorAll("#upGrid .photoName").forEach(function(input,i){
      if(state.draft.gallery[i]) state.draft.gallery[i].label=input.value.trim() || "商品展示";
    });
    for(const [i,g] of state.draft.gallery.entries()){
      if(g.listed && (!g.label||g.label==="商品展示"||g.label==="现场照片"||!Number.isInteger(Number(g.moq||0))||Number(g.moq||0)<0||Number(g.moq||0)>99999999)){
        toast(english()?"Check product name and quantity":"请填写商品名称，起订量须为整数");
        document.querySelectorAll("#upGrid .photoName")[i].focus();return;
      }
    }
    state.draft.nickname = nick;
    state.draft.tagline = tag;
    state.draft.role = role.slice(0, 20);
    state.draft.city = city.slice(0, 20);
    state.draft.phone = ph;
    state.draft.wechat = wx;
    var video = $("#fVideo").value.trim();
    if (video) {
      try {
        var u = new URL(video);
        if (u.protocol !== "https:" || u.username || u.password || u.port ||
            !/(^|\.)(1688\.com|alicdn\.com|douyin\.com|bilibili\.com|b23\.tv|youtube\.com|youtu\.be|yiwuai\.homes|yiwugo\.com)$/i.test(u.hostname)) throw Error();
      } catch (_) { toast("请使用支持的视频平台 HTTPS 链接"); $("#fVideo").focus(); return; }
    }
    state.draft.video = video;
    state.draft.bio = bio;
    state.draft.tags = tags;
    state.draft.doing = doing;
    state.draft.theme = state.theme;
    state.draft.tone = state.tone;
    state.draft.updated = today();

    var saveBtn = $("#editSave");
    saveBtn.disabled = true;
    persist(state.draft).then(function (r) {
      saveBtn.disabled = false;
      if (!r.ok) {
        toast(r.status === 413 ? "图片太大了，删掉两张再试" : (r.msg || "保存失败，请重试"));
        return;
      }
      profile = r.profile;
      if (r.user) A.updateSession({ nickname: r.user.nickname, tone: r.user.tone, avatarKey: r.user.avatarKey || "" });
      closeEditor();
      render();
      toast("主页已更新");
    });
  });

  /* ---------------- boot ---------------- */
  function notFound(title, desc) {
    $("#nfTitle").textContent = title;
    $("#nfDesc").textContent = desc;
    $("#profileMain").hidden = true;
    $("#notFound").hidden = false;
  }

  (async function boot() {
    if(!byId && !phone) {
      var current=await A.syncSession();
      if(!current || !current.userId) return notFound("登录后查看我的主页","使用邮箱或手机号登录，即可创建个人主页。");
      byId=current.userId;
    }
    var q = byId ? "id=" + encodeURIComponent(byId) : phone ? "u=" + encodeURIComponent(phone) : "";
    A.api("GET", "/api/profiles?" + q).then(function (r) {
      if (!r.ok) {
        if (!q) return notFound("登录后查看我的主页","使用邮箱或手机号登录，即可创建个人主页。");
        notFound("主页暂时打不开", r.status === 0 ? "网络异常，请稍后刷新重试。" : "这个链接不正确。");
        return;
      }
      isOwner = !!r.isOwner;
      var myTab = document.querySelector('.tabbar [data-tab="profile"]');
      if (myTab && !isOwner) myTab.removeAttribute("aria-current");
      session = r.me || A.getSession();
      if (r.uid && (r.exists || r.profile)) {
        byId = r.uid;
        publicId=r.publicId||"";
        history.replaceState(null,"",(publicId ? "/"+publicId : "/profile.html?id="+encodeURIComponent(byId))+location.hash);
      }
      serverPosts = r.posts || [];
      serverLikes = r.likes || 0;
      var seeds = seedProfiles();

      if (r.profile) {
        profile = r.profile;
      } else if (isOwner && session) {
        profile = defaultProfile(Object.assign({},session,{phone:""}));
        if(r.member) profile.joined = r.member.joined;
      } else if (r.member) {
        profile = Object.assign(defaultProfile(r.member),r.member,{phone:""});
      } else if (phone && seeds[phone]) {
        profile = seeds[phone];
      } else {
        notFound("这个主页还没被布置", (phone ? phone.replace(/(\d{3})\d{4}(\d{4})/, "$1 **** $2") : "这位圈友") + " 还没有填写主页资料。");
        return;
      }

      $("#notFound").hidden = true;
      $("#profileMain").hidden = false;hit("profile");
      render();
    });
  })();
})();
