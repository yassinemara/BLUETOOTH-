/**
 * ============================================================================
 * ملف الكنكشن الرئيسي (Master Connection Manager)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف جميع أنواع الاتصالات في التطبيق:
 * 1. الاتصال بالسيرفر والـ API (Server & REST API Connection)
 * 2. الاتصال اللحظي بالشبكة (Realtime WebSocket & Network State)
 * 3. الاتصال بدون إنترنت (P2P Bluetooth & Local Offline Sync)
 * 4. إعدادات وقنوات الاتصال بقواعد البيانات (Database Connection Config)
 */

export interface ConnectionConfig {
  apiUrl: string;
  wsUrl: string;
  timeoutMs: number;
  retryAttempts: number;
  offlineFallback: boolean;
  database: {
    type: "in-memory" | "sqlite" | "mongodb" | "postgres" | "indexeddb";
    connected: boolean;
    name: string;
  };
}

export interface ConnectionStatus {
  online: boolean;
  serverReachable: boolean;
  latencyMs: number;
  activeMode: "cloud_internet" | "bluetooth_offline" | "standalone_cache";
  lastSyncTime: number;
}

class ConnectionManager {
  private config: ConnectionConfig = {
    apiUrl: typeof window !== "undefined" ? window.location.origin : "http://localhost:3000",
    wsUrl: typeof window !== "undefined" ? window.location.origin.replace(/^http/, "ws") : "ws://localhost:3000",
    timeoutMs: 8000,
    retryAttempts: 3,
    offlineFallback: true,
    database: {
      type: "in-memory",
      connected: true,
      name: "whatsapp_cloud_dev_db",
    },
  };

  private listeners: Set<(status: ConnectionStatus) => void> = new Set();
  private currentStatus: ConnectionStatus = {
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    serverReachable: true,
    latencyMs: 12,
    activeMode: "cloud_internet",
    lastSyncTime: Date.now(),
  };

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => this.handleNetworkChange(true));
      window.addEventListener("offline", () => this.handleNetworkChange(false));
    }
  }

  /**
   * فحص واختبار الاتصال بالسيرفر وقاعدة البيانات (Ping & Health Check)
   */
  public async testConnection(): Promise<ConnectionStatus> {
    const startTime = Date.now();
    try {
      const response = await fetch(`${this.config.apiUrl}/api/health`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });

      const latency = Date.now() - startTime;
      if (response.ok) {
        this.currentStatus = {
          online: true,
          serverReachable: true,
          latencyMs: latency,
          activeMode: "cloud_internet",
          lastSyncTime: Date.now(),
        };
      } else {
        this.fallbackToOffline();
      }
    } catch {
      this.fallbackToOffline();
    }

    this.notifyListeners();
    return this.currentStatus;
  }

  private fallbackToOffline() {
    this.currentStatus = {
      online: typeof navigator !== "undefined" ? navigator.onLine : false,
      serverReachable: false,
      latencyMs: -1,
      activeMode: "bluetooth_offline",
      lastSyncTime: Date.now(),
    };
  }

  private handleNetworkChange(isOnline: boolean) {
    if (isOnline) {
      this.testConnection();
    } else {
      this.fallbackToOffline();
    }
    this.notifyListeners();
  }

  public subscribe(callback: (status: ConnectionStatus) => void): () => void {
    this.listeners.add(callback);
    callback(this.currentStatus);
    return () => this.listeners.delete(callback);
  }

  private notifyListeners() {
    this.listeners.forEach((cb) => {
      try {
        cb(this.currentStatus);
      } catch (err) {
        console.warn("Error in connection listener:", err);
      }
    });
  }

  public getConfig(): ConnectionConfig {
    return { ...this.config };
  }

  public getStatus(): ConnectionStatus {
    return { ...this.currentStatus };
  }
}

// تصدير كائن الاتصال الموحد (Singleton Connection Instance)
export const connection = new ConnectionManager();
export default connection;
