import { useEffect, useRef } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import "asciinema-player/dist/bundle/asciinema-player.css";

function Player({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let player: { dispose: () => void } | null = null;
    let disposed = false;
    // 动态加载：asciinema-player 在模块加载期访问 window，不能在 SSR 侧执行
    import("asciinema-player").then(({ create }) => {
      if (disposed || !ref.current) return;
      player = create(src, ref.current, {
        cols: 100,
        rows: 30,
        autoPlay: true,
        loop: true,
        speed: 1,
        theme: "dracula",
        fit: false,
      });
    });
    return () => {
      disposed = true;
      player?.dispose();
    };
  }, [src]);

  return <div ref={ref} />;
}

export default function TerminalPlayer(props: { src: string }) {
  return (
    <BrowserOnly fallback={<div>Loading terminal…</div>}>
      {() => <Player {...props} />}
    </BrowserOnly>
  );
}
