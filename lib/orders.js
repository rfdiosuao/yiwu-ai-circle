"use strict";

function installOrders(ctx) {
  const { route, db, store, sendJSON, fail, withBody, currentUser, rateLimited, audit, str } = ctx;
  if (!Array.isArray(db().orders)) db().orders = [];
  if (!Array.isArray(db().orderRequests)) db().orderRequests = [];

  const requestStages = ["submitted", "clarifying", "refined", "dispatched", "in_progress", "testing", "acceptance", "completed", "closed"];
  const stageLabels = {
    submitted: "需求已提交", clarifying: "需求梳理", refined: "方案已细化", dispatched: "已派单",
    in_progress: "开发中", testing: "测试中", acceptance: "验收收尾", completed: "已完成", closed: "已关闭"
  };

  const attach=require("./order-bundles")(ctx);
  function merchantFor(userId) {
    const application = db().applications[userId];
    if (!application || application.status !== "approved") return null;
    return ((db().admin || {}).merchants || []).find(function (merchant) {
      return merchant && merchant.fromApplication === userId && merchant.status === "approved" && merchant.verified;
    }) || null;
  }

  function orderPublic(order) {
    return {
      id: order.id,
      title: order.title,
      category: order.category,
      description: order.description,
      quantity: order.quantity,
      budget: order.budget,
      zone: order.zone,
      deadline: order.deadline,
      exclusive:!!order.exclusive,hasMaterial:!!order.material,hasDelivery:!!order.delivery,
      platform: order.platform===true,
      shopName: order.shopName,
      createdAt: order.createdAt,
      status: order.status,
      applicationCount: order.applications.length
    };
  }

  function orderPrivate(order) {
    return Object.assign(orderPublic(order), {
      applications: order.applications.map(function (application) {
        const user = db().users[application.userId];
        return {
          id: application.id,
          userId: application.userId,
          nickname: user ? user.nickname : "已注销用户",
          contact: application.contact,
          note: application.note,
          status: application.status,
          createdAt: application.createdAt
        };
      })
    });
  }

  function requestView(request, includePrivate) {
    const result = {
      id: request.id,
      shopName: request.shopName,
      title: request.title,
      category: request.category,
      description: request.description,
      expected: request.expected,
      budget: request.budget,
      timeline: request.timeline,
      refined: request.refined || null,
      assignedTeam: request.assignedTeam || "",
      status: request.status,
      stage: stageLabels[request.status] || stageLabels.submitted,
      orderId: request.orderId || "",
      createdAt: request.createdAt,
      updatedAt: request.updatedAt
    };
    if (includePrivate) {
      const owner = db().users[request.ownerId] || {};
      result.ownerId = request.ownerId;
      result.contact = owner.phone || owner.email || "";
      result.order = request.orderId ? orderPrivate(db().orders.find(function (order) { return order.id === request.orderId; }) || { applications: [] }) : null;
    }
    return result;
  }

  route("GET", "/api/order-requests/mine", function (req, res) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后查看项目需求进度");
    if (!merchantFor(user.id)) return fail(res, 403, "merchant_required", "仅认证商家可以提交项目需求");
    const requests = db().orderRequests.filter(function (item) { return item.ownerId === user.id; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; }).map(function (item) { return requestView(item, false); });
    sendJSON(res, 200, { ok: true, requests: requests });
  });

  route("POST", "/api/order-requests", async function (req, res) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后提交项目需求");
    const merchant = merchantFor(user.id);
    if (!merchant) return fail(res, 403, "merchant_required", "仅认证商家可以提交项目需求");
    if (rateLimited("order-request:" + user.id, 10, 86400e3)) return fail(res, 429, "too_frequent", "今日提交次数已达上限");
    const body = await withBody(req, res);
    if (!body) return;
    const title = str(body.title, 100);
    const category = str(body.category, 30);
    const description = str(body.description, 3000);
    const expected = str(body.expected, 1000);
    const budget = str(body.budget, 100);
    const timeline = str(body.timeline, 100);
    if (title.length < 2) return fail(res, 400, "invalid_title", "请简单说一下项目名称或遇到的问题");
    if (!description || description.length < 10) return fail(res, 400, "invalid_description", "请描述一下现在遇到的情况，至少 10 个字");
    if (category && !["采购供货", "加工生产", "物流仓储", "设计拍摄", "运营推广", "软件开发", "其他"].includes(category)) return fail(res, 400, "invalid_category", "请选择有效的需求类型");
    if (!merchantFor(user.id)) return fail(res, 403, "merchant_required", "商家认证状态已变化，请刷新后重试");
    const now = Date.now();
    const request = {
      id: "req_" + now.toString(36) + Math.random().toString(36).slice(2, 8),
      ownerId: user.id,
      merchantId: merchant.id,
      shopName: merchant.name,
      title: title,
      category: category || "其他",
      description: description,
      expected: expected,
      budget: budget,
      timeline: timeline,
      refined: null,
      assignedTeam: "",
      status: "submitted",
      orderId: "",
      createdAt: now,
      updatedAt: now
    };
    db().orderRequests.unshift(request);
    store.save();
    audit(req, "提交项目需求", merchant.name + " · " + title);
    sendJSON(res, 201, { ok: true, request: requestView(request, false) });
  });

  route("GET", "/api/admin/order-requests", function (req, res) {
    if (!ctx.isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
    const requests = db().orderRequests.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; })
      .map(function (item) { return requestView(item, true); });
    sendJSON(res, 200, { ok: true, requests: requests, stages: stageLabels });
  });

  route("POST", "/api/admin/order-requests", function(req,res){return saveDispatch(req,res,null);});
  route("PATCH", /^\/api\/admin\/order-requests\/([A-Za-z0-9_-]{8,48})$/, async function (req, res, match) {
    return saveDispatch(req,res,match[1]);
  });
  async function saveDispatch(req,res,id){
    if (!ctx.isAdmin(req)) return fail(res,401,"unauthorized","请先登录后台");
    const body=await withBody(req,res);
    if(!body)return;
    return dispatch(req,res,id,body);
  }
  if(ctx.ops)ctx.ops.order=(req,res,body,op)=>dispatch(req,res,null,{...body,action:"dispatch"},op);
  function dispatch(req,res,id,body,op){
    const action=str(body.action,20);
    if(!id && action!=="dispatch")return fail(res,400,"invalid_action","请选择派单");
    const request=id?db().orderRequests.find(item=>item.id===id):{
      id:"req_"+require("node:crypto").randomBytes(12).toString("hex"),
      platform:true,ownerId:"",merchantId:"",shopName:"义乌AI圈",createdAt:Date.now(),
      title:str(body.title,100),description:str(body.description,3000),category:str(body.category,30),
      budget:str(body.budget,100),expected:"",timeline:str(body.deadline,10),orderId:""
    };
    if(!request)return fail(res,404,"not_found","需求不存在");
    if(request.orderId && action!=="status" && db().orders.some(o=>o.id===request.orderId&&o.exclusive))
      return fail(res,409,"locked","已派单，不能重复发布或更改约定");
    if (action === "refine" || action === "dispatch") {
      const refined = {
        title: str(body.title, 100),
        category: str(body.category, 30),
        description: str(body.description, 3000),
        quantity: str(body.quantity, 100),
        budget: str(body.budget, 100),
        zone: str(body.zone, 100),
        deadline: str(body.deadline, 10)
      };
      if (refined.title.length < 4 || refined.description.length < 20 || !["采购供货", "加工生产", "物流仓储", "设计拍摄", "运营推广", "软件开发", "其他"].includes(refined.category)) {
        return fail(res, 400, "invalid_brief", "请补齐任务标题、类型和至少 20 字的执行说明");
      }
      if (refined.deadline) {
        const deadline = /^\d{4}-\d{2}-\d{2}$/.test(refined.deadline) ? Date.parse(refined.deadline + "T23:59:59") : NaN;
        if (!Number.isFinite(deadline) || new Date(deadline).toISOString().slice(0, 10) !== refined.deadline) return fail(res, 400, "invalid_deadline", "截止日期格式无效");
      }
      if(op&&!op.commit)return op.preview(refined);
      request.refined = refined;
      request.assignedTeam = str(body.assignedTeam, 100);
      if (action === "refine") request.status = "refined";
      else {
        if (request.orderId) return fail(res, 409, "already_dispatched", "该需求已经派发");
        const merchant = ((db().admin || {}).merchants || []).find(function (item) { return item && item.fromApplication === request.ownerId; });
        if (id && !merchant) return fail(res, 409, "merchant_missing", "找不到对应商家资料，暂时无法派发");
        const now = Date.now();
        const order = {
          id: "ord_" + now.toString(36) + Math.random().toString(36).slice(2, 8),
          exclusive:true,platform: !id,
          requestId: request.id,
          ownerId: request.ownerId,
          merchantId: request.merchantId,
          shopName: request.shopName,
          title: refined.title,
          category: refined.category,
          description: refined.description,
          quantity: refined.quantity || "按需求沟通",
          budget: refined.budget || request.budget || "面议",
          zone: refined.zone || "义乌",
          deadline: refined.deadline || "",
          status: "open",
          applications: [],
          createdAt: now,
          updatedAt: now
        };
        if(body.material){
          if(!attach(body.material))return fail(res,400,"material","素材包失效，请重新上传");
          order.material=body.material;
        }
        if(op)order.opsRef=op.ref;
        if(!id)db().orderRequests.unshift(request);
        db().orders.unshift(order);
        request.orderId = order.id;
        request.status = "dispatched";
      }
    } else if (action === "status") {
      const nextStatus = str(body.status, 24);
      if (!requestStages.includes(nextStatus)) return fail(res, 400, "invalid_status", "需求阶段无效");
      if (!request.orderId && !["submitted", "clarifying", "refined", "closed"].includes(nextStatus)) return fail(res, 409, "dispatch_required", "请先细化需求并派发，再更新开发进度");

      const linkedOrder = request.orderId && db().orders.find(function (item) { return item.id === request.orderId; });
      if(linkedOrder?.exclusive){
        const o=linkedOrder;
        if(nextStatus==="closed"&&o.status==="open")o.status="closed";
        else if(o.status==="submitted"&&nextStatus==="completed"&&o.delivery)o.status="completed";
        else if(o.status==="submitted"&&nextStatus==="in_progress")o.status="in_progress";
        else return fail(res,409,"invalid_transition","已锁定接单人，需交付后验收或退回修改");
        o.updatedAt=Date.now();
      }
      request.status=nextStatus;
      if (linkedOrder && nextStatus === "completed") linkedOrder.status = "completed";
      if (linkedOrder && nextStatus === "closed") linkedOrder.status = "closed";
    } else return fail(res, 400, "invalid_action", "不支持的需求操作");
    request.updatedAt = Date.now();
    store.save();
    if(op)return op.created(db().orders[0]);
    audit(req, action === "dispatch" ? "派发项目需求" : action === "refine" ? "细化项目需求" : "更新需求阶段", request.shopName + " · " + request.title);
    sendJSON(res, 200, { ok: true, request: requestView(request, true) });
  }

  route("POST", /^\/api\/admin\/orders\/([A-Za-z0-9_-]{8,48})\/decision$/, async function (req, res, match) {
    if (!ctx.isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
    const order = db().orders.find(function (item) { return item.id === match[1]; });
    if (!order) return fail(res, 404, "not_found", "派发任务不存在");
    const body = await withBody(req, res);
    if (!body) return;
    const application = order.applications.find(function (item) { return item.id === body.applicationId && item.status === "pending"; });
    if (!application || order.status !== "open") return fail(res, 409, "application_changed", "这条申请已处理或任务已变化");
    const action = str(body.action, 20);
    if (action === "reject") application.status = "rejected";
    else if (action === "accept") {
      order.applications.forEach(function (item) { item.status = item.id === application.id ? "accepted" : item.status === "pending" ? "rejected" : item.status; });
      order.acceptedUserId = application.userId;
      order.status = "in_progress";
      const request = db().orderRequests.find(function (item) { return item.orderId === order.id; });
      if (request) { request.status = "in_progress"; request.assignedUserId = application.userId; request.updatedAt = Date.now(); }
    } else return fail(res, 400, "invalid_action", "只支持接单或退回申请");
    order.updatedAt = Date.now();
    store.save();
    audit(req, action === "accept" ? "派单给技术人员" : "退回派单申请", order.title);
    sendJSON(res, 200, { ok: true, order: orderPrivate(order) });
  });

  route("GET", "/api/orders", function (req, res, _m, url) {
    const viewer = currentUser(req);
    const q = str(url.searchParams.get("q"), 80).toLowerCase();
    const category = str(url.searchParams.get("category"), 30);
    const orders = db().orders.filter(function (order) {
      if (order.status !== "open") return false;
      if (category && category !== "all" && order.category !== category) return false;
      return !q || [order.title, order.description, order.quantity, order.zone, order.shopName, order.category].join(" ").toLowerCase().includes(q);
    }).sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 100).map(orderPublic);
    sendJSON(res, 200, { ok: true, orders: orders, canPublish: Boolean(viewer && merchantFor(viewer.id)) });
  });

  route("GET", "/api/orders/mine", function (req, res) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后查看接单记录");
    const owned = db().orders.filter(function (order) { return order.ownerId === user.id; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; }).map(orderPrivate);
    const applied = [];
    db().orders.forEach(function (order) {
      const application = order.applications.find(function (item) { return item.userId === user.id; });
      if (application) applied.push({ order: orderPublic(order), applicationStatus: application.status, appliedAt: application.createdAt });
    });
    applied.sort(function (a, b) { return b.appliedAt - a.appliedAt; });
    sendJSON(res, 200, { ok: true, canPublish: Boolean(merchantFor(user.id)), merchantName: (merchantFor(user.id) || {}).name || "", orders: owned, applications: applied });
  });

  route("POST", "/api/orders", function (req, res) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后发布订单");
    const merchant = merchantFor(user.id);
    if (!merchant) return fail(res, 403, "merchant_required", "仅认证通过的商家可以发布接单需求");
    return fail(res, 409, "dispatch_required", "请先提交项目需求，由后台梳理并派发后再进入接单大厅");
  });

  route("POST", /^\/api\/orders\/([A-Za-z0-9_-]{8,48})\/apply$/, async function (req, res, m) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后申请接单");
    const order = db().orders.find(function (item) { return item.id === m[1]; });
    if (!order || order.status !== "open") return fail(res, 404, "order_unavailable", "这笔订单已不再接单");
    if (order.ownerId === user.id) return fail(res, 403, "self_apply", "不能申请自己发布的订单");
    if (order.applications.some(function (item) { return item.userId === user.id; })) return fail(res, 409, "already_applied", "你已经提交过接单申请");
    if (rateLimited("order-apply:" + user.id, 20, 3600e3)) return fail(res, 429, "too_frequent", "申请太频繁，请稍后再试");
    const body = await withBody(req, res);
    if (!body) return;
    const contact = str(body.contact, 80);
    const note = str(body.note, 500);
    if (contact.length < 4) return fail(res, 400, "invalid_contact", "请留下电话、微信或其他联系方式");
    if (order.status !== "open") return fail(res, 409, "order_unavailable", "这笔订单刚刚停止接单");
    if (order.applications.some(function (item) { return item.userId === user.id; })) return fail(res, 409, "already_applied", "你已经提交过接单申请");
    if(order.exclusive && body.commit!=="yes")return fail(res,400,"confirm","请确认接单并承诺交付");
    const application = {
      id: "app_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      userId: user.id,
      contact: contact,
      note: note,
      status: "pending",
      createdAt: Date.now()
    };
    if(order.exclusive){
      const task=db().orderRequests.find(t=>t.orderId===order.id);
      if(!task)return fail(res,409,"missing_request","找不到派单记录");
      application.status="accepted";
      order.assignee=task.assignedUserId=user.id;
      task.status=order.status="in_progress";
      task.updatedAt=Date.now();
    }
    order.applications.push(application);
    order.updatedAt = Date.now();
    store.save();
    sendJSON(res, 201, { ok: true, application: { id: application.id, status: application.status } });
  });

  route("POST", /^\/api\/orders\/([A-Za-z0-9_-]{8,48})\/decision$/, async function (req, res, m) {
    const user = currentUser(req);
    if (!user) return fail(res, 401, "unauthorized", "登录后管理订单");
    const order = db().orders.find(function (item) { return item.id === m[1]; });
    if (!order) return fail(res, 404, "not_found", "订单不存在");
    if(order.exclusive)return fail(res,409,"managed","该订单由平台验收");
    if (order.ownerId !== user.id) return fail(res, 403, "forbidden", "只有发布商家可以处理接单");
    const body = await withBody(req, res);
    if (!body) return;
    const action = str(body.action, 20);
    if (action === "close" && order.status === "open") order.status = "closed";
    else if (action === "complete" && order.status === "in_progress") order.status = "completed";
    else if ((action === "accept" || action === "reject") && order.status === "open") {
      const application = order.applications.find(function (item) { return item.id === body.applicationId && item.status === "pending"; });
      if (!application) return fail(res, 409, "application_changed", "这条接单申请已处理，请刷新后查看");
      if (action === "reject") application.status = "rejected";
      else {
        order.applications.forEach(function (item) { item.status = item.id === application.id ? "accepted" : item.status === "pending" ? "rejected" : item.status; });
        order.acceptedUserId = application.userId;
        order.status = "in_progress";
      }
    } else return fail(res, 409, "invalid_transition", "订单状态已变化，请刷新后重试");
    order.updatedAt = Date.now();
    if (order.requestId) {
      const request = db().orderRequests.find(function (item) { return item.id === order.requestId; });
      if (request) {
        request.status = order.status === "in_progress" ? "in_progress" : order.status === "completed" ? "completed" : order.status === "closed" ? "closed" : request.status;
        request.assignedUserId = order.acceptedUserId || request.assignedUserId || "";
        request.updatedAt = Date.now();
      }
    }
    store.save();
    sendJSON(res, 200, { ok: true, order: orderPublic(order) });
  });

  route("DELETE", /^\/api\/admin\/orders\/([A-Za-z0-9_-]{8,48})$/, function (req, res, m) {
    if (!ctx.isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
    const index = db().orders.findIndex(function (item) { return item.id === m[1]; });
    if (index < 0) return fail(res, 404, "not_found", "订单不存在");
    const order = db().orders[index];
    if(order.exclusive&&order.assignee)return fail(res,409,"locked","已接单项目须保留交付记录");
    order.status = "removed";
    order.updatedAt = Date.now();
    store.save();
    audit(req, "移除接单订单", order.title);
    sendJSON(res, 200, { ok: true });
  });
}

module.exports = installOrders;
