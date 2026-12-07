"use strict";

var CSP_SAMPLES = {
  tight: {
    label: "现代收紧",
    documentUrl: "https://app.northwind.example/dashboard",
    type: "script",
    url: "https://app.northwind.example/assets/app.js",
    nonce: "n0nce-NWD-7k2p",
    text: [
      "HTTP/1.1 200 OK",
      "Content-Type: text/html; charset=utf-8",
      "Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-n0nce-NWD-7k2p'; style-src 'self'; img-src 'self' https://cdn.northwind.example; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests; report-to csp-endpoint",
      "Reporting-Endpoints: csp-endpoint=\"https://reports.northwind.example/csp\""
    ].join("\n")
  },
  loose: {
    label: "过于宽松",
    documentUrl: "https://app.northwind.example/",
    type: "script",
    url: "https://evil.example/hook.js",
    nonce: "",
    text: "default-src *; script-src * 'unsafe-inline' 'unsafe-eval'; object-src *; report-uri https://reports.northwind.example/csp"
  },
  missing: {
    label: "缺关键指令",
    documentUrl: "https://app.northwind.example/orders",
    type: "object",
    url: "https://plugins.example/player.swf",
    nonce: "",
    text: "script-src 'self'; img-src https:; style-src 'self' 'unsafe-inline'"
  },
  both: {
    label: "执行 + 仅上报",
    documentUrl: "https://app.northwind.example/",
    type: "script",
    url: "https://cdn.partner.example/widget.js",
    nonce: "",
    text: [
      "content-security-policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
      "content-security-policy-report-only: default-src 'self'; script-src 'self' https://cdn.partner.example; object-src 'none'; report-to csp-endpoint"
    ].join("\n")
  },
  dynamic: {
    label: "strict-dynamic",
    documentUrl: "https://app.northwind.example/",
    type: "script",
    url: "https://cdn.jsdelivr.example/npm/chart.js",
    nonce: "r4nd0m-NWD",
    text: "default-src 'none'; script-src 'nonce-r4nd0m-NWD' 'strict-dynamic' https://cdn.jsdelivr.example; style-src 'self'; img-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  },
  inline: {
    label: "内联脚本",
    documentUrl: "https://app.northwind.example/",
    type: "script",
    url: "",
    nonce: "",
    inlineBody: "console.log('northwind-ok')",
    text: "default-src 'self'; script-src 'self' 'unsafe-inline'; object-src 'none'"
  },
  ancestors: {
    label: "嵌入限制",
    documentUrl: "https://app.northwind.example/pay",
    type: "frame-ancestor",
    url: "https://shop.northwind.example/",
    nonce: "",
    text: "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'"
  },
  schemes: {
    label: "协议源",
    documentUrl: "https://app.northwind.example/",
    type: "img",
    url: "http://img.northwind.example/hero.jpg",
    nonce: "",
    text: "default-src 'self'; img-src https: data:; script-src 'self'; object-src 'none'; upgrade-insecure-requests"
  }
};

if (typeof module === "object" && module.exports) module.exports = CSP_SAMPLES;
