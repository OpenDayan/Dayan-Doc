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

若使用 GitHub Pages：

```bash
USE_SSH=true npm run deploy
# 或
GIT_USER=<你的 GitHub 用户名> npm run deploy
```

该命令会构建站点并推送到 `gh-pages` 分支。

## 贡献

欢迎参与大衍开源社区，详见 [社区文档](https://github.com/OpenDayan) 与各文档页面的「编辑此页」链接。

## 许可证

详见主仓库 [OpenDayan/Dayan](https://github.com/OpenDayan/Dayan)。
