import { useId, type SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 22, children, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const CloseIcon = (p: IconProps) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
/** Points "back" in reading direction: flips automatically in RTL. */
export const BackIcon = ({ className = '', ...p }: IconProps) => (
  <Svg className={`rtl:-scale-x-100 ${className}`} {...p}><path d="M15 5l-7 7 7 7" /></Svg>
);
export const ChevronIcon = ({ className = '', ...p }: IconProps) => (
  <Svg className={`rtl:-scale-x-100 ${className}`} {...p}><path d="m9 5 7 7-7 7" /></Svg>
);
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2.2" />
    <circle cx="10" cy="17" r="2.2" />
  </Svg>
);
export const GuideIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5zM9 8h7M9 11.5h5" />
  </Svg>
);
export const UsersIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19.5c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.5 14.7c1.8.6 3 2.3 3.5 4.8" />
  </Svg>
);
export const ReportIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5M10 13h6M10 17h4" />
  </Svg>
);

/** The Hesba mark (split circle on the sunset tile), drawn as SVG so it stays crisp at any size. */
export function LogoMark({ size = 30 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5e7a" />
          <stop offset="1" stopColor="#ffb066" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${id})`} />
      <g fill="#fff">
        <path d="M30.5 11.6A20.5 20.5 0 0 0 11.6 30.5h18.9z" opacity=".82" />
        <path d="M33.5 11.6v18.9h18.9A20.5 20.5 0 0 0 33.5 11.6z" />
        <path d="M11.6 33.5a20.5 20.5 0 0 0 18.9 18.9V33.5z" opacity=".86" />
        <path d="M33.5 52.4a20.5 20.5 0 0 0 18.9-18.9H33.5z" opacity=".93" />
      </g>
      <circle cx="32" cy="32" r="4.6" fill="#ff5e7a" />
    </svg>
  );
}
