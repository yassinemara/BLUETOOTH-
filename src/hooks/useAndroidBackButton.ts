/**
 * Android Hardware Back Button & App Lifecycle Persistence Hook
 * Uses dynamic import of @capacitor/app so web/PWA builds never crash
 * when running outside a native Capacitor Android shell.
 */

import { useEffect, useRef } from "react";
import { isCapacitorNative } from "../services/androidPermissionsService";

export interface UseAndroidBackButtonOptions {
  /**
   * Attempts to close the topmost open modal/overlay/viewer.
   * Return true if a modal was closed so the back event is consumed.
   */
  closeTopmostModal: () => boolean;
  /** Currently open chat contact ID (null/empty when on chats list). */
  activeContactId: string | null;
  /** Closes the currently active chat and returns to the chats list. */
  onCloseActiveChat: () => void;
  /** Active bottom/main tab name (e.g. 'chats' | 'status' | 'calls' | 'ai'). */
  activeTab: string;
  /** Returns to the main 'chats' tab from a secondary tab. */
  onReturnToChatsTab: () => void;
  /** Flushes localStorage / IndexedDB state before pause or exit. */
  onPersistState: () => void;
  /** Displays a brief in-app toast message (e.g. double-back exit notice). */
  onShowToast: (message: string) => void;
  /** Time window (ms) for double-tap back to exit. Defaults to 2000ms. */
  exitWindowMs?: number;
}

interface PluginListenerHandleLike {
  remove: () => Promise<void> | void;
}

export function useAndroidBackButton({
  closeTopmostModal,
  activeContactId,
  onCloseActiveChat,
  activeTab,
  onReturnToChatsTab,
  onPersistState,
  onShowToast,
  exitWindowMs = 2000,
}: UseAndroidBackButtonOptions): void {
  const lastBackPressRef = useRef<number>(0);

  // Store latest callbacks/state in refs to avoid re-subscribing native listeners on every render
  const handlersRef = useRef({
    closeTopmostModal,
    activeContactId,
    onCloseActiveChat,
    activeTab,
    onReturnToChatsTab,
    onPersistState,
    onShowToast,
    exitWindowMs,
  });

  useEffect(() => {
    handlersRef.current = {
      closeTopmostModal,
      activeContactId,
      onCloseActiveChat,
      activeTab,
      onReturnToChatsTab,
      onPersistState,
      onShowToast,
      exitWindowMs,
    };
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const safePersist = () => {
      try {
        handlersRef.current.onPersistState();
      } catch {
        // Never crash on background/exit persistence
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        safePersist();
      }
    };

    const handlePageHide = () => {
      safePersist();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    let disposed = false;
    const listenerHandles: PluginListenerHandleLike[] = [];

    const setupCapacitorListeners = async () => {
      if (!isCapacitorNative()) return;

      try {
        const mod = await import("@capacitor/app");
        const CapApp = mod.App;
        if (!CapApp || disposed) return;

        const backHandle = await CapApp.addListener("backButton", () => {
          try {
            const current = handlersRef.current;

            // 1. Always close the topmost open modal/drawer/viewer first
            if (current.closeTopmostModal()) {
              lastBackPressRef.current = 0;
              return;
            }

            // 2. If inside an open chat, go back to the chats list
            if (current.activeContactId) {
              lastBackPressRef.current = 0;
              current.onCloseActiveChat();
              return;
            }

            // 3. If on a secondary tab (status / calls / ai / etc.), return to chats
            if (current.activeTab && current.activeTab !== "chats") {
              lastBackPressRef.current = 0;
              current.onReturnToChatsTab();
              return;
            }

            // 4. On main chats screen: require double press within 2000ms to exit
            const now = Date.now();
            if (now - lastBackPressRef.current < current.exitWindowMs) {
              safePersist();
              try {
                CapApp.exitApp();
              } catch {
                // Ignore if exitApp is unavailable
              }
            } else {
              lastBackPressRef.current = now;
              current.onShowToast("اضغط مرة أخرى للخروج");
            }
          } catch {
            // Swallow unexpected handler errors to prevent WebView freeze
          }
        });

        if (disposed) {
          await Promise.resolve(backHandle.remove()).catch(() => {});
          return;
        }
        listenerHandles.push(backHandle);

        const stateHandle = await CapApp.addListener("appStateChange", ({ isActive }) => {
          if (!isActive) {
            safePersist();
          }
        });

        if (disposed) {
          await Promise.resolve(stateHandle.remove()).catch(() => {});
          return;
        }
        listenerHandles.push(stateHandle);
      } catch {
        // @capacitor/app unavailable or running in browser; safely ignore
      }
    };

    void setupCapacitorListeners();

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      listenerHandles.forEach((handle) => {
        try {
          void Promise.resolve(handle.remove()).catch(() => {});
        } catch {
          // Ignore cleanup errors
        }
      });
    };
  }, []);
}
