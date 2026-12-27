/**
 * ============================================================================
 * ملف الأي سنكرنس (Asynchronous Operations & Task Queue Manager - Async)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف جميع العمليات غير المتزامنة (Asynchronous Tasks) في التطبيق:
 * 1. طابور المهام غير المتزامنة مع إعادة المحاولة التلقائية (Async Task Queue & Retry)
 * 2. طلبات الشبكة والـ API مع مهلة زمنية (Async Fetch with Timeout & Backoff)
 * 3. المزامنة اللحظية في الخلفية للرسائل والوسائط (Async Background Sync)
 * 4. إدارة الوعود المتزامنة وتوزيع الأحمال (Async Promise Pool & Concurrency)
 */

export interface AsyncTask<T = any> {
  id: string;
  name: string;
  execute: () => Promise<T>;
  retries?: number;
  timeoutMs?: number;
  priority?: number;
}

export class AsynchronousManager {
  private queue: AsyncTask[] = [];
  private isProcessing = false;
  private maxConcurrency = 3;
  private activeWorkers = 0;

  /**
   * تأخير غير متزامن آمن (Async Sleep / Delay)
   */
  public async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * تنفيذ طلب غير متزامن مع مهلة زمنية قاطعة (Async Fetch with Timeout)
   */
  public async fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 7000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * تنفيذ دالة غير متزامنة مع إعادة محاولة تلقائية (Async Retry with Exponential Backoff)
   */
  public async retryAsync<T>(
    fn: () => Promise<T>,
    maxRetries = 3,
    delayMs = 1000,
    factor = 2
  ): Promise<T> {
    let currentDelay = delayMs;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        if (attempt === maxRetries) {
          throw error;
        }
        await this.sleep(currentDelay);
        currentDelay *= factor;
      }
    }
    throw new Error("Async retry exhausted");
  }

  /**
   * إضافة مهمة غير متزامنة إلى طابور المعالجة (Enqueue Async Task)
   */
  public enqueue<T>(task: AsyncTask<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const wrappedTask: AsyncTask = {
        ...task,
        execute: async () => {
          try {
            const res = await (task.timeoutMs
              ? Promise.race([
                  task.execute(),
                  new Promise<never>((_, rej) =>
                    setTimeout(() => rej(new Error(`Async Task ${task.id} timed out`)), task.timeoutMs)
                  ),
                ])
              : task.execute());
            resolve(res);
            return res;
          } catch (err) {
            reject(err);
            throw err;
          }
        },
      };

      this.queue.push(wrappedTask);
      this.queue.sort((a, b) => (b.priority || 0) - (a.priority || 0));
      this.processQueue();
    });
  }

  /**
   * معالجة طابور المهام غير المتزامنة مع التحكم في التزامن (Async Worker Pool)
   */
  private async processQueue(): Promise<void> {
    if (this.activeWorkers >= this.maxConcurrency || this.queue.length === 0) {
      return;
    }

    this.activeWorkers++;
    const nextTask = this.queue.shift();

    if (nextTask) {
      try {
        await nextTask.execute();
      } catch (err) {
        console.warn(`[AsynchronousManager] Error executing async task ${nextTask.name}:`, err);
      } finally {
        this.activeWorkers--;
        this.processQueue();
      }
    } else {
      this.activeWorkers--;
    }
  }

  /**
   * تنفيذ مصفوفة عمليات غير متزامنة بالدفعات (Async Batch Processor)
   */
  public async batchProcessAsync<T, R>(
    items: T[],
    batchSize: number,
    handler: (item: T) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map((item) => handler(item)));
      results.push(...batchResults);
    }
    return results;
  }
}

// تصدير نسخة الكائن غير المتزامن (Singleton Asynchronous Instance)
export const asyncManager = new AsynchronousManager();
export default asyncManager;
