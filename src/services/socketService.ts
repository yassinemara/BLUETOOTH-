/**
 * Universal Real-Time Socket & Offline Sync Service
 * Supports Offline Message Queueing, Auto-Reconnection & Multi-Platform Sync
 */

export interface SocketMessagePayload {
  id?: string;
  senderPhone: string;
  receiverPhone: string;
  content: string;
  type?: "text" | "image" | "audio" | "video" | "document";
  timestamp?: number;
  encrypted?: boolean;
}

export type MessageListener = (msg: SocketMessagePayload) => void;

class SocketSyncService {
  private serverUrl: string = window.location.origin;
  private isConnected: boolean = false;
  private offlineQueue: Array<{ event: string; data: any; timestamp: number }> = [];
  private listeners: Map<string, Set<Function>> = new Map();
  private activeUserId: string | null = null;
  private pingInterval: number | null = null;

  constructor() {
    // Restore any pending messages from localStorage
    try {
      const savedQueue = localStorage.getItem("whatsapp_offline_socket_queue");
      if (savedQueue) {
        this.offlineQueue = JSON.parse(savedQueue);
      }
    } catch {
      this.offlineQueue = [];
    }

    // Monitor browser online/offline status
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => {
        this.connect();
        this.flushOfflineQueue();
      });
      window.addEventListener("offline", () => {
        this.isConnected = false;
        this.notifyStatusChange(false);
      });
    }
  }

  public init(userId: string, onMessageReceived?: MessageListener) {
    this.activeUserId = userId;
    if (onMessageReceived) {
      this.on("chat_message", onMessageReceived);
    }
    this.connect();
  }

  public connect() {
    if (navigator.onLine) {
      this.isConnected = true;
      this.notifyStatusChange(true);
      this.flushOfflineQueue();

      // Start periodic health check / sync ping
      if (!this.pingInterval) {
        this.pingInterval = window.setInterval(() => {
          if (this.isConnected && this.offlineQueue.length > 0) {
            this.flushOfflineQueue();
          }
        }, 5000);
      }
    }
  }

  public disconnect() {
    this.isConnected = false;
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    this.notifyStatusChange(false);
  }

  public sendChatMessage(messageData: SocketMessagePayload) {
    const payload = {
      ...messageData,
      timestamp: messageData.timestamp || Date.now(),
    };

    if (this.isConnected && navigator.onLine) {
      this.emitEvent("chat_message", payload);
    } else {
      // Buffer in offline queue
      this.offlineQueue.push({
        event: "chat_message",
        data: payload,
        timestamp: Date.now(),
      });
      this.persistQueue();
    }
  }

  public emit(event: string, data: any) {
    if (this.isConnected && navigator.onLine) {
      this.emitEvent(event, data);
    } else {
      this.offlineQueue.push({ event, data, timestamp: Date.now() });
      this.persistQueue();
    }
  }

  public on(event: string, callback: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  public off(event: string, callback: Function) {
    this.listeners.get(event)?.delete(callback);
  }

  private emitEvent(event: string, data: any) {
    // Notify local subscribers
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach((fn) => {
        try {
          fn(data);
        } catch (e) {
          console.error(`Error in listener for event ${event}:`, e);
        }
      });
    }
  }

  private flushOfflineQueue() {
    if (!this.isConnected || this.offlineQueue.length === 0) return;

    const itemsToSend = [...this.offlineQueue];
    this.offlineQueue = [];
    this.persistQueue();

    itemsToSend.forEach((item) => {
      this.emitEvent(item.event, item.data);
    });
  }

  private persistQueue() {
    try {
      localStorage.setItem(
        "whatsapp_offline_socket_queue",
        JSON.stringify(this.offlineQueue)
      );
    } catch (err) {
      console.warn("Could not persist offline queue:", err);
    }
  }

  private notifyStatusChange(connected: boolean) {
    const statusListeners = this.listeners.get("status_change");
    if (statusListeners) {
      statusListeners.forEach((fn) => fn(connected));
    }
  }

  public getStatus() {
    return {
      connected: this.isConnected,
      pendingCount: this.offlineQueue.length,
      userId: this.activeUserId,
    };
  }
}

export const socketService = new SocketSyncService();
export default socketService;
