import type { ReactNode } from 'react';
import styles from './GatherlyIcon.module.css';

// One outline family for interface controls. Labels carry the accessible name.
const drawings = {
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7-2.5 8h17c0-1-2.5-2-2.5-8Z" /><path d="M9.5 20a2.8 2.8 0 0 0 5 0" /></>,
  message: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />,
  mail: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  design: <><path d="m12 3.5 8.5 8.5-8.5 8.5L3.5 12z" /><circle cx="12" cy="12" r="2.2" /></>,
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.7 3.3-5.6 7-5.6s6.2 1.9 7 5.6" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 19c.6-3.3 2.8-5 6-5s5.4 1.7 6 5M16 5.3a3 3 0 0 1 0 5.8M17 14c2.4.3 4 2 4.5 4.5" /></>,
  shield: <><path d="M12 3 20 6v5c0 4.5-3.4 7.7-8 10-4.6-2.3-8-5.5-8-10V6z" /><path d="m8.5 12 2.3 2.3 4.7-5" /></>,
  layers: <><path d="m12 3.5 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5" /></>,
  sliders: <><path d="M4 7h9m4 0h3M4 17h3m4 0h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4M8 12h10" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.7 2.7 0 1 1 4.6 2c-1.3 1.1-2.1 1.6-2.1 3.2M12 17.5h.01" /></>,
  plus: <path d="M12 4v16M4 12h16" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  pointer: <path d="m5 3 13 11-6 1-3 6z" />,
  hand: <path d="M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-2.5 6-6.5 6H12c-2 0-3.5-1-4.5-2.5l-3-4a1.7 1.7 0 0 1 2.5-2.2l2 2" />,
  text: <path d="M4 6V4h16v2M12 4v16M8 20h8" />,
  palette: <><path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 1.3-3.5c-1-.8-.5-2.5.9-2.5H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z" /><circle cx="8" cy="9" r=".9" /><circle cx="12" cy="7" r=".9" /><circle cx="16" cy="9" r=".9" /><circle cx="7" cy="13" r=".9" /></>,
  calendar: <><rect x="3.5" y="5.5" width="17" height="15" rx="2" /><path d="M7.5 3.5v4M16.5 3.5v4M3.5 10h17" /></>,
  forward: <path d="M5 12h14m-7-7 7 7-7 7" />,
  up: <path d="M12 19V5m-7 7 7-7 7 7" />,
  down: <path d="M12 5v14m-7-7 7 7 7-7" />,
  northwest: <path d="M18 18 6 6m0 9V6h9" />,
  northeast: <path d="M6 18 18 6m-9 0h9v9" />,
  southwest: <path d="M18 6 6 18m0-9v9h9" />,
  southeast: <path d="M6 6 18 18m-9 0h9V9" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.3" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m4 17 5-5 3 3 4-5 5 6" /></>,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13.5" r="3.3" /></>,
  share: <><path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  link: <><path d="m10 14 4-4M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 0 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)" /></>,
  edit: <><path d="m4 16 11-11 4 4L8 20H4zM13 7l4 4" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" /></>,
  check: <path d="m4.5 12 5 5 10-10" />,
  scan: <><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M7 12h10" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  back: <path d="m12 5-7 7 7 7M5 12h15" />,
  external: <path d="M7 17 18 6M9 6h9v9" />,
  gift: <><path d="M4 11h16v9H4zM3 8h18v3H3zM12 8v12" /><path d="M12 8c-1-5-5-5-5-2 0 1.5 2 2 5 2Zm0 0c1-5 5-5 5-2 0 1.5-2 2-5 2Z" /></>,
  shirt: <path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z" />,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
} satisfies Record<string, ReactNode>;

export type GatherlyIconName = keyof typeof drawings;

export default function GatherlyIcon({ name, size = 20, className }: {
  name: GatherlyIconName; size?: number; className?: string;
}) {
  return (
    <svg className={[styles.icon, className].filter(Boolean).join(' ')} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {drawings[name]}
    </svg>
  );
}

export function IconLabel({ name, children }: { name: GatherlyIconName; children: ReactNode }) {
  return <span className={styles.label}><GatherlyIcon name={name} />{children}</span>;
}
