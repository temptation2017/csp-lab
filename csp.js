"use strict";

(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CspLab = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var TYPE_TO_DIRECTIVE = {
    script: "script-src-elem",
    "script-elem": "script-src-elem",
    "script-attr": "script-src-attr",
    style: "style-src-elem",
    "style-elem": "style-src-elem",
    "style-attr": "style-src-attr",
    img: "img-src",
    font: "font-src",
    connect: "connect-src",
    media: "media-src",
    object: "object-src",
    frame: "frame-src",
    worker: "worker-src",
    manifest: "manifest-src",
    prefetch: "prefetch-src",
    form: "form-action",
    base: "base-uri",
    "frame-ancestor": "frame-ancestors"
  };

  var FALLBACKS = {
    "script-src-elem": ["script-src", "default-src"],
    "script-src-attr": ["script-src", "default-src"],
    "style-src-elem": ["style-src", "default-src"],
    "style-src-attr": ["style-src", "default-src"],
    "worker-src": ["child-src", "script-src", "default-src"],
    "frame-src": ["child-src", "default-src"],
    "child-src": ["default-src"],
    "connect-src": ["default-src"],
    "font-src": ["default-src"],
    "img-src": ["default-src"],
    "media-src": ["default-src"],
    "object-src": ["default-src"],
    "manifest-src": ["default-src"],
    "prefetch-src": ["default-src"],
    "script-src": ["default-src"],
    "style-src": ["default-src"],
    "default-src": []
  };

  var NO_FALLBACK = {
    "form-action": 1,
    "frame-ancestors": 1,
    "base-uri": 1,
    sandbox: 1,
    "report-uri": 1,
    "report-to": 1,
    "upgrade-insecure-requests": 1,
    "block-all-mixed-content": 1,
    "trusted-types": 1,
    "require-trusted-types-for": 1,
    "navigate-to": 1
  };

  var BOOLEAN_DIRECTIVES = {
    "upgrade-insecure-requests": 1,
    "block-all-mixed-content": 1
  };

  var DEPRECATED = {
    "prefetch-src": 1,
    "block-all-mixed-content": 1,
    "require-sri-for": 1,
    "plugin-types": 1,
    referrer: 1,
    "disown-opener": 1,
    "navigate-to": 1
  };

  var KNOWN = {
    "default-src": 1,
    "script-src": 1,
    "script-src-elem": 1,
    "script-src-attr": 1,
    "style-src": 1,
    "style-src-elem": 1,
    "style-src-attr": 1,
    "img-src": 1,
    "font-src": 1,
    "connect-src": 1,
    "media-src": 1,
    "object-src": 1,
    "child-src": 1,
    "frame-src": 1,
    "worker-src": 1,
    "manifest-src": 1,
    "prefetch-src": 1,
    "base-uri": 1,
    "form-action": 1,
    "frame-ancestors": 1,
    sandbox: 1,
    "report-uri": 1,
    "report-to": 1,
    "upgrade-insecure-requests": 1,
    "block-all-mixed-content": 1,
    "require-trusted-types-for": 1,
    "trusted-types": 1,
    "require-sri-for": 1,
    "plugin-types": 1,
    referrer: 1,
    "disown-opener": 1,
    "navigate-to": 1
  };

  var NETWORK_SCHEMES = { http: 1, https: 1, ws: 1, wss: 1, ftp: 1 };

  var DIRECTIVE_HELP = {
    "default-src": "未单独写的 fetch 指令会回退到这里（form-action、frame-ancestors、base-uri 不会）。",
    "script-src": "脚本的总开关；script-src-elem / script-src-attr 未写时回退到这里。",
    "script-src-elem": "只约束 <script> 和加载的脚本文件。",
    "script-src-attr": "只约束内联事件处理（如 onclick）。",
    "style-src": "样式的总开关；style-src-elem / style-src-attr 未写时回退到这里。",
    "style-src-elem": "只约束 <style> 和 <link rel=stylesheet>。",
    "style-src-attr": "只约束 style= 属性。",
    "img-src": "图片、favicon、<link rel=icon> 等。",
    "font-src": "@font-face 加载的字体。",
    "connect-src": "fetch、XHR、WebSocket、EventSource。",
    "media-src": "<audio> / <video> / <track>。",
    "object-src": "<object> / <embed>；建议设为 'none'。",
    "child-src": "旧的统一指令；frame-src 与 worker-src 未写时可能回退到这里。",
    "frame-src": "<iframe> / <frame> 的内容地址。",
    "worker-src": "Worker、SharedWorker、ServiceWorker。",
    "manifest-src": "Web App Manifest。",
    "base-uri": "限制 <base href>；不回退到 default-src，缺省等于放开。",
    "form-action": "限制表单提交目标；不回退到 default-src，缺省等于放开。",
    "frame-ancestors": "谁可以嵌入本页（替代 X-Frame-Options）；不回退到 default-src。",
    sandbox: "给页面套 iframe sandbox 那套标志。",
    "report-uri": "旧的违规上报地址，已被 report-to 取代。",
    "report-to": "指向 Reporting-Endpoints 里的组名。",
    "upgrade-insecure-requests": "把页面里的 http 子资源改成 https 再请求。",
    "block-all-mixed-content": "已过时，用来拦截混合内容。",
    "require-trusted-types-for": "对 script 启用 Trusted Types。",
    "trusted-types": "允许的 Trusted Types 策略名。"
  };

  function trim(s) {
    return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
  }

  function lower(s) {
    return String(s == null ? "" : s).toLowerCase();
  }

  function defaultPort(scheme) {
    if (scheme === "http" || scheme === "ws") return "80";
    if (scheme === "https" || scheme === "wss") return "443";
    if (scheme === "ftp") return "21";
    return "";
  }

  function parseUrl(raw) {
    var s = trim(raw);
    if (!s) return null;
    try {
      var u = new URL(s);
      var scheme = lower(u.protocol.replace(":", ""));
      var host = lower(u.hostname);
      var port = u.port || defaultPort(scheme);
      return {
        href: u.href,
        scheme: scheme,
        host: host,
        port: String(port),
        path: u.pathname || "/",
        origin: u.origin
      };
    } catch (e) {
      return null;
    }
  }

  function splitHeaderPolicies(value) {
    var parts = [];
    var buf = "";
    var inQuote = false;
    for (var i = 0; i < value.length; i++) {
      var c = value.charAt(i);
      if (c === "'") inQuote = !inQuote;
      if (c === "," && !inQuote) {
        if (trim(buf)) parts.push(trim(buf));
        buf = "";
      } else {
        buf += c;
      }
    }
    if (trim(buf)) parts.push(trim(buf));
    return parts;
  }

  function looksLikeHeaders(text) {
    var lines = String(text).split(/\r?\n/);
    var hits = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^HTTP\/\d/i.test(line) || /^[A-Za-z0-9!#$%&'*+.^_|`~-]+:\s*\S/.test(line)) hits++;
    }
    return hits >= 2;
  }

  function extractPolicies(text) {
    var raw = String(text == null ? "" : text).replace(/^\uFEFF/, "");
    var policies = [];
    var otherHeaders = [];
    if (!trim(raw)) return { policies: [], otherHeaders: [], mode: "empty" };

    var lines = raw.split(/\r?\n/);
    var headerMode = looksLikeHeaders(raw);
    if (headerMode) {
      var folded = [];
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (i && /^[ \t]/.test(line) && folded.length) {
          folded[folded.length - 1] += " " + trim(line);
        } else {
          folded.push(line);
        }
      }
      for (var j = 0; j < folded.length; j++) {
        var m = /^([A-Za-z0-9!#$%&'*+.^_|`~-]+):\s*(.*)$/.exec(folded[j]);
        if (!m) continue;
        var name = lower(m[1]);
        var value = trim(m[2]);
        if (name === "content-security-policy") {
          splitHeaderPolicies(value).forEach(function (p) {
            policies.push({ reportOnly: false, raw: p, source: "Content-Security-Policy" });
          });
        } else if (name === "content-security-policy-report-only") {
          splitHeaderPolicies(value).forEach(function (p) {
            policies.push({ reportOnly: true, raw: p, source: "Content-Security-Policy-Report-Only" });
          });
        } else if (name !== "content-type" || value) {
          otherHeaders.push({ name: m[1], value: value });
        }
      }
      return { policies: policies, otherHeaders: otherHeaders, mode: "headers" };
    }

    splitHeaderPolicies(trim(raw)).forEach(function (p) {
      policies.push({ reportOnly: false, raw: p, source: "policy" });
    });
    return { policies: policies, otherHeaders: [], mode: "policy" };
  }

  function tokenizeSources(list) {
    var out = [];
    var re = /'([^']*)'|\S+/g;
    var m;
    var s = trim(list);
    while ((m = re.exec(s))) {
      out.push(m[0]);
    }
    return out;
  }

  function parseSourceToken(token) {
    var raw = trim(token);
    var low = lower(raw);
    var item = { raw: raw, kind: "unknown" };
    if (!raw) return item;

    if (raw.charAt(0) === "'" && raw.charAt(raw.length - 1) === "'") {
      var inner = raw.slice(1, -1);
      var innerLow = lower(inner);
      if (innerLow.indexOf("nonce-") === 0) {
        item.kind = "nonce";
        item.value = inner.slice(6);
        return item;
      }
      var hashM = /^(sha(256|384|512))-(.+)$/i.exec(inner);
      if (hashM) {
        item.kind = "hash";
        item.alg = lower(hashM[1]);
        item.value = hashM[3];
        return item;
      }
      item.kind = "keyword";
      item.value = innerLow;
      return item;
    }

    if (low === "*") {
      item.kind = "star";
      return item;
    }

    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:$/.test(raw)) {
      item.kind = "scheme";
      item.scheme = low.slice(0, -1);
      return item;
    }

    var hostM = /^(?:([a-zA-Z][a-zA-Z0-9+.-]*):\/\/)?([^/?#:]+|\[[0-9a-fA-F:]+\])(?::(\d+|\*))?(\/[^\s]*)?$/.exec(raw);
    if (hostM) {
      item.kind = "host";
      item.scheme = hostM[1] ? lower(hostM[1]) : "";
      item.host = lower(hostM[2]);
      item.port = hostM[3] || "";
      item.path = hostM[4] || "";
      return item;
    }

    item.kind = "unknown";
    return item;
  }

  function parseDirectiveValue(name, rawValue) {
    var tokens = tokenizeSources(rawValue);
    var sources = tokens.map(parseSourceToken);
    return {
      name: name,
      raw: trim(rawValue),
      tokens: tokens,
      sources: sources,
      isBoolean: tokens.length === 0
    };
  }

  function parsePolicy(raw) {
    var parts = String(raw).split(";");
    var directives = [];
    var map = {};
    var duplicates = [];
    var unknown = [];
    var deprecated = [];
    var empty = [];
    for (var i = 0; i < parts.length; i++) {
      var chunk = trim(parts[i]);
      if (!chunk) continue;
      var sp = chunk.search(/\s/);
      var name = lower(sp === -1 ? chunk : chunk.slice(0, sp));
      var value = sp === -1 ? "" : chunk.slice(sp + 1);
      if (!name) continue;
      if (Object.prototype.hasOwnProperty.call(map, name)) {
        duplicates.push(name);
        continue;
      }
      var dir = parseDirectiveValue(name, value);
      if (BOOLEAN_DIRECTIVES[name]) dir.isBoolean = true;
      else dir.isBoolean = false;
      if (!KNOWN[name]) unknown.push(name);
      if (DEPRECATED[name]) deprecated.push(name);
      if (!dir.isBoolean && dir.sources.length === 0) empty.push(name);
      directives.push(dir);
      map[name] = dir;
    }
    return {
      raw: trim(raw),
      directives: directives,
      map: map,
      duplicates: duplicates,
      unknown: unknown,
      deprecated: deprecated,
      empty: empty
    };
  }

  function hasKeyword(dir, kw) {
    if (!dir) return false;
    return dir.sources.some(function (s) {
      return s.kind === "keyword" && s.value === kw;
    });
  }

  function onlyNone(dir) {
    if (!dir || dir.sources.length === 0) return false;
    return dir.sources.length === 1 && hasKeyword(dir, "none");
  }

  function effectiveDirective(policy, wanted) {
    if (!wanted) return null;
    if (policy.map[wanted]) {
      return { name: wanted, dir: policy.map[wanted], fallback: [] };
    }
    if (NO_FALLBACK[wanted]) {
      return { name: wanted, dir: null, fallback: [], missing: true, noFallback: true };
    }
    var chain = FALLBACKS[wanted] || ["default-src"];
    var used = [];
    for (var i = 0; i < chain.length; i++) {
      used.push(chain[i]);
      if (policy.map[chain[i]]) {
        return { name: chain[i], dir: policy.map[chain[i]], fallback: used };
      }
    }
    return { name: wanted, dir: null, fallback: used, missing: true };
  }

  function sourceSummary(dir) {
    if (!dir) return "（未设置）";
    if (dir.isBoolean) return "（开关，无源列表）";
    if (!dir.tokens.length) return "（空）";
    return dir.tokens.join(" ");
  }

  function flag(level, code, text) {
    return { level: level, code: code, text: text };
  }

  function collectFlags(parsed, reportOnly) {
    var flags = [];
    var map = parsed.map;
    var prefix = reportOnly ? "仅上报策略：" : "";

    if (reportOnly) {
      flags.push(flag("info", "report-only", "这是 Report-Only 策略：违规会上报，但浏览器不拦截。"));
    }

    parsed.duplicates.forEach(function (name) {
      flags.push(flag("warn", "duplicate", prefix + name + " 出现了多次，按规范只保留第一次。"));
    });
    parsed.unknown.forEach(function (name) {
      flags.push(flag("warn", "unknown", prefix + "无法识别指令 " + name + "，浏览器会忽略它。"));
    });
    parsed.deprecated.forEach(function (name) {
      flags.push(flag("warn", "deprecated", prefix + name + " 已过时或已被移除，效果可能依赖浏览器。"));
    });
    parsed.empty.forEach(function (name) {
      flags.push(flag("warn", "empty", prefix + name + " 的源列表为空，按规范相当于 'none'。"));
    });

    if (!map["default-src"]) {
      flags.push(flag("warn", "no-default", prefix + "没有 default-src。未单独列出的 fetch 指令会放开（例如漏写 object-src 时）。"));
    }

    if (!map["object-src"] && !(map["default-src"] && onlyNone(map["default-src"]))) {
      flags.push(flag("warn", "no-object", prefix + "没有显式写 object-src。建议设为 'none'，避免插件入口。"));
    }

    if (!map["base-uri"]) {
      flags.push(flag("warn", "no-base", prefix + "没有 base-uri。页面若被注入 <base>，相对地址可能被劫持。该指令不会回退到 default-src。"));
    }

    if (!map["form-action"]) {
      flags.push(flag("warn", "no-form", prefix + "没有 form-action。表单可提交到任意地址；该指令不会回退到 default-src。"));
    }

    if (!map["frame-ancestors"]) {
      flags.push(flag("warn", "no-ancestors", prefix + "没有 frame-ancestors，页面可能被任意站点嵌入（点击劫持）。该指令不会回退到 default-src。"));
    }

    function checkScripty(name, label) {
      var dir = map[name];
      if (!dir) return;
      if (hasKeyword(dir, "unsafe-inline")) {
        var weakened = dir.sources.some(function (s) { return s.kind === "nonce" || s.kind === "hash"; });
        if (weakened && name.indexOf("attr") === -1) {
          flags.push(flag("info", "inline-ignored", prefix + label + " 写了 'unsafe-inline'，但同时有 nonce 或 hash，内联关键字会被忽略。"));
        } else {
          flags.push(flag("bad", "unsafe-inline", prefix + label + " 允许 'unsafe-inline'，XSS 注入的内联脚本/事件可能执行。"));
        }
      }
      if (hasKeyword(dir, "unsafe-eval")) {
        flags.push(flag("bad", "unsafe-eval", prefix + label + " 允许 'unsafe-eval'（eval、new Function、类似 API）。"));
      }
      if (hasKeyword(dir, "wasm-unsafe-eval")) {
        flags.push(flag("warn", "wasm-eval", prefix + label + " 允许 'wasm-unsafe-eval'。"));
      }
      dir.sources.forEach(function (s) {
        if (s.kind === "star") {
          flags.push(flag("bad", "star", prefix + label + " 使用 *，几乎任意网络地址都能加载脚本。"));
        }
        if (s.kind === "scheme" && (s.scheme === "data" || s.scheme === "blob")) {
          flags.push(flag("bad", "data-script", prefix + label + " 允许 " + s.scheme + ":，容易变成脚本入口。"));
        }
        if (s.kind === "scheme" && s.scheme === "http") {
          flags.push(flag("bad", "http-script", prefix + label + " 允许 http:，明文来源的脚本都能执行。"));
        }
        if (s.kind === "scheme" && s.scheme === "https") {
          flags.push(flag("warn", "https-scheme", prefix + label + " 允许任意 https: 主机，等于信任整个 Web。"));
        }
        if (s.kind === "host" && s.host === "*" && !s.path) {
          flags.push(flag("bad", "star-host", prefix + label + " 的主机是 *。"));
        }
      });
      if (hasKeyword(dir, "strict-dynamic") && !dir.sources.some(function (s) { return s.kind === "nonce" || s.kind === "hash"; })) {
        flags.push(flag("warn", "strict-dynamic-alone", prefix + label + " 有 'strict-dynamic'，但没有 nonce 或 hash，解析器插入的脚本仍不容易被放行。"));
      }
      if (hasKeyword(dir, "none") && dir.sources.length > 1) {
        flags.push(flag("warn", "none-mixed", prefix + label + " 同时写了 'none' 和其他源，'none' 会被忽略。"));
      }
    }

    checkScripty("script-src", "script-src");
    checkScripty("script-src-elem", "script-src-elem");
    checkScripty("script-src-attr", "script-src-attr");
    checkScripty("default-src", "default-src");

    var styleDir = map["style-src"] || map["style-src-elem"] || map["style-src-attr"];
    if (styleDir && hasKeyword(styleDir, "unsafe-inline")) {
      var styleHasToken = styleDir.sources.some(function (s) { return s.kind === "nonce" || s.kind === "hash"; });
      if (!styleHasToken) {
        flags.push(flag("warn", "style-inline", prefix + "样式允许 'unsafe-inline'，可能被用来构造注入。"));
      }
    }

    if (map["report-uri"] && !map["report-to"]) {
      flags.push(flag("info", "legacy-report", prefix + "只用了旧的 report-uri，现代浏览器更认 report-to + Reporting-Endpoints。"));
    }
    if (!map["report-uri"] && !map["report-to"] && !reportOnly) {
      flags.push(flag("info", "no-report", prefix + "没有上报地址，违规只会在控制台里看到。"));
    }

    if (map["upgrade-insecure-requests"]) {
      flags.push(flag("info", "uir", prefix + "已开启 upgrade-insecure-requests，页面里的 http 子资源会先被改成 https。"));
    }

    return flags;
  }

  function pathMatch(sourcePath, urlPath) {
    if (!sourcePath) return true;
    if (sourcePath.charAt(sourcePath.length - 1) === "/") {
      return urlPath.indexOf(sourcePath) === 0;
    }
    if (urlPath === sourcePath) return true;
    return urlPath.indexOf(sourcePath + "/") === 0;
  }

  function hostMatch(pattern, host) {
    if (pattern === "*") return true;
    if (pattern.indexOf("*.") === 0) {
      var suffix = pattern.slice(1);
      return host.length > suffix.length && host.slice(host.length - suffix.length) === suffix;
    }
    return host === pattern;
  }

  function portMatch(sourcePort, sourceScheme, url) {
    if (!sourcePort) {
      var expected = defaultPort(sourceScheme || url.scheme);
      return !expected || url.port === expected;
    }
    if (sourcePort === "*") return true;
    return url.port === String(sourcePort);
  }

  function matchHostSource(src, url, doc) {
    var scheme = src.scheme || (doc && doc.scheme) || "";
    if (src.scheme) {
      if (url.scheme !== src.scheme) return false;
    } else if (doc) {
      if (url.scheme !== doc.scheme) return false;
    }
    if (!hostMatch(src.host, url.host)) return false;
    var schemeForPort = src.scheme || (doc && doc.scheme) || url.scheme;
    if (!portMatch(src.port, schemeForPort, url)) return false;
    if (!pathMatch(src.path, url.path)) return false;
    return true;
  }

  function matchSource(src, url, doc, opts) {
    opts = opts || {};
    if (src.kind === "keyword") {
      if (src.value === "none") return { ok: false };
      if (src.value === "self") {
        if (!doc || !url) return { ok: false, reason: "'self' 需要先填写文档 URL" };
        if (url.host !== doc.host || url.port !== doc.port) return { ok: false };
        if (url.scheme === doc.scheme) return { ok: true, via: "'self'" };
        if (doc.scheme === "https" && url.scheme === "wss") return { ok: true, via: "'self'（wss）" };
        if (doc.scheme === "http" && url.scheme === "ws") return { ok: true, via: "'self'（ws）" };
        return { ok: false };
      }
      return { ok: false };
    }
    if (src.kind === "star") {
      if (url && NETWORK_SCHEMES[url.scheme]) return { ok: true, via: "*" };
      return { ok: false, reason: "* 不匹配 data: / blob: / 其它非网络协议" };
    }
    if (src.kind === "scheme") {
      if (url && url.scheme === src.scheme) return { ok: true, via: src.scheme + ":" };
      return { ok: false };
    }
    if (src.kind === "host") {
      if (!url) return { ok: false };
      if (matchHostSource(src, url, doc)) return { ok: true, via: src.raw };
      return { ok: false };
    }
    if (src.kind === "nonce" || src.kind === "hash") return { ok: false };
    return { ok: false };
  }

  function hashesMatch(policyHash, given) {
    if (!given) return false;
    var list = Array.isArray(given) ? given : [given];
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (!g) continue;
      var alg = "";
      var value = "";
      if (typeof g === "string") {
        var m = /^(sha(?:256|384|512))-([A-Za-z0-9+/=]+)$/i.exec(trim(g).replace(/^'+|'+$/g, ""));
        if (m) {
          alg = lower(m[1]);
          value = m[2];
        } else {
          value = trim(g);
        }
      } else if (g && g.alg && g.value) {
        alg = lower(g.alg);
        value = g.value;
      }
      if (!value) continue;
      if (alg && alg !== policyHash.alg) continue;
      if (value === policyHash.value) return true;
    }
    return false;
  }

  function allowInline(dir, opts) {
    opts = opts || {};
    var reasons = [];
    if (!dir) return { ok: false, reasons: ["没有对应指令"] };
    if (onlyNone(dir) || (dir.sources.length === 0 && !dir.isBoolean)) {
      return { ok: false, reasons: ["源列表是 'none' 或为空"] };
    }

    var hasNonceOrHash = dir.sources.some(function (s) { return s.kind === "nonce" || s.kind === "hash"; });
    var nonceOk = false;
    var hashOk = false;

    if (opts.nonce) {
      dir.sources.forEach(function (s) {
        if (s.kind === "nonce" && s.value === opts.nonce) {
          nonceOk = true;
          reasons.push("nonce 匹配");
        }
      });
    }
    if (opts.hashes && opts.hashes.length) {
      dir.sources.forEach(function (s) {
        if (s.kind === "hash" && hashesMatch(s, opts.hashes)) {
          hashOk = true;
          reasons.push("hash 匹配（" + s.alg + "）");
        }
      });
    }

    if (nonceOk || hashOk) return { ok: true, reasons: reasons };

    if (hasKeyword(dir, "unsafe-inline")) {
      if (hasNonceOrHash && !opts.attr) {
        reasons.push("写了 'unsafe-inline'，但同指令里的 nonce/hash 会让它失效");
        return { ok: false, reasons: reasons };
      }
      if (opts.attr && hasNonceOrHash && !hasKeyword(dir, "unsafe-hashes") && !hashOk) {
        reasons.push("属性内联通常还需要 'unsafe-hashes' 或匹配的 hash");
        return { ok: false, reasons: reasons };
      }
      reasons.push("'unsafe-inline'");
      return { ok: true, reasons: reasons };
    }

    if (opts.attr && hasKeyword(dir, "unsafe-hashes")) {
      reasons.push("有 'unsafe-hashes'，但提供的 hash 未命中");
    }
    if (hasKeyword(dir, "strict-dynamic") && !nonceOk && !hashOk) {
      reasons.push("'strict-dynamic' 不能单独放行这段内联，需要匹配的 nonce 或 hash");
    }
    if (!reasons.length) reasons.push("没有匹配的 nonce、hash，也没有生效的 'unsafe-inline'");
    return { ok: false, reasons: reasons };
  }

  function allowExternal(dir, url, doc, opts) {
    opts = opts || {};
    var reasons = [];
    if (!dir) return { ok: false, reasons: ["没有对应指令"] };
    if (onlyNone(dir) || (dir.sources.length === 0 && !dir.isBoolean)) {
      return { ok: false, reasons: ["源列表是 'none' 或为空"] };
    }

    var scriptLike = opts.scriptLike;
    var hasNonceOrHash = dir.sources.some(function (s) { return s.kind === "nonce" || s.kind === "hash"; });
    var strict = hasKeyword(dir, "strict-dynamic");

    if (scriptLike && opts.nonce) {
      for (var i = 0; i < dir.sources.length; i++) {
        if (dir.sources[i].kind === "nonce" && dir.sources[i].value === opts.nonce) {
          return { ok: true, reasons: ["nonce 匹配"] };
        }
      }
    }

    if (scriptLike && strict) {
      return {
        ok: false,
        reasons: ["存在 'strict-dynamic' 时，主机/协议白名单对解析器插入的脚本不再生效；需要 nonce/hash，或由已信任脚本动态插入"]
      };
    }

    for (var j = 0; j < dir.sources.length; j++) {
      var hit = matchSource(dir.sources[j], url, doc, opts);
      if (hit.ok) {
        reasons.push("命中 " + (hit.via || dir.sources[j].raw));
        return { ok: true, reasons: reasons };
      }
      if (hit.reason) reasons.push(hit.reason);
    }

    if (hasNonceOrHash && scriptLike && !opts.nonce) {
      reasons.push("指令里有 nonce/hash，但这次检查没有提供匹配的 nonce");
    }
    if (!reasons.length) reasons.push("没有源表达式匹配这个 URL");
    return { ok: false, reasons: reasons };
  }

  function checkAgainstPolicy(policy, req) {
    var wanted = TYPE_TO_DIRECTIVE[req.type] || req.type;
    var eff = effectiveDirective(policy.parsed, wanted);
    var doc = req.document;
    var inline = !!req.inline || req.type === "script-attr" || req.type === "style-attr" || req.urlKind === "inline";
    var scriptLike = wanted.indexOf("script-src") === 0 || (eff && eff.name && eff.name.indexOf("script-src") === 0);
    var attr = req.type === "script-attr" || req.type === "style-attr";

    var out = {
      wanted: wanted,
      used: eff.name,
      fallback: eff.fallback || [],
      missing: !!eff.missing,
      noFallback: !!eff.noFallback,
      allowed: false,
      reasons: [],
      upgraded: false
    };

    if (eff.missing && eff.noFallback) {
      out.allowed = true;
      out.reasons = [wanted + " 未设置且不会回退到 default-src，浏览器按放开处理"];
      return out;
    }
    if (eff.missing) {
      out.allowed = true;
      out.reasons = ["没有 " + wanted + " 也没有可回退的指令，按 CSP 缺省放开"];
      return out;
    }

    var url = req.parsedUrl;
    if (!inline && policy.parsed.map["upgrade-insecure-requests"] && url && url.scheme === "http") {
      var httpsUrl = parseUrl(req.url.replace(/^http:/i, "https:"));
      if (httpsUrl) {
        out.upgraded = true;
        url = httpsUrl;
        out.reasons.push("upgrade-insecure-requests 先把地址改成 https");
      }
    }

    var result;
    if (inline) {
      result = allowInline(eff.dir, {
        nonce: req.nonce,
        hashes: req.hashes,
        attr: attr
      });
    } else {
      if (!url) {
        out.allowed = false;
        out.reasons.push("资源 URL 无法解析");
        return out;
      }
      result = allowExternal(eff.dir, url, doc, {
        nonce: req.nonce,
        scriptLike: scriptLike
      });
    }
    out.allowed = result.ok;
    out.reasons = out.reasons.concat(result.reasons);
    return out;
  }

  function lookAt(text, options) {
    options = options || {};
    var extracted = extractPolicies(text);
    var documentUrl = options.documentUrl || options.docUrl || "";
    var doc = parseUrl(documentUrl);
    var policies = extracted.policies.map(function (p, idx) {
      var parsed = parsePolicy(p.raw);
      return {
        index: idx,
        reportOnly: p.reportOnly,
        source: p.source,
        raw: p.raw,
        parsed: parsed,
        flags: collectFlags(parsed, p.reportOnly)
      };
    });

    var flags = [];
    if (extracted.mode === "headers" && !policies.length) {
      flags.push(flag("warn", "no-csp-header", "这段看起来像 HTTP 头，但没有 Content-Security-Policy 或 Content-Security-Policy-Report-Only。"));
    }
    var hasEnforce = policies.some(function (p) { return !p.reportOnly; });
    var hasRO = policies.some(function (p) { return p.reportOnly; });
    if (hasRO && !hasEnforce) {
      flags.push(flag("warn", "only-report", "只有 Report-Only，没有正式执行的 CSP，浏览器不会拦截。"));
    }
    if (hasRO && hasEnforce) {
      flags.push(flag("info", "both", "同时存在执行策略和 Report-Only。资源必须通过所有执行策略才会放行；Report-Only 只决定是否上报。"));
    }
    if (documentUrl && !doc) {
      flags.push(flag("warn", "bad-doc", "文档 URL 无法解析，'self' 和未写协议的主机源可能判断不准。"));
    }

    policies.forEach(function (p) {
      flags = flags.concat(p.flags);
    });

    var check = null;
    if (options.type) {
      var inline = !!options.inline || options.type === "script-attr" || options.type === "style-attr" || !trim(options.url);
      var req = {
        type: options.type,
        url: options.url || "",
        parsedUrl: inline ? null : parseUrl(options.url),
        nonce: options.nonce ? String(options.nonce) : "",
        hashes: options.hashes || [],
        inline: inline,
        document: doc,
        urlKind: inline ? "inline" : "external"
      };
      if (!inline && options.url && !req.parsedUrl) {
        check = { error: "资源 URL 无法解析。", results: [] };
      } else {
        var results = policies.map(function (p) {
          var r = checkAgainstPolicy(p, req);
          r.reportOnly = p.reportOnly;
          r.source = p.source;
          r.index = p.index;
          return r;
        });
        var enforce = results.filter(function (r) { return !r.reportOnly; });
        var report = results.filter(function (r) { return r.reportOnly; });
        var blocked = enforce.filter(function (r) { return !r.allowed; });
        var wouldReport = report.filter(function (r) { return !r.allowed; });
        check = {
          type: options.type,
          url: options.url || (inline ? "（内联）" : ""),
          inline: inline,
          documentUrl: documentUrl,
          allowed: enforce.length ? blocked.length === 0 : true,
          blockedBy: blocked.length,
          wouldReport: wouldReport.length > 0,
          results: results
        };
        if (!policies.length) {
          check.allowed = true;
          check.note = "没有解析到策略，无法约束这次加载。";
        }
      }
    }

    return {
      mode: extracted.mode,
      document: doc,
      documentUrl: documentUrl,
      policies: policies,
      flags: flags,
      check: check
    };
  }

  function worstLevel(flags) {
    var i, f, worst = "ok";
    for (i = 0; i < flags.length; i++) {
      f = flags[i];
      if (f.level === "bad") return "bad";
      if (f.level === "warn") worst = "warn";
    }
    return worst;
  }

  function toMarkdown(result) {
    var lines = ["# CSP 检查摘要", ""];
    if (result.documentUrl) lines.push("- 文档 URL：`" + result.documentUrl + "`");
    lines.push("- 策略条数：" + result.policies.length);
    var level = worstLevel(result.flags);
    lines.push("- 总体提示：" + (level === "bad" ? "有高风险写法" : level === "warn" ? "有值得注意的缺口" : "未发现明显高风险写法"));
    lines.push("");
    result.policies.forEach(function (p, i) {
      lines.push("## 策略 " + (i + 1) + (p.reportOnly ? "（Report-Only）" : "（执行）"));
      lines.push("");
      lines.push("```");
      lines.push(p.raw);
      lines.push("```");
      lines.push("");
      p.parsed.directives.forEach(function (d) {
        lines.push("- `" + d.name + "`: " + sourceSummary(d));
      });
      lines.push("");
    });
    if (result.flags.length) {
      lines.push("## 提示");
      lines.push("");
      result.flags.forEach(function (f) {
        var tag = f.level === "bad" ? "高" : f.level === "warn" ? "注意" : "说明";
        lines.push("- **" + tag + "** " + f.text);
      });
      lines.push("");
    }
    if (result.check && !result.check.error) {
      lines.push("## 资源检查");
      lines.push("");
      lines.push("- 类型：`" + result.check.type + "`");
      lines.push("- 目标：" + result.check.url);
      lines.push("- 执行策略：" + (result.check.allowed ? "允许" : "拦截"));
      if (result.check.wouldReport) lines.push("- Report-Only：会上报");
      result.check.results.forEach(function (r) {
        lines.push("- 策略 " + (r.index + 1) + (r.reportOnly ? "（仅上报）" : "") + " 用 `" + r.used + "`：" + (r.allowed ? "允许" : "拦截") + " — " + r.reasons.join("；"));
      });
      lines.push("");
    } else if (result.check && result.check.error) {
      lines.push("## 资源检查");
      lines.push("");
      lines.push(result.check.error);
      lines.push("");
    }
    return lines.join("\n");
  }

  return {
    extractPolicies: extractPolicies,
    parsePolicy: parsePolicy,
    parseUrl: parseUrl,
    parseSourceToken: parseSourceToken,
    effectiveDirective: effectiveDirective,
    lookAt: lookAt,
    analyze: lookAt,
    toMarkdown: toMarkdown,
    worstLevel: worstLevel,
    sourceSummary: sourceSummary,
    TYPE_TO_DIRECTIVE: TYPE_TO_DIRECTIVE,
    DIRECTIVE_HELP: DIRECTIVE_HELP
  };
});
