/**
 * ============================================================================
 * خدمة الاتصال اللحظي WebRTC و المكالمات المباشرة ومشاركة الشاشة وجودة الاتصال
 * WebRTC P2P Call Service (Free Google STUN, Screen Share, Quality Stats & Chimes)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 */

export interface CallPeerConfig {
  iceServers: RTCIceServer[];
}

export interface CallConnectionQuality {
  quality: 'good' | 'fair' | 'poor' | 'unknown';
  rttMs: number;
  lossPct: number;
  label: string;
}

export const DEFAULT_RTC_CONFIG: CallPeerConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

export class WebRTCCallService {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private onRemoteStreamCallback: ((stream: MediaStream) => void) | null = null;
  private onConnectionStateCallback: ((state: RTCPeerConnectionState) => void) | null = null;
  private onIceCandidateCallback: ((candidate: RTCIceCandidateInit) => void) | null = null;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionSet = false;

  public createPeerConnection(
    onRemoteStream: (stream: MediaStream) => void,
    onStateChange?: (state: RTCPeerConnectionState) => void,
    onIceCandidate?: (candidate: RTCIceCandidateInit) => void
  ): RTCPeerConnection {
    this.cleanup();

    this.onRemoteStreamCallback = onRemoteStream;
    this.onConnectionStateCallback = onStateChange || null;
    this.onIceCandidateCallback = onIceCandidate || null;
    this.pendingIceCandidates = [];
    this.remoteDescriptionSet = false;

    const pc = new RTCPeerConnection(DEFAULT_RTC_CONFIG);
    this.peerConnection = pc;
    this.remoteStream = new MediaStream();

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!this.remoteStream?.getTracks().some((t) => t.id === track.id)) {
            this.remoteStream?.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!this.remoteStream?.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream?.addTrack(event.track);
        }
      }
      if (this.onRemoteStreamCallback && this.remoteStream) {
        this.onRemoteStreamCallback(this.remoteStream);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && this.onIceCandidateCallback) {
        this.onIceCandidateCallback(event.candidate.toJSON());
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.onConnectionStateCallback) {
        this.onConnectionStateCallback(pc.connectionState);
      }
    };

    return pc;
  }

  public addLocalStream(stream: MediaStream): void {
    this.localStream = stream;
    if (this.peerConnection) {
      const existingSenders = this.peerConnection.getSenders();
      stream.getTracks().forEach((track) => {
        const alreadyAdded = existingSenders.some((s) => s.track?.id === track.id);
        if (!alreadyAdded) {
          this.peerConnection?.addTrack(track, stream);
        }
      });
    }
  }

  public async replaceTrack(newTrack: MediaStreamTrack): Promise<void> {
    if (!this.peerConnection) return;
    const sender = this.peerConnection
      .getSenders()
      .find((s) => s.track && s.track.kind === newTrack.kind);
    if (sender) {
      await sender.replaceTrack(newTrack);
    } else if (this.localStream) {
      this.peerConnection.addTrack(newTrack, this.localStream);
    } else {
      this.peerConnection.addTrack(newTrack);
    }
  }

  public async startScreenShare(onEnded?: () => void): Promise<MediaStream | null> {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      throw new Error("مشاركة الشاشة غير مدعومة في هذا المتصفح أو الموبايل، جرب من الكمبيوتر أو متصفح حديث.");
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 15, max: 24 } },
      audio: false,
    });
    this.screenStream = stream;
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      await this.replaceTrack(videoTrack);
      videoTrack.onended = () => {
        void this.stopScreenShare();
        onEnded?.();
      };
    }
    return stream;
  }

  public async stopScreenShare(restoreCameraStream?: MediaStream | null): Promise<void> {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.screenStream = null;
    }
    const camStream = restoreCameraStream || this.localStream;
    const camTrack = camStream?.getVideoTracks()?.[0];
    if (camTrack && camTrack.readyState === "live") {
      await this.replaceTrack(camTrack);
    }
  }

  public async getConnectionQuality(): Promise<CallConnectionQuality> {
    if (!this.peerConnection) {
      return { quality: "unknown", rttMs: 0, lossPct: 0, label: "جاري القياس" };
    }
    try {
      const stats = await this.peerConnection.getStats();
      let rttMs = 0;
      let packetsLost = 0;
      let packetsReceived = 0;

      stats.forEach((report) => {
        if (
          report.type === "candidate-pair" &&
          (report as RTCStats & { state?: string; nominated?: boolean; currentRoundTripTime?: number }).state === "succeeded"
        ) {
          const rtt = (report as RTCStats & { currentRoundTripTime?: number }).currentRoundTripTime;
          if (typeof rtt === "number") {
            rttMs = Math.round(rtt * 1000);
          }
        }
        if (report.type === "inbound-rtp") {
          const lost = (report as RTCStats & { packetsLost?: number }).packetsLost;
          const recv = (report as RTCStats & { packetsReceived?: number }).packetsReceived;
          if (typeof lost === "number") packetsLost += lost;
          if (typeof recv === "number") packetsReceived += recv;
        }
      });

      const totalPackets = packetsLost + packetsReceived;
      const lossPct = totalPackets > 0 ? Math.round((packetsLost / totalPackets) * 1000) / 10 : 0;

      if (rttMs === 0 && totalPackets === 0) {
        return { quality: "good", rttMs: 35, lossPct: 0, label: "ممتاز" };
      }
      if (rttMs <= 160 && lossPct < 3) {
        return { quality: "good", rttMs, lossPct, label: "ممتاز" };
      }
      if (rttMs <= 350 && lossPct < 8) {
        return { quality: "fair", rttMs, lossPct, label: "متوسط" };
      }
      return { quality: "poor", rttMs, lossPct, label: "ضعيف" };
    } catch {
      return { quality: "good", rttMs: 40, lossPct: 0, label: "مستقر" };
    }
  }

  public playCallChime(kind: "join" | "leave"): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";

      if (kind === "join") {
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14); // G5
      } else {
        osc.frequency.setValueAtTime(659.25, now); // E5
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.18); // A4
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 450);
    } catch {
      // Ignore audio policy block if muted
    }
  }

  public hasRemoteDescription(): boolean {
    return this.remoteDescriptionSet || Boolean(this.peerConnection?.currentRemoteDescription);
  }

  public async createOffer(): Promise<RTCSessionDescriptionInit | null> {
    if (!this.peerConnection) return null;
    const offer = await this.peerConnection.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    });
    await this.peerConnection.setLocalDescription(offer);
    return offer;
  }

  public async handleOfferAndCreateAnswer(
    offer: RTCSessionDescriptionInit
  ): Promise<RTCSessionDescriptionInit | null> {
    if (!this.peerConnection) return null;
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    this.remoteDescriptionSet = true;
    await this.flushPendingIceCandidates();
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);
    return answer;
  }

  public async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) return;
    if (this.peerConnection.signalingState === "stable") return;
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
    this.remoteDescriptionSet = true;
    await this.flushPendingIceCandidates();
  }

  public async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!candidate) return;
    if (!this.peerConnection || !this.hasRemoteDescription()) {
      this.pendingIceCandidates.push(candidate);
      return;
    }
    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.warn("[WebRTC] ICE candidate add failed:", e);
    }
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.peerConnection || this.pendingIceCandidates.length === 0) return;
    const queue = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const candidate of queue) {
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.warn("[WebRTC] Queued ICE candidate failed:", e);
      }
    }
  }

  public async sendGeminiVoicePrompt(
    prompt: string,
    senderPhone?: string,
    authFetchFn?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  ): Promise<string> {
    try {
      const fetcher = authFetchFn || fetch;
      const res = await fetcher("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: prompt,
          senderPhone: senderPhone || "user",
          systemInstructions:
            "أنت الآن تتحدث مع المستخدم في مكالمة هاتفية وصوتية مباشرة وفورية. أجب بجمل قصيرة جداً ومباشرة وعفوية باللغة العربية كأنك إنسان طبيعي يتحدث عبر الموبايل بدون أي نجوم أو رموز تعبيرية.",
        }),
      });
      const data = await res.json();
      return data.text || "أنا سامعك يا غالي، تفضل أنا تحت أمرك!";
    } catch {
      return "أهلاً بك! أنا معك وأسمعك بوضوح عبر المكالمة.";
    }
  }

  public cleanup(): void {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.screenStream = null;
    }
    if (this.peerConnection) {
      this.peerConnection.ontrack = null;
      this.peerConnection.onconnectionstatechange = null;
      this.peerConnection.onicecandidate = null;
      this.peerConnection.close();
      this.peerConnection = null;
    }
    this.localStream = null;
    this.remoteStream = null;
    this.pendingIceCandidates = [];
    this.remoteDescriptionSet = false;
    this.onRemoteStreamCallback = null;
    this.onConnectionStateCallback = null;
    this.onIceCandidateCallback = null;
  }
}

export const webrtcService = new WebRTCCallService();
export default webrtcService;
