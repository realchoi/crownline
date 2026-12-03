export interface BrandMarkProps {
  className?: string;
}

/** Crownline · 王冠纪品牌徽标（商周金文「王」字拱弧地基、玉圭立柱与鎏金纪年衡）。 */
export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      className={className ? `brand-mark ${className}` : "brand-mark"}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path className="brand-mark-gold" d="M32 8.5 L35.2 12 L32 15.5 L28.8 12 Z" />
      <path
        className="brand-mark-stroke"
        d="M14 19 Q32 24 50 19"
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path className="brand-mark-primary" d="M29.5 21 H34.5 L35.3 46.5 H28.7 Z" />
      <path className="brand-mark-gold" d="M16 33 L19.5 30.7 H44.5 L48 33 L44.5 35.3 H19.5 Z" />
      <path
        className="brand-mark-stroke"
        d="M9.5 53 Q32 41 54.5 53"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
