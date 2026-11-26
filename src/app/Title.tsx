import { useEffect, useRef, type ReactNode } from "react";

/**
 * A screen's heading. It takes focus when the screen appears, so keyboard and screen-reader
 * users land at the top of the new screen instead of wherever the old one left them.
 */
export function Title({ level = 2, children }: { level?: 1 | 2; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const Tag = level === 1 ? "h1" : "h2";
  return (
    <Tag ref={ref} tabIndex={-1} className="title">
      {children}
    </Tag>
  );
}
