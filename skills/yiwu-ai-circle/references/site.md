# 登录和语言

## 会员登录接入

在站点同源页面运行。GET /api/site 的 settings.toggles.register 是新用户注册开关，settings.emailLogin 表示邮箱配置，settings.login 是综合开关。GET /api/cert/config 的 smsMode 为 api、off 或本地 demo。channels 只查询配置，实际送达需另行测试。

|操作|请求|JSON 字段|
|---|---|---|
|手机发送|POST /api/auth/send|phone|
|手机验证|POST /api/auth/session|phone、code|
|邮箱发送|POST /api/auth/email/send|email|
|邮箱验证|POST /api/auth/email/session|email、code|
|当前会员|GET /api/auth/session|无|
|退出|POST /api/auth/logout|空对象|

请求使用 application/json。验证码按字符串传递，保留前导零。让本人在网站填写，浏览器使用同源 Cookie。成功后重新读取会话，按 assets/js/login.js 的 destination 进入个人主页，认证入口返回 certify.html。不要通过运营 API 模拟会员登录。公开数字 ID 链接格式为 /10001，勿用手机号构造链接。会员、后台管理员和运营助手拥有独立的身份与授权。

生产配置参考 server.js、lib/aliyun-sms.js、lib/mailer.js 和 deploy/env.example。阿里云使用 SMS_MODE=api、SMS_PROVIDER=aliyun、ALIBABA_CLOUD_ACCESS_KEY_ID、ALIBABA_CLOUD_ACCESS_KEY_SECRET、SMS_SIGN_NAME、SMS_TEMPLATE_CODE，按账号配置 SMS_SCHEME_NAME。邮箱使用 SMTP_HOST、SMTP_PORT、SMTP_SECURE、SMTP_USER、SMTP_PASS、SMTP_FROM。部署时使用私有配置。隔离测试运行 node --test test/email-login.test.js，不能把该结果当作真实通道送达凭证。

## 多语言

运行 languages 获取语言代码和本地名称。zh 和 en 为原生入口，ar、fa 使用从右向左排版。公开页面选项保存在 yw.locale.v1。登录、认证、法律页与管理后台不加载公共扩展翻译器。

公开文案工具 translate 或 POST /api/languages/translate，示例输入如下。

    {"to":"es","texts":["不锈钢保温杯","可提供样品"]}

目标仅支持 languages 返回的 targets。最多 40 段，每段不超过 1200 字符，合计不超过 3200。按原序对应 texts。切勿传入客户资料、合同、密钥或未公开报价。中英社区翻译走 POST /api/posts/translate，参数 lang 为 zh 或 en，texts 最多 16 项，仅限可见帖子或评论。其他目标语言由当前 AI 明确标注为草译。手动核对单位、币种、SKU、交期、数字和品牌。

增加语言时同步 assets/js/world.js、assets/world.css、lib/languages.js、lang16/worker20.py、lib/traffic.js、assets/js/traffic-admin.js、tools/ops/public.js。安装对应模型，更新 server.js、lib/shop.js 与 admin.html 的资源版本。验证切换、刷新、搜索、动态内容、手机溢出及统计归类。运行时翻译不会自动产生多语言 SEO 页面。
