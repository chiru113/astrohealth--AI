import { useState } from 'react';
import { Orbit } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = '', fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#0B1221] to-slate-950 text-slate-400 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Orbit className="h-7 w-7 text-cyan-400/70 mb-2" />
        <span className="text-xs font-mono text-slate-400">{fallbackLabel ?? alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
