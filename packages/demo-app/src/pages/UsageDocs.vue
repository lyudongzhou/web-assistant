<template>
  <!-- @description Web-MCP 完整用法指南（聚焦用法 B 宿主直连）：涵盖包安装、老项目 4 步零侵入改造、新项目 AI-Native 规范、Manifest v2 与 rules 文档结构、wc-analyze 自动化分析工具、Agent Server 部署与公网防刷、常见排查；支持 AI 精准聚焦到指定章节 -->
  <div class="docs-shell">
    <!-- 左侧吸顶目录 -->
    <aside class="docs-toc" aria-label="用法指南目录">
      <div class="toc-head">
        <span class="toc-badge">02 · 用法指南</span>
        <strong>宿主直连完整手册</strong>
        <p>聚焦 Vue 宿主接入与生产部署</p>
      </div>

      <nav class="toc-nav">
        <button
          v-for="sec in SECTIONS"
          :key="sec.id"
          type="button"
          class="toc-item"
          :class="{ active: activeSection === sec.id }"
          @click="jumpToSection(sec.id)"
        >
          <span class="toc-num">{{ sec.num }}</span>
          <span>{{ sec.title }}</span>
        </button>
      </nav>

      <div class="toc-foot">
        <button v-if="focusedSection !== 'all'" type="button" class="toc-reset" @click="resetView()">
          显示全部 {{ SECTIONS.length }} 个章节
        </button>
        <RouterLink class="toc-go" :to="{ name: 'Home' }">去首页体验双形态 Demo →</RouterLink>
      </div>
    </aside>

    <!-- 右侧详尽文档正文 -->
    <div class="docs-main">
      <header class="docs-hero">
        <h1>WebAssistant 工程接入与部署指南</h1>
        <p>
          这份手册覆盖从安装依赖、老项目零重构接入、新项目 AI-Native 规范，到 <code>manifest.json</code> 结构、<code>wc-analyze</code> 自动化分析与生产部署防刷的全部细节。
        </p>
      </header>

      <div v-if="focusedSection !== 'all'" class="focus-banner">
        <span class="focus-tag">AI 聚焦章节</span>
        <span>当前仅展示「{{ focusedSectionTitle }}」，隐藏其余章节</span>
        <button type="button" class="focus-reset" @click="resetView()">展开完整手册</button>
      </div>

      <!-- 1. 安装与包生态 -->
      <section v-if="showSection('packages')" id="sec-packages" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">01</span>
          <div>
            <h2>包生态与安装</h2>
            <p>前端只需接入运行时与悬浮窗；Agent 既可以用本地 MCP / CLI（无需后端），也可以部署无状态 <code>agent-server</code> 提供在线对话。</p>
          </div>
        </div>

        <div class="pkg-table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>包名</th>
                <th>运行位置</th>
                <th>职责</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>@webassistant/wc-runtime-vue</code></td>
                <td>前端业务项目</td>
                <td>Vue 宿主运行时桥接（<code>createVueHostRuntimeBinding</code>），兼容 <code>vue-router</code> v4/v5 及自定义路由适配器</td>
              </tr>
              <tr>
                <td><code>@webassistant/mcp-browser</code></td>
                <td>前端业务项目</td>
                <td>浏览器端 MCP 能力层：管理精简索引、按页切片懒加载、页面观察缓冲与本地 WebSocket 桥</td>
              </tr>
              <tr>
                <td><code>@webassistant/chat-client</code></td>
                <td>前端业务项目</td>
                <td>开箱即用的 <code>&lt;HostAssistantDock&gt;</code>，支持在线对话与本地 Agent 接入（<code>agent-provider="server | local | both"</code>）</td>
              </tr>
              <tr>
                <td><code>@webassistant/analyzer</code></td>
                <td>前端 devDep / CLI</td>
                <td>提供 <code>wc-analyze</code> 命令，从 Vue 源码自动提取方法签名与参数 Schema，输出 <code>manifest.json</code> 与按页切片 <code>pages/*.json</code></td>
              </tr>
              <tr>
                <td><code>@webassistant/mcp-server</code></td>
                <td>用户本机（可选）</td>
                <td>提供标准 MCP（<code>webassistant-mcp</code>）与命令行工具（<code>wa</code>），供 Cursor、Claude Desktop、Claude Code 等本地 Agent 接入页面</td>
              </tr>
              <tr>
                <td><code>agent-server</code></td>
                <td>独立后端（可选）</td>
                <td>提供网页内在线对话服务，带 <code>--no-manifest</code> 启动后可同时服务多个业务站点</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>在现有 Vue 3 项目中安装前端依赖</span>
            <button type="button" class="copy-btn" @click="copyCode('pkg-install', CODE.pkgInstall)">
              {{ copiedKey === 'pkg-install' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.pkgInstall }}</code></pre>
        </div>
      </section>

      <!-- 2. 老项目接入步骤 -->
      <section v-if="showSection('legacy')" id="sec-legacy" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">02</span>
          <div>
            <h2>老项目接入：6 步完成改造</h2>
            <p>保留原有左侧菜单和原生 <code>&lt;el-dialog&gt;</code> / <code>&lt;el-drawer&gt;</code>，按下面步骤即可接入跨页导航与弹窗预填。</p>
          </div>
        </div>

        <div class="step-grid">
          <div class="step-box">
            <strong>Step 1 · 装包并引入 Dock 样式</strong>
            <p>安装前端包后，在 <code>src/main.ts</code> 引入 <code>@webassistant/chat-client/style.css</code>。</p>
          </div>
          <div class="step-box">
            <strong>Step 2 · 配置 Vite 代理 <code>/ws</code>（可选）</strong>
            <p>需要网页内在线对话时，在 <code>vite.config.ts</code> 将 <code>/ws</code> 转发到 <code>agent-server</code>；仅用本地 Agent（<code>agent-provider="local"</code>）可跳过。</p>
          </div>
          <div class="step-box">
            <strong>Step 3 · 挂载 <code>&lt;HostAssistantDock&gt;</code></strong>
            <p>新建 <code>AssistantDock.vue</code>，将 <code>router</code> 和 <code>app</code> 交给 <code>createVueHostRuntimeBinding</code>，再挂载到 <code>App.vue</code>。</p>
          </div>
          <div class="step-box">
            <strong>Step 4 · 页面 <code>defineExpose</code> + 上报数据</strong>
            <p>在业务页暴露筛选、打开弹窗等方法并补充 TS 类型和注释，保存/提交按钮保持由用户手动点击。</p>
          </div>
          <div class="step-box">
            <strong>Step 5 · 写 <code>wc.pages.json</code> 并跑 <code>wc-analyze</code></strong>
            <p>登记页面路径与业务规则，运行分析脚本生成 <code>public/wc/manifest.json</code> 和 <code>pages/*.json</code>。</p>
          </div>
          <div class="step-box">
            <strong>Step 6 · 连接本地 Agent 或启动在线服务端</strong>
            <p>本地接入：配置 <code>@webassistant/mcp-server</code>（或 <code>wa listen</code>）并在页面 Dock 点击「连接本地 Agent」；在线对话：启动 <code>agent-server --no-manifest</code>。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 1：在 src/main.ts 引入 Dock 样式（必需）</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-main', CODE.legacyMain)">
              {{ copiedKey === 'legacy-main' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyMain }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 2：在 vite.config.ts 配置 /ws WebSocket 代理</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-vite', CODE.legacyVite)">
              {{ copiedKey === 'legacy-vite' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyVite }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 3：完整可运行的 AssistantDock.vue（含 Router 桥接与 App.vue 挂载）</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-dock', CODE.legacyDock)">
              {{ copiedKey === 'legacy-dock' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyDock }}</code></pre>
        </div>

        <div class="pkg-table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>&lt;HostAssistantDock&gt; 常用 Prop / 方法</th>
                <th>说明与推荐值</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>:create-runtime</code>（必填）</td>
                <td>由 <code>createVueHostRuntimeBinding({ router, app, services })</code> 返回，用于接管宿主路由与页面方法调用</td>
              </tr>
              <tr>
                <td><code>agent-provider</code></td>
                <td><code>"server"</code>（仅在线对话）| <code>"local"</code>（仅本地 Agent）| <code>"both"</code>（同时支持，连接本地 Agent 后自动最小化为胶囊）</td>
              </tr>
              <tr>
                <td><code>ws-base</code></td>
                <td>在线对话 WebSocket 地址，本地开发填 <code>"/ws"</code>，生产填 <code>"wss://你的后端域名/ws"</code>（<code>local</code> 模式可省略）</td>
              </tr>
              <tr>
                <td><code>layout</code> / <code>placement</code></td>
                <td><code>"dock"</code>（可拖拽右下角悬浮窗，默认）或 <code>"sidebar"</code>（右侧固定侧栏）；悬浮窗位置支持 <code>bottom-right</code> / <code>bottom-left</code></td>
              </tr>
              <tr>
                <td><code>:default-open</code> / <code>:suggestions</code></td>
                <td>首屏是否默认展开（老项目建议 <code>false</code> 不遮挡页面）；<code>suggestions</code> 传入 3~4 句业务快捷引导语</td>
              </tr>
              <tr>
                <td><code>dockRef.value.sendPrompt(text)</code></td>
                <td>组件实例暴露的方法：点击页面任意按钮时可自动展开 Dock 并替用户发出一条指令</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 4：老页面零侵入暴露原生弹窗 + 上报数据（CampaignCenter.vue）</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-expose', CODE.legacyExpose)">
              {{ copiedKey === 'legacy-expose' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyExpose }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 5 &amp; 6：生成 manifest.json 并启动本地联调</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-run', CODE.legacyRun)">
              {{ copiedKey === 'legacy-run' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyRun }}</code></pre>
        </div>
      </section>

      <!-- 3. 前端 MCP 类型区别与用法 -->
      <section v-if="showSection('new-spec')" id="sec-new-spec" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">03</span>
          <div>
            <h2>前端 MCP 的类型区别与使用方式</h2>
            <p>页面不是一整块黑盒，而是由外壳（Shell）、主舞台（Stage）与并发浮层（Overlay）三类前端 MCP 组合而成，再通过注意力焦点（Focus）协同。</p>
          </div>
        </div>

        <div class="pkg-table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>类型</th>
                <th>范围与数量</th>
                <th>适用场景</th>
                <th>怎么接入与使用</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Shell MCP</strong><br /><code>外壳级 · 全局</code></td>
                <td>全局常驻（1 个），不随路由切换销毁</td>
                <td>切换布局模式（温和/颠覆）、全局换肤、打开全局工具浮层（如外观定制）</td>
                <td>在 <code>wc.pages.json</code> 配置 <code>shell.component</code>（如 <code>AppShell.vue</code>）集中 <code>defineExpose</code>，并在 <code>createVueHostRuntimeBinding({ shellMethods })</code> 注册一次，全站任意页面自动生效</td>
              </tr>
              <tr>
                <td><strong>Stage MCP</strong><br /><code>主舞台 · 路由级</code></td>
                <td>对应 <code>vue-router</code> 当前页面（同时 1 个）</td>
                <td>常规业务列表/大屏页的筛选、分页、按需去噪，以及老项目的原生弹窗/抽屉预填</td>
                <td>登记进 <code>wc.pages.json</code> 的 <code>pages[]</code>，页内用 <code>defineExpose</code> 暴露方法，可选配页面专属 <code>pages[].rules</code>（<code>.md</code>）和 <code>apiBus.report</code></td>
              </tr>
              <tr>
                <td><strong>Overlay MCP</strong><br /><code>子浮层 · 原子级</code></td>
                <td>独立无外壳组件（同时 0 ~ N 个并发）</td>
                <td>不离开当前主舞台，旁侧同时打开多个高频表单/配置卡（改价、售后、建活动、外观定制）</td>
                <td>写纯内容 Vue 组件（不包 <code>&lt;el-dialog&gt;</code>），调用 <code>registerOverlayRenderer(kind, Comp)</code> 注册，由 <code>openOverlay</code> / <code>updateOverlay</code> / <code>closeOverlay</code> 驱动</td>
              </tr>
              <tr>
                <td><strong>Attention Focus</strong><br /><code>注意力焦点协议</code></td>
                <td>指向 <code>stage</code> / <code>ov-x</code> / <code>global</code></td>
                <td>解决多浮层并排时，用户说「把这个改一下」到底改哪一个的歧义</td>
                <td>浮层 <code>@mousedown</code> 调 <code>setFocus(ov.instanceId)</code>，主舞台调 <code>setFocus('stage')</code>，随 <code>active-mcp-tree</code> 上报并与 Dock 的 <code>#focus</code> 插槽双向同步</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="step-grid">
          <div class="step-box">
            <strong>什么时候只用 Stage MCP？（老项目温和升级）</strong>
            <p>已有成熟路由和原生弹窗时，只做 Stage MCP 即可：不拆弹窗外壳、不引 <code>OverlayHost</code>，靠 <code>render(tag)</code> 跳页 + <code>call_page_method</code> 预填原生弹窗。</p>
          </div>
          <div class="step-box">
            <strong>什么时候组合 Shell + Stage + Overlay？</strong>
            <p>需要一边看总览/列表、一边并排处理多个任务，或需要全局换肤/切换布局时，再把高频弹窗抽成 Overlay MCP，并把全局控制抽成 Shell MCP。</p>
          </div>
        </div>

        <ol class="norm-list">
          <li>
            <strong>Overlay MCP 保持容器解套</strong>
            <p>浮层组件只负责表单内容，不自带 <code>&lt;el-dialog&gt;</code> 外壳，统一由 <code>OverlayHost</code> 提供拖拽、最小化、最大化与焦点高亮。</p>
          </li>
          <li>
            <strong>Stage MCP 暴露去噪方法</strong>
            <p>信息密集的总览页与宽表页，建议暴露 <code>focusModules(ids)</code>、<code>focusLowStock({ columns })</code> 与 <code>resetView()</code>，让 AI 按需隐藏无关区域。</p>
          </li>
          <li>
            <strong>状态统一走 Active MCP Tree 上报</strong>
            <p>路由切换、模式切换、浮层增删改或切换焦点时，统一调用 <code>reportData('active-mcp-tree', ...)</code>，确保 Agent 看到的永远是当前屏幕现场。</p>
          </li>
          <li>
            <strong>写操作遵循「AI 预填 + 人工确认」</strong>
            <p>无论 Stage 原生弹窗还是 Overlay 浮层，暴露给 AI 的方法只做打开与预填，不直接提交写库接口，最终提交由用户点击确认按钮。</p>
          </li>
        </ol>

        <div class="code-block">
          <div class="code-head">
            <span>自定义全局 Shell MCP（只配一处，任意页面均可直接调用）</span>
            <button type="button" class="copy-btn" @click="copyCode('custom-shell', CODE.customShell)">
              {{ copiedKey === 'custom-shell' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.customShell }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>标准状态上报格式：Active MCP Tree（overlayStore.ts）</span>
            <button type="button" class="copy-btn" @click="copyCode('spec-tree', CODE.specTree)">
              {{ copiedKey === 'spec-tree' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.specTree }}</code></pre>
        </div>
      </section>

      <!-- 4. MCP 清单与文档结构 -->
      <section v-if="showSection('manifest')" id="sec-manifest" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">04</span>
          <div>
            <h2>MCP 清单与文档结构</h2>
            <p>整个系统只依赖 3 份声明式文件：入口配置 <code>wc.pages.json</code>、业务规则 <code>rules/domain.md</code>，以及自动生成的 <code>manifest.json</code> v2。</p>
          </div>
        </div>

        <div class="spec-grid">
          <div class="step-box">
            <strong>内置方法执行策略（<code>@wa-policy</code>）</strong>
            <p>
              在 <code>defineExpose</code> 方法的 JSDoc 中用 <code>@wa-policy</code> 标注执行权限：
              <code>read</code>（只读查询）、<code>auto</code>（允许自动执行/批量调用）、<code>confirm</code>（仅预填，必须停下由用户在页面人工确认）。
            </p>
          </div>
          <div class="step-box">
            <strong>可扩展策略注册表（<code>wc.pages.json</code>）</strong>
            <p>
              在 <code>wc.pages.json</code> 的 <code>policies</code> 中可覆盖或新增自定义策略，集中定义 UI 徽章、给 Agent 的提示词解释（<code>prompt</code>）与返回兜底提醒；老页面也可通过 <code>methodPolicies</code> 在配置层批量标注。
            </p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>① 入口配置文件：wc.pages.json</span>
            <button type="button" class="copy-btn" @click="copyCode('doc-pages', CODE.docPages)">
              {{ copiedKey === 'doc-pages' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.docPages }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>② 业务规则文档：rules/domain.md（注入 Agent 系统指令）</span>
            <button type="button" class="copy-btn" @click="copyCode('doc-rules', CODE.docRules)">
              {{ copiedKey === 'doc-rules' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.docRules }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>③ 自动生成的清单产物：public/wc/manifest.json（v2）</span>
            <button type="button" class="copy-btn" @click="copyCode('doc-manifest', CODE.docManifest)">
              {{ copiedKey === 'doc-manifest' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.docManifest }}</code></pre>
        </div>
      </section>

      <!-- 5. 自动化分析工具 -->
      <section v-if="showSection('analyzer')" id="sec-analyzer" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">05</span>
          <div>
            <h2>自动化分析工具（@webassistant/analyzer）</h2>
            <p>不需要手写冗长的 OpenAI Function / MCP JSON Schema——<code>wc-analyze</code> 会直接从你的 Vue 源码自动抽取并补全语义。</p>
          </div>
        </div>

        <div class="pipeline">
          <div class="pipe-step">
            <span class="pipe-k">阶段 1 · 静态 AST 解析</span>
            <p>读取 <code>wc.pages.json</code>，用 TypeScript Compiler API 解析每个 Vue SFC 的 <code>defineExpose</code>、参数类型签名、返回值结构、JSDoc 注释与模板 <code>@description</code>。</p>
          </div>
          <div class="pipe-step">
            <span class="pipe-k">阶段 2 · LLM 语义增强</span>
            <p>在配置了 <code>DEEPSEEK_API_KEY</code> 时，自动为每个页面生成高质量中文 <code>description</code>、检索 <code>keywords</code> 与 <code>exampleQueries</code>，显著提升 Agent 路由召回准确率。</p>
          </div>
          <div class="pipe-step">
            <span class="pipe-k">阶段 3 · 合并业务规则</span>
            <p>把 <code>rules/*.md</code> 打包进同一份 <code>manifest.json</code>，前后端只需同步这唯一一份 JSON 文件。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>在 package.json 中配置分析脚本（改完页面 expose 后重新执行）</span>
            <button type="button" class="copy-btn" @click="copyCode('analyzer-cmd', CODE.analyzerCmd)">
              {{ copiedKey === 'analyzer-cmd' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.analyzerCmd }}</code></pre>
        </div>
      </section>

      <!-- 6. 本地 Agent 接入与服务端部署 -->
      <section v-if="showSection('deploy')" id="sec-deploy" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">06</span>
          <div>
            <h2>本地 Agent 接入与服务端部署</h2>
            <p>你可以直接用本地 Agent（Cursor / Claude / Codex）连接业务页面，也可以部署无状态 <code>agent-server</code> 提供网页内在线对话。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>① 本地 Agent · MCP 方式（Cursor / Claude Desktop / Claude Code）</span>
            <button type="button" class="copy-btn" @click="copyCode('local-mcp', CODE.localMcp)">
              {{ copiedKey === 'local-mcp' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.localMcp }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>② 本地 Agent · CLI 方式（搭配 Skill 在终端直接调用）</span>
            <button type="button" class="copy-btn" @click="copyCode('local-cli', CODE.localCli)">
              {{ copiedKey === 'local-cli' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.localCli }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>③ 在线对话 · 启动无状态 agent-server</span>
            <button type="button" class="copy-btn" @click="copyCode('deploy-dev', CODE.deployDev)">
              {{ copiedKey === 'deploy-dev' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.deployDev }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>④ 生产环境变量与公网防刷（.env.deploy）</span>
            <button type="button" class="copy-btn" @click="copyCode('deploy-env', CODE.deployEnv)">
              {{ copiedKey === 'deploy-env' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.deployEnv }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>⑤ Nginx 反向代理配置（/ws 升级 + 限流 + /health）</span>
            <button type="button" class="copy-btn" @click="copyCode('deploy-nginx', CODE.deployNginx)">
              {{ copiedKey === 'deploy-nginx' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.deployNginx }}</code></pre>
        </div>
      </section>

      <!-- 7. 接入检查清单与常见排查 -->
      <section v-if="showSection('troubleshoot')" id="sec-troubleshoot" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">07</span>
          <div>
            <h2>常见排查</h2>
            <p>接入和联调过程中最常见的问题及处理方式。</p>
          </div>
        </div>

        <div class="faq-list">
          <div class="faq-item">
            <strong>1. 点击「连接本地 Agent」提示未检测到监听服务？</strong>
            <p>本地接入采用按需监听：MCP 方式需先让 Agent 调用 <code>start_listening</code>，CLI 方式需先运行 <code>wa listen</code>，再回到页面 Dock 点击「连接本地 Agent」。</p>
          </div>
          <div class="faq-item">
            <strong>2. 客户端报 MCP 初始化超时（initialize timeout）？</strong>
            <p>首次用 <code>npx</code> 下载包可能超过 10 秒。建议全局安装 <code>npm i -g @webassistant/mcp-server</code>，然后在 MCP 配置里直接把 <code>command</code> 写为 <code>"webassistant-mcp"</code>。</p>
          </div>
          <div class="faq-item">
            <strong>3. 改了页面的 <code>defineExpose</code> 但 Agent 还是调旧方法？</strong>
            <p>重新执行 <code>pnpm analyze</code> 刷新 <code>public/wc/manifest.json</code> 与 <code>pages/*.json</code>，刷新浏览器页面后新方法会立即生效。</p>
          </div>
          <div class="faq-item">
            <strong>4. 在线对话 WebSocket 报 403 或 60 秒断开？</strong>
            <p>403 通常是 <code>WS_ALLOWED_ORIGINS</code> 未包含当前前端域名；60 秒断开请在 Nginx <code>/ws</code> 中将 <code>proxy_read_timeout</code> 设为 <code>300s</code> 以上并带上 <code>Upgrade</code> / <code>Connection</code> 头。</p>
          </div>
          <div class="faq-item">
            <strong>5. 老项目路由没写 <code>name</code>，或移动端未使用 <code>vue-router</code>？</strong>
            <p><code>@webassistant/wc-runtime-vue</code> 支持 <code>vue-router</code> v4/v5，无 <code>name</code> 路由会自动按 <code>path</code> 匹配；非 <code>vue-router</code> 项目可传入自定义 <code>routerAdapter</code> 与 <code>createPageExposeRegistry()</code>。</p>
          </div>
        </div>
      </section>

      <!-- 8. 样式定制与无头扩展 -->
      <section v-if="showSection('customize')" id="sec-customize" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">08</span>
          <div>
            <h2>样式定制与无头扩展（Dock 与浮层）</h2>
            <p>
              无论是想让助手窗口贴合你的企业品牌色，还是用 Ant Design / Tailwind 重写气泡与浮层，都按「换肤 → 插槽 → 无头重写」三层渐进开放。
            </p>
          </div>
        </div>

        <div class="focus-banner">
          <span class="focus-tag">实时体验</span>
          <span>点击右侧按钮立刻切换 Dock（<code>--wa-*</code>）与浮层（<code>--ov-*</code>）主题、圆角与宽度，并一键复制 CSS。</span>
          <button type="button" class="focus-reset" @click="openThemeCustomizer()">打开外观定制浮层 →</button>
        </div>

        <div class="pipeline">
          <div class="pipe-step">
            <span class="pipe-k">L1 · CSS Design Tokens</span>
            <p>覆写 <code>--wa-primary</code>、<code>--wa-panel-bg</code>、<code>--wa-head-bg</code>、<code>--wa-radius-lg</code>、<code>--wa-dock-width</code> 等变量即可直接换肤。</p>
          </div>
          <div class="pipe-step">
            <span class="pipe-k">L2 · Props &amp; Slots</span>
            <p>通过 <code>layout="dock | sidebar"</code>、<code>placement</code> 切换停靠形态，通过 <code>#focus</code> / <code>#status</code> 插槽嵌入宿主业务条。</p>
          </div>
          <div class="pipe-step">
            <span class="pipe-k">L3 · Headless Hook</span>
            <p>直接调 <code>useWebAssistant()</code> + 独立子组件，把 AI 放进 Cmd+K 命令面板、顶部搜索框或完全自定义气泡。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>① L1 覆写 CSS Token（Dock + 浮层联动换肤）</span>
            <button type="button" class="copy-btn" @click="copyCode('custom-tokens', CODE.customTokens)">
              {{ copiedKey === 'custom-tokens' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.customTokens }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>② L3 无头模式：用 useWebAssistant() 自己画 UI（零绑定内置 Dock）</span>
            <button type="button" class="copy-btn" @click="copyCode('custom-headless', CODE.customHeadless)">
              {{ copiedKey === 'custom-headless' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.customHeadless }}</code></pre>
        </div>

        <div class="step-box">
          <strong>③ 改浮层样式 &amp; 插件化扩展新浮层（Overlay）</strong>
          <p>
            子 MCP 浮层（<code>OverlayHost.vue</code>）本身就是宿主业务组件，框架只约定状态上报协议，不锁死任何 UI 库。
            你可以直接覆写 <code>--ov-*</code> 皮肤变量，或调用 <code>registerOverlayRenderer(kind, Component)</code> 无侵入注册新的业务浮层类型：
          </p>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>插件化注册自定义子 MCP 浮层渲染器（overlayRegistry.ts）</span>
            <button type="button" class="copy-btn" @click="copyCode('custom-overlay', CODE.customOverlay)">
              {{ copiedKey === 'custom-overlay' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.customOverlay }}</code></pre>
        </div>
      </section>

      <footer class="next-bar">
        <div>
          <strong>文档看完了？</strong>
          <span>直接体验基于开源项目 ezBookkeeping 改造的双形态在线演示，对比保守升级与颠覆重构。</span>
        </div>
        <div class="next-actions">
          <a
            class="next-btn"
            href="http://47.98.173.30:8088/desktop.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            保守升级 Demo ↗
          </a>
          <a
            class="next-btn primary"
            href="http://47.98.173.30:8088/ai.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            颠覆重构 Demo ↗
          </a>
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { openThemeCustomizer } from '../stores/themeStore'

export type DocSectionId =
  | 'all'
  | 'packages'
  | 'legacy'
  | 'new-spec'
  | 'manifest'
  | 'analyzer'
  | 'deploy'
  | 'troubleshoot'
  | 'customize'

const SECTIONS: { id: Exclude<DocSectionId, 'all'>; num: string; title: string }[] = [
  { id: 'packages', num: '01', title: '包生态与安装' },
  { id: 'legacy', num: '02', title: '老项目接入步骤' },
  { id: 'new-spec', num: '03', title: 'MCP 类型区别与用法' },
  { id: 'manifest', num: '04', title: 'MCP 清单与文档结构' },
  { id: 'analyzer', num: '05', title: '自动化分析工具' },
  { id: 'deploy', num: '06', title: '本地接入与服务端部署' },
  { id: 'troubleshoot', num: '07', title: '常见排查' },
  { id: 'customize', num: '08', title: '样式定制与扩展' },
]

const CODE = {
  pkgInstall: `# 前端项目安装运行时、悬浮窗与分析 CLI
pnpm add @webassistant/wc-runtime-vue @webassistant/chat-client
pnpm add -D @webassistant/analyzer

# 可选：用户本机安装本地 MCP / wa CLI（无需部署后端）
npm i -g @webassistant/mcp-server`,

  customTokens: `:root {
  /* 1. 定制 Dock（<HostAssistantDock> 消费 --wa-*） */
  --wa-primary: #38bdf8;
  --wa-panel-bg: rgba(15, 23, 42, 0.94);
  --wa-head-bg: rgba(30, 41, 59, 0.85);
  --wa-text: #f1f5f9;
  --wa-radius-lg: 20px;
  --wa-dock-width: 440px;

  /* 2. 定制浮层（OverlayHost 消费 --ov-*） */
  --ov-bg: rgba(15, 23, 42, 0.94);
  --ov-focus-border: #38bdf8;
  --ov-radius: 16px;
}`,

  customHeadless: `import { useWebAssistant } from '@webassistant/chat-client'

// 不使用内置 Dock，完全用你自己的 UI（例如 Cmd+K 面板或自定义侧栏）
const { messages, loading, plan, ask, send, confirmPlan, dismissAsk } = useWebAssistant({
  wsBase: '/ws',
  createRuntime,
  services,
})`,

  customOverlay: `import { registerOverlayRenderer } from './mcp/overlayRegistry'
import MyCustomAuditCard from './components/MyCustomAuditCard.vue'

// 无需改动 OverlayHost.vue，直接插件化注册任意新浮层组件（可用任意 UI 库编写）
registerOverlayRenderer('audit-approval', MyCustomAuditCard)`,

  legacyMain: `// src/main.ts
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

// ⚠️ 必加：chat-client 是预构建组件库，样式需显式引入，否则 Dock 会变成裸 HTML
import '@webassistant/chat-client/style.css'

createApp(App).use(router).mount('#app')`,

  legacyVite: `// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      // 把前端的 /ws 请求转发到 agent-server（默认 3000 端口）
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
      },
    },
  },
})`,

  legacyExpose: `<template>
  <!-- @description 营销活动管理：展示活动列表，支持弹开新建大促抽屉预填 -->
  <!-- 保留你原本的 <el-table> 和 <el-drawer>，完全不需要改 UI 结构 -->
  ...
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { apiBus } from '@webassistant/wc-runtime-vue'

const drawerVisible = ref(false)
const form = reactive({ name: '', threshold: 300, discount: 50, budget: 50000 })

/**
 * 打开新建大促活动抽屉并预填参数（只预填，由人工点击确认发布）
 * @wa-policy confirm
 */
function openCreateDrawer(preset?: Partial<typeof form>) {
  if (preset) Object.assign(form, preset)
  drawerVisible.value = true
  return { ui: 'native-drawer', open: true, form: { ...form } }
}

/**
 * 按状态筛选活动列表
 * @wa-policy read
 */
function filterCampaigns(status: 'all' | 'active' | 'ended') {
  // ...
}

// 可选：把当前列表/筛选摘要上报给 Agent，方便 AI 基于页面真实数据回答问题
onMounted(() => {
  apiBus.report('campaign-summary', { count: 3, active: '开学季键鼠满减专场' })
})

// ⚠️ 写库提交函数（如 submitForm）不要放进 defineExpose，永远由用户手动点确认
defineExpose({ openCreateDrawer, filterCampaigns })
<\/script>`,

  legacyDock: `<!-- src/components/AssistantDock.vue -->
<template>
  <HostAssistantDock
    ref="dockRef"
    :create-runtime="createRuntime"
    :services="services"
    ws-base="/ws"
    layout="dock"
    placement="bottom-right"
    :default-open="false"
    open-label="AI 助手"
    title="智能业务助手"
    placeholder="直接说你想查什么，或帮我打开某个新建/编辑弹窗…"
    :suggestions="[
      '带我去营销活动页，建一个满 300 减 50 的大促活动',
      '帮我筛选出库存不足的商品',
    ]"
  />
</template>

<script setup lang="ts">
import { getCurrentInstance, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
import { HostAssistantDock } from '@webassistant/chat-client'

const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const dockRef = ref<{ openPanel?: () => void; sendPrompt?: (text: string) => void } | null>(null)

// 传给运行时的纯函数服务（按需提供，不需要可传空对象 {}）
const services = {
  getToken: () => localStorage.getItem('token') ?? '',
}

const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })
<\/script>

<!-- 最后在 src/App.vue 中与 <RouterView /> 并列挂载即可：
<template>
  <RouterView />
  <AssistantDock />
</template>
-->`,

  legacyRun: `# 1. 在前端项目 package.json 添加脚本并生成 manifest 切片：
#    "analyze": "mkdir -p public/wc && wc-analyze --config wc.pages.json --out public/wc/manifest.json"
pnpm analyze

# 2A. 本地 Agent 接入（无需启动后端）：
#     配置 @webassistant/mcp-server 或运行 wa listen，然后在页面右下角 Dock 点击「连接本地 Agent」

# 2B. 在线对话模式（启动无状态 agent-server）：
#     在 agent-server/.env 填好 DEEPSEEK_API_KEY 后执行：
pnpm --filter agent-server dev -- --no-manifest

# 3. 启动前端项目（pnpm dev），打开浏览器验证交互`,

  customShell: `// 1. wc.pages.json 中声明 shell.component（wc-analyze 只解析一次写入 manifest.shell）
{
  "framework": "vue",
  "shell": { "component": "src/layout/AppShell.vue" },
  "rules": ["rules/"],
  "pages": [ ... ]
}

// 2. 在 AppShell.vue 中集中 defineExpose 全局能力（用于生成 manifest.shell.exposes）
defineExpose({ setLayoutMode, setTheme, switchTenant })

// 3. 在 AssistantDock.vue 注册运行时 shellMethods，所有页面自动继承，无需重复暴露
const { createRuntime } = createVueHostRuntimeBinding({
  router,
  app,
  services,
  shellMethods: {
    setLayoutMode: (mode) => switchLayoutMode(mode),
    setTheme: (patch) => setTheme(patch),
    switchTenant: (id) => tenantStore.switch(id),
  },
})`,

  specTree: `// 每次路由切换、模式切换、浮层打开/修改或点击切换焦点时上报
reportData('active-mcp-tree', {
  shell: { layoutMode: 'disruptive', sidebarVisible: false },
  stage: { tag: 'store-overview', title: '经营总览' },
  currentFocus: { id: 'ov-1', label: '降噪耳机·改价补货 (ov-1)', kind: 'sku-adjust' },
  overlays: [
    { instanceId: 'ov-1', kind: 'sku-adjust', state: { price: 899, stock: 500 } },
    { instanceId: 'ov-2', kind: 'campaign-create', state: { threshold: 300, discount: 50 } },
  ],
})`,

  docPages: `{
  "framework": "vue",
  // 全局级规则：支持单文件、多文件、整个目录（自动收集所有 .md）或内联对象
  "rules": ["rules/"],
  // 可选：扩展或覆盖内置执行策略（内置 read / auto / confirm，字典与引用分离）
  "policies": {
    "batch-auto": {
      "label": "批量自动",
      "prompt": "允许针对筛选结果连续批量调用，无需逐条确认，完成后汇总变更清单。"
    }
  },
  "pages": [
    {
      "name": "StoreOverview",
      "tag": "store-overview",
      "path": "/overview",
      "title": "经营总览（展示扁平化）",
      "component": "src/pages/StoreOverview.vue",
      // 页面/组件级规则：每个页面都可以配自己专属的 .md（仅在该页生效，避免污染全局上下文）
      "rules": ["src/pages/StoreOverview.md"]
    },
    {
      "name": "CampaignCenter",
      "tag": "campaign-center",
      "path": "/campaigns",
      "title": "营销活动配置",
      "component": "src/pages/CampaignCenter.vue",
      "rules": ["src/pages/CampaignCenter.md"],
      // 可选：不改源码直接在配置层覆盖方法策略
      "methodPolicies": { "openCreateDrawer": ["confirm"] }
    }
  ]
}`,

  docRules: `---
name: retail-workbench-rules
---

# 业务与前端 MCP 协作规则

- 先读取 active-mcp-tree 中的 shell.layoutMode：
  - gentle 模式：绝不调用 openOverlay，始终 render 目标页并弹开原生弹窗。
  - disruptive 模式：保持当前主舞台不动，用 openOverlay 并发打开原子浮层。
- 缺参追问：建大促活动未说明通知渠道时，先 ask_user(['短信', '站内信', '微信服务通知'])。
- 资金安全红线：绝不宣称「已发布」，提醒人工核对预算后点击确认按钮。`,

  docManifest: `{
  "version": 2,
  "pages": [
    {
      "tag": "campaign-center",
      "name": "CampaignCenter",
      "path": "/campaigns",
      "title": "营销活动配置",
      "framework": "vue",
      "exposes": [
        {
          "name": "openCreateDrawer",
          "signature": "(preset?: CampaignPreset) => { open: boolean; form: CampaignForm }",
          "description": "打开新建营销活动抽屉并预填表单参数"
        }
      ],
      "description": "管理大促满减与定向发券活动列表，支持弹窗预填新建活动。",
      "keywords": ["营销活动", "满减", "发券", "大促"],
      "exampleQueries": ["帮我建一个满 300 减 50 的耳机大促活动"]
    }
  ]
}`,

  analyzerCmd: `# package.json
{
  "scripts": {
    "analyze": "mkdir -p public/wc && wc-analyze --config wc.pages.json --out public/wc/manifest.json"
  }
}

# 默认输出精简 manifest.json（带 chunkDir: "pages"）+ 按页切片 pages/<tag>.json
# 并自动提取 defineExpose 方法的 inputSchema 与 paramNames
pnpm analyze

# 如需传统单文件全量内联 manifest，可追加 --inline：
# wc-analyze --config wc.pages.json --out public/wc/manifest.json --inline`,

  localMcp: `// Cursor / Claude Desktop / Claude Code MCP 配置
{
  "mcpServers": {
    "webassistant": {
      "command": "npx",
      "args": ["-y", "@webassistant/mcp-server"]
    }
  }
}

// 推荐先全局安装一次（启动更快，避免首次 npx 超时）：
// npm i -g @webassistant/mcp-server
// 配置改为 { "command": "webassistant-mcp" }
//
// 使用流程：
// 1. 让 Agent 调用 start_listening 开启监听
// 2. 在业务页面右下角 Dock 点击「连接本地 Agent」
// 3. 直接发指令，完成后可调用 stop_listening 释放端口`,

  localCli: `# 1. 全局安装命令行工具
npm i -g @webassistant/mcp-server

# 2. 开启监听，再去目标页面右下角 Dock 点击「连接本地 Agent」
wa listen

# 3. 常用命令
wa status                                  # 查看连接状态与心跳延迟
wa rules                                   # 查看站点规则、页面目录与方法签名
wa nav campaign-center                     # 跳转到指定业务页
wa call openOverlay '{"kind":"campaign-create","preset":{"threshold":300,"discount":50}}'
wa stop                                    # 断开连接并释放端口`,

  deployDev: `# 推荐：无状态模式（一个后端可同时服务多个业务站点）
pnpm dev:agent -- --no-manifest

# 兼容旧版：指定本地 manifest 文件
# pnpm dev:agent -- --manifest ../demo-app/public/wc/manifest.json`,

  deployEnv: `# 必填：大模型 API Key
DEEPSEEK_API_KEY=sk-your-key-here

# 推荐：client-mcp 解耦模式（浏览器按会话上传精简 manifestIndex）
MANIFEST_PATH=none
# 可选：跨站点通用的服务端全局规则
# SERVER_RULES=所有资金类写操作均须提醒人工二次确认。

# 公网防刷与安全兜底
WS_ALLOWED_ORIGINS=https://your-domain.com
WS_MAX_PAYLOAD_BYTES=524288
WS_MAX_CONNECTIONS=200
WS_MAX_CONN_PER_IP=5
CHAT_RATE_LIMIT_PER_MIN=15
CHAT_RATE_LIMIT_PER_DAY=200
SESSION_MAX_TURNS=50
CHAT_MAX_INPUT_CHARS=4000
TRUST_PROXY=1`,

  deployNginx: `location /ws {
  proxy_pass http://127.0.0.1:3000/ws;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_read_timeout 300s;
  limit_conn wa_ws_per_ip 5;
}

location = /health {
  proxy_pass http://127.0.0.1:3000/health;
}`,
}

const route = useRoute()
const focusedSection = ref<DocSectionId>('all')
const activeSection = ref<Exclude<DocSectionId, 'all'>>('packages')
const copiedKey = ref<string | null>(null)

const focusedSectionTitle = computed(
  () => SECTIONS.find((s) => s.id === focusedSection.value)?.title ?? '完整手册',
)

const showSection = (id: Exclude<DocSectionId, 'all'>) =>
  focusedSection.value === 'all' || focusedSection.value === id

function jumpToSection(id: Exclude<DocSectionId, 'all'>): void {
  activeSection.value = id
  if (focusedSection.value !== 'all' && focusedSection.value !== id) {
    focusedSection.value = 'all'
  }
  void nextTick(() => {
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

watch(
  () => route.query.section,
  (val) => {
    const raw = typeof val === 'string' ? val : ''
    const hit = SECTIONS.find((s) => s.id === raw)
    if (hit) {
      activeSection.value = hit.id
      focusedSection.value = 'all'
      void nextTick(() => {
        document.getElementById(`sec-${hit.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  },
  { immediate: true },
)

async function copyCode(key: string, text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = null
    }, 1800)
  } catch {
    // 忽略非安全上下文剪贴板异常
  }
}

function focusSection(section: DocSectionId): { section: DocSectionId; title: string } {
  if (section === 'all' || !SECTIONS.some((s) => s.id === section)) {
    focusedSection.value = 'all'
    return { section: 'all', title: '完整手册' }
  }
  focusedSection.value = section
  activeSection.value = section
  return { section, title: focusedSectionTitle.value }
}

function resetView(): { restored: true } {
  focusedSection.value = 'all'
  return { restored: true }
}

defineExpose({
  /** 聚焦展示某个用法章节（packages / legacy / new-spec / manifest / analyzer / deploy / troubleshoot / customize / all） @wa-policy read */
  focusSection,
  /** 恢复展示全部 8 个用法章节 @wa-policy read */
  resetView,
})
</script>

<style scoped>
.docs-shell {
  max-width: 1120px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
  padding-bottom: 48px;
}
.docs-toc {
  position: sticky;
  top: 76px;
  padding: 16px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(18px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.toc-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.toc-badge {
  align-self: flex-start;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11px;
  font-weight: 650;
}
.toc-head strong {
  font-size: 14.5px;
  color: var(--app-text);
}
.toc-head p {
  margin: 0;
  font-size: 11.8px;
  color: var(--app-text-muted);
}
.toc-nav {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.toc-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 0;
  background: transparent;
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12.8px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}
.toc-item:hover {
  background: rgba(15, 23, 42, 0.045);
  color: var(--app-text);
}
.toc-item.active {
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-weight: 650;
}
.toc-num {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  opacity: 0.72;
}
.toc-foot {
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.toc-reset {
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.toc-go {
  display: block;
  text-align: center;
  padding: 8px 12px;
  border-radius: 10px;
  background: #0f172a;
  color: #fff;
  text-decoration: none;
  font-size: 12.2px;
  font-weight: 600;
  transition: background 0.16s ease;
}
.toc-go:hover {
  background: var(--app-primary);
}
.docs-main {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
}
.docs-hero h1 {
  margin: 0;
  font-size: clamp(24px, 3.2vw, 32px);
  font-weight: 750;
  letter-spacing: -0.03em;
  color: var(--app-text);
}
.docs-hero p {
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--app-text-secondary);
}
.docs-hero code,
.doc-card p code,
.doc-card strong code,
.doc-table code {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.06);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #0f172a;
}
.focus-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--app-primary-weak);
  border: 1px solid rgba(37, 99, 235, 0.22);
  font-size: 12.5px;
}
.focus-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-primary);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}
.focus-reset {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: var(--app-primary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.doc-card {
  scroll-margin-top: 80px;
  padding: 24px 26px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(18px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sec-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.sec-num {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-top: 2px;
}
.sec-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.sec-head p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--app-text-secondary);
}
.pkg-table-wrap {
  overflow-x: auto;
}
.doc-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.8px;
}
.doc-table th,
.doc-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--app-border);
  text-align: left;
  vertical-align: top;
  line-height: 1.55;
}
.doc-table th {
  font-size: 11.8px;
  font-weight: 650;
  color: var(--app-text-muted);
  background: rgba(248, 250, 252, 0.9);
}
.doc-table td {
  color: var(--app-text-secondary);
}
.step-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.step-box {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(248, 250, 252, 0.85);
  border: 1px solid var(--app-border);
}
.step-box strong {
  display: block;
  font-size: 13.2px;
  color: var(--app-text);
  margin-bottom: 5px;
}
.step-box p {
  margin: 0;
  font-size: 12.4px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.norm-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.norm-list li strong {
  display: block;
  font-size: 13.5px;
  color: var(--app-text);
  margin-bottom: 3px;
}
.norm-list li p {
  margin: 0;
  font-size: 12.6px;
  line-height: 1.65;
  color: var(--app-text-secondary);
}
.pipeline {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.pipe-step {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(37, 99, 235, 0.04);
  border: 1px solid rgba(37, 99, 235, 0.18);
}
.pipe-k {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--app-primary);
  margin-bottom: 6px;
}
.pipe-step p {
  margin: 0;
  font-size: 12.4px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.code-block {
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #0f172a;
  color: #e2e8f0;
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  background: rgba(255, 255, 255, 0.05);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12px;
  color: #cbd5e1;
}
.copy-btn {
  padding: 3px 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.copy-btn:hover {
  background: rgba(255, 255, 255, 0.14);
}
.code-block pre {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  font-size: 12px;
  line-height: 1.65;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.faq-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.faq-item {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(248, 250, 252, 0.82);
  border: 1px solid var(--app-border);
}
.faq-item strong {
  display: block;
  font-size: 13.5px;
  color: var(--app-text);
  margin-bottom: 4px;
}
.faq-item p {
  margin: 0;
  font-size: 12.6px;
  line-height: 1.65;
  color: var(--app-text-secondary);
}
.next-bar {
  padding: 20px 24px;
  border-radius: 18px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.next-bar strong {
  display: block;
  font-size: 15px;
  color: var(--app-text);
}
.next-bar span {
  font-size: 12.8px;
  color: var(--app-text-secondary);
}
.next-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.next-btn {
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  transition: all 0.16s ease;
}
.next-btn:hover {
  border-color: var(--app-primary);
  color: var(--app-primary);
  transform: translateY(-1px);
}
.next-btn.primary {
  border-color: transparent;
  background: #0f172a;
  color: #fff;
}
.next-btn.primary:hover {
  background: var(--app-primary);
  color: #fff;
}
@media (max-width: 920px) {
  .docs-shell {
    grid-template-columns: 1fr;
    gap: 14px;
  }
  .docs-toc {
    position: sticky;
    top: 56px;
    z-index: 20;
    padding: 8px 10px;
    border-radius: 14px;
    gap: 0;
  }
  .toc-head,
  .toc-foot {
    display: none;
  }
  .toc-nav {
    flex-direction: row;
    overflow-x: auto;
    gap: 6px;
    scrollbar-width: none;
  }
  .toc-nav::-webkit-scrollbar {
    display: none;
  }
  .toc-item {
    flex: 0 0 auto;
    white-space: nowrap;
    padding: 6px 11px;
    border-radius: 999px;
    border: 1px solid var(--app-border);
    background: rgba(255, 255, 255, 0.9);
    font-size: 12px;
  }
  .doc-card {
    padding: 18px 16px;
    border-radius: 16px;
  }
  .step-grid,
  .pipeline {
    grid-template-columns: 1fr;
  }
}
</style>
