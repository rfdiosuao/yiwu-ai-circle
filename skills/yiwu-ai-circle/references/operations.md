# 接入与运营

本包直接连接 https://yiwuai.homes 。从技能目录运行命令。CLI 只依赖 Node.js。运行 doctor 输出的 hasKey 只说明环境变量存在。私有连通性可以用已获查询授权的 get_stats 验证，会消耗一次额度。

## MCP 与 CLI

解压版在 scripts/ops 下运行 npm ci --ignore-scripts。仓库版在根目录 tools/ops 下执行相同命令。运行 node scripts/connect.js doctor，把输出的 client 对象作为 stdio 配置写入支持 MCP 的客户端，例如 {"mcpServers":{"yiwu":这里替换为完整的client对象}}。用客户端的私密环境变量配置注入密钥。Windows 路径直接复制 JSON，重启客户端后应发现 17 个工具。

CLI 运行 node scripts/connect.js 加下表的参数。输入文件为 UTF-8 JSON。文件路径相对当前工作目录。

|任务|MCP|CLI 参数|权限|
|---|---|---|---|
|通道与语言|channels、languages|channels 或 languages|公开|
|商家和翻译|suppliers、translate|suppliers 或 translate 加文件路径|公开|
|看板|get_stats|stats 7|read|
|最新各 100 条|get_events、get_orders|events 或 orders|read|
|单人注册电话|get_phone|phone input.json|phone|
|档口照片列表|get_gallery|gallery input.json|product|
|发帖、上架、活动、派单|preview_ 或 publish_ 加 post、product、event、order|动作名 input.json，发布才附加 confirm 值|对应动作|

## HTTP

私有工具调用 POST /api/ops/v1，Content-Type 为 application/json，Authorization 为 Bearer 加空格和密钥。公共工具直接走对应公开接口，勿附密钥。请求范例如下。

    {"action":"stats","input":{"days":7}}
    {"action":"events","input":{}}
    {"action":"orders","input":{}}
    {"action":"gallery","input":{"publicId":"10001"}}
    {"action":"post","input":{"title":"新品展示","body":"请填写已核实内容","tag":"选品"}}
    {"action":"product","input":{"publicId":"10001","slot":1,"label":"样品","description":"以商家确认的规格为准","moq":100}}
    {"action":"event","input":{"title":"商贸交流会","place":"义乌","startAt":"2030-05-01T14:00","endAt":"2030-05-01T16:00","capacity":50}}
    {"action":"order","input":{"title":"产品图拍摄","category":"设计拍摄","description":"拍摄十款产品白底图，每款交付三张精修图及原始文件。","budget":"待确认","deadline":"2030-05-15"}}

示例均不代表真实任务。活动用北京时间，日期需在未来，发布即开放报名。订单类别为采购供货、加工生产、物流仓储、设计拍摄、运营推广、软件开发、其他。说明至少 20 字。需要 ZIP 素材时转站长后台。

## 写入流程

先预览，核对对象、日期、预算、图片和可见范围。HTTP 发布时在原 JSON 顶层添加 confirm，保持 action 与 input 不变。MCP 发布时在原参数同级加 confirm。确认值是内容匹配凭据，人工批准需由调用方控制。网络中断只用同一把密钥及原参数重试，先核对是否已产生记录。409 时读取错误原因，再决定是否重新预览。401 检查密钥，403 检查权限，429 停止重试并检查额度，按北京时间重置。

phone 只在用户明确授权的单个业务查询中使用，input 为 publicId 字符串及 reason（4–80 字真实用途，不含号码）。返回可能为空。默认脱敏，禁止将号码写入日报、翻译或公开帖子。它不提供用户批量导出。

## 日报

按北京时间取 1、7 或 30 天 stats；没有采集的日期不写为 0。访客使用 total.uv，点击率为 total.clicked / total.pv，分母为零则留空。活动报名人数单独汇总，不能替代新增注册。交付日期、来源、三个关键指标、异常原因假设和一个可验证行动。定时任务由客户端安排，本包不会自行定时执行。

## 会员咨询与履约

核对 certify.html 和 GET /api/cert/config 后再向客户报价。基础会员每月 199 元，含商家基础展示、认证权益和 Codex 线上课程。高级会员每月 999 元，含基础权益、线下课程入场资格、更高检索权重、优先需求派单和定制 NFC 卡。单次购买一个月，不自动续费。两档提供一个账号的 Plus 代充服务，费用及周期购买前与运营确认。不要承诺免费订阅或无限次线下课程。课程、代充和卡片需运营安排，现有 MCP 工具不执行这些履约动作。不要索取客户密码或验证码。
