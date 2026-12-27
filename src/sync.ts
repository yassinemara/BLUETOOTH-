/**
 * ============================================================================
 * ملف السنكرنس المباشر (Synchronous Operations Manager - Sync)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف جميع العمليات المتزامنة الفورية (Synchronous Tasks) في التطبيق:
 * 1. القراءة والكتابة المتزامنة في الذاكرة والكاش الفوري (Sync In-Memory Cache)
 * 2. المزامنة اللحظية لحالات المحادثات والرسائل (Sync State Reconciliation)
 * 3. التشفير وفك التشفير الحسابي الفوري (Sync Cryptography & Hash Checks)
 * 4. ناقل الأحداث المتزامن الفوري (Sync Pub/Sub Event Bus)
 */

export interface SyncMessagePayload {
  id: string;
  senderId: string;
  receiverPhone: string;
  text: string;
  timestamp: number;
  status: "sent" | "delivered" | "read";
}

export class SynchronousManager {
  private syncStore: Map<string, any> = new Map();
  private listeners: Map<string, Set<(data: any) => void>> = new Map();

  /**
   * حفظ فوري متزامن بدون انتظار (Synchronous Set)
   */
  public setSync<T>(key: string, value: T): void {
    this.syncStore.set(key, value);
    this.dispatchSync(key, value);
  }

  /**
   * قراءة فورية متزامنة (Synchronous Get)
   */
  public getSync<T>(key: string, defaultValue?: T): T | undefined {
    return this.syncStore.has(key) ? (this.syncStore.get(key) as T) : defaultValue;
  }

  /**
   * حذف فوري متزامن (Synchronous Delete)
   */
  public deleteSync(key: string): boolean {
    const deleted = this.syncStore.delete(key);
    if (deleted) {
      this.dispatchSync(key, null);
    }
    return deleted;
  }

  /**
   * فحص متزامن لوجود مفتاح في الكاش (Synchronous Has)
   */
  public hasSync(key: string): boolean {
    return this.syncStore.has(key);
  }

  /**
   * مزامنة وتصفية الرسائل المتزامنة فورياً بالترتيب الزمني (Synchronous Message Sorting)
   */
  public sortMessagesSync(messages: SyncMessagePayload[]): SyncMessagePayload[] {
    return [...messages].sort((a, b) => a.timestamp - b.timestamp);
  }

  /**
   * حساب التجزئة الفوري المتزامن (Synchronous Hash Verification)
   */
  public computeFastHashSync(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0; // Convert to 32bit integer
    }
    return hash;
  }

  /**
   * تسجيل مستمع للأحداث المتزامنة (Synchronous Event Listener)
   */
  public onSync(event: string, callback: (data: any) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  /**
   * إطلاق حدث فوري متزامن بدون تأخير (Synchronous Event Dispatch)
   */
  public dispatchSync(event: string, data: any): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      for (const cb of callbacks) {
        try {
          cb(data);
        } catch (err) {
          console.error(`[SynchronousManager] Sync dispatch error on ${event}:`, err);
        }
      }
    }
  }

  /**
   * تفريغ الذاكرة المتزامنة
   */
  public clearSync(): void {
    this.syncStore.clear();
  }
}

// تصدير نسخة الكائن المتزامن (Singleton Synchronous Instance)
export const syncManager = new SynchronousManager();
export default syncManager;
