# csp-lab

把 `Content-Security-Policy` 或完整 HTTP 响应头贴进来，在浏览器里拆开指令、标出常见风险，并判断**这次资源加载会不会被拦截**。**纯前端，不上传。**

在线试用：<https://temptation2017.github.io/csp-lab/>

## 做什么

CSP 指令多、回退规则绕，而且 `'unsafe-inline'`、nonce、`strict-dynamic` 会互相影响。`csp-lab` 在本地把策略说明清楚，并可以针对一条具体的脚本、图片、接口或嵌入来源做一次放行判断。

它会：

- 从完整响应头中抽出 `Content-Security-Policy` 和 `Content-Security-Policy-Report-Only`，也可以直接贴策略文本
- 拆出各条指令和源表达式（`'self'`、`'none'`、主机、协议、nonce、hash、`*` 等）
- 按规范处理重复指令（只保留第一次）、大小写、头部折行，以及同一头里用逗号分开的多条策略
- 提示常见缺口和高风险写法：缺少 `default-src` / `object-src` / `base-uri` / `form-action` / `frame-ancestors`，`'unsafe-inline'` / `'unsafe-eval'`，过于宽松的 `*` 或 `https:`，`data:` 当脚本源，以及 nonce/hash 会让 `'unsafe-inline'` 失效等
- 按资源类型做一次检查：走正确的回退链（例如 `script-src-elem` → `script-src` → `default-src`），并说明 `form-action`、`frame-ancestors`、`base-uri` **不会**回退到 `default-src`
- 支持 nonce、内联内容的 SHA-256 / SHA-384 / SHA-512（仅在本机计算）、`upgrade-insecure-requests` 先把 `http` 改成 `https`，以及 `'strict-dynamic'` 对主机白名单的影响
- 多条执行策略必须全部通过才会放行；Report-Only 只决定是否上报
- 一键复制 Markdown 摘要；支持打开或拖入文本文件

全部在本机计算，不会把粘贴内容发到任何服务器。

## 怎么打开

- 打开 GitHub Pages：<https://temptation2017.github.io/csp-lab/>
- 或本地下载后双击 `index.html`，或：

```bash
python3 -m http.server 8080
# 浏览器访问 http://127.0.0.1:8080/
```

无需构建、无需 npm。

可选校验（零依赖，只需 Node.js）：

```bash
node test_csp.js
```

## 怎么用

1. 把响应头或 CSP 策略粘贴到左侧，或把文本文件拖进去。
2. 填写「文档 URL」，用于判断 `'self'` 以及未写协议的主机源。
3. 在「资源检查」里选择类型、填写资源 URL；检查内联脚本或样式时 URL 可留空，需要的话再填 nonce，或把内联文本贴进去自动算 hash。
4. 右侧会列出每条策略的指令、提示，以及这次加载在执行策略和 Report-Only 下的结果。
5. 用示例按钮对比常见写法；要把结论带走，点「复制 Markdown 摘要」。

从浏览器开发者工具复制：Network → 选中文档请求 → Headers → Response Headers，把 `Content-Security-Policy` 一并贴进来即可。

## 示例

下列域名、nonce 和策略都是虚构样本，规则按 CSP Level 3 的常见实现说明。

| 场景 | 结果要点 |
| --- | --- |
| 现代收紧：`default-src 'self'` 加 nonce、`object-src 'none'`、`frame-ancestors 'none'` | 同源脚本放行；提示相对完整 |
| `script-src * 'unsafe-inline' 'unsafe-eval'` | 标出高风险，任意 https 脚本都能执行 |
| 只写了 `script-src 'self'` 和 `img-src https:` | 提示缺 `default-src`、`object-src`、`base-uri`、`form-action`、`frame-ancestors`；`<object>` 会被放开 |
| 执行策略只允许 `'self'`，Report-Only 另外放行合作方 CDN | 合作方脚本会被拦截，但仅上报策略可能不会报警 |
| `'nonce-…' 'strict-dynamic'` 再写 CDN 主机 | 带正确 nonce 的脚本放行；只靠主机名的解析器插入脚本不会放行 |
| `script-src 'self' 'unsafe-inline' 'nonce-abc'` 检查内联脚本 | `'unsafe-inline'` 被 nonce 废掉，未带匹配 nonce 时拦截 |
| `frame-ancestors 'self'`，嵌入来源是兄弟站点 | 不允许被该站点嵌入 |
| `img-src https:` 且开启 `upgrade-insecure-requests`，资源是 `http://` | 先升级成 https，再按 `https:` 放行 |

## 限制与后续可改进点

- 这是规则说明器，不会向真实站点发请求，也不读取浏览器里已经生效的 CSP。
- 不模拟「由已信任脚本动态插入」的完整 `'strict-dynamic'` 传播，也不区分 parser-inserted 与非 parser-inserted 的全部细节。
- 不实现 sandbox 标志组合、Trusted Types 的运行时策略校验、Reporting API 是否真的配置成功，也不解析 `hash-and-nonce` 之外的 SRI。
- 主机匹配不处理 IDN 全部边角、重定向后再检查、也没有完整的 CSP navigation 与 prefetch 特殊规则。
- 逗号分隔多条策略按「引号外的逗号」切开；若源表达式里出现未加引号的逗号，可能切分不准。
- 可改进：对照两条策略的差异、导入 HTML 里的 `<meta http-equiv>`、按页面上的具体标签批量检查。
- `test_csp.js` 覆盖了头解析、指令回退、`'self'` / 主机通配 / 路径前缀、nonce 与 hash、`'unsafe-inline'` 失效、`strict-dynamic`、`upgrade-insecure-requests`、多策略 AND，以及 Report-Only 不拦截等用例（可选，零依赖）。

## 许可

MIT。详见 [LICENSE](LICENSE)。
