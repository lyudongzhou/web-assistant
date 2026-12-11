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
        <RouterLink class="toc-go" :to="{ name: 'PlaygroundHub' }">去实战工作台试一试 →</RouterLink>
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
            <p>宿主直连模式只需引入 4 个前端包 + 部署 1 个无状态 Agent Server 后端服务。</p>
          </div>
        </div>

        <div class="pkg-table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>包名</th>
                <th>运行位置</th>
                <th>核心职责</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>@webassistant/wc-runtime-vue</code></td>
                <td>前端业务项目</td>
                <td>Vue 宿主运行时桥接（<code>createVueHostRuntimeBinding</code>），把 <code>vue-router</code> 与 Agent 指令汇入同一真相源</td>
              </tr>
              <tr>
                <td><code>@webassistant/chat-client</code></td>
                <td>前端业务项目</td>
                <td>开箱即用的右下角 AI 浮窗组件 <code>&lt;HostAssistantDock&gt;</code>（含流式消息、计划卡、追问卡与焦点插槽）</td>
              </tr>
              <tr>
                <td><code>@webassistant/analyzer</code></td>
                <td>前端 devDep / CLI</td>
                <td>提供 <code>wc-analyze</code> 命令，静态解析源码 + LLM 语义增强，自动产出 <code>manifest.json</code></td>
              </tr>
              <tr>
                <td><code>@webassistant/protocol</code></td>
                <td>前后端共享类型</td>
                <td><code>wc.pages.json</code>、<code>manifest v2</code> 与 WebSocket 协议纯 TS 类型定义（零运行时依赖）</td>
              </tr>
              <tr>
                <td><code>agent-server</code></td>
                <td>独立后端服务</td>
                <td>NestJS + Fastify + WebSocket + LLM ReAct 决策引擎，读取 <code>manifest.json</code> 驱动前端</td>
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

      <!-- 2. 老项目改造（温和升级） -->
      <section v-if="showSection('legacy')" id="sec-legacy" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">02</span>
          <div>
            <h2>老项目改造：温和升级 4 步实操</h2>
            <p>不拆原有左侧菜单、不解套 <code>&lt;el-dialog&gt;</code> / <code>&lt;el-drawer&gt;</code>，老系统零重构即可实现跨页跳页与原生弹窗预填。</p>
          </div>
        </div>

        <div class="step-grid">
          <div class="step-box">
            <strong>Step 1 · 页面内用 <code>defineExpose</code> 暴露业务动作</strong>
            <p>把老页面原本就有的筛选、打开新建抽屉、打开编辑弹窗封装成方法，加上 TS 类型和中文 JSDoc 注释即可。</p>
          </div>
          <div class="step-box">
            <strong>Step 2 · 宿主挂载 <code>&lt;HostAssistantDock&gt;</code></strong>
            <p>将现有 <code>vue-router</code> 和 <code>app</code> 实例传入 <code>createVueHostRuntimeBinding</code>，并可选桥接 Pinia Store 状态。</p>
          </div>
          <div class="step-box">
            <strong>Step 3 · 声明 <code>wc.pages.json</code> 与 <code>rules/domain.md</code></strong>
            <p>把希望被 AI 操作的路由页面登记进清单，并写明业务规则、缺参追问项和资金安全红线。</p>
          </div>
          <div class="step-box">
            <strong>Step 4 · 执行 <code>wc-analyze</code> 生成清单</strong>
            <p>产出 <code>public/wc/manifest.json</code>，启动 <code>agent-server</code> 指向这份文件即可开始对话操控。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 1：老页面零侵入暴露原生弹窗（CampaignCenter.vue）</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-expose', CODE.legacyExpose)">
              {{ copiedKey === 'legacy-expose' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyExpose }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>Step 2：宿主挂载 AI 悬浮窗并桥接现有 Router（AssistantDock.vue）</span>
            <button type="button" class="copy-btn" @click="copyCode('legacy-dock', CODE.legacyDock)">
              {{ copiedKey === 'legacy-dock' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.legacyDock }}</code></pre>
        </div>
      </section>

      <!-- 3. 新项目开发规范（颠覆升级） -->
      <section v-if="showSection('new-spec')" id="sec-new-spec" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">03</span>
          <div>
            <h2>新项目开发规范：AI-Native 颠覆模式约定</h2>
            <p>新建项目或重构高频核心页时，遵循下面 5 条约定即可实现「无菜单意图流 + 大屏去噪 + 多浮层并发」。</p>
          </div>
        </div>

        <ol class="norm-list">
          <li>
            <strong>业务表单原子化（容器解套）</strong>
            <p>将高频写操作（改价补货、客诉补偿、新建活动）写成无 <code>&lt;el-dialog&gt;</code> 外壳的纯内容组件，统一托管在 <code>OverlayHost</code> 中，支持不切走当前主舞台并发多开（<code>ov-1</code>、<code>ov-2</code>…）。</p>
          </li>
          <li>
            <strong>展示扁平化协议（按需去噪）</strong>
            <p>信息密集的总览大屏与宽表页，统一暴露 <code>focusModules(ids)</code>、<code>focusLowStock({ columns })</code> 与 <code>resetView()</code>，允许 AI 按用户当下关切隐藏其余 80% 噪音。</p>
          </li>
          <li>
            <strong>实时上报 Active MCP Tree</strong>
            <p>页面切换、模式切换、浮层增删改、点击切换焦点时，统一调用 <code>reportData('active-mcp-tree', ...)</code> 上报给 Agent，保证大模型看到的永远是最新屏幕现场。</p>
          </li>
          <li>
            <strong>双向注意力焦点（Attention Focus）</strong>
            <p>浮层卡片 <code>@mousedown</code> 主动调用 <code>setFocus(ov.instanceId)</code>；助手顶栏通过 <code>#focus</code> 插槽展示焦点下拉框，实现屏幕与对话框双向同步。</p>
          </li>
          <li>
            <strong>写操作永远「AI 预填 + 人工拍板」</strong>
            <p><code>openOverlay</code> / <code>updateOverlay</code> / <code>openCreateDrawer</code> 只负责打开与填充状态，不直接调用提交接口；真正落库必须由用户在界面点击确认按钮。</p>
          </li>
        </ol>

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

      <!-- 6. Agent Server 部署与公网防刷 -->
      <section v-if="showSection('deploy')" id="sec-deploy" class="doc-card">
        <div class="sec-head">
          <span class="sec-num">06</span>
          <div>
            <h2>Agent Server 部署与公网防刷</h2>
            <p><code>agent-server</code> 是无状态 Node.js 服务（默认端口 <code>3000</code>），支持本地文件热重载、Docker 一键部署或云主机 <code>systemd + Nginx</code> 托管。</p>
          </div>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>① 本地联调（两种 manifest 读取方式）</span>
            <button type="button" class="copy-btn" @click="copyCode('deploy-dev', CODE.deployDev)">
              {{ copiedKey === 'deploy-dev' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.deployDev }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>② 生产环境变量与公网防刷兜底（.env.deploy）</span>
            <button type="button" class="copy-btn" @click="copyCode('deploy-env', CODE.deployEnv)">
              {{ copiedKey === 'deploy-env' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
          <pre><code>{{ CODE.deployEnv }}</code></pre>
        </div>

        <div class="code-block">
          <div class="code-head">
            <span>③ Nginx 反向代理关键配置（/ws 升级 + 限流 + /health）</span>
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
            <h2>接入检查清单与常见排查</h2>
            <p>上线前逐项核对，避开真实环境中最容易踩的 4 个坑。</p>
          </div>
        </div>

        <div class="faq-list">
          <div class="faq-item">
            <strong>1. 改了页面的 <code>defineExpose</code> 但 AI 还是调旧方法？</strong>
            <p>一定要重新执行 <code>pnpm --filter demo-app analyze</code> 刷新 <code>public/wc/manifest.json</code>；生产环境如果使用 <code>MANIFEST_PATH</code> 指向本地文件，更新后建议重启 <code>agent-server</code> 并检查 <code>/wc/manifest.json</code> 内容。</p>
          </div>
          <div class="faq-item">
            <strong>2. 公网 HTTP（无 HTTPS 域名）下页面跳转报错？</strong>
            <p>浏览器在非 HTTPS 的公网 IP 环境下会隐藏 <code>crypto.randomUUID()</code>。本仓库 <code>wc-runtime-core</code> 已内置基于 <code>crypto.getRandomValues()</code> 的安全兜底，确保升级到最新 runtime 即可。</p>
          </div>
          <div class="faq-item">
            <strong>3. WebSocket 连接 403 或 60 秒后自动断开？</strong>
            <p>403 通常是 <code>WS_ALLOWED_ORIGINS</code> 未包含当前前端协议+域名+端口；60 秒断开请在 Nginx <code>/ws</code> location 中将 <code>proxy_read_timeout</code> 设为 <code>300s</code> 以上并带上 <code>Upgrade</code> / <code>Connection</code> 头。</p>
          </div>
          <div class="faq-item">
            <strong>4. 公网演示站如何防止 API Key 被恶意刷爆？</strong>
            <p>同时启用两层防护：Nginx 侧 <code>limit_conn</code> 限制单 IP 并发连接数，<code>agent-server</code> 侧通过 <code>CHAT_RATE_LIMIT_PER_MIN</code>、<code>CHAT_RATE_LIMIT_PER_DAY</code> 与 <code>SESSION_MAX_TURNS</code> 强制限流，并给 LLM 账号设置月度消费硬上限。</p>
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
          <button type="button" class="focus-reset" @click="openThemeCustomizer()">🎨 打开外观定制面板 →</button>
        </div>

        <div class="pipeline">
          <div class="pipe-step">
            <span class="pipe-k">L1 · CSS Design Tokens</span>
            <p>覆写 <code>--wa-primary</code>、<code>--wa-panel-bg</code>、<code>--wa-head-bg</code>、<code>--wa-radius-lg</code>、<code>--wa-dock-width</code> 等变量即可 1 分钟零代码换肤。</p>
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
          <span>直接进「星河数码店铺后台」实战工作台，亲手对比温和升级与颠覆升级。</span>
        </div>
        <RouterLink class="next-btn primary" :to="{ name: 'PlaygroundHub' }">03 进入在线实战演练 →</RouterLink>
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
  { id: 'legacy', num: '02', title: '老项目改造（4 步）' },
  { id: 'new-spec', num: '03', title: '新项目开发规范' },
  { id: 'manifest', num: '04', title: 'MCP 清单与文档结构' },
  { id: 'analyzer', num: '05', title: '自动化分析工具' },
  { id: 'deploy', num: '06', title: 'Agent 部署与防刷' },
  { id: 'troubleshoot', num: '07', title: '检查清单与排查' },
  { id: 'customize', num: '08', title: '样式定制与扩展' },
]

const CODE = {
  pkgInstall: `# 前端项目安装运行时、对话悬浮窗与分析 CLI
pnpm add @webassistant/wc-runtime-vue @webassistant/chat-client
pnpm add -D @webassistant/analyzer

# 克隆仓库本地启动后端 Agent Server（或使用 Docker 镜像）
pnpm --filter agent-server dev`,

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

  legacyExpose: `<script setup lang="ts">
// 保留你原有的 <el-table> 和 <el-drawer>，无需拆弹窗外壳
const drawerVisible = ref(false)
const form = reactive({ name: '', threshold: 300, discount: 50, budget: 50000 })

/** 打开新建大促活动抽屉并预填参数（只预填，由人工点击确认发布） */
function openCreateDrawer(preset?: Partial<typeof form>) {
  if (preset) Object.assign(form, preset)
  drawerVisible.value = true
  return { ui: 'native-drawer', open: true, form: { ...form } }
}

defineExpose({ openCreateDrawer })
<\/script>`,

  legacyDock: `<template>
  <HostAssistantDock
    :create-runtime="createRuntime"
    :services="services"
    :ws-base="wsBase"
    title="WebAssistant"
    placeholder="直接说你想查什么，或帮我打开某个新建/编辑弹窗…"
  />
</template>

<script setup lang="ts">
import { getCurrentInstance } from 'vue'
import { useRouter } from 'vue-router'
import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
import { HostAssistantDock } from '@webassistant/chat-client'

const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })
<\/script>`,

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
  "rules": ["rules/domain.md"],
  "pages": [
    {
      "name": "StoreOverview",
      "tag": "store-overview",
      "path": "/overview",
      "title": "经营总览（展示扁平化）",
      "component": "src/pages/StoreOverview.vue"
    },
    {
      "name": "CampaignCenter",
      "tag": "campaign-center",
      "path": "/campaigns",
      "title": "营销活动配置",
      "component": "src/pages/CampaignCenter.vue"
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

# 运行（配置 DEEPSEEK_API_KEY 自动启用 LLM 语义增强，未配置则纯静态解析）
pnpm analyze`,

  deployDev: `# 方式 1：本地文件热重载（修改 manifest.json 后自动生效）
pnpm dev:agent -- --manifest ../demo-app/public/wc/manifest.json

# 方式 2：远程 URL 拉取（适合前后端分离部署）
pnpm dev:agent -- --manifest-url http://localhost:5173/wc/manifest.json`,

  deployEnv: `# 必填：大模型 API Key
DEEPSEEK_API_KEY=sk-your-key-here

# Manifest 来源（二选一）
MANIFEST_PATH=/var/www/web-assistant/wc/manifest.json
# MANIFEST_URL=https://your-domain.com/wc/manifest.json

# 公网防刷与安全兜底
WS_ALLOWED_ORIGINS=https://your-domain.com
WS_MAX_PAYLOAD_BYTES=131072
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
  /** 聚焦展示某个用法章节（packages / legacy / new-spec / manifest / analyzer / deploy / troubleshoot / customize / all） */
  focusSection,
  /** 恢复展示全部 8 个用法章节 */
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
.next-btn.primary {
  padding: 9px 18px;
  border-radius: 999px;
  background: #0f172a;
  color: #fff;
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  transition: background 0.16s ease, transform 0.16s ease;
}
.next-btn.primary:hover {
  background: var(--app-primary);
  transform: translateY(-1px);
}
@media (max-width: 920px) {
  .docs-shell {
    grid-template-columns: 1fr;
  }
  .docs-toc {
    position: static;
  }
  .step-grid,
  .pipeline {
    grid-template-columns: 1fr;
  }
}
</style>
