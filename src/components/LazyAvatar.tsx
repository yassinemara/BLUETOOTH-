import React, { useState, useEffect, useRef } from "react";
import { User } from "lucide-react";

export interface LazyAvatarProps {
  src?: string;
  alt: string;
  className?: string;
  sizeClassName?: string; // e.g. "w-12 h-12"
  fallbackName?: string;
  badge?: React.ReactNode;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * LazyAvatar Component
 * Implements lazy loading via IntersectionObserver and native loading="lazy" decoding="async".
 * Reduces memory footprint for large contact lists by deferring image loading until near viewport.
 */
export const LazyAvatar: React.FC<LazyAvatarProps> = ({
  src,
  alt,
  className = "",
  sizeClassName = "w-12 h-12",
  fallbackName,
  badge,
  onClick,
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
  }, [src]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!("IntersectionObserver" in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: "150px" } // Preload images 150px before entering viewport
    );

    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
    };
  }, [src]);

  const getInitial = (name?: string) => {
    if (!name) return "?";
    const trimmed = name.trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
  };

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`relative shrink-0 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-600 dark:text-slate-200 select-none ${sizeClassName} ${className}`}
    >
      {/* Placeholder / Skeleton loader when image is offscreen or still loading */}
      {(!isVisible || (!isLoaded && !hasError)) && (
        <div className="absolute inset-0 bg-slate-200 dark:bg-slate-700 animate-pulse flex items-center justify-center text-xs font-bold text-slate-500 dark:text-slate-300">
          {getInitial(fallbackName || alt)}
        </div>
      )}

      {/* Actual Avatar Image with Lazy Loading & Memory Optimization */}
      {isVisible && src && !hasError && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          className={`w-full h-full object-cover rounded-full transition-opacity duration-300 ${
            isLoaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Fallback initial if src fails to load or is invalid */}
      {(hasError || !src) && (
        <div className="w-full h-full bg-emerald-600 text-white flex items-center justify-center text-sm font-extrabold">
          {fallbackName ? getInitial(fallbackName) : <User className="w-1/2 h-1/2" />}
        </div>
      )}

      {/* Optional Status Badge overlay */}
      {badge}
    </div>
  );
};

export default LazyAvatar;
