import React, { useState, useEffect } from "react";
import { getCachedMediaUrl } from "../utils/mediaCache";

interface CachedMediaImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  fallbackSrc?: string;
}

export function CachedMediaImage({ src, fallbackSrc, className, alt, onClick, ...rest }: CachedMediaImageProps) {
  const [currentSrc, setCurrentSrc] = useState<string | undefined>(src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!src) {
      setCurrentSrc(fallbackSrc);
      return;
    }

    // Immediately resolve from cache or initiate background cache
    getCachedMediaUrl(src)
      .then((cachedUrl) => {
        if (isMounted && cachedUrl) {
          setCurrentSrc(cachedUrl);
        }
      })
      .catch(() => {
        if (isMounted) {
          setCurrentSrc(src);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [src, fallbackSrc]);

  return (
    <img
      src={currentSrc || src}
      alt={alt || "وسائط"}
      className={`${className || ""} transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-90"}`}
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (fallbackSrc && currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        }
      }}
      onClick={onClick}
      loading="lazy"
      decoding="async"
      {...rest}
    />
  );
}

export default CachedMediaImage;
