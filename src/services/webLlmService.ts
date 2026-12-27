/**
 * Dual-Engine RAM-Safe Offline AI Service (WebGPU WebLLM + CPU/WASM Transformers.js)
 *
 * Designed for mid-range Android phones (4GB–6GB RAM) and Capacitor WebView:
 * 1. WebGPU devices (6GB+ RAM): supports `Qwen2.5-1.5B-Instruct-q4f16_1-MLC` (max cap)
 *    or `Qwen2.5-0.5B-Instruct-q4f16_1-MLC`.
 * 2. WebGPU devices (4GB–5GB RAM): capped at `Qwen2.5-0.5B-Instruct-q4f16_1-MLC`.
 * 3. Non-WebGPU devices (CPU/WASM fallback via lazy-loaded `@huggingface/transformers`):
 *    - 6GB+ RAM: defaults to `onnx-community/Qwen2.5-0.5B-Instruct` (`dtype: "q4"`, `device: "wasm"`).
 *    - 4GB–5GB or unknown RAM in WebView: defaults to `onnx-community/SmolLM2-360M-Instruct` (`dtype: "q4"`, `device: "wasm"`).
 *    - Single-threaded WASM (`numThreads = 1`) avoids `SharedArrayBuffer`/COOP-COEP errors in WebView.
 * 4. Manual download only (never auto-downloads on launch) + 3-minute idle auto-unload
 *    that releases RAM while keeping downloaded weights cached for fast reload.
 */

import type { InitProgressReport, MLCEngine } from "@mlc-ai/web-llm";

export const PRIMARY_MODEL = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";
export const FALLBACK_MODEL = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
export const FAST_FALLBACK_MODEL = FALLBACK_MODEL;

export const WASM_QWEN_MODEL = "onnx-community/Qwen2.5-0.5B-Instruct";
export const WASM_SMOL_MODEL = "onnx-community/SmolLM2-360M-Instruct";

export type LocalEngineBackend = "webgpu" | "wasm" | "none";

export interface LocalModelSpec {
  id: string;
  backend: "webgpu" | "wasm";
  label: string;
  shortLabel: string;
  approxDownloadMB: number;
  vramRequiredMB: number;
  minRamGB: number;
  minRamGBWebView: number;
  maxTokens: number;
}

export const LOCAL_MODEL_SPECS: Record<string, LocalModelSpec> = {
  [PRIMARY_MODEL]: {
    id: PRIMARY_MODEL,
    backend: "webgpu",
    label: "Qwen 2.5 1.5B (WebGPU — الحد الأقصى)",
    shortLabel: "1.5B GPU",
    approxDownloadMB: 950,
    vramRequiredMB: 1630,
    minRamGB: 6,
    minRamGBWebView: 6,
    maxTokens: 512,
  },
  [FALLBACK_MODEL]: {
    id: FALLBACK_MODEL,
    backend: "webgpu",
    label: "Qwen 2.5 0.5B (WebGPU — خفيف)",
    shortLabel: "0.5B GPU",
    approxDownloadMB: 380,
    vramRequiredMB: 945,
    minRamGB: 4,
    minRamGBWebView: 4,
    maxTokens: 384,
  },
  [WASM_QWEN_MODEL]: {
    id: WASM_QWEN_MODEL,
    backend: "wasm",
    label: "Qwen 2.5 0.5B (CPU/WASM — عربي أقوى)",
    shortLabel: "0.5B CPU",
    approxDownloadMB: 350,
    vramRequiredMB: 780,
    minRamGB: 6,
    minRamGBWebView: 6,
    maxTokens: 256,
  },
  [WASM_SMOL_MODEL]: {
    id: WASM_SMOL_MODEL,
    backend: "wasm",
    label: "SmolLM2 360M (CPU/WASM — فائق الخفة)",
    shortLabel: "360M CPU",
    approxDownloadMB: 210,
    vramRequiredMB: 520,
    minRamGB: 4,
    minRamGBWebView: 4,
    maxTokens: 220,
  },
};

export interface DeviceCapabilityReport {
  backend: LocalEngineBackend;
  isAndroidWebView: boolean;
  isCapacitorNative: boolean;
  hasWebGpuApi: boolean;
  hasUsableWebGpuAdapter: boolean;
  deviceMemoryGB: number | null;
  availableStorageMB: number | null;
  canRunLocalLlm: boolean;
  recommendedModel: string | null;
  maxAllowedModel: string | null;
  reason: string;
}

export type WebLlmStatus =
  | "idle"
  | "checking"
  | "downloading"
  | "paused"
  | "ready"
  | "error"
  | "unsupported";

export interface WebLlmState {
  isWebGpuSupported: boolean;
  activeBackend: LocalEngineBackend;
  status: WebLlmStatus;
  selectedModel: string;
  progressText: string;
  progressPercent: number;
  timeElapsedSeconds?: number;
  error: string | null;
  activeModelName: string;
  isFallback: boolean;
  canResume: boolean;
  isIdleUnloaded: boolean;
  cachedModels: string[];
  capabilities: DeviceCapabilityReport;
}

interface StoredDownloadMeta {
  modelId: string;
  progressPercent: number;
  interrupted: boolean;
  updatedAt: number;
}

type StateListener = (state: WebLlmState) => void;

type TransformersPipeline = {
  (
    messages: { role: string; content: string }[] | string,
    options?: Record<string, unknown>
  ): Promise<unknown>;
  dispose?: () => Promise<void> | void;
};

const DOWNLOAD_META_STORAGE_KEY = "bt_wa_webllm_download_meta";
const WASM_CACHED_MODELS_KEY = "bt_wa_wasm_cached_models";
const MIN_STORAGE_HEADROOM_MB = 200;
const MAX_HISTORY_MESSAGES = 6;
const MAX_STUDY_CONTEXT_CHARS = 1400;
const IDLE_UNLOAD_MS = 3 * 60 * 1000; // Auto-unload after 3 minutes of inactivity

function readDownloadMeta(): StoredDownloadMeta | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(DOWNLOAD_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDownloadMeta;
    if (!parsed || typeof parsed.modelId !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDownloadMeta(meta: StoredDownloadMeta | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (!meta) {
      localStorage.removeItem(DOWNLOAD_META_STORAGE_KEY);
    } else {
      localStorage.setItem(DOWNLOAD_META_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
}

function readWasmCachedModelIds(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(WASM_CACHED_MODELS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.filter((id): id is string => typeof id === "string" && id in LOCAL_MODEL_SPECS)
      : [];
  } catch {
    return [];
  }
}

function saveWasmCachedModelIds(ids: string[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    const unique = Array.from(new Set(ids.filter((id) => id in LOCAL_MODEL_SPECS)));
    localStorage.setItem(WASM_CACHED_MODELS_KEY, JSON.stringify(unique));
  } catch {
    // Ignore
  }
}

function detectCapacitorNative(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  if (cap && typeof cap.isNativePlatform === "function") {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return false;
}

function detectAndroidWebView(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (!/Android/i.test(ua)) return false;
  return (
    /\bwv\b/i.test(ua) ||
    /Version\/\d+\.\d+.*Chrome\/\d+/i.test(ua) ||
    detectCapacitorNative()
  );
}

function readDeviceMemoryGB(): number | null {
  if (typeof navigator === "undefined") return null;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return typeof mem === "number" && Number.isFinite(mem) && mem > 0 ? mem : null;
}

async function estimateAvailableStorageMB(): Promise<number | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return null;
  }
  try {
    const estimate = await navigator.storage.estimate();
    if (typeof estimate.quota === "number") {
      const used = typeof estimate.usage === "number" ? estimate.usage : 0;
      return Math.max(0, Math.round((estimate.quota - used) / (1024 * 1024)));
    }
    return null;
  } catch {
    return null;
  }
}

async function probeWebGpuAdapter(): Promise<{ hasApi: boolean; hasAdapter: boolean }> {
  if (typeof navigator === "undefined") return { hasApi: false, hasAdapter: false };
  const gpu = (
    navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<{ limits?: { maxBufferSize?: number } } | null> };
    }
  ).gpu;

  if (!gpu || typeof gpu.requestAdapter !== "function") {
    return { hasApi: false, hasAdapter: false };
  }

  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) {
      return { hasApi: true, hasAdapter: false };
    }
    const maxBuffer = adapter.limits?.maxBufferSize;
    if (typeof maxBuffer === "number" && maxBuffer < 128 * 1024 * 1024) {
      return { hasApi: true, hasAdapter: false };
    }
    return { hasApi: true, hasAdapter: true };
  } catch {
    return { hasApi: true, hasAdapter: false };
  }
}

function clampModelForCapabilities(
  requestedId: string,
  capabilities: DeviceCapabilityReport
): string {
  const fallback =
    capabilities.backend === "webgpu" ? FALLBACK_MODEL : WASM_SMOL_MODEL;
  if (!(requestedId in LOCAL_MODEL_SPECS)) {
    return capabilities.recommendedModel || fallback;
  }
  const spec = LOCAL_MODEL_SPECS[requestedId];

  // Ensure model matches supported runtime backend
  if (capabilities.backend === "wasm" && spec.backend === "webgpu") {
    return capabilities.recommendedModel || WASM_SMOL_MODEL;
  }
  if (capabilities.backend === "webgpu" && spec.backend === "wasm") {
    return requestedId; // Allowing explicit CPU/WASM model even on WebGPU devices is safe
  }

  if (capabilities.maxAllowedModel === FALLBACK_MODEL && requestedId === PRIMARY_MODEL) {
    return FALLBACK_MODEL;
  }
  if (capabilities.maxAllowedModel === WASM_SMOL_MODEL && requestedId === WASM_QWEN_MODEL) {
    return WASM_SMOL_MODEL;
  }
  return requestedId;
}

let cachedWebLlmModulePromise: Promise<typeof import("@mlc-ai/web-llm")> | null = null;
function loadWebLlmModule(): Promise<typeof import("@mlc-ai/web-llm")> {
  if (!cachedWebLlmModulePromise) {
    cachedWebLlmModulePromise = import("@mlc-ai/web-llm");
  }
  return cachedWebLlmModulePromise;
}

let cachedTransformersModulePromise: Promise<typeof import("@huggingface/transformers")> | null =
  null;
function loadTransformersModule(): Promise<typeof import("@huggingface/transformers")> {
  if (!cachedTransformersModulePromise) {
    cachedTransformersModulePromise = import("@huggingface/transformers");
  }
  return cachedTransformersModulePromise;
}

function extractTransformersText(output: unknown): string {
  if (!Array.isArray(output) || output.length === 0) return "";
  const first = output[0] as { generated_text?: unknown };
  const gen = first?.generated_text;

  if (typeof gen === "string") {
    return gen.trim();
  }
  if (Array.isArray(gen) && gen.length > 0) {
    const last = gen[gen.length - 1] as { content?: unknown };
    if (typeof last?.content === "string") {
      return last.content.trim();
    }
  }
  return "";
}

class WebLlmService {
  private webGpuEngine: MLCEngine | null = null;
  private wasmPipeline: TransformersPipeline | null = null;
  private loadedBackend: LocalEngineBackend = "none";
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  private listeners: Set<StateListener> = new Set();
  private isInitializing: boolean = false;
  private hasCheckedCapabilities: boolean = false;
  private activeLoadToken: number = 0;

  private state: WebLlmState;

  constructor() {
    const isCapacitorNative = detectCapacitorNative();
    const isAndroidWebView = detectAndroidWebView();
    const deviceMemoryGB = readDeviceMemoryGB();
    const hasWebGpuApi =
      typeof navigator !== "undefined" &&
      "gpu" in navigator &&
      Boolean((navigator as Navigator & { gpu?: unknown }).gpu);

    const savedMeta = readDownloadMeta();
    const initialModel =
      savedMeta && savedMeta.modelId in LOCAL_MODEL_SPECS
        ? savedMeta.modelId
        : hasWebGpuApi
          ? FALLBACK_MODEL
          : WASM_SMOL_MODEL;
    const initialPercent = savedMeta?.interrupted
      ? Math.min(99, Math.max(0, savedMeta.progressPercent))
      : 0;

    const initialCapabilities: DeviceCapabilityReport = {
      backend: hasWebGpuApi ? "webgpu" : "wasm",
      isAndroidWebView,
      isCapacitorNative,
      hasWebGpuApi,
      hasUsableWebGpuAdapter: false,
      deviceMemoryGB,
      availableStorageMB: null,
      canRunLocalLlm: true,
      recommendedModel: initialModel,
      maxAllowedModel: initialModel,
      reason: "جاري فحص توافق الذاكرة والمعالج (WebGPU / CPU-WASM)...",
    };

    this.state = {
      isWebGpuSupported: hasWebGpuApi,
      activeBackend: "none",
      status: "idle",
      selectedModel: initialModel,
      progressText: initialCapabilities.reason,
      progressPercent: initialPercent,
      error: null,
      activeModelName: LOCAL_MODEL_SPECS[initialModel].label,
      isFallback:
        initialModel === FALLBACK_MODEL || initialModel === WASM_SMOL_MODEL,
      canResume: Boolean(savedMeta?.interrupted),
      isIdleUnloaded: false,
      cachedModels: readWasmCachedModelIds(),
      capabilities: initialCapabilities,
    };

    if (typeof window !== "undefined") {
      setTimeout(() => {
        void this.assessDeviceCapabilities();
      }, 600);
    }
  }

  public getState(): WebLlmState {
    return {
      ...this.state,
      cachedModels: [...this.state.cachedModels],
      capabilities: { ...this.state.capabilities },
    };
  }

  public getActiveBackend(): LocalEngineBackend {
    return this.state.status === "ready" ? this.loadedBackend : "none";
  }

  public getAvailableModels(): LocalModelSpec[] {
    return Object.values(LOCAL_MODEL_SPECS);
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error("Error in WebLLM state listener:", err);
      }
    }
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private resetIdleTimer(): void {
    this.clearIdleTimer();
    if (this.state.status !== "ready" || this.loadedBackend === "none") return;
    this.idleTimer = setTimeout(() => {
      void this.unloadEngine(true);
    }, IDLE_UNLOAD_MS);
  }

  public checkWebGpuSupport(): boolean {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return false;
    }
    return "gpu" in navigator && Boolean((navigator as Navigator & { gpu?: unknown }).gpu);
  }

  /**
   * Inspects Android WebView status, RAM (`deviceMemory`), WebGPU adapter,
   * available storage quota, and selects the safest runtime backend (`webgpu` or `wasm`).
   */
  public async assessDeviceCapabilities(): Promise<DeviceCapabilityReport> {
    if (this.hasCheckedCapabilities && this.state.status === "ready") {
      return { ...this.state.capabilities };
    }

    const isCapacitorNative = detectCapacitorNative();
    const isAndroidWebView = detectAndroidWebView();
    const deviceMemoryGB = readDeviceMemoryGB();
    const [{ hasApi, hasAdapter }, availableStorageMB] = await Promise.all([
      probeWebGpuAdapter(),
      estimateAvailableStorageMB(),
    ]);

    let backend: LocalEngineBackend = "none";
    let canRunLocalLlm = false;
    let recommendedModel: string | null = null;
    let maxAllowedModel: string | null = null;
    let reason = "";

    const hasWasmSupport = typeof WebAssembly === "object" && WebAssembly !== null;

    if (deviceMemoryGB !== null && deviceMemoryGB < 4) {
      // Protect low-RAM (<4GB) phones from OOM crashes completely
      backend = "none";
      canRunLocalLlm = false;
      reason = `ذاكرة الجهاز المتاحة منخفضة (${deviceMemoryGB} GB). يعمل التطبيق فوراً بمحرك المذاكرة والبحث الأوفلاين بدون استهلاك رام.`;
    } else if (hasApi && hasAdapter) {
      backend = "webgpu";
      canRunLocalLlm = true;
      if (deviceMemoryGB !== null && deviceMemoryGB >= 6) {
        recommendedModel = isAndroidWebView ? FALLBACK_MODEL : PRIMARY_MODEL;
        maxAllowedModel = PRIMARY_MODEL;
        reason = `WebGPU مدعوم (${deviceMemoryGB} GB RAM). متاح حتى نموذج 1.5B، ويُنصح بـ 0.5B للأداء السريع على الهاتف.`;
      } else {
        recommendedModel = FALLBACK_MODEL;
        maxAllowedModel = FALLBACK_MODEL;
        const memLabel = deviceMemoryGB !== null ? `${deviceMemoryGB} GB` : "4GB";
        reason = `WebGPU مدعوم (RAM: ${memLabel}). تم تحديد نموذج 0.5B الخفيف لحماية الذاكرة.`;
      }
    } else if (hasWasmSupport) {
      // CPU/WASM fallback for 4GB–6GB+ phones without WebGPU
      backend = "wasm";
      canRunLocalLlm = true;
      if (deviceMemoryGB !== null && deviceMemoryGB >= 6) {
        recommendedModel = WASM_QWEN_MODEL;
        maxAllowedModel = WASM_QWEN_MODEL;
        reason = `لا يتوفر WebGPU — يعمل محرك المعالج (CPU/WASM) تلقائياً بنموذج Qwen2.5-0.5B q4 (RAM: ${deviceMemoryGB} GB).`;
      } else {
        recommendedModel = WASM_SMOL_MODEL;
        maxAllowedModel = WASM_SMOL_MODEL;
        const memLabel = deviceMemoryGB !== null ? `${deviceMemoryGB} GB` : "متوسطة";
        reason = `لا يتوفر WebGPU — يعمل محرك المعالج (CPU/WASM) بنموذج SmolLM2-360M q4 فائق الخفة (RAM: ${memLabel}).`;
      }
    } else {
      backend = "none";
      canRunLocalLlm = false;
      reason =
        "الجهاز لا يدعم WebGPU أو WebAssembly. يعمل محرك المذاكرة والبحث الأوفلاين فوراً بدون استهلاك رام.";
    }

    if (canRunLocalLlm && availableStorageMB !== null) {
      const targetId = recommendedModel || (backend === "webgpu" ? FALLBACK_MODEL : WASM_SMOL_MODEL);
      const minNeeded =
        LOCAL_MODEL_SPECS[backend === "webgpu" ? FALLBACK_MODEL : WASM_SMOL_MODEL]
          .approxDownloadMB + MIN_STORAGE_HEADROOM_MB;
      const targetNeeded = LOCAL_MODEL_SPECS[targetId].approxDownloadMB + MIN_STORAGE_HEADROOM_MB;

      if (availableStorageMB < minNeeded) {
        canRunLocalLlm = false;
        backend = "none";
        recommendedModel = null;
        maxAllowedModel = null;
        reason = `المساحة الحرة غير كافية (${availableStorageMB} MB). يتطلب النموذج الأخف نحو ${minNeeded} MB — يعمل البحث الأوفلاين فوراً.`;
      } else if (availableStorageMB < targetNeeded) {
        if (backend === "webgpu" && maxAllowedModel === PRIMARY_MODEL) {
          recommendedModel = FALLBACK_MODEL;
          maxAllowedModel = FALLBACK_MODEL;
          reason = `المساحة المتاحة محدودة (${availableStorageMB} MB). تم التقييد بنموذج 0.5B GPU الخفيف.`;
        } else if (backend === "wasm" && maxAllowedModel === WASM_QWEN_MODEL) {
          recommendedModel = WASM_SMOL_MODEL;
          maxAllowedModel = WASM_SMOL_MODEL;
          reason = `المساحة المتاحة محدودة (${availableStorageMB} MB). تم التقييد بنموذج SmolLM2-360M الخفيف.`;
        }
      }
    }

    const capabilities: DeviceCapabilityReport = {
      backend,
      isAndroidWebView,
      isCapacitorNative,
      hasWebGpuApi: hasApi,
      hasUsableWebGpuAdapter: hasAdapter,
      deviceMemoryGB,
      availableStorageMB,
      canRunLocalLlm,
      recommendedModel,
      maxAllowedModel,
      reason,
    };

    const cachedModels = await this.detectCachedModels(hasAdapter);
    const savedMeta = readDownloadMeta();

    this.hasCheckedCapabilities = true;
    this.state.capabilities = capabilities;
    this.state.isWebGpuSupported = hasAdapter;
    this.state.cachedModels = cachedModels;

    if (!this.isInitializing && this.state.status !== "ready") {
      if (!canRunLocalLlm) {
        this.state.status = "unsupported";
        this.state.progressText = reason;
        this.state.canResume = false;
      } else {
        const chosenModel =
          savedMeta && savedMeta.modelId in LOCAL_MODEL_SPECS
            ? clampModelForCapabilities(savedMeta.modelId, capabilities)
            : recommendedModel || (backend === "webgpu" ? FALLBACK_MODEL : WASM_SMOL_MODEL);

        this.state.selectedModel = chosenModel;
        this.state.activeModelName = LOCAL_MODEL_SPECS[chosenModel].label;
        this.state.isFallback =
          chosenModel === FALLBACK_MODEL || chosenModel === WASM_SMOL_MODEL;
        this.state.canResume = Boolean(
          savedMeta?.interrupted && savedMeta.modelId === chosenModel
        );

        if (cachedModels.includes(chosenModel)) {
          this.state.status = "idle";
          this.state.progressPercent = 100;
          this.state.progressText = `النموذج (${LOCAL_MODEL_SPECS[chosenModel].shortLabel}) محفوظ في جهازك وجاهز للتشغيل أوفلاين عند الطلب.`;
        } else if (this.state.canResume) {
          this.state.status = "paused";
          this.state.progressPercent = Math.min(99, Math.max(0, savedMeta?.progressPercent || 0));
          this.state.progressText = `تحميل غير مكتمل (${this.state.progressPercent}%) — اضغط "استكمال التحميل" للمتابعة من الذاكرة المؤقتة.`;
        } else {
          this.state.status = "idle";
          this.state.progressPercent = 0;
          this.state.progressText = reason;
        }
      }
      this.notify();
    }

    return capabilities;
  }

  private async detectCachedModels(hasAdapter: boolean): Promise<string[]> {
    const found = new Set<string>(readWasmCachedModelIds());

    if (hasAdapter) {
      try {
        const webllm = await loadWebLlmModule();
        for (const id of [PRIMARY_MODEL, FALLBACK_MODEL]) {
          try {
            const exists = await webllm.hasModelInCache(id);
            if (exists) found.add(id);
          } catch {
            // Ignore single model cache read error
          }
        }
      } catch {
        // Ignore offline lazy-import failure
      }
    }

    return Array.from(found);
  }

  private async releaseActiveInstances(): Promise<void> {
    this.clearIdleTimer();
    if (this.webGpuEngine) {
      try {
        await this.webGpuEngine.unload();
      } catch {
        // Ignore unload errors
      }
      this.webGpuEngine = null;
    }
    if (this.wasmPipeline) {
      try {
        await this.wasmPipeline.dispose?.();
      } catch {
        // Ignore dispose errors
      }
      this.wasmPipeline = null;
    }
    this.loadedBackend = "none";
    this.state.activeBackend = "none";
  }

  /**
   * Starts or resumes downloading a RAM-safe local model (WebGPU or CPU/WASM fallback).
   * Explicitly triggered by user action — never auto-starts on app launch.
   */
  public async initModel(
    requestedModel?: string,
    isFallbackAttempt: boolean = false
  ): Promise<boolean> {
    if (this.isInitializing) {
      return false;
    }

    const capabilities = await this.assessDeviceCapabilities();
    if (!capabilities.canRunLocalLlm || capabilities.backend === "none") {
      this.state.status = "unsupported";
      this.state.error = capabilities.reason;
      this.state.progressText = capabilities.reason;
      this.notify();
      return false;
    }

    const targetId =
      requestedModel ||
      capabilities.recommendedModel ||
      (capabilities.backend === "webgpu" ? FALLBACK_MODEL : WASM_SMOL_MODEL);

    const modelToLoad = clampModelForCapabilities(targetId, capabilities);
    const spec = LOCAL_MODEL_SPECS[modelToLoad];

    if (
      this.state.status === "ready" &&
      this.state.selectedModel === modelToLoad &&
      (this.webGpuEngine || this.wasmPipeline)
    ) {
      this.resetIdleTimer();
      return true;
    }

    await this.releaseActiveInstances();

    const loadToken = ++this.activeLoadToken;
    this.isInitializing = true;
    this.state.selectedModel = modelToLoad;
    this.state.isFallback =
      isFallbackAttempt || modelToLoad === FALLBACK_MODEL || modelToLoad === WASM_SMOL_MODEL;
    this.state.activeModelName = spec.label;
    this.state.status = "downloading";
    this.state.error = null;
    this.state.canResume = false;
    this.state.isIdleUnloaded = false;

    const prevMeta = readDownloadMeta();
    const startingPercent =
      prevMeta && prevMeta.modelId === modelToLoad && prevMeta.interrupted
        ? Math.min(99, Math.max(0, prevMeta.progressPercent))
        : 0;

    this.state.progressPercent = startingPercent;
    this.state.progressText =
      spec.backend === "wasm"
        ? `جاري تحميل ${spec.shortLabel} للمعالج (CPU/WASM ~${spec.approxDownloadMB} MB)...`
        : startingPercent > 0
          ? `جاري استكمال تحميل ${spec.shortLabel} من الذاكرة المؤقتة...`
          : `جاري تجهيز ${spec.shortLabel} (~${spec.approxDownloadMB} MB)...`;
    this.notify();

    writeDownloadMeta({
      modelId: modelToLoad,
      progressPercent: startingPercent,
      interrupted: true,
      updatedAt: Date.now(),
    });

    try {
      if (spec.backend === "webgpu") {
        const webllm = await loadWebLlmModule();

        const engine = await webllm.CreateMLCEngine(modelToLoad, {
          initProgressCallback: (report: InitProgressReport) => {
            if (loadToken !== this.activeLoadToken) return;
            const rawProgress = typeof report.progress === "number" ? report.progress : 0;
            const percent = Math.min(100, Math.max(0, Math.round(rawProgress * 100)));
            this.state.progressPercent = Math.max(this.state.progressPercent, percent);
            this.state.progressText =
              report.text || `جاري تحميل ${spec.shortLabel}: ${this.state.progressPercent}%`;
            this.state.timeElapsedSeconds = Math.round(report.timeElapsed || 0);

            writeDownloadMeta({
              modelId: modelToLoad,
              progressPercent: this.state.progressPercent,
              interrupted: this.state.progressPercent < 100,
              updatedAt: Date.now(),
            });
            this.notify();
          },
        });

        if (loadToken !== this.activeLoadToken) {
          try {
            await engine.unload();
          } catch {
            // Ignore
          }
          return false;
        }

        this.webGpuEngine = engine;
        this.loadedBackend = "webgpu";
      } else {
        // CPU/WASM fallback using lazy-loaded @huggingface/transformers
        const transformers = await loadTransformersModule();
        transformers.env.allowLocalModels = false;
        transformers.env.useBrowserCache = true;
        transformers.env.useWasmCache = true;
        if (transformers.env.backends?.onnx?.wasm) {
          // Force single-threaded WASM to prevent SharedArrayBuffer crashes in Android WebView
          transformers.env.backends.onnx.wasm.numThreads = 1;
        }

        const pipe = (await transformers.pipeline("text-generation", modelToLoad, {
          dtype: "q4",
          device: "wasm",
          progress_callback: (info: {
            status?: string;
            progress?: number;
            file?: string;
          }) => {
            if (loadToken !== this.activeLoadToken) return;
            if (typeof info?.progress === "number") {
              const percent = Math.min(100, Math.max(0, Math.round(info.progress)));
              this.state.progressPercent = Math.max(this.state.progressPercent, percent);
              this.state.progressText = info.file
                ? `CPU/WASM (${this.state.progressPercent}%): ${info.file.split("/").pop()}`
                : `جاري تحميل ${spec.shortLabel}: ${this.state.progressPercent}%`;
            } else if (info?.status === "ready") {
              this.state.progressPercent = 100;
              this.state.progressText = `جاري تهيئة ${spec.shortLabel} على المعالج...`;
            }
            writeDownloadMeta({
              modelId: modelToLoad,
              progressPercent: this.state.progressPercent,
              interrupted: this.state.progressPercent < 100,
              updatedAt: Date.now(),
            });
            this.notify();
          },
        })) as unknown as TransformersPipeline;

        if (loadToken !== this.activeLoadToken) {
          try {
            await pipe.dispose?.();
          } catch {
            // Ignore
          }
          return false;
        }

        this.wasmPipeline = pipe;
        this.loadedBackend = "wasm";
        const wasmIds = readWasmCachedModelIds();
        if (!wasmIds.includes(modelToLoad)) {
          saveWasmCachedModelIds([...wasmIds, modelToLoad]);
        }
      }

      this.state.activeBackend = this.loadedBackend;
      this.state.status = "ready";
      this.state.progressPercent = 100;
      this.state.canResume = false;
      this.state.isIdleUnloaded = false;
      this.state.progressText =
        this.loadedBackend === "wasm"
          ? `جاهز أوفلاين على المعالج (CPU/WASM) — ${spec.shortLabel} ✅ (تفريغ تلقائي بعد 3 د خمول)`
          : `جاهز أوفلاين 100% — ${spec.shortLabel} محفوظ على جهازك ✅`;

      if (!this.state.cachedModels.includes(modelToLoad)) {
        this.state.cachedModels = [...this.state.cachedModels, modelToLoad];
      }

      writeDownloadMeta({
        modelId: modelToLoad,
        progressPercent: 100,
        interrupted: false,
        updatedAt: Date.now(),
      });

      this.isInitializing = false;
      this.resetIdleTimer();
      this.notify();
      return true;
    } catch (err: unknown) {
      if (loadToken !== this.activeLoadToken) {
        return false;
      }

      const errMessage = err instanceof Error ? err.message : "تعذر تحميل النموذج المحلي";
      console.warn(`Local AI init failed for ${modelToLoad} (${spec.backend}):`, err);

      // Safe fallback chain: 1.5B GPU -> 0.5B GPU -> 360M CPU/WASM
      if (!isFallbackAttempt && modelToLoad === PRIMARY_MODEL) {
        this.isInitializing = false;
        this.state.progressText =
          "⚠️ الذاكرة غير كافية لنموذج 1.5B، جاري التحويل التلقائي لنموذج 0.5B الأخف...";
        this.state.progressPercent = 0;
        this.notify();
        return this.initModel(FALLBACK_MODEL, true);
      }

      if (!isFallbackAttempt && modelToLoad === WASM_QWEN_MODEL) {
        this.isInitializing = false;
        this.state.progressText =
          "⚠️ جاري التحويل التلقائي لنموذج SmolLM2-360M فائق الخفة لحماية الرام...";
        this.state.progressPercent = 0;
        this.notify();
        return this.initModel(WASM_SMOL_MODEL, true);
      }

      this.state.status = "error";
      this.state.error = errMessage;
      this.state.canResume = true;
      this.state.progressText =
        "توقف التحميل مؤقتاً. يمكنك الاستكمال من نفس النقطة أو استخدام البحث الأوفلاين الفوري.";
      this.isInitializing = false;
      this.notify();
      return false;
    }
  }

  public async resumeDownload(): Promise<boolean> {
    const meta = readDownloadMeta();
    const targetModel =
      meta && meta.modelId in LOCAL_MODEL_SPECS ? meta.modelId : this.state.selectedModel;
    return this.initModel(
      targetModel,
      targetModel === FALLBACK_MODEL || targetModel === WASM_SMOL_MODEL
    );
  }

  public async pauseOrCancelDownload(): Promise<void> {
    this.activeLoadToken++;
    this.isInitializing = false;
    await this.releaseActiveInstances();

    const currentPercent = Math.min(99, Math.max(0, this.state.progressPercent));
    writeDownloadMeta({
      modelId: this.state.selectedModel,
      progressPercent: currentPercent,
      interrupted: true,
      updatedAt: Date.now(),
    });

    this.state.status = "paused";
    this.state.canResume = true;
    this.state.progressText = `تم إيقاف التحميل مؤقتاً (${currentPercent}%). اضغط "استكمال التحميل" للمتابعة.`;
    this.notify();
  }

  /**
   * Releases GPU/CPU RAM occupied by the loaded local model without deleting cached files.
   */
  public async unloadEngine(fromIdleTimeout: boolean = false): Promise<void> {
    this.activeLoadToken++;
    this.isInitializing = false;
    await this.releaseActiveInstances();

    this.state.status = "idle";
    this.state.isIdleUnloaded = fromIdleTimeout;
    this.state.progressText = fromIdleTimeout
      ? "تم تفريغ الذاكرة (RAM) تلقائياً بعد فترة خمول لحماية التطبيق. النموذج ما زال محفوظاً للتشغيل السريع."
      : this.state.cachedModels.includes(this.state.selectedModel)
        ? "تم تفريغ الذاكرة (RAM). النموذج ما زال محفوظاً على جهازك للتشغيل السريع."
        : this.state.capabilities.reason;
    this.notify();
  }

  /**
   * Deletes cached model weights from browser storage (both WebLLM and Transformers.js caches).
   */
  public async clearCachedModel(modelId?: string): Promise<void> {
    const targetIds = modelId ? [modelId] : Object.keys(LOCAL_MODEL_SPECS);

    if (
      (this.webGpuEngine || this.wasmPipeline) &&
      (!modelId || this.state.selectedModel === modelId)
    ) {
      await this.unloadEngine(false);
    }

    const gpuIds = targetIds.filter((id) => LOCAL_MODEL_SPECS[id]?.backend === "webgpu");
    if (gpuIds.length > 0 && this.state.capabilities.hasUsableWebGpuAdapter) {
      try {
        const webllm = await loadWebLlmModule();
        for (const id of gpuIds) {
          try {
            await webllm.deleteModelAllInfoInCache(id);
          } catch {
            // Ignore
          }
        }
      } catch {
        // Ignore
      }
    }

    const wasmIdsToRemove = targetIds.filter(
      (id) => LOCAL_MODEL_SPECS[id]?.backend === "wasm"
    );
    if (wasmIdsToRemove.length > 0) {
      const remaining = readWasmCachedModelIds().filter(
        (id) => !wasmIdsToRemove.includes(id)
      );
      saveWasmCachedModelIds(remaining);
      if (typeof caches !== "undefined") {
        try {
          if (!modelId) {
            await caches.delete("transformers-cache");
          } else {
            const cache = await caches.open("transformers-cache");
            const keys = await cache.keys();
            await Promise.all(
              keys
                .filter((req) => wasmIdsToRemove.some((id) => req.url.includes(id)))
                .map((req) => cache.delete(req))
            );
          }
        } catch {
          // Ignore cache deletion error in restricted WebView
        }
      }
    }

    this.state.cachedModels = this.state.cachedModels.filter(
      (id) => !targetIds.includes(id)
    );
    if (!modelId || readDownloadMeta()?.modelId === modelId) {
      writeDownloadMeta(null);
      this.state.canResume = false;
      this.state.progressPercent = 0;
    }
    if (this.state.status !== "downloading" && this.state.capabilities.canRunLocalLlm) {
      this.state.status = "idle";
      this.state.progressText = "تم مسح ملفات النموذج المحفوظة وتوفير مساحة الجهاز.";
    }
    this.notify();
  }

  public triggerAutoBackgroundDownload(): void {
    void this.assessDeviceCapabilities();
  }

  public isReady(): boolean {
    return (
      this.state.status === "ready" &&
      (this.webGpuEngine !== null || this.wasmPipeline !== null)
    );
  }

  /**
   * Generates a chat response using either loaded WebGPU WebLLM or CPU/WASM Transformers.js.
   * Automatically refreshes the 3-minute idle auto-unload timer.
   */
  public async generateChatResponse(
    userMessage: string,
    history: { role: "user" | "assistant" | "model"; content: string }[] = [],
    studyContextSummary: string = ""
  ): Promise<string> {
    if (!this.isReady()) {
      throw new Error("ENGINE_NOT_READY");
    }

    this.resetIdleTimer();

    const spec =
      LOCAL_MODEL_SPECS[this.state.selectedModel] || LOCAL_MODEL_SPECS[WASM_SMOL_MODEL];

    const systemPrompt =
      "أنت مساعد المذاكرة الذكي الأوفلاين داخل تطبيق Bluetooth. أجب بإيجاز منظم وواضح باستخدام نقاط وخط عريض مريح لقراءة شاشة الهاتف.";

    const formattedMessages: {
      role: "system" | "user" | "assistant";
      content: string;
    }[] = [{ role: "system", content: systemPrompt }];

    const trimmedContext = studyContextSummary.trim().slice(-MAX_STUDY_CONTEXT_CHARS);
    if (trimmedContext) {
      formattedMessages.push({
        role: "user",
        content: `[سياق المذاكرة والملخصات]:\n${trimmedContext}`,
      });
      formattedMessages.push({
        role: "assistant",
        content: "فهمت سياق المذاكرة. تفضل بسؤالك!",
      });
    }

    const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
    for (const msg of recentHistory) {
      formattedMessages.push({
        role: msg.role === "assistant" || msg.role === "model" ? "assistant" : "user",
        content: msg.content.slice(0, 800),
      });
    }

    formattedMessages.push({
      role: "user",
      content: userMessage,
    });

    if (this.loadedBackend === "webgpu" && this.webGpuEngine) {
      const completion = await this.webGpuEngine.chat.completions.create({
        messages: formattedMessages,
        temperature: 0.7,
        max_tokens: spec.maxTokens,
      });
      this.resetIdleTimer();
      const reply = completion.choices[0]?.message?.content || "";
      if (!reply) throw new Error("EMPTY_REPLY");
      return reply;
    }

    if (this.loadedBackend === "wasm" && this.wasmPipeline) {
      const output = await this.wasmPipeline(formattedMessages, {
        max_new_tokens: spec.maxTokens,
        do_sample: false,
      });
      this.resetIdleTimer();
      const reply = extractTransformersText(output);
      if (!reply) throw new Error("EMPTY_REPLY");
      return reply;
    }

    throw new Error("ENGINE_NOT_READY");
  }
}

export const webLlmService = new WebLlmService();
