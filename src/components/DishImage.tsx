import { useState } from 'react';
import { Utensils } from 'lucide-react';

interface DishImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

export function DishImage({ src, alt, title, className = 'w-full h-full object-cover' }: DishImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className="w-full h-full bg-surface-container flex flex-col items-center justify-center gap-2 text-on-surface-variant px-4 text-center"
        role="img"
        aria-label={alt}
      >
        <Utensils className="w-7 h-7 text-primary/70" aria-hidden="true" />
        <span className="font-headline text-sm font-semibold text-on-surface">{title}</span>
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
