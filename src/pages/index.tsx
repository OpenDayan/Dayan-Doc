import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Translate, {translate} from '@docusaurus/Translate';
import Layout from '@theme/Layout';
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import NpuIllustration from '@site/src/components/NpuIllustration';
import Heading from '@theme/Heading';

import styles from './index.module.css';

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <Translate id="homepage.eyebrow">启蒙 NPU</Translate>
            </p>
            <Heading as="h1" className="hero__title">
              {siteConfig.title}
            </Heading>
            <p className={clsx('hero__subtitle', styles.subtitle)}>
              <Translate id="homepage.subtitle">张量原生 RISC-V + AI 解决方案</Translate>
            </p>
            <p className={styles.lead}>
              <Translate id="homepage.lead">
                面向张量计算打造 RISC-V 扩展指令集、AI 核与 AI 软件栈一体化方案，大衍助力高能效推理 AI 芯片快速落地。
              </Translate>
            </p>
            <div className={styles.buttons}>
              <Link
                className="button button--secondary button--lg"
                to="/docs/intro">
                <Translate id="homepage.cta">开始了解大衍</Translate>
              </Link>
              <Link
                className={clsx('button button--outline button--secondary button--lg', styles.githubButton)}
                href="https://github.com/OpenDayan/Dayan">
                GitHub
              </Link>
            </div>
          </div>
          <NpuIllustration className={styles.heroArt} />
        </div>
      </div>
    </header>
  );
}

function StatsSection() {
  const stats = [
    {value: translate({id: 'homepage.stats.0.value', message: 'TFLOPS 可定制'}), label: translate({id: 'homepage.stats.0.label', message: '开源 AI 核算力'})},
    {
      value: translate({id: 'homepage.stats.1.value', message: 'TF32 / FP16 / BF16 / MXFP8 / INT8 / MXFP4 / INT4'}),
      valueClassName: styles.precisionValue,
      label: translate({id: 'homepage.stats.1.label', message: '主流混合精度'}),
    },
    {value: translate({id: 'homepage.stats.2.value', message: 'RISC-V'}), label: translate({id: 'homepage.stats.2.label', message: '张量扩展指令集'})},
    {value: translate({id: 'homepage.stats.3.value', message: '全栈开源'}), label: translate({id: 'homepage.stats.3.label', message: '从 ISA 到软件栈'})},
  ];
  return (
    <section className={styles.stats}>
      <div className="container">
        <div className="row">
          {stats.map((s) => (
            <div key={s.label} className={clsx('col col--3 text--center', styles.statItem)}>
              <div className={clsx(styles.statValue, s.valueClassName)}>{s.value}</div>
              <div className={styles.statLabel}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  return (
    <Layout
      title={translate({
        id: 'homepage.title',
        message: '大衍 · Dayan · 张量原生 RISC-V + AI 解决方案',
        description: 'The homepage title for SEO',
      })}
      description={translate({
        id: 'homepage.description',
        message: '大衍是基于 RISC-V 张量扩展指令集、由开源 AI 核与 AI 软件栈组成的全栈 AI 推理平台，专注于高能效 AI 推理场景。',
        description: 'The homepage description for SEO',
      })}>
      <HomepageHeader />
      <main>
        <StatsSection />
        <HomepageFeatures />
      </main>
    </Layout>
  );
}
