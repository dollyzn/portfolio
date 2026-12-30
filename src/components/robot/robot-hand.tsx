import type { Ref } from "react";

/** O cursor do robô, com nome para ninguém achar que é o da pessoa. */
export function RobotHand({ ref, label, style }: { ref?: Ref<HTMLSpanElement>; label: string; style?: React.CSSProperties }) {
  return (
    <span ref={ref} className="robot-hand" style={style}>
      <svg viewBox="0 0 24 24">
        <path d="M4 2l15 11.5-6.7.9L9 21z" fill="#fff" stroke="#15161a" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span>{label}</span>
    </span>
  );
}
