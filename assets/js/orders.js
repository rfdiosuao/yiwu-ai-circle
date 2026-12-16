/* 义乌AI圈 · 接单大厅 */
(function () {
  "use strict";
  var A = window.YW.auth;
  var U = window.YW.ui;
  var list = document.querySelector("[data-orders-list]");
  if (!list) return;

  var mineList = document.querySelector("[data-mine-list]");
  var publishButton = document.querySelector("[data-publish]");
  var certLink = document.querySelector("[data-cert-link]");
  var publishModal = document.querySelector("[data-publish-modal]");
  var applyModal = document.querySelector("[data-apply-modal]");
  var publishForm = document.querySelector("[data-publish-form]");
  var applyForm = document.querySelector("[data-apply-form]");
  var activeOrder = null;
  var category = "all";
  var query = "";
  var currentView = "board";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function dateLabel(value) {
    return value ? value.replace(/-/g, ".") : "—";
  }
  function statusLabel(status) {
    return ({ submitted:"待验收",open: "待接单", in_progress: "进行中", completed: "已完成", closed: "已关闭", pending: "待确认", accepted: "已确认", rejected: "未选中" })[status] || "已结束";
  }
  var requestSteps = [
    { ids: ["submitted"], label: "需求提交" },
    { ids: ["clarifying", "refined"], label: "需求细化" },
    { ids: ["dispatched"], label: "技术派单" },
    { ids: ["in_progress"], label: "开发实现" },
    { ids: ["testing", "acceptance"], label: "测试验收" },
    { ids: ["completed"], label: "交付收尾" }
  ];
  function setModal(modal, open) {
    modal.hidden = !open;
    document.body.classList.toggle("orders-modal-open", open);
    if (open) {
      var input = modal.querySelector("input, textarea, select");
      if (input) setTimeout(function () { input.focus(); }, 50);
    }
  }
  document.querySelectorAll("[data-close-modal]").forEach(function (button) {
    button.addEventListener("click", function () { setModal(button.closest(".orders-modal"), false); });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") document.querySelectorAll(".orders-modal:not([hidden])").forEach(function (modal) { setModal(modal, false); });
  });

  function card(order, managed) {
    var applications = order.applications || [];
    var controls = "";
    if (managed && !order.exclusive) {
      if (order.status === "open") controls += '<button class="orders-action orders-action--quiet" type="button" data-order-action="close" data-order-id="' + esc(order.id) + '">关闭订单</button>';
      if (order.status === "in_progress") controls += '<button class="orders-action" type="button" data-order-action="complete" data-order-id="' + esc(order.id) + '">标记完成</button>';
    }
    var applicantRows = managed && applications.length ? '<div class="orders-applicants"><h4>接单申请 <span>' + applications.length + '</span></h4>' + applications.map(function (app) {
      var action = app.status === "pending" && order.status === "open"
        ? '<button type="button" class="orders-action" data-order-action="accept" data-order-id="' + esc(order.id) + '" data-application-id="' + esc(app.id) + '">确认接单</button><button type="button" class="orders-action orders-action--quiet" data-order-action="reject" data-order-id="' + esc(order.id) + '" data-application-id="' + esc(app.id) + '">暂不选择</button>'
        : '<span class="orders-status orders-status--' + esc(app.status) + '">' + statusLabel(app.status) + '</span>';
      return '<div class="orders-applicant"><div><strong>' + esc(app.nickname) + '</strong><span>' + esc(app.contact) + '</span>' + (app.note ? '<p>' + esc(app.note) + '</p>' : '') + '</div><div class="orders-applicant__actions">' + action + '</div></div>';
    }).join("") + '</div>' : "";
    return '<article class="order-card' + (managed ? " order-card--managed" : "") + '">' +
      '<div class="order-card__top"><span class="order-card__category">' + esc(order.category) + '</span><span class="orders-status orders-status--' + esc(order.status) + '">' + statusLabel(order.status) + '</span></div>' +
      '<h2>' + esc(order.title) + '</h2><p class="order-card__desc">' + esc(order.description) + '</p>' +
      '<div class="order-card__facts"><span><small>数量 / 工作量</small><b>' + esc(order.quantity) + '</b></span><span><small>预算 / 佣金</small><b>' + esc(order.budget) + '</b></span><span><small>区域</small><b>' + esc(order.zone || "不限") + '</b></span><span><small>截止</small><b>' + dateLabel(esc(order.deadline)) + '</b></span></div>' +
      '<div class="order-card__foot"><span class="order-card__shop">' + (order.platform?"平台派单 · ":"认证商家 · ") + esc(order.shopName) + '</span>' +
      (managed ? '<span class="order-card__count">' + (order.applicationCount || 0) + ' 人申请</span>' : '<button class="btn btn--red btn--sm" type="button" data-apply-order="' + esc(order.id) + '" data-exclusive="' + (order.exclusive?'1':'0') + '" data-order-title="' + esc(order.title) + '">' + (order.exclusive?(order.hasMaterial?"抢单 · 含素材包":"立即抢单"):"我要接单") + ' <span class="arrow">→</span></button>') + controls + '</div>' + applicantRows + '</article>';
  }

  function requestCard(request) {
    var current = requestSteps.findIndex(function (step) { return step.ids.indexOf(request.status) >= 0; });
    var progress = requestSteps.map(function (step, index) {
      var cls = index < current ? "is-done" : index === current ? "is-current" : "";
      return '<li class="project-steps__item ' + cls + '"' + (index === current ? ' aria-current="step"' : "") + ">" + step.label + "</li>";
    }).join("");
    var refined = request.refined ? '<div class="request-progress__brief"><b>已梳理任务</b><span>' + esc(request.refined.title) + " · " + esc(request.refined.category) + "</span><p>" + esc(request.refined.description) + "</p></div>" : "";
    var taskLink = request.orderId ? '<a class="orders-action orders-action--quiet" href="#orders">查看已派任务</a>' : "";
    return '<article class="request-progress"><div class="request-progress__top"><div><span class="order-card__category">' + esc(request.shopName) + " · " + esc(request.category) + '</span><h3>' + esc(request.title) + '</h3></div><span class="orders-status orders-status--' + esc(request.status) + '">' + esc(request.stage) + '</span></div><p class="order-card__desc">' + esc(request.description) + '</p><ol class="project-steps project-steps--compact" aria-label="项目推进阶段">' + progress + '</ol>' + refined + '<div class="request-progress__foot"><span>提交于 ' + dateLabel(new Date(request.createdAt).toISOString().slice(0, 10)) + "</span>" + taskLink + "</div></article>";
  }

  function loadBoard() {
    list.innerHTML = '<div class="orders-empty">正在加载订单…</div>';
    var params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category !== "all") params.set("category", category);
    A.api("GET", "/api/orders" + (params.toString() ? "?" + params.toString() : "")).then(function (r) {
      if (!r.ok) { list.innerHTML = '<div class="orders-empty">订单暂时无法加载，请刷新重试。</div>'; return; }
      publishButton.hidden = !r.canPublish;
      certLink.hidden = !!r.canPublish;
      list.innerHTML = r.orders.length ? r.orders.map(function (order) { return card(order, false); }).join("") : '<div class="orders-empty"><strong>暂时没有待接订单</strong><span>换个关键词看看，或稍后再来。</span></div>';
    });
  }

  function workCard(o){
    const base="/api/orders/"+encodeURIComponent(o.id)+"/";
    return '<article class="order-card"><strong>'+esc(o.title)+' · '+statusLabel(o.status)+'</strong><p>'+esc(o.description)+'</p><p>'+esc(o.budget)+' · '+esc(o.deadline||"时间面议")+'</p><div class="bundle-row">'+
      (o.hasMaterial?'<a href="'+base+'material.zip">下载客户素材包</a>':'')+
      (o.hasDelivery?'<a href="'+base+'delivery.zip">查看已交付文件</a>':'')+
      (o.status==="in_progress"?'<label>'+(o.hasDelivery?'请修改后重新交付':'交付成品')+' · ZIP ≤ 50 MB<input type="file" accept=".zip"></label><button type="button" class="btn btn--red btn--sm" data-deliver="'+esc(o.id)+'">提交交付</button>':'')+'</div></article>';
  }
  mineList.addEventListener("click",async e=>{
    const btn=e.target.closest("[data-deliver]");
    if(!btn||btn.disabled)return;
    const input=btn.parentNode.querySelector("input");
    btn.disabled=true;input.disabled=true;
    try{
      await window.uploadOrderZip("/api/orders/"+encodeURIComponent(btn.dataset.deliver)+"/delivery",input.files[0],btn);
      U.toast("已交付，等待站长验收");loadMine();
    }catch(err){U.toast(err.message);btn.disabled=false;input.disabled=false;btn.textContent="提交交付"}
  });
  function loadMine() {
    mineList.innerHTML = '<div class="orders-empty">正在加载接单记录…</div>';
    Promise.all([A.api("GET", "/api/orders/mine"), A.api("GET", "/api/order-requests/mine")]).then(function (results) {
      var r = results[0];
      var requestResult = results[1];
      if (!r.ok) {
        mineList.innerHTML = '<div class="orders-empty"><strong>登录后查看接单记录</strong><a class="btn btn--red btn--sm" href="login.html?redirect=orders.html#my-orders">登录 / 入场</a></div>';
        return;
      }
      publishButton.hidden = !r.canPublish;
      certLink.hidden = !!r.canPublish;
      var sections = [];
      const mine=i=>i.order.exclusive&&i.applicationStatus==="accepted";
      const jobs=r.applications.filter(mine);
      if(jobs.length)sections.push('<section class="orders-mine-section"><h2>我抢到的订单</h2>'+jobs.map(i=>workCard(i.order)).join("")+'</section>');
      r.applications=r.applications.filter(i=>!mine(i));
      if (r.canPublish) {
        var requests = requestResult && requestResult.ok ? requestResult.requests : [];
        sections.push('<section class="orders-mine-section"><h2>我提交的项目需求 <span>' + requests.length + '</span></h2>' + (requests.length ? requests.map(requestCard).join("") : '<div class="orders-empty">还没有提交需求。把遇到的问题告诉后台，我们会先帮你梳理清楚。</div>') + '</section>');
      }
      if (r.canPublish) {
        sections.push('<section class="orders-mine-section"><h2>我发布的 <span>' + r.orders.length + '</span></h2>' + (r.orders.length ? r.orders.map(function (order) { return card(order, true); }).join("") : '<div class="orders-empty">还没有发布订单。</div>') + '</section>');
      }
      sections.push('<section class="orders-mine-section"><h2>我申请的 <span>' + r.applications.length + '</span></h2>' + (r.applications.length ? r.applications.map(function (item) {
        return '<article class="orders-my-application"><div><span>' + esc(item.order.shopName) + ' · ' + esc(item.order.category) + '</span><h3>' + esc(item.order.title) + '</h3></div><span class="orders-status orders-status--' + esc(item.applicationStatus) + '">' + statusLabel(item.applicationStatus) + '</span></article>';
      }).join("") : '<div class="orders-empty">还没有申请接单。</div>') + '</section>');
      mineList.innerHTML = sections.join("");
    });
  }

  publishButton.addEventListener("click", function () {
    if (!A.getSession()) { location.href = "login.html?redirect=orders.html"; return; }
    publishForm.reset();
    document.querySelector("[data-publish-error]").textContent = "";
    setModal(publishModal, true);
  });
  publishForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var submit = publishForm.querySelector('[type="submit"]');
    submit.disabled = true;
    var body = Object.fromEntries(new FormData(publishForm).entries());
    A.api("POST", "/api/order-requests", body).then(function (r) {
      submit.disabled = false;
      if (!r.ok) { document.querySelector("[data-publish-error]").textContent = r.msg || "提交失败，请检查填写内容"; return; }
      setModal(publishModal, false);
      U.toast("需求已提交，后台会先帮你梳理");
      document.querySelector('[data-view="mine"]').click();
    });
  });

  list.addEventListener("click", function (event) {
    var button = event.target.closest("[data-apply-order]");
    if (!button) return;
    if (!A.getSession()) { location.href = "login.html?redirect=orders.html"; return; }
    activeOrder = button.dataset.applyOrder;
    document.querySelector("[data-apply-order-title]").textContent = button.dataset.orderTitle;
    document.querySelector("[data-apply-error]").textContent = "";
    applyForm.reset();
    const direct=button.dataset.exclusive==="1";
    document.querySelector("#commitBox").hidden=!direct;
    applyForm.elements.commit.required=direct;
    document.querySelector("#apply-title").textContent=direct?"确认抢单":"申请接单";
    applyForm.querySelector('[type="submit"]').textContent=direct?"确认抢单":"提交申请";
    var session = A.getSession();
    var contact = applyForm.querySelector('[name="contact"]');
    if (session && session.phone) contact.value = session.phone;
    setModal(applyModal, true);
  });
  applyForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!activeOrder) return;
    var submit = applyForm.querySelector('[type="submit"]');
    submit.disabled = true;
    var body = Object.fromEntries(new FormData(applyForm).entries());
    A.api("POST", "/api/orders/" + encodeURIComponent(activeOrder) + "/apply", body).then(function (r) {
      submit.disabled = false;
      if (!r.ok) { document.querySelector("[data-apply-error]").textContent = r.msg || "申请失败，请重试"; return; }
      setModal(applyModal, false);
      if(r.application?.status==="accepted"){
        U.toast("抢单成功，请在我的进度下载素材并交付");
        document.querySelector('[data-view="mine"]').click();return;
      }
      U.toast("接单申请已提交");
      loadBoard();
    });
  });

  mineList.addEventListener("click", function (event) {
    var button = event.target.closest("[data-order-action]");
    if (!button) return;
    button.disabled = true;
    A.api("POST", "/api/orders/" + encodeURIComponent(button.dataset.orderId) + "/decision", {
      action: button.dataset.orderAction,
      applicationId: button.dataset.applicationId
    }).then(function (r) {
      if (!r.ok) { U.toast(r.msg || "操作失败，请刷新后重试"); button.disabled = false; return; }
      U.toast(({ accept: "已确认接单人", reject: "已更新申请", close: "订单已关闭", complete: "订单已完成" })[button.dataset.orderAction]);
      loadMine();
    });
  });

  document.querySelectorAll("[data-view]").forEach(function (button) {
    button.addEventListener("click", function () {
      currentView = button.dataset.view;
      document.querySelectorAll("[data-view]").forEach(function (tab) { tab.setAttribute("aria-selected", String(tab === button)); });
      list.hidden = currentView !== "board";
      mineList.hidden = currentView !== "mine";
      document.querySelector(".orders-categories").hidden = currentView !== "board";
      document.querySelector(".orders-search").hidden = currentView !== "board";
      location.hash = currentView === "mine" ? "my-orders" : "orders";
      if (currentView === "mine") loadMine(); else loadBoard();
    });
  });
  document.querySelectorAll("[data-category]").forEach(function (button) {
    button.addEventListener("click", function () {
      category = button.dataset.category;
      document.querySelectorAll("[data-category]").forEach(function (item) {
        var selected = item === button;
        item.classList.toggle("is-on", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      loadBoard();
    });
  });
  var searchInput = document.querySelector("[data-search]");
  function search() { query = searchInput.value.trim(); loadBoard(); }
  searchInput.addEventListener("keydown", function (event) { if (event.key === "Enter") search(); });
  document.querySelector("[data-search-btn]").addEventListener("click", search);

  if (location.hash === "#my-orders") document.querySelector('[data-view="mine"]').click();
  else loadBoard();
})();
