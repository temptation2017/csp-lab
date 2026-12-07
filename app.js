"use strict";

(function () {
  var el = function (id) { return document.getElementById(id); };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function val(id) {
    return el(id).value;
  }

  function setHidden(node, hidden) {
    if (!node) return;
    node.hidden = !!hidden;
  }

  function bytesToBase64(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function hashInline(alg, text) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    var name = alg === "sha384" ? "SHA-384" : alg === "sha512" ? "SHA-512" : "SHA-256";
    var data = new TextEncoder().encode(text);
    return crypto.subtle.digest(name, data).then(function (buf) {
      return alg + "-" + bytesToBase64(new Uint8Array(buf));
    }).catch(function () { return null; });
  }

  function allHashes(text) {
    if (!trim(text)) return Promise.resolve([]);
    return Promise.all(["sha256", "sha384", "sha512"].map(function (alg) {
      return hashInline(alg, text);
    })).then(function (list) {
      return list.filter(Boolean);
    });
  }

  function trim(s) {
    return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
  }

  function applySample(key) {
    var s = CSP_SAMPLES[key];
    if (!s) return;
    el("input").value = s.text;
    el("documentUrl").value = s.documentUrl || "";
    el("resType").value = s.type || "script";
    el("resUrl").value = s.url || "";
    el("nonce").value = s.nonce || "";
    el("inlineBody").value = s.inlineBody || "";
    render();
  }

  function levelLabel(level) {
    if (level === "bad") return "高";
    if (level === "warn") return "注意";
    return "说明";
  }

  function renderFlags(flags) {
    if (!flags.length) return "<p class=\"muted\">没有额外提示。</p>";
    return flags.map(function (f) {
      return "<div class=\"flag " + f.level + "\"><span class=\"tag\">" + levelLabel(f.level) + "</span> " + escapeHtml(f.text) + "</div>";
    }).join("");
  }

  function renderDirectives(policy) {
    return policy.parsed.directives.map(function (d) {
      var help = CspLab.DIRECTIVE_HELP[d.name] || "";
      return "<div class=\"dir\"><div class=\"dir-name\">" + escapeHtml(d.name) + "</div>" +
        "<div class=\"dir-src\">" + escapeHtml(CspLab.sourceSummary(d)) + "</div>" +
        (help ? "<div class=\"dir-help\">" + escapeHtml(help) + "</div>" : "") +
        "</div>";
    }).join("");
  }

  function renderCheck(check) {
    if (!check) return "";
    if (check.error) return "<div class=\"flag bad\">" + escapeHtml(check.error) + "</div>";
    if (check.note && !check.results.length) {
      return "<div class=\"flag warn\">" + escapeHtml(check.note) + "</div>";
    }
    var verdict = check.allowed ? "允许" : "拦截";
    var cls = check.allowed ? (check.wouldReport ? "warn" : "ok") : "bad";
    var extra = "";
    if (check.allowed && check.wouldReport) extra = "（执行策略放行，但 Report-Only 会上报）";
    var rows = check.results.map(function (r) {
      var title = "策略 " + (r.index + 1) + (r.reportOnly ? "（仅上报）" : "（执行）");
      var used = "使用 " + r.used;
      if (r.fallback && r.fallback.length) used += "（经 " + r.fallback.join(" → ") + " 回退）";
      return "<div class=\"check-row " + (r.allowed ? "ok" : "bad") + "\">" +
        "<div><b>" + escapeHtml(title) + "</b> " + (r.allowed ? "允许" : "拦截") + "</div>" +
        "<div class=\"muted\">" + escapeHtml(used) + "</div>" +
        "<ul>" + r.reasons.map(function (x) { return "<li>" + escapeHtml(x) + "</li>"; }).join("") + "</ul>" +
        "</div>";
    }).join("");
    return "<div class=\"verdict " + cls + "\">资源检查：" + verdict + extra + "</div>" + rows;
  }

  function renderResult(result) {
    var worst = CspLab.worstLevel(result.flags);
    var pills = [];
    pills.push("<span class=\"pill\">策略 <b>" + result.policies.length + "</b></span>");
    pills.push("<span class=\"pill " + worst + "\">提示 <b>" + result.flags.length + "</b></span>");
    if (result.check && !result.check.error) {
      pills.push("<span class=\"pill " + (result.check.allowed ? "ok" : "bad") + "\">执行 <b>" + (result.check.allowed ? "允许" : "拦截") + "</b></span>");
      if (result.check.wouldReport) pills.push("<span class=\"pill warn\">仅上报 <b>会记录</b></span>");
    }
    el("summary").innerHTML = pills.join(" ");

    var html = "";
    if (!result.policies.length) {
      html += renderFlags(result.flags);
    } else {
      result.policies.forEach(function (p, i) {
        html += "<section class=\"policy\"><h2>策略 " + (i + 1) + (p.reportOnly ? "（Report-Only）" : "（执行）") + "</h2>";
        html += "<pre class=\"raw\">" + escapeHtml(p.raw) + "</pre>";
        html += "<div class=\"dirs\">" + renderDirectives(p) + "</div></section>";
      });
      html += "<h2>提示</h2>" + renderFlags(result.flags);
    }
    if (result.check) {
      html += "<h2>资源检查</h2>" + renderCheck(result.check);
    }
    el("detail").innerHTML = html;
  }

  function optionsFromForm(hashes) {
    var opts = {
      documentUrl: val("documentUrl"),
      type: val("resType"),
      url: val("resUrl"),
      nonce: val("nonce")
    };
    if (hashes && hashes.length) opts.hashes = hashes;
    return opts;
  }

  function render() {
    var text = val("input");
    var err = el("error");
    setHidden(err, true);
    err.textContent = "";
    var inlineBody = val("inlineBody");

    function finish(hashes) {
      var result = CspLab.lookAt(text, optionsFromForm(hashes));
      window.__cspResult = result;
      if (hashes && hashes.length) {
        el("hashOut").textContent = "这段内联内容的 hash：\n" + hashes.map(function (h) { return "'" + h + "'"; }).join("\n");
        setHidden(el("hashOut"), false);
      } else {
        el("hashOut").textContent = "";
        setHidden(el("hashOut"), true);
      }
      renderResult(result);
    }

    var needHash = !!trim(inlineBody);
    if (needHash) {
      allHashes(inlineBody).then(finish).catch(function (e) {
        err.textContent = "计算 hash 失败：" + (e && e.message ? e.message : String(e));
        setHidden(err, false);
        finish([]);
      });
    } else {
      finish([]);
    }
  }

  function copyMarkdown() {
    var result = window.__cspResult;
    if (!result) render();
    result = window.__cspResult;
    if (!result || !navigator.clipboard) return;
    navigator.clipboard.writeText(CspLab.toMarkdown(result)).then(function () {
      el("status").textContent = "已复制 Markdown 摘要。";
    }).catch(function () {
      el("status").textContent = "复制失败，请手动选择结果区。";
    });
  }

  function loadFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      el("input").value = String(reader.result || "");
      render();
    };
    reader.readAsText(file);
  }

  document.querySelectorAll("[data-sample]").forEach(function (btn) {
    btn.addEventListener("click", function () { applySample(btn.getAttribute("data-sample")); });
  });
  ["input", "documentUrl", "resType", "resUrl", "nonce", "inlineBody"].forEach(function (id) {
    el(id).addEventListener("input", render);
    el(id).addEventListener("change", render);
  });
  el("copy").addEventListener("click", copyMarkdown);
  el("clear").addEventListener("click", function () {
    el("input").value = "";
    el("nonce").value = "";
    el("inlineBody").value = "";
    el("resUrl").value = "";
    render();
  });
  el("file").addEventListener("change", function (ev) {
    var f = ev.target.files && ev.target.files[0];
    loadFile(f);
    ev.target.value = "";
  });

  var drop = el("drop");
  ["dragenter", "dragover"].forEach(function (name) {
    drop.addEventListener(name, function (ev) {
      ev.preventDefault();
      drop.classList.add("over");
    });
  });
  ["dragleave", "drop"].forEach(function (name) {
    drop.addEventListener(name, function (ev) {
      ev.preventDefault();
      drop.classList.remove("over");
    });
  });
  drop.addEventListener("drop", function (ev) {
    var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    loadFile(f);
  });

  applySample("tight");
})();
