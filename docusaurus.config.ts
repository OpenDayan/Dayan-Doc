import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const config: Config = {
  title: '大衍 · Dayan',
  tagline: '启蒙 NPU · 张量原生 RISC-V + AI 解决方案',

  favicon: 'img/favicon.ico',

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  // Set the production url of your site here
  url: 'https://dayan.example.com',
  // Set the /<baseUrl>/ pathname under which your site is served
  baseUrl: '/',

  onBrokenLinks: 'throw',
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang.
  i18n: {
    defaultLocale: 'zh-Hans',
    locales: ['zh-Hans', 'en'],
    localeConfigs: {
      'zh-Hans': {
        label: '简体中文',
        htmlLang: 'zh-Hans',
        baseUrl: '/zh/',
      },
      en: {
        label: 'English',
        htmlLang: 'en',
      },
    },
  },

  customFields: {
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY ?? '',
  },

  plugins: [
    // 让 Markdown/MDX 中 require("*.cast") 返回资源 URL，用于 asciinema 播放器
    () => ({
      name: 'cast-asset',
      configureWebpack() {
        return {
          module: {
            rules: [{test: /\.cast$/, type: 'asset/resource'}],
          },
        };
      },
    }),
  ],

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          // Remove this to remove the "edit this page" links.
          editUrl: 'https://github.com/OpenDayan/dayan-doc/tree/main/',
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ['rss', 'atom'],
            xslt: true,
          },
          editUrl: 'https://github.com/OpenDayan/dayan-doc/tree/main/',
          onInlineTags: 'warn',
          onInlineAuthors: 'warn',
          onUntruncatedBlogPosts: 'warn',
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    // Replace with your project's social card
    image: 'img/docusaurus-social-card.jpg',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: '大衍 Dayan',
      logo: {
        alt: '大衍 Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docs',
          position: 'left',
          label: '文档',
        },
        {to: '/blog', label: '博客', position: 'left'},
        {to: '/contact', label: '联系我们', position: 'left'},
        {
          href: 'https://github.com/OpenDayan/Dayan',
          label: 'GitHub',
          position: 'right',
        },
        {
          type: 'localeDropdown',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: '文档',
          items: [
            {
              label: '大衍概览',
              to: '/docs/intro',
            },
            {
              label: 'AI 核',
              to: '/docs/ai-core/scalar-core',
            },
            {
              label: 'AI 软件栈',
              to: '/docs/software-stack/intro',
            },
            {
              label: '项目指引',
              to: '/docs/project-guide/intro',
            },
          ],
        },
        {
          title: '资源',
          items: [
            {
              label: '博客',
              to: '/blog',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/OpenDayan',
            },
          ],
        },
        {
          title: '社区',
          items: [
            {
              label: 'GitHub Discussions',
              href: 'https://github.com/OpenDayan',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} The Dayan Team. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
