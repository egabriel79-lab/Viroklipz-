import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  onClick?: () => void;
  iconOnlyOnTablet?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  onClick,
  iconOnlyOnTablet = false,
}) => {
  const content = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`rounded-lg bg-[#AB1C69] flex items-center justify-center shrink-0 ${
          size === 'sm' ? 'w-8 h-8' : 'w-9 h-9'
        }`}
      >
        <svg
          width={size === 'sm' ? 16 : 20}
          height={size === 'sm' ? 16 : 20}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path d="M8 5.5L19 12L8 18.5V5.5Z" fill="#FFFFFF" />
          <path d="M5 7V17" stroke="#00F0B5" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </span>
      <span
        className={`font-[Instrument_Sans] font-bold tracking-tight text-[#FFEFF2] ${
          size === 'sm' ? 'text-base' : 'text-lg'
        } ${iconOnlyOnTablet ? 'hidden lg:inline' : ''}`}
      >
        ViroKlipz
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0B5] rounded-lg"
      >
        {content}
      </button>
    );
  }

  return content;
};
