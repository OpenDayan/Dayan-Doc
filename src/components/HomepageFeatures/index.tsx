import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  icon: string;
  title: string;
  description: ReactNode;
};

const FeatureList: FeatureItem[] = [
  {
    icon: '⚡',
    title: '张量扩展指令集',
    description: (
      <>
        面向张量计算打造的 RISC-V 扩展指令集，为高能效 AI 推理提供原生张量计算支持。
      </>
    ),
  },
  {
    icon: '🧠',
    title: '开源 AI 核',
    description: (
      <>
        提供至少 <strong>8 TFLOPS</strong> 算力，支持主流混合精度（FP8、BF16 等），允许灵活定制。
      </>
    ),
  },
  {
    icon: '🧰',
    title: '全栈 AI 软件栈',
    description: (
      <>
        模拟器、系统软件，以及基于 <strong>Triton</strong> 的 AI 编译工具链，配套调试、优化工具。
      </>
    ),
  },
  {
    icon: '🔬',
    title: '可评估可演示',
    description: (
      <>
        通过张量指令集模拟器、AI 核 RTL 设计与 FPGA 演示平台，评估方案的技术可行性。
      </>
    ),
  },
  {
    icon: '🌱',
    title: '高能效推理',
    description: (
      <>
        专注于高能效 AI 推理场景，支持主流神经网络模型推理，助力 AI 芯片快速落地。
      </>
    ),
  },
  {
    icon: '🌐',
    title: '开源社区',
    description: (
      <>
        汇聚各方力量，持续推动 AI 软硬件开发者生态的发展。
      </>
    ),
  },
];

function Feature({icon, title, description}: FeatureItem) {
  return (
    <div className={clsx('col col--4', styles.feature)}>
      <div className={styles.featureIcon}>{icon}</div>
      <div className={styles.featureBody}>
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <Heading as="h2" className={styles.sectionTitle}>
          一体化全栈方案
        </Heading>
        <p className={styles.sectionLead}>
          大衍是基于 RISC-V 张量扩展指令集、由开源 AI 核与 AI 软件栈组成的全栈 AI 推理平台。
        </p>
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
