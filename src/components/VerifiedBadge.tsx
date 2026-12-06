import React from 'react';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
};

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ size = 'sm', className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    role="img"
    aria-label="Cuenta verificada"
    className={`${SIZE_MAP[size]} shrink-0 inline-block ${className}`}
  >
    <path
      d="M12 2L14.85 3.95L18.25 3.65L19.65 6.8L22.55 8.55L21.7 11.9L22.55 15.25L19.65 17L18.25 20.15L14.85 19.85L12 21.8L9.15 19.85L5.75 20.15L4.35 17L1.45 15.25L2.3 11.9L1.45 8.55L4.35 6.8L5.75 3.65L9.15 3.95L12 2Z"
      fill="#1D9BF0"
    />
    <path
      d="M8.7 12.1L10.95 14.35L15.55 9.55"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
