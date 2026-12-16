"use strict";

const ENDPOINT = "dypnsapi.aliyuncs.com";

function createAliyunSms(options) {
  const config = options || {};
  const accessKeyId = String(config.accessKeyId || "").trim();
  const accessKeySecret = String(config.accessKeySecret || "").trim();
  const signName = String(config.signName || "").trim();
  const templateCode = String(config.templateCode || "").trim();
  const schemeName = String(config.schemeName || "").trim();
  if (!accessKeyId || !accessKeySecret || !signName || !templateCode) {
    throw new Error("Aliyun PNVS credentials, sign name and template code are required");
  }

  let client = config.client;
  const sdk = require("@alicloud/dypnsapi20170525");
  if (!client) {
    const DypnsapiClient = sdk.default;
    const { $OpenApiUtil } = require("@alicloud/openapi-core");
    client = new DypnsapiClient(new $OpenApiUtil.Config({
      accessKeyId,
      accessKeySecret,
      endpoint: ENDPOINT, connectTimeout: 3000, readTimeout: 7000
    }));
  }

  function assertSuccessfulApi(response, action) {
    const body = response && response.body;
    if (!response || response.statusCode < 200 || response.statusCode >= 300 || !body || body.success !== true || body.code !== "OK") {
      const error = new Error("Aliyun PNVS " + action + " request failed");
      error.providerCode = body && body.code ? String(body.code) : "UNKNOWN";
      throw error;
    }
    return body;
  }

  return {
    async send(phone) {
      const response = await client.sendSmsVerifyCode(new sdk.SendSmsVerifyCodeRequest({
        phoneNumber: phone,
        countryCode: "86",
        signName,
        templateCode,
        templateParam: JSON.stringify({ code: "##code##", min: "5" }),
        codeLength: 6,
        codeType: 1,
        validTime: 300,
        interval: 60,
        duplicatePolicy: 1,
        returnVerifyCode: false,
        ...(schemeName ? { schemeName } : {})
      }));
      const body = assertSuccessfulApi(response, "send");
      return { ok: true, requestId: body.requestId || "" };
    },

    async verify(phone, code) {
      const response = await client.checkSmsVerifyCode(new sdk.CheckSmsVerifyCodeRequest({
        phoneNumber: phone,
        countryCode: "86",
        verifyCode: code,
        caseAuthPolicy: 1,
        ...(schemeName ? { schemeName } : {})
      }));
      const body = assertSuccessfulApi(response, "verify");
      return body.model && body.model.verifyResult === "PASS";
    }
  };
}

module.exports = { createAliyunSms, ENDPOINT };
