import React from 'react';

interface SkewlLogoProps {
  size?: number;
  className?: string;
}

/**
 * Skewl cropped workshop emblem artwork.
 */
export const SkewlLogo: React.FC<SkewlLogoProps> = ({ size = 40, className = '' }) => {
  return (
    <img
      src="./skewl-icon.png"
      alt="Skewl Workshop Logo"
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        borderColor: 'var(--border-color)',
        boxShadow: '0 2px 0 var(--tactile-shadow)',
      }}
      className={`object-cover select-none rounded-[9px] border-[1.5px] ${className}`}
    />
  );
};
