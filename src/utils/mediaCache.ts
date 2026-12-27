// Media & Image Caching Utility using Web Cache API (with fallback)
// Enables instant loading of images, audio, video and media across conversations

const CACHE_NAME = "bt-wa-media-cache-v1";

// In-memory Blob URL cache to prevent multiple fetches during the same session
const memoryBlobUrlCache = new Map<string, string>();

/**
 * Retrieves a cached media URL or fetches, caches, and returns a local object URL.
 * Works seamlessly with Base64 data URLs, remote URLs, and blob URLs.
 */
export async function getCachedMediaUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;

  // Base64 data URLs don't require network fetching, return directly
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }

  // Check in-memory blob URL cache first for 0ms retrieval
  if (memoryBlobUrlCache.has(url)) {
    return memoryBlobUrlCache.get(url)!;
  }

  // Check Cache API if supported in browser environment
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cachedResponse = await cache.match(url);

      if (cachedResponse) {
        const blob = await cachedResponse.blob();
        const blobUrl = URL.createObjectURL(blob);
        memoryBlobUrlCache.set(url, blobUrl);
        return blobUrl;
      }

      // Fetch from network, cache it, and return local object URL
      try {
        const response = await fetch(url, { mode: "cors" });
        if (response.ok) {
          // Clone the response before consuming it for the cache
          await cache.put(url, response.clone());
          const blob = await response.blob();
          const blobUrl = URL.createObjectURL(blob);
          memoryBlobUrlCache.set(url, blobUrl);
          return blobUrl;
        }
      } catch (fetchErr) {
        console.warn("Media caching fetch warning:", fetchErr);
      }
    } catch (cacheErr) {
      console.warn("Cache API access warning:", cacheErr);
    }
  }

  // Fallback to original URL
  return url;
}

/**
 * Pre-caches a media URL in the background without blocking the UI
 */
export async function preCacheMedia(url: string | undefined): Promise<void> {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) return;
  
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const match = await cache.match(url);
      if (!match) {
        const response = await fetch(url, { mode: "cors" });
        if (response.ok) {
          await cache.put(url, response);
        }
      }
    } catch (e) {
      // Non-blocking background error
    }
  }
}

/**
 * Clears all cached media from the Cache API
 */
export async function clearMediaCache(): Promise<boolean> {
  memoryBlobUrlCache.clear();
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      return await caches.delete(CACHE_NAME);
    } catch (e) {
      console.warn("Failed to clear media cache:", e);
      return false;
    }
  }
  return false;
}
