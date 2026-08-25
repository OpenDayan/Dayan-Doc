import type {CSSProperties} from 'react';

/**
 * 首页 hero 右侧的扁平风 NPU 插画
 * （模仿 developers.google.cn/coral 首屏配图的风格：代码窗口 + 芯片 + 几何装饰）
 */
export default function NpuIllustration({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  const accent = '#f0883e';
  const lightBlue = '#a5cdff';
  const pale = '#dff8ff';
  const peCells = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      peCells.push(
        <rect
          key={`${row}-${col}`}
          x={146 + col * 30}
          y={199 + row * 30}
          width={22}
          height={22}
          rx={3}
          fill={lightBlue}
          opacity={0.85}
        />,
      );
    }
  }
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 520 440"
      fill="none"
      role="img"
      aria-label="NPU chip illustration">
      {/* 装饰：橙色圆点方块（左上） */}
      <rect x="24" y="36" width="72" height="72" rx="10" fill={accent} />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <circle
            key={`d-${r}-${c}`}
            cx={42 + c * 18}
            cy={54 + r * 18}
            r={3}
            fill="#fff"
            opacity={0.8}
          />
        )),
      )}
      {/* 装饰：浅蓝圆与描边方块 */}
      <circle cx="150" cy="396" r="44" fill={lightBlue} opacity={0.3} />
      <rect
        x="440"
        y="330"
        width="56"
        height="56"
        rx="10"
        stroke={pale}
        strokeOpacity={0.5}
        strokeWidth={2}
      />

      {/* 布线：代码窗口 → 芯片 */}
      <path
        d="M300 70H272V186H252"
        stroke={lightBlue}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <path
        d="M300 112H288V262H252"
        stroke={lightBlue}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle cx="252" cy="186" r="4" fill={accent} />
      <circle cx="252" cy="262" r="4" fill={accent} />

      {/* 代码窗口 */}
      <g>
        <rect x="300" y="24" width="196" height="128" rx="10" fill="#fff" />
        <path d="M300 34a10 10 0 0 1 10-10h176a10 10 0 0 1 10 10v18H300z" fill="#1f6feb" />
        <circle cx="316" cy="38" r="4" fill={accent} />
        <circle cx="330" cy="38" r="4" fill={lightBlue} />
        <circle cx="344" cy="38" r="4" fill="#fff" />
        <rect x="316" y="66" width="88" height="7" rx="3.5" fill={lightBlue} />
        <rect x="332" y="82" width="120" height="7" rx="3.5" fill={accent} opacity={0.8} />
        <rect x="332" y="98" width="72" height="7" rx="3.5" fill={lightBlue} />
        <rect x="316" y="114" width="104" height="7" rx="3.5" fill={accent} opacity={0.5} />
      </g>

      {/* 芯片板 */}
      <g>
        <rect
          x="96"
          y="150"
          width="236"
          height="232"
          rx="18"
          fill="#164ca2"
          stroke={pale}
          strokeOpacity={0.45}
          strokeWidth={2}
        />
        {/* 引脚 */}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={`pl-${i}`} x={80} y={172 + i * 32} width={16} height={9} rx={2} fill={accent} />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={`pr-${i}`} x={332} y={172 + i * 32} width={16} height={9} rx={2} fill={accent} />
        ))}
        {/* die 与 PE 阵列 */}
        <rect x="130" y="184" width="168" height="128" rx={8} fill="#fff" />
        {peCells}
        {/* 板上文字条与元件 */}
        <rect x="130" y="330" width="72" height="8" rx={4} fill={accent} opacity={0.9} />
        <rect x="212" y="330" width="86" height="8" rx={4} fill={lightBlue} />
        <rect x="130" y="352" width="48" height="14" rx={3} fill={lightBlue} opacity={0.7} />
        <rect x="188" y="352" width="30" height="14" rx={3} fill={lightBlue} opacity={0.5} />
        {/* 定位螺丝 */}
        <circle cx="112" cy="166" r="4" fill={pale} opacity={0.8} />
        <circle cx="316" cy="166" r="4" fill={pale} opacity={0.8} />
        <circle cx="112" cy="366" r="4" fill={pale} opacity={0.8} />
        <circle cx="316" cy="366" r="4" fill={pale} opacity={0.8} />
      </g>

      {/* 张量堆叠（右下） */}
      <path d="M396 384l56-24 56 24-56 24z" fill={accent} opacity={0.9} />
      <path d="M396 360l56-24 56 24-56 24z" fill={lightBlue} opacity={0.9} />
      <path d="M396 336l56-24 56 24-56 24z" fill={pale} opacity={0.6} />
    </svg>
  );
}
