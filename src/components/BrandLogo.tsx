import React, { useState } from 'react';

interface BrandLogoProps {
  src?: string;
  alt: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ src, alt, className = 'h-8 w-8' }) => {
  const [failed, setFailed] = useState(false);
  const effectiveSrc = !failed && src ? src : '/icon.svg';

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-lg object-cover`}
    />
  );
};
