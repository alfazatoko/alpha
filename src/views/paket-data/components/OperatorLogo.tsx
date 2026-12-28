import React, { useEffect, useState } from 'react';
import { cn } from '../../../lib/utils';
import axisLogo from '../../../assets/operators/axis.png';
import byuLogo from '../../../assets/operators/byu.png';
import im3Logo from '../../../assets/operators/im3.png';
import indosatLogo from '../../../assets/operators/indosat.png';
import smartfrenLogo from '../../../assets/operators/smartfren.png';
import telkomselLogo from '../../../assets/operators/telkomsel.png';
import triLogo from '../../../assets/operators/tri.png';
import xlLogo from '../../../assets/operators/xl.png';
import {
  PAKET_DATA_LOGO_UPDATED_EVENT,
  loadPaketDataCustomLogos,
  resolveOperatorLogoSlot,
} from '../storage';
import type { PaketDataLogoSlot } from '../types';

export const DEFAULT_OPERATOR_LOGO_ASSETS: Partial<Record<PaketDataLogoSlot, { src: string; alt: string }>> = {
  byu: { src: byuLogo, alt: 'by.U' },
  im3: { src: im3Logo, alt: 'IM3 Ooredoo' },
  indosat: { src: indosatLogo, alt: 'Indosat Ooredoo Hutchison' },
  telkomsel: { src: telkomselLogo, alt: 'Telkomsel' },
  xl: { src: xlLogo, alt: 'XL' },
  axis: { src: axisLogo, alt: 'AXIS' },
  tri: { src: triLogo, alt: 'Tri 3' },
  smartfren: { src: smartfrenLogo, alt: 'Smartfren' },
};

interface OperatorLogoProps {
  operator: 'Telkomsel' | 'Axis' | 'Indosat' | 'XL' | 'Tri' | 'Smartfren' | string;
  productName?: string;
  category?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<OperatorLogoProps['size']>, string> = {
  xs: 'w-7 h-7',
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

export const PaketDataOperatorLogo: React.FC<OperatorLogoProps> = ({
  operator,
  productName = '',
  category = '',
  className = '',
  size = 'md',
}) => {
  const [, setLogoVersion] = useState(0);

  useEffect(() => {
    const onLogosUpdated = () => setLogoVersion(v => v + 1);
    window.addEventListener(PAKET_DATA_LOGO_UPDATED_EVENT, onLogosUpdated);
    return () => window.removeEventListener(PAKET_DATA_LOGO_UPDATED_EVENT, onLogosUpdated);
  }, []);

  const opLower = (operator || '').toLowerCase();
  const catLower = (category || '').toLowerCase();
  const slot = resolveOperatorLogoSlot(operator, productName, category);
  const customLogos = loadPaketDataCustomLogos();
  const customSrc = customLogos[slot];
  const defaultBadge = DEFAULT_OPERATOR_LOGO_ASSETS[slot];

  const renderFallbackSvg = () => {
    // PLN / Listrik
    if (catLower === 'pln' || opLower.includes('pln')) {
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full block">
          <circle cx="50" cy="50" r="47" fill="#facc15" stroke="#ffffff" strokeWidth="3.5" />
          <polygon points="56,18 35,54 50,54 42,82 67,44 52,44" fill="#dc2626" />
        </svg>
      );
    }

    // Default / Lainnya
    const shortLabel = (operator || 'PD').trim().slice(0, 3).toUpperCase();
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full block">
        <defs>
          <radialGradient id="opDefGrad" cx="35%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="47" fill="url(#opDefGrad)" stroke="#ffffff" strokeWidth="3.5" />
        <text
          x="50"
          y="58"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="24"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {shortLabel}
        </text>
      </svg>
    );
  };

  const imgSrc = customSrc || defaultBadge?.src || null;
  const imgAlt = defaultBadge?.alt || operator || 'Provider';

  return (
    <div
      className={cn(
        SIZE_CLASSES[size],
        'rounded-full overflow-hidden shadow-xs shrink-0 inline-flex items-center justify-center',
        className
      )}
    >
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={imgAlt}
          draggable={false}
          className="w-full h-full object-cover rounded-full block select-none"
        />
      ) : (
        renderFallbackSvg()
      )}
    </div>
  );
};

export default PaketDataOperatorLogo;

