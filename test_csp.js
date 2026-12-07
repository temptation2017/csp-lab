"use strict";
const assert = require("assert");
const lab = require("./csp.js");

const DOC = "https://app.northwind.example/dashboard";

function look(text, extra) {
  return lab.lookAt(text, Object.assign({ documentUrl: DOC }, extra || {}));
}

// extract from response headers, including report-only
{
  const ex = lab.extractPolicies([
    "HTTP/1.1 200 OK",
    "Content-Type: text/html",
    "Content-Security-Policy: default-src 'self'",
    "Content-Security-Policy-Report-Only: script-src 'none'",
    "X-Request-Id: demo-trace-01"
  ].join("\n"));
  assert.strictEqual(ex.mode, "headers");
  assert.strictEqual(ex.policies.length, 2);
  assert.strictEqual(ex.policies[0].reportOnly, false);
  assert.strictEqual(ex.policies[1].reportOnly, true);
  assert.strictEqual(ex.policies[0].raw, "default-src 'self'");
}

// folded header line
{
  const ex = lab.extractPolicies([
    "HTTP/1.1 200 OK",
    "Content-Type: text/html",
    "Content-Security-Policy: default-src 'self';",
    "  script-src 'self' 'nonce-abc'"
  ].join("\n"));
  assert.strictEqual(ex.policies.length, 1);
  assert.ok(ex.policies[0].raw.indexOf("script-src") !== -1);
}

// comma-separated policies in one header
{
  const ex = lab.extractPolicies(
    "Content-Type: text/html\nContent-Security-Policy: default-src 'self', script-src 'none'"
  );
  assert.strictEqual(ex.policies.length, 2);
  assert.strictEqual(ex.policies[0].raw, "default-src 'self'");
  assert.strictEqual(ex.policies[1].raw, "script-src 'none'");
}

// raw policy text
{
  const ex = lab.extractPolicies("default-src 'self'; script-src 'self' 'nonce-n0nce-NWD-7k2p'");
  assert.strictEqual(ex.mode, "policy");
  assert.strictEqual(ex.policies.length, 1);
}

// parse directives, first wins, unknown, empty equals none warning
{
  const p = lab.parsePolicy("default-src 'self'; SCRIPT-SRC 'self' 'unsafe-inline'; script-src 'none'; foo-src https:; object-src");
  assert.ok(p.map["default-src"]);
  assert.ok(p.map["script-src"]);
  assert.strictEqual(p.map["script-src"].tokens[1], "'unsafe-inline'");
  assert.deepStrictEqual(p.duplicates, ["script-src"]);
  assert.deepStrictEqual(p.unknown, ["foo-src"]);
  assert.ok(p.empty.indexOf("object-src") !== -1);
}

// 'none' mixed with other sources
{
  const r = look("script-src 'none' https://cdn.northwind.example");
  assert.ok(r.flags.some(function (f) { return f.code === "none-mixed"; }));
}

// tight policy allows same-origin script, blocks other host
{
  const policy = "default-src 'self'; script-src 'self' 'nonce-n0nce-NWD-7k2p'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
  const ok = look(policy, { type: "script", url: "https://app.northwind.example/assets/app.js" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "script", url: "https://evil.example/hook.js" });
  assert.strictEqual(no.check.allowed, false);
}

// nonce allows matching script, rejects wrong nonce
{
  const policy = "script-src 'nonce-n0nce-NWD-7k2p'";
  const ok = look(policy, { type: "script", url: "https://cdn.example/a.js", nonce: "n0nce-NWD-7k2p" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "script", url: "https://cdn.example/a.js", nonce: "other" });
  assert.strictEqual(no.check.allowed, false);
}

// hash allows inline
{
  const policy = "script-src 'sha256-abcDEF0123+/='";
  const ok = look(policy, { type: "script", url: "", hashes: ["sha256-abcDEF0123+/="] });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "script", url: "", hashes: ["sha256-xxxxx"] });
  assert.strictEqual(no.check.allowed, false);
}

// unsafe-inline is ignored when nonce/hash present
{
  const policy = "script-src 'self' 'unsafe-inline' 'nonce-abc'";
  const no = look(policy, { type: "script", url: "" });
  assert.strictEqual(no.check.allowed, false);
  assert.ok(no.flags.some(function (f) { return f.code === "inline-ignored"; }));
  const ok = look(policy, { type: "script", url: "", nonce: "abc" });
  assert.strictEqual(ok.check.allowed, true);
}

// unsafe-inline alone allows inline script
{
  const r = look("script-src 'unsafe-inline'", { type: "script", url: "" });
  assert.strictEqual(r.check.allowed, true);
  assert.ok(r.flags.some(function (f) { return f.code === "unsafe-inline" && f.level === "bad"; }));
}

// * does not allow data:
{
  const r = look("img-src *", { type: "img", url: "data:image/png;base64,AAAA" });
  assert.strictEqual(r.check.allowed, false);
  const net = look("img-src *", { type: "img", url: "https://cdn.northwind.example/a.png" });
  assert.strictEqual(net.check.allowed, true);
}

// scheme source
{
  const r = look("img-src data:", { type: "img", url: "data:image/gif;base64,AA" });
  assert.strictEqual(r.check.allowed, true);
  const no = look("img-src data:", { type: "img", url: "https://cdn.northwind.example/a.png" });
  assert.strictEqual(no.check.allowed, false);
}

// host wildcard: *.cdn.example matches sub, not apex
{
  const policy = "img-src https://*.cdn.northwind.example";
  const ok = look(policy, { type: "img", url: "https://img.cdn.northwind.example/a.png" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "img", url: "https://cdn.northwind.example/a.png" });
  assert.strictEqual(no.check.allowed, false);
}

// scheme-less host uses document scheme
{
  const policy = "img-src cdn.northwind.example";
  const ok = look(policy, { type: "img", url: "https://cdn.northwind.example/a.png" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "img", url: "http://cdn.northwind.example/a.png" });
  assert.strictEqual(no.check.allowed, false);
}

// path prefix
{
  const policy = "img-src https://cdn.northwind.example/assets/";
  const ok = look(policy, { type: "img", url: "https://cdn.northwind.example/assets/a.png" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "img", url: "https://cdn.northwind.example/other/a.png" });
  assert.strictEqual(no.check.allowed, false);
  const exact = look("img-src https://cdn.northwind.example/logo.png", { type: "img", url: "https://cdn.northwind.example/logo.png" });
  assert.strictEqual(exact.check.allowed, true);
  const prefixNo = look("img-src https://cdn.northwind.example/logo", { type: "img", url: "https://cdn.northwind.example/logo.png" });
  assert.strictEqual(prefixNo.check.allowed, false);
}

// fallback: img-src missing uses default-src
{
  const r = look("default-src 'self'", { type: "img", url: "https://app.northwind.example/logo.png" });
  assert.strictEqual(r.check.allowed, true);
  assert.strictEqual(r.check.results[0].used, "default-src");
  const no = look("default-src 'self'", { type: "img", url: "https://cdn.example/logo.png" });
  assert.strictEqual(no.check.allowed, false);
}

// script-src-elem falls back to script-src then default-src
{
  const r = look("script-src 'none'; default-src 'self'", { type: "script", url: "https://app.northwind.example/a.js" });
  assert.strictEqual(r.check.allowed, false);
  assert.strictEqual(r.check.results[0].used, "script-src");
}

// worker-src fallback chain includes script-src
{
  const r = look("script-src 'self'", { type: "worker", url: "https://app.northwind.example/w.js" });
  assert.strictEqual(r.check.allowed, true);
  assert.strictEqual(r.check.results[0].used, "script-src");
}

// form-action / base-uri / frame-ancestors do not fall back
{
  const open = look("default-src 'none'", { type: "form", url: "https://evil.example/collect" });
  assert.strictEqual(open.check.allowed, true);
  assert.ok(open.check.results[0].noFallback);
  const blocked = look("default-src 'none'; form-action 'self'", { type: "form", url: "https://evil.example/collect" });
  assert.strictEqual(blocked.check.allowed, false);
}

// frame-ancestors 'self' vs other site
{
  const policy = "frame-ancestors 'self'";
  const ok = look(policy, { type: "frame-ancestor", url: "https://app.northwind.example/wrap" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look(policy, { type: "frame-ancestor", url: "https://shop.partner.example/" });
  assert.strictEqual(no.check.allowed, false);
}

// missing default / object / base / form / ancestors flags
{
  const r = look("script-src 'self'");
  const codes = r.flags.map(function (f) { return f.code; });
  assert.ok(codes.indexOf("no-default") !== -1);
  assert.ok(codes.indexOf("no-object") !== -1);
  assert.ok(codes.indexOf("no-base") !== -1);
  assert.ok(codes.indexOf("no-form") !== -1);
  assert.ok(codes.indexOf("no-ancestors") !== -1);
}

// object-src omitted but default-src 'none' should not warn as loudly? we still warn unless default is only none
{
  const r = look("default-src 'none'");
  assert.ok(!r.flags.some(function (f) { return f.code === "no-object"; }));
}

// upgrade-insecure-requests upgrades http image before match
{
  const r = look("img-src https://cdn.northwind.example; upgrade-insecure-requests", {
    type: "img",
    url: "http://cdn.northwind.example/hero.jpg"
  });
  assert.strictEqual(r.check.allowed, true);
  assert.ok(r.check.results[0].upgraded);
}

// strict-dynamic ignores host allowlist for parser-inserted script
{
  const policy = "script-src 'nonce-r4nd0m-NWD' 'strict-dynamic' https://cdn.jsdelivr.example";
  const host = look(policy, { type: "script", url: "https://cdn.jsdelivr.example/npm/chart.js" });
  assert.strictEqual(host.check.allowed, false);
  const nonce = look(policy, { type: "script", url: "https://cdn.jsdelivr.example/npm/chart.js", nonce: "r4nd0m-NWD" });
  assert.strictEqual(nonce.check.allowed, true);
}

// multiple enforcing policies must all pass
{
  const text = [
    "Content-Type: text/html",
    "Content-Security-Policy: default-src 'self'",
    "Content-Security-Policy: script-src 'none'"
  ].join("\n");
  const r = look(text, { type: "script", url: "https://app.northwind.example/a.js" });
  assert.strictEqual(r.check.allowed, false);
  assert.strictEqual(r.check.blockedBy, 1);
}

// report-only does not block, but wouldReport
{
  const text = [
    "Content-Type: text/html",
    "Content-Security-Policy: default-src 'self'; script-src 'self'",
    "Content-Security-Policy-Report-Only: script-src 'none'"
  ].join("\n");
  const r = look(text, { type: "script", url: "https://app.northwind.example/a.js" });
  assert.strictEqual(r.check.allowed, true);
  assert.strictEqual(r.check.wouldReport, true);
}

// only report-only: allowed (not enforced) + flag
{
  const text = [
    "Content-Type: text/html",
    "Content-Security-Policy-Report-Only: script-src 'none'"
  ].join("\n");
  const r = look(text, { type: "script", url: "https://app.northwind.example/a.js" });
  assert.strictEqual(r.check.allowed, true);
  assert.ok(r.flags.some(function (f) { return f.code === "only-report"; }));
}

// 'self' matches same origin, not a sibling host
{
  const ok = look("img-src 'self'", { type: "img", url: "https://app.northwind.example/a.png" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look("img-src 'self'", { type: "img", url: "https://cdn.northwind.example/a.png" });
  assert.strictEqual(no.check.allowed, false);
}

// connect-src 'self' allows wss on https document
{
  const ok = look("connect-src 'self'", { type: "connect", url: "wss://app.northwind.example/ws" });
  assert.strictEqual(ok.check.allowed, true);
  const no = look("connect-src 'self'", { type: "connect", url: "ws://app.northwind.example/ws" });
  assert.strictEqual(no.check.allowed, false);
}

// loose policy flags
{
  const r = look("default-src *; script-src * 'unsafe-inline' 'unsafe-eval'");
  const codes = r.flags.map(function (f) { return f.code; });
  assert.ok(codes.indexOf("unsafe-inline") !== -1);
  assert.ok(codes.indexOf("unsafe-eval") !== -1);
  assert.ok(codes.indexOf("star") !== -1);
}

// headers without CSP
{
  const r = look("HTTP/1.1 200 OK\nContent-Type: text/html\nX-Test: 1");
  assert.strictEqual(r.policies.length, 0);
  assert.ok(r.flags.some(function (f) { return f.code === "no-csp-header"; }));
}

// markdown summary contains verdict
{
  const r = look("default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'", {
    type: "script",
    url: "https://app.northwind.example/a.js"
  });
  const md = lab.toMarkdown(r);
  assert.ok(md.indexOf("执行策略：允许") !== -1);
  assert.ok(md.indexOf("default-src") !== -1);
}

// https: scheme in script-src is flagged and allows any https host
{
  const r = look("script-src https:", { type: "script", url: "https://evil.example/x.js" });
  assert.strictEqual(r.check.allowed, true);
  assert.ok(r.flags.some(function (f) { return f.code === "https-scheme"; }));
}

// data: in script-src is high risk and allows data URL
{
  const r = look("script-src data:", { type: "script", url: "data:text/javascript,alert(1)" });
  assert.strictEqual(r.check.allowed, true);
  assert.ok(r.flags.some(function (f) { return f.code === "data-script"; }));
}

console.log("ok", "test_csp.js passed");
