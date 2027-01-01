import { BarChart3 } from 'lucide-react';

export default function Brand({ light = false }: { light?: boolean }) {
  return <span className={`brand-lockup ${light ? 'brand-light' : ''}`}>
    <span className="brand-lockup-mark"><BarChart3 size={18} strokeWidth={2.5} /></span>
    <span>clarity<span className="brand-dot">.</span></span>
  </span>;
}
