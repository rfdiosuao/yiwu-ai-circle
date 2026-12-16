# 外贸业务操作手册

## 从买家需求到供应商名单

先整理以下询盘字段，未知项保留空值。区分买家硬性条件和可协商项。

    {"product":"保温杯","spec":"500 mL","quantity":1000,"unit":"pcs","destination":"Dubai, UAE","deliveryDate":null,"customization":"logo","currency":"USD","tradeTerm":null,"sample":true,"packaging":null,"compliance":null}

1. 将外语品名转成中文品类词，拆成短词分别查找。例如 insulated bottle 先查保温杯，再查水杯。运行 suppliers，输入 {"q":"保温杯","page":1,"size":10}，可加 zone 精确分区。HTTP 使用 GET /api/yiwugo/merchants?q=保温杯&page=1&size=10。
2. 此接口按店名、铺位、分区、标签做子串匹配，按权重及原有顺序排序。按 id 或店铺链接去重。排序不证明质量、产能、认证或价格。保留来源网址、查询日期和匹配证据。
3. 输出 3–5 个候选，字段为店名、分区、铺位、主营标签、原店链接、待核实问题。不足时如实说明。外部店铺 ID 不等于站内 publicId。
4. 生成询价草稿，不自动发给第三方。收到回复后逐项核对 MOQ、单价、币种、包装、样品、打样时间、量产交期、报价有效期、贸易条款及指定地点。价格或交期未知时写待确认。

## 中英询价模板

您好，我们在寻找【产品与规格】，数量【数量与单位】，发往【目的地】。请提供对应阶梯报价、币种、起订量、样品费用、包装尺寸与毛重、定制费用、交期、报价有效期和贸易条款（含指定地点）。请说明能否提供【买家要求的文件】。

Hello, we are sourcing [product and specifications], [quantity and unit], for delivery to [destination]. Please quote tiered unit prices with currency, MOQ, sample and customization fees, carton dimensions and gross weight, lead time, quote validity and Incoterms with the named place. Can you provide [requested documents]?

## 报价与上架

- 对比同币种、同计量单位和同交货条件的报价。不同条款或缺少运费时分栏列出。小计为数量乘单价，另列已确认的定制费、包装费和运费，避免重复计入。未核实税费与运费不可按零计算。折算注明汇率来源及日期。
- 上架前核对站内店主数字 ID，用 get_gallery 查已有照片和 slot。只对有照片且未上架的项目生成 preview_product。描述写材料、规格、用途、包装、定制范围，不虚构库存、证书或客户案例。当前接口的 moq 是非负整数，单位写在描述中。不要擅自将未知数量填成零。
- 获得发布授权后使用 publish_product，回传商品链接。记录买家需求编号、供应商、跟进状态、负责人、下一次联系日期。状态可用待询价、已回复、待寄样、样品确认、待成交、已完成。当前工具没有外部消息发送或独立 CRM 写入权限。
