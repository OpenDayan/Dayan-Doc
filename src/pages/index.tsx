import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import Heading from '@theme/Heading';

import styles from './index.module.css';

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <p className={styles.eyebrow}>启蒙 NPU</p>
        <Heading as="h1" className="hero__title">
          {siteConfig.title}
        </Heading>
        <p className={clsx('hero__subtitle', styles.subtitle)}>
          张量原生 RISC-V + AI 解决方案
        </p>
        <p className={styles.lead}>
          面向张量计算打造 RISC-V 扩展指令集、AI 核与 AI 软件栈一体化方案，
          大衍助力高能效推理 AI 芯片快速落地。
        </p>
        <div className={styles.buttons}>
          <Link
            className="button button--secondary button--lg"
            to="/docs/intro">
            开始了解大衍
          </Link>
          <Link
            className={clsx('button button--outline button--secondary button--lg', styles.githubButton)}
            href="https://github.com/OpenDayan/Dayan">
            GitHub
          </Link>
        </div>
      </div>
    </header>
  );
}

function StatsSection() {
  const stats = [
    {value: '≥ 8 TFLOPS', label: '开源 AI 核算力'},
    {value: 'FP8 / BF16', label: '主流混合精度'},
    {value: 'RISC-V', label: '张量扩展指令集'},
    {value: '全栈开源', label: '从 ISA 到软件栈'},
  ];
  return (
    <section className={styles.stats}>
      <div className="container">
        <div className="row">
          {stats.map((s) => (
            <div key={s.label} className={clsx('col col--3 text--center', styles.statItem)}>
              <div className={styles.statValue}>{s.value}</div>
              <div className={styles.statLabel}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title={`${siteConfig.title} · 张量原生 RISC-V + AI 解决方案`}
      description="大衍是基于 RISC-V 张量扩展指令集、由开源 AI 核与 AI 软件栈组成的全栈 AI 推理平台，专注于高能效 AI 推理场景。">
      <HomepageHeader />
      <main>
        <StatsSection />
        <HomepageFeatures />
      </main>
    </Layout>
  );
}
