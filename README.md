# Dayan-Doc · 大衍文档站

> **启蒙 NPU · 大衍** —— 张量原生 RISC-V + AI 解决方案

大衍（[OpenDayan/Dayan](https://github.com/OpenDayan/Dayan)）是基于 RISC-V 张量扩展指令集、由开源 AI 核与 AI 软件栈组成的全栈 AI 推理平台，专注于高能效 AI 推理场景。

本仓库是大衍官网与设计文档的源码，基于 [Docusaurus](https://docusaurus.io/) 构建，部署于 [OpenDayan](https://github.com/OpenDayan)。

## 文档结构

```
docs/
├── intro.md                       # 大衍概览
├── project-guide/                 # 项目指引：仓库职责与关系
├── architecture/                  # 架构设计
│   ├── overview.md               # 微架构与编程模型
│   └── soc.md                    # SoC 设计文档
├── ai-core/                       # AI 核
│   ├── scalar-core.md            # 标量核 WiredRV
│   └── tensor-core/              # 张量核
│       ├── overview.md           # 顶层模块 Top
│       ├── mat.md                # 矩阵计算单元 NeoMat
│       ├── vpu.md                # 向量处理单元 VPU
│       ├── dma.md                # DMA 子系统
│       └── uram.md               # 片上存储 URAM
├── software-stack/               # AI 软件栈
├── evaluation/                   # 评估与演示（含 FPGA 平台）
└── community/                    # 开源社区
```

## 本地开发

环境要求：Node.js ≥ 20。

```bash
npm install        # 安装依赖
npm run start      # 启动本地开发服务器（默认 http://localhost:3000）
```

大多数修改会实时热更新，无需重启服务器。

## 构建

```bash
npm run build      # 生成静态站点到 build/ 目录
npm run serve      # 本地预览构建产物
```

构建产物可托管于任意静态站点服务（GitHub Pages、对象存储、CDN 等）。

## 部署

### 部署到 GitHub Pages

在 GitHub 仓库的 **Settings → Pages → Build and deployment** 中，将 **Source**
设为 **GitHub Actions**。推送到 GitHub 的 `main` 分支时，
[部署工作流](.github/workflows/deploy.yml) 会自动构建并发布 `build/`。
也可在 **Actions → Deploy to GitHub Pages → Run workflow** 手动发布。

工作流从 GitHub Pages 读取站点地址，自动适配项目子路径和独立域名。
修改 Pages 域名后，请重新运行工作流。可在本地模拟项目子路径构建：

```bash
GITHUB_PAGES_URL=https://opendayan.github.io/dayan-doc/ npm run build
```

### 部署到 Cloudflare Pages（留言表单）

首页的留言表单通过 Cloudflare Pages Function（`/api/contact`）校验并存储到
Cloudflare D1 数据库。配置步骤：

1. 在 Cloudflare 控制台创建一个 D1 数据库（例如 `dayan-contact`），并执行
   [`migrations/0001_create_contact_submissions.sql`](migrations/0001_create_contact_submissions.sql)
   中的建表语句：

   ```bash
   npx wrangler d1 execute dayan-contact --remote \
     --file=./migrations/0001_create_contact_submissions.sql
   ```

2. 在 Pages 项目的 **Settings → Functions → Bindings** 中添加 D1 绑定：
   - Variable name: `CONTACT_DB`
   - Database: 上一步创建的数据库

3. 在 Cloudflare Turnstile 中创建站点，然后在 Pages 项目中设置环境变量：
   - `TURNSTILE_SITE_KEY`（构建变量，用于前端渲染验证组件）
   - `TURNSTILE_SECRET_KEY`（Secret，用于服务端校验）

4. 可选：设置 `FORM_HASH_SALT`（Secret）为 IP 哈希加盐，增强访客隐私。

> 注意：GitHub Pages 等纯静态托管不支持 Pages Function，表单接口
> `/api/contact` 仅在 Cloudflare Pages 上可用。

## 贡献

欢迎参与大衍开源社区，详见 [社区文档](https://github.com/OpenDayan) 与各文档页面的「编辑此页」链接。

## 许可证

详见主仓库 [OpenDayan/Dayan](https://github.com/OpenDayan/Dayan)。
