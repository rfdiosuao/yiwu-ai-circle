# 义乌 AI 圈运营助手

在 https://yiwuai.homes/admin.html 左侧「AI 接入管理」创建密钥。按需勾选权限。运行客户端的进程从环境变量 YIWU_OPS_KEY 读取密钥，请用客户端的密钥管理功能注入。密钥只显示一次。丢失时撤销并重新生成。

## CLI

使用 Node.js 22 或更新版本。在本目录运行以下命令。CLI 无需安装依赖。

    node index.js stats 7
    node index.js events
    node index.js orders
    node index.js event event.json
    node index.js order order.json

查询支持 1、7、30 天。活动和订单列表各最多 100 条，不含报名人资料。活动 status 是设置的发布状态，实际报名还受活动时间和容量限制。

活动文件 event.json 示例，使用北京时间，替换为未来的真实日期和地点。

    {"title":"义乌商家交流会","place":"义乌","startAt":"2030-06-01T14:00","endAt":"2030-06-01T16:00","capacity":50,"intro":"跨境选品交流"}

任务文件 order.json 示例

    {"title":"商品展示页开发","category":"软件开发","description":"实现商品展示页面，包含商品图片、详细参数和联系商家的入口。","deadline":"2030-06-10","budget":"3000 元"}

类型可选采购供货、加工生产、物流仓储、设计拍摄、运营推广、软件开发、其他。说明至少 20 字。首版仅支持文本派单，带素材包请用原有后台。

预览后检查内容，确认发布才在原命令末尾加上返回的 confirm 值，例如 node index.js event event.json <确认值>。发布活动将直接开放报名。相同密钥和相同参数重复提交会返回已有记录。确认值用于匹配预览内容，拥有写权限的客户端能自行执行两步，若需要人工批准请在客户端开启每次发布前确认。

## MCP

新机器解压后在本目录执行 npm ci --ignore-scripts。使用支持 stdio 的客户端，确保子进程能取得 YIWU_OPS_KEY。将路径改为实际绝对路径。本机示例

    {"mcpServers":{"yiwu":{"command":"node","args":["D:/codex项目/义乌AI圈/lang16/ops/index.js","mcp"]}}}

查询工具 get_stats、get_events、get_orders。预览工具 preview_event、preview_order。发布工具 publish_event、publish_order。

## HTTP API

POST https://yiwuai.homes/api/ops/v1
Authorization: Bearer <Key>
Content-Type: application/json

    {"action":"stats","input":{"days":7}}
    {"action":"events"}
    {"action":"orders"}

写入时 action 为 event 或 order，input 使用上面的 JSON 文件内容。预览后在顶层添加 confirm 字段并保持 input 不变。每次请求计入额度。401 请检查密钥与有效期，403 请检查所需权限，409 需要重新预览，429 请检查频率与每日额度。后台操作日志按 AI/密钥编号区分。

## 新增运营工具

新建密钥时可点击「全选运营权限」。旧密钥不会自动扩大权限。撤销即删除，操作记录保留。以下 CLI 命令中的文件都使用 UTF-8 JSON，示例 ID 请替换成实际 ID。HTTP 调用的 action 与 CLI 子命令同名，文件内容作为 input。正式发布仍需在预览后附加 confirm 值。

- node index.js phone phone.json 对应 get_phone，参数 {"publicId":"10001","reason":"处理客户回访申请"}。仅返回指定用户的注册手机号，每分钟最多 10 次。
- node index.js gallery gallery.json 对应 get_gallery，参数 {"publicId":"10001"}。列出档口照片序号。
- node index.js product product.json 对应 preview_product 和 publish_product，参数 {"publicId":"10001","slot":1,"label":"商品名称","description":"商品描述","moq":10}。仅能上架已有照片，不覆盖已上架商品。
- node index.js post post.json 对应 preview_post 和 publish_post，参数 {"title":"沙龙公告","body":"活动详情","tag":"闲聊"}。使用义乌AI圈运营助手名义发布。

MCP 连接后如看不到新工具，请重启对应的 MCP 客户端进程。

## 公开工具（无需密钥）

node index.js channels 查看登录配置，languages 查看语言，suppliers 和 translate 后加 JSON 文件路径。查档口示例 {"q":"玩具","size":5}，翻译示例 {"to":"es","texts":["产品目录"]}。MCP 使用同名工具。私有工具的密钥只用于 /api/ops/v1。
