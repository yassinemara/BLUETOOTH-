/**
 * ============================================================================
 * ملف إدارة المايك ومكالمات الصوت والفيديو للمحمول والكمبيوتر
 * Microphone & Realtime Audio Call Manager (Mobile, Android WebView & PC)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف:
 * 1. تهيئة والتقاط صوت المايك بدقة عالية (Mobile & Desktop Microphone Capture)
 * 2. إلغاء الصدى وتقليل الضوضاء والتحكم التلقائي في الصوت (Echo Cancellation & Noise Suppression)
 * 3. تحليل مستوى الصوت الحي ورسم الترددات (Realtime Audio Analyser & Waveform)
 * 4. تشغيل وضبط كتم المايك ومكبر الصوت (Mute/Unmute & Speaker Toggle)
 * 5. تسجيل وتقطيع الصوت لبثه عبر الشبكة أو الأوفلاين (Audio Chunking & Streaming)
 * 6. حماية كاملة ضد أعطال Android WebView وغياب صلاحية الميكروفون
 */

import { androidPermissionsService } from "./services/androidPermissionsService";

export interface MicConfig {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  sampleRate?: number;
  channelCount?: number;
}

export interface MicState {
  isRecording: boolean;
  isMuted: boolean;
  hasPermission: boolean;
  volumeLevel: number; // 0 to 100
  audioTrackActive: boolean;
  deviceType: "mobile" | "desktop" | "unknown";
  selectedAudioDeviceId?: string;
  errorMessage: string | null;
}

export type MicVolumeCallback = (volume: number) => void;
export type AudioChunkCallback = (audioChunk: Blob) => void;

export class MicrophoneCallManager {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private animationFrameId: number | null = null;
  private volumeListeners: Set<MicVolumeCallback> = new Set();
  private chunkListeners: Set<AudioChunkCallback> = new Set();

  private state: MicState = {
    isRecording: false,
    isMuted: false,
    hasPermission: false,
    volumeLevel: 0,
    audioTrackActive: false,
    deviceType: this.detectDeviceType(),
    errorMessage: null,
  };

  /**
   * اكتشاف نوع الجهاز (هاتف محمول أو كمبيوتر شخصي)
   */
  public detectDeviceType(): "mobile" | "desktop" | "unknown" {
    try {
      if (typeof navigator === "undefined") return "unknown";
      const ua = (navigator.userAgent || "").toLowerCase();
      const isMobile = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua);
      return isMobile ? "mobile" : "desktop";
    } catch {
      return "unknown";
    }
  }

  /**
   * طلب إذن المايك وتهيئته للمكالمات الهاتفية والصوتية بأمان داخل WebView
   */
  public async initializeMicrophone(
    config: MicConfig = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    }
  ): Promise<MediaStream> {
    try {
      // التحقق المسبق من دعم وصلاحية الميكروفون عبر خدمة الأذونات
      const permCheck = await androidPermissionsService.checkPermission("microphone");
      if (permCheck.state === "unsupported") {
        throw new Error(permCheck.messageAr);
      }
      if (permCheck.state === "denied") {
        throw new Error(permCheck.messageAr);
      }

      if (typeof navigator === "undefined" || !navigator?.mediaDevices?.getUserMedia) {
        throw new Error("واجهة الميكروفون غير مدعومة في هذا المتصفح أو إصدار WebView الحالي.");
      }

      // إيقاف أي ستريم قديم إن وجد
      this.cleanup();

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: config.echoCancellation,
        noiseSuppression: config.noiseSuppression,
        autoGainControl: config.autoGainControl,
      };

      if (config.sampleRate) audioConstraints.sampleRate = config.sampleRate;
      if (config.channelCount) audioConstraints.channelCount = config.channelCount;

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
      } catch (constraintErr: unknown) {
        const errName = (constraintErr as { name?: string } | null)?.name || "";
        // Fallback بسيط لبعض أجهزة أندرويد التي ترفض القيود المتقدمة
        if (errName === "OverconstrainedError" || errName === "TypeError") {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
        } else {
          throw constraintErr;
        }
      }

      this.mediaStream = stream;
      this.state.hasPermission = true;
      this.state.audioTrackActive = true;
      this.state.isMuted = false;
      this.state.errorMessage = null;

      // تفعيل محلل الصوت التفاعلي بأمان
      this.setupAudioAnalyser(stream);

      return stream;
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string } | null;
      const name = errObj?.name || "";
      const rawMessage = errObj?.message || String(err || "");

      let errorText: string;
      if (
        name === "NotAllowedError" ||
        name === "PermissionDeniedError" ||
        name === "SecurityError"
      ) {
        errorText =
          "تم رفض إذن الميكروفون. فعّل إذن الميكروفون من إعدادات التطبيق > الأذونات لبدء المكالمة أو التسجيل.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        errorText = "لم يتم العثور على ميكروفون متصل بهذا الجهاز.";
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        errorText = "الميكروفون مستخدم حاليًا بواسطة تطبيق آخر. أغلق التطبيق الآخر ثم حاول مجددًا.";
      } else {
        errorText = rawMessage.startsWith("تم ") || rawMessage.startsWith("واجهة ")
          ? rawMessage
          : `تعذر تشغيل الميكروفون: ${rawMessage}`;
      }

      this.state.errorMessage = errorText;
      this.state.hasPermission = false;
      this.state.audioTrackActive = false;
      throw new Error(errorText);
    }
  }

  /**
   * إعداد محلل الترددات الصوتي لحساب شدة الصوت الحية أثناء المكالمة
   */
  private setupAudioAnalyser(stream: MediaStream): void {
    try {
      if (typeof window === "undefined") return;
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxClass) return;

      this.audioContext = new AudioCtxClass();
      if (this.audioContext.state === "suspended") {
        this.audioContext.resume().catch(() => {});
      }

      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const trackLoop = () => {
        if (!this.analyser) return;
        try {
          this.analyser.getByteFrequencyData(dataArray);

          let sum = 0;
          for (let i = 0; i < bufferLength; i++) {
            sum += dataArray[i];
          }
          const avg = bufferLength > 0 ? sum / bufferLength : 0;
          const normalizedVolume = Math.min(100, Math.round((avg / 255) * 100));

          this.state.volumeLevel = normalizedVolume;
          this.volumeListeners.forEach((listener) => {
            try {
              listener(normalizedVolume);
            } catch {
              // Ignore listener errors
            }
          });

          if (typeof requestAnimationFrame === "function") {
            this.animationFrameId = requestAnimationFrame(trackLoop);
          }
        } catch {
          // Stop analyser loop gracefully if context was disposed
          this.animationFrameId = null;
        }
      };

      trackLoop();
    } catch (e) {
      console.warn("تعذر تشغيل محلل الصوت:", e);
    }
  }

  /**
   * كتم أو تشغيل المايك أثناء المكالمة (Mute / Unmute Toggle)
   */
  public toggleMute(): boolean {
    if (!this.mediaStream) return true;

    const audioTracks = this.mediaStream.getAudioTracks();
    if (audioTracks.length === 0) return true;

    const newMutedState = !this.state.isMuted;
    audioTracks.forEach((track) => {
      try {
        track.enabled = !newMutedState;
      } catch {
        // Ignore track errors
      }
    });

    this.state.isMuted = newMutedState;
    return this.state.isMuted;
  }

  /**
   * ضبط وضع الكتم صراحة
   */
  public setMuted(muted: boolean): void {
    if (!this.mediaStream) return;
    this.mediaStream.getAudioTracks().forEach((track) => {
      try {
        track.enabled = !muted;
      } catch {
        // Ignore track errors
      }
    });
    this.state.isMuted = muted;
  }

  /**
   * بدء تسجيل وبث أجزاء الصوت للمكالمة اللحظية (Audio Streaming Chunks)
   */
  public startStreaming(chunkIntervalMs = 600): void {
    if (!this.mediaStream) {
      console.warn("لا يوجد ستريم مايك نشط لبدء البث");
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      console.warn("MediaRecorder غير مدعوم في إصدار WebView الحالي");
      this.state.errorMessage = "تسجيل الصوت غير مدعوم في إصدار WebView الحالي.";
      return;
    }

    try {
      const mimeTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ];
      let selectedMime = "";
      if (typeof MediaRecorder.isTypeSupported === "function") {
        for (const mime of mimeTypes) {
          try {
            if (MediaRecorder.isTypeSupported(mime)) {
              selectedMime = mime;
              break;
            }
          } catch {
            // Skip unsupported mime check
          }
        }
      }

      this.mediaRecorder = new MediaRecorder(
        this.mediaStream,
        selectedMime ? { mimeType: selectedMime } : undefined
      );

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunkListeners.forEach((listener) => {
            try {
              listener(event.data);
            } catch {
              // Ignore chunk listener errors
            }
          });
        }
      };

      this.mediaRecorder.onerror = () => {
        this.state.isRecording = false;
        this.state.errorMessage = "توقف تسجيل الصوت بشكل غير متوقع. حاول إعادة التسجيل.";
      };

      this.mediaRecorder.start(chunkIntervalMs);
      this.state.isRecording = true;
    } catch (err) {
      console.warn("خطأ في بدء تسجيل وبث المايك:", err);
      this.state.isRecording = false;
      this.state.errorMessage = "تعذر بدء تسجيل الصوت على هذا الجهاز.";
    }
  }

  /**
   * إيقاف البث الصوتي
   */
  public stopStreaming(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try {
        this.mediaRecorder.stop();
      } catch (e) {
        console.debug("MediaRecorder stop exception:", e);
      }
    }
    this.mediaRecorder = null;
    this.state.isRecording = false;
  }

  /**
   * الاستماع لتغيرات مستوى صوت المايك
   */
  public onVolumeChange(callback: MicVolumeCallback): () => void {
    this.volumeListeners.add(callback);
    return () => this.volumeListeners.delete(callback);
  }

  /**
   * الاستماع لبيانات الصوت المسجلة للبث
   */
  public onAudioChunk(callback: AudioChunkCallback): () => void {
    this.chunkListeners.add(callback);
    return () => this.chunkListeners.delete(callback);
  }

  /**
   * الحصول على الستريم الصوتي المباشر للمكالمة
   */
  public getMediaStream(): MediaStream | null {
    return this.mediaStream;
  }

  /**
   * الحصول على حالة المايك الحالية
   */
  public getState(): MicState {
    return { ...this.state };
  }

  /**
   * إيقاف وتنظيف جميع موارد المايك ومحلل الصوت عند إنهاء المكالمة
   */
  public cleanup(): void {
    this.stopStreaming();

    if (this.animationFrameId !== null) {
      try {
        if (typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(this.animationFrameId);
        }
      } catch {
        // Ignore cancel errors
      }
      this.animationFrameId = null;
    }

    if (this.audioContext && this.audioContext.state !== "closed") {
      try {
        this.audioContext.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.audioContext = null;
    }

    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        });
      } catch {
        // Ignore stream stop errors
      }
      this.mediaStream = null;
    }

    this.analyser = null;
    this.state.volumeLevel = 0;
    this.state.audioTrackActive = false;
    this.state.isRecording = false;
  }
}

// تصدير نسخة عامة موحدة للمايك (Singleton Mic Instance)
export const micManager = new MicrophoneCallManager();
export default micManager;
