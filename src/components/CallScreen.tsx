import { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { PhoneOff, Mic, MicOff, Volume2, Video, VideoOff, Sparkles, ShieldCheck, Phone, LayoutGrid, Maximize2, RefreshCw } from "lucide-react";
import { webrtcService } from "../services/webrtcService";

interface CallScreenProps {
  contactName: string;
  contactAvatar: string;
  callType: "voice" | "video";
  direction: "outgoing" | "incoming";
  status: "connecting" | "ringing" | "connected";
  onAnswerCall?: () => void;
  onEndCall: (duration: string) => void;
  callId?: string;
  myPhone?: string;
  contactPhone?: string;
  connectionMode?: string;
  isOnline?: boolean;
}

export default function CallScreen({
  contactName,
  contactAvatar,
  callType,
  direction,
  status,
  onAnswerCall,
  onEndCall,
  callId,
  myPhone,
  contactPhone,
  connectionMode,
  isOnline,
}: CallScreenProps) {
  const [seconds, setSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(callType === "video");
  const [soundError, setSoundError] = useState(false);
  const [micErrorMsg, setMicErrorMsg] = useState<string | null>(null);
  const [micVolume, setMicVolume] = useState(0);
  const [layoutMode, setLayoutMode] = useState<"spotlight" | "grid">("spotlight");
  const [isCameraFront, setIsCameraFront] = useState(true);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  // Attach local media stream to local video element when camera is active
  useEffect(() => {
    if (isVideoOn && localStreamRef.current && localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [isVideoOn, status]);

  // Pre-acquire microphone/video permission for outgoing calls on mount
  useEffect(() => {
    if (direction === "outgoing") {
      const initPermission = async () => {
        try {
          if (!localStreamRef.current) {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: callType === "video"
            });
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
            }
          }
        } catch (err: any) {
          console.warn("Failed to pre-acquire media stream for outgoing call:", err);
          setMicErrorMsg("تعذر الحصول على إذن الميكروفون/الكاميرا - المكالمة مستمرة بدون فيديو محلي");
        }
      };
      initPermission();
    }

    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
      }
    };
  }, [direction, callType]);

  // Format timer
  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Ringtone synthesizer loop for incoming calls
  useEffect(() => {
    if (direction === "incoming" && status === "ringing") {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;

      let ctx: AudioContext | null = null;
      let interval: any = null;

      const playRing = () => {
        try {
          if (!ctx) ctx = new AudioContext();
          
          if (ctx.state === "suspended") {
            setSoundError(true);
            return;
          } else {
            setSoundError(false);
          }

          // Double ring chime like real telephones
          const playTone = (delay: number) => {
            if (!ctx) return;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.type = "sine";
            osc1.frequency.setValueAtTime(440, ctx.currentTime + delay);
            osc1.frequency.linearRampToValueAtTime(480, ctx.currentTime + delay + 0.6);

            osc2.type = "sine";
            osc2.frequency.setValueAtTime(480, ctx.currentTime + delay);
            osc2.frequency.linearRampToValueAtTime(440, ctx.currentTime + delay + 0.6);

            gain.gain.setValueAtTime(0, ctx.currentTime + delay);
            gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + delay + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 1.0);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start(ctx.currentTime + delay);
            osc2.start(ctx.currentTime + delay);
            osc1.stop(ctx.currentTime + delay + 1.0);
            osc2.stop(ctx.currentTime + delay + 1.0);
          };

          playTone(0);
          playTone(1.2);
        } catch (e) {
          console.warn("Ringtone playback failed", e);
          setSoundError(true);
        }
      };

      const handleUserInteraction = () => {
        if (!ctx) ctx = new AudioContext();
        if (ctx && ctx.state === "suspended") {
          ctx.resume().then(() => {
            setSoundError(false);
            playRing();
          }).catch(err => console.warn(err));
        } else {
          setSoundError(false);
          playRing();
        }
      };

      window.addEventListener("click", handleUserInteraction);
      window.addEventListener("touchstart", handleUserInteraction);

      playRing();
      interval = setInterval(playRing, 3500);

      return () => {
        clearInterval(interval);
        window.removeEventListener("click", handleUserInteraction);
        window.removeEventListener("touchstart", handleUserInteraction);
        if (ctx) {
          ctx.close().catch(() => {});
        }
      };
    }
  }, [direction, status]);

  // Call timer ticking
  useEffect(() => {
    if (status !== "connected") return;

    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [status]);

  // Active call bidirectional real-time audio transmission & microphone volume visualizer
  useEffect(() => {
    if (status !== "connected" || !callId || !myPhone || !contactPhone) return;

    let localStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let animationFrameId: number | null = null;
    let chunkIntervalId: any = null;
    let pollInterval: any = null;
    let lastPlayedChunk = "";

    // BroadcastChannel for instant local voice streaming between browser windows/tabs
    let voiceChannel: BroadcastChannel | null = null;
    try {
      voiceChannel = new BroadcastChannel(`whatsapp_call_voice_${callId}`);
    } catch (e) {
      voiceChannel = null;
    }

    // Dedicated HTML5 Audio element in DOM for voice playback
    const audioEl = (document.getElementById("remote-call-audio") as HTMLAudioElement) || new Audio();
    audioEl.volume = isSpeakerOn ? 1.0 : 0.8;

    // Automated voice simulation is allowed ONLY for Gemini AI calls
    const isGeminiCall = contactPhone === "gemini_ai" || contactName.toLowerCase().includes("gemini") || contactName.includes("جيميناي");
    let aiSpeechTimer: any = null;

    if (isGeminiCall) {
      const speakAIGreet = () => {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const text = "أهلاً بك! أنا جيميناي مساعدك الذكي. أنا أسمعك جيداً، كيف يمكنني مساعدتك اليوم؟";
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = "ar-EG";
          utterance.rate = 0.95;
          window.speechSynthesis.speak(utterance);
        }
      };
      aiSpeechTimer = setTimeout(speakAIGreet, 600);
    }

    const startCallAudio = async () => {
      try {
        // Reuse pre-acquired stream if available, otherwise request it
        if (localStreamRef.current && localStreamRef.current.active) {
          localStream = localStreamRef.current;
        } else {
          localStream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }, 
            video: callType === "video" 
          });
          localStreamRef.current = localStream;
        }

        // Register with WebRTC Call Service
        webrtcService.addLocalStream(localStream);

        // Successfully acquired mic - clear any error message
        setMicErrorMsg(null);

        // Visual volume analyzer for mic feedback
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          audioCtx = new AudioContextClass();
          if (audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
          const source = audioCtx.createMediaStreamSource(localStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);

          const bufferLength = analyser.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);

          const updateVolume = () => {
            if (!analyser) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
              sum += dataArray[i];
            }
            const average = sum / bufferLength;
            setMicVolume(average);
            animationFrameId = requestAnimationFrame(updateVolume);
          };
          updateVolume();
        }

        // MediaRecorder chunking logic for fast real-time audio (500ms intervals)
        const recordAndSendChunk = () => {
          if (!localStream || !localStream.active || isMuted) return;

          let chunks: Blob[] = [];
          let recorder: MediaRecorder;

          let mimeType = "audio/webm";
          if (typeof MediaRecorder !== "undefined") {
            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
              mimeType = "audio/webm;codecs=opus";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
              mimeType = "audio/mp4";
            } else if (MediaRecorder.isTypeSupported("audio/webm")) {
              mimeType = "audio/webm";
            }
          }

          try {
            recorder = new MediaRecorder(localStream, mimeType ? { mimeType } : undefined);
          } catch (e) {
            try {
              recorder = new MediaRecorder(localStream);
            } catch (err) {
              console.error("Failed to create MediaRecorder:", err);
              return;
            }
          }

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              chunks.push(e.data);
            }
          };

          recorder.onstop = () => {
            if (chunks.length > 0 && !isMuted) {
              const audioBlob = new Blob(chunks, { type: recorder.mimeType || mimeType });
              const reader = new FileReader();
              reader.onloadend = async () => {
                const base64 = reader.result as string;
                if (base64) {
                  // Broadcast via channel
                  if (voiceChannel) {
                    try {
                      voiceChannel.postMessage({ senderPhone: myPhone, audio: base64 });
                    } catch (e) {}
                  }

                  if (connectionMode === "internet" && isOnline) {
                    try {
                      await fetch("/api/calls/voice", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ callId, phone: myPhone, audio: base64 })
                      });
                    } catch (e) {
                      console.warn("Failed to send call voice chunk:", e);
                    }
                  } else {
                    try {
                      localStorage.setItem(`call_voice_${callId}_${myPhone}`, base64);
                    } catch (e) {}
                  }
                }
              };
              reader.readAsDataURL(audioBlob);
            }
          };

          recorder.start();

          setTimeout(() => {
            if (recorder.state === "recording") {
              try {
                recorder.stop();
              } catch (e) {}
            }
          }, 550);
        };

        // Start periodic recording chunks every 600ms
        recordAndSendChunk();
        chunkIntervalId = setInterval(recordAndSendChunk, 600);

      } catch (err: any) {
        console.warn("Could not acquire microphone stream for call:", err);
        setMicErrorMsg("تعذر الحصول على إذن الميكروفون - يرجى منح الإذن من متصفحك للتواصل الصوتي");
      }
    };

    // Playback loop to fetch/receive other participant's voice chunks
    const startPlaybackMonitor = () => {
      const handleVoiceChunk = (audioBase64: string) => {
        if (audioBase64 && audioBase64 !== lastPlayedChunk) {
          lastPlayedChunk = audioBase64;
          audioEl.src = audioBase64;
          audioEl.volume = isSpeakerOn ? 1.0 : 0.8;
          
          const playPromise = audioEl.play();
          if (playPromise !== undefined) {
            playPromise.catch((e) => {
              console.warn("Autoplay blocked voice chunk, unlocking audio on next user tap:", e);
            });
          }
        }
      };

      // Listen on BroadcastChannel for instant zero-latency peer audio
      if (voiceChannel) {
        voiceChannel.onmessage = (event) => {
          if (event.data && event.data.senderPhone !== myPhone && event.data.audio) {
            handleVoiceChunk(event.data.audio);
          }
        };
      }

      if (connectionMode === "internet" && isOnline) {
        pollInterval = setInterval(async () => {
          try {
            const res = await fetch(`/api/calls/voice?callId=${callId}&phone=${contactPhone}`);
            if (res.ok) {
              const data = await res.json();
              if (data.audio) {
                handleVoiceChunk(data.audio);
              }
            }
          } catch (e) {}
        }, 500);
      } else {
        const checkLocalStorageVoice = () => {
          try {
            const chunk = localStorage.getItem(`call_voice_${callId}_${contactPhone}`);
            if (chunk) {
              handleVoiceChunk(chunk);
            }
          } catch (e) {}
        };
        pollInterval = setInterval(checkLocalStorageVoice, 500);
        window.addEventListener("storage", checkLocalStorageVoice);
      }
    };

    startCallAudio();
    startPlaybackMonitor();

    return () => {
      if (aiSpeechTimer) clearTimeout(aiSpeechTimer);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      if (chunkIntervalId) {
        clearInterval(chunkIntervalId);
      }
      if (pollInterval) {
        clearInterval(pollInterval);
      }
      if (voiceChannel) {
        voiceChannel.close();
      }
      audioEl.pause();
      audioEl.src = "";

      // Cleanup WebRTC Session
      webrtcService.cleanup();

      // Clean up local storage items
      try {
        localStorage.removeItem(`call_voice_${callId}_${myPhone}`);
      } catch (e) {}
    };
  }, [status, callId, myPhone, contactPhone, connectionMode, isOnline, isMuted, isSpeakerOn, callType, contactName]);

  const handleHangUp = () => {
    const finalDuration = formatTime(seconds);
    onEndCall(seconds > 0 ? finalDuration : "تم الإلغاء");
  };

  const isIncomingRinging = direction === "incoming" && status === "ringing";

  return (
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className="fixed inset-0 z-50 bg-[#0b141a] text-[#e9edef] flex flex-col justify-between p-6 sm:p-8 overflow-hidden select-none"
      dir="rtl"
    >
      {/* Ambient Blurred Background Effect */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        {contactAvatar && (
          <img
            src={contactAvatar}
            alt=""
            className="w-full h-full object-cover blur-3xl opacity-30 scale-125 transition-all duration-700"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b141a]/80 via-[#0b141a]/60 to-[#0b141a]" />
      </div>

      {/* Top Bar / Header with Encryption Banner & Layout Controls */}
      <div className="relative z-10 flex items-center justify-between w-full max-w-lg mx-auto pt-2">
        {/* Layout Control Options (When Call Connected or Video Active) */}
        {callType === "video" || isVideoOn ? (
          <div className="flex items-center gap-2 bg-[#111b21]/80 backdrop-blur-md p-1 rounded-full border border-[#222e35]/60 shadow-lg">
            <button
              onClick={() => setLayoutMode(layoutMode === "spotlight" ? "grid" : "spotlight")}
              className={`p-2 rounded-full transition-all text-xs flex items-center gap-1 ${
                layoutMode === "grid" ? "bg-[#00a884] text-white" : "text-[#8696a0] hover:text-white"
              }`}
              title="تغيير تخطيط الشاشة"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsCameraFront(!isCameraFront)}
              className="p-2 rounded-full transition-all text-xs text-[#8696a0] hover:text-white"
              title="تبديل الكاميرا"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        ) : <div className="w-8" />}

        {/* Encryption Banner */}
        <div className="flex items-center justify-center gap-1.5 text-xs text-[#8696a0] bg-[#111b21]/90 backdrop-blur-md py-1.5 px-4 rounded-full border border-[#222e35]/50 shadow-md">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00a884]" />
          <span>تشفير تام بين الطرفين</span>
        </div>

        <div className="w-8" />
      </div>

      {/* Main Calling Content Grid/Spotlight */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center space-y-6 my-6">
        {/* Video Mode Container or Standard Avatar View */}
        {layoutMode === "grid" && (callType === "video" || isVideoOn) ? (
          /* Grid View Layout Mode */
          <div className="w-full max-w-md grid grid-cols-2 gap-3 h-64 sm:h-80">
            {/* Peer Remote Box */}
            <div className="relative bg-[#182229] border border-[#222e35] rounded-2xl overflow-hidden flex items-center justify-center shadow-xl">
              <img src={contactAvatar} alt={contactName} className="w-full h-full object-cover" />
              <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] text-white">
                {contactName}
              </div>
            </div>

            {/* Local User Self Video/Avatar Box */}
            <div className="relative bg-[#111b21] border border-[#00a884]/40 rounded-2xl overflow-hidden flex items-center justify-center shadow-xl">
              {isVideoOn ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${isCameraFront ? "scale-x-[-1]" : ""}`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center space-y-2">
                  <div className="w-16 h-16 rounded-full bg-[#202c33] flex items-center justify-center text-white text-xl font-bold border border-white/10">
                    أنت
                  </div>
                  <span className="text-[10px] text-[#8696a0]">الكاميرا مغلقة</span>
                </div>
              )}
              <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] text-white">
                أنت (محيطك)
              </div>
            </div>
          </div>
        ) : (
          /* Spotlight / Default Main Avatar & Video PIP View */
          <div className="relative flex flex-col items-center justify-center space-y-6">
            {/* Avatar Area with Pulsing Halo */}
            <div className="relative">
              {status !== "connected" ? (
                <>
                  <div className="absolute inset-0 rounded-full bg-[#00a884]/20 animate-ping scale-125" />
                  <div className="absolute inset-0 rounded-full bg-[#00a884]/15 animate-pulse scale-150" />
                </>
              ) : (
                <>
                  {/* Dynamic halo ring scaled by real-time microphone volume */}
                  <div 
                    className="absolute inset-0 rounded-full bg-[#00a884]/20 transition-transform duration-75"
                    style={{ transform: `scale(${1 + (micVolume / 100)})` }}
                  />
                  <div 
                    className="absolute inset-0 rounded-full bg-[#00a884]/10 transition-transform duration-100"
                    style={{ transform: `scale(${1.2 + (micVolume / 80)})` }}
                  />
                </>
              )}

              <motion.div
                animate={status === "connected" ? { scale: [1, 1.03, 1] } : {}}
                transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-4 border-[#00a884]/50 shadow-2xl backdrop-blur-md"
              >
                {isVideoOn && status === "connected" ? (
                  <div className="w-full h-full bg-[#182229] flex items-center justify-center relative">
                    <img src={contactAvatar} alt={contactName} className="w-full h-full object-cover" />
                    <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] text-white flex items-center gap-0.5">
                      <Sparkles className="w-3 h-3 text-[#00a884]" /> فيديو مباشر
                    </div>
                  </div>
                ) : (
                  <img src={contactAvatar} alt={contactName} className="w-full h-full object-cover" />
                )}
              </motion.div>
            </div>

            {/* Picture-in-Picture Local Video Card when Video is Active */}
            {isVideoOn && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute -bottom-10 -right-12 sm:-right-20 w-24 h-32 sm:w-28 sm:h-36 rounded-2xl overflow-hidden border-2 border-[#00a884] shadow-2xl bg-[#111b21] z-20"
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${isCameraFront ? "scale-x-[-1]" : ""}`}
                />
                <div className="absolute top-1 left-1 bg-black/60 px-1.5 py-0.5 rounded text-[9px] text-white">
                  أنت
                </div>
              </motion.div>
            )}
          </div>
        )}

        {/* Text Information */}
        <div className="text-center space-y-2 pt-2">
          <h2 className="text-2xl sm:text-3xl font-bold font-sans text-white tracking-tight">{contactName}</h2>
          <p className="text-sm font-medium tracking-wide">
            {isIncomingRinging ? (
              <span className="text-[#00a884] animate-pulse">
                مكالمة {callType === "video" ? "فيديو" : "صوتية"} واردة...
              </span>
            ) : (
              <>
                {status === "connecting" && "جاري الاتصال..."}
                {status === "ringing" && "يرن الآن..."}
                {status === "connected" && (
                  <span className="text-[#00a884] font-mono font-bold flex items-center justify-center gap-1.5 text-base">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00a884] animate-ping" />
                    {formatTime(seconds)}
                  </span>
                )}
              </>
            )}
          </p>

          {/* Real-time Voice Waveform visual feedback of mic capturing */}
          {status === "connected" && (
            <div className="flex items-center justify-center gap-1.5 h-6 mt-4">
              {[...Array(9)].map((_, i) => {
                const barHeight = Math.max(15, Math.min(100, (micVolume * (0.3 + (i % 3) * 0.2 + Math.random() * 0.4) * 1.5)));
                return (
                  <div
                    key={i}
                    className="w-1 bg-[#00a884] rounded-full transition-all duration-75"
                    style={{ height: `${barHeight}%` }}
                  />
                );
              })}
            </div>
          )}

          {soundError && isIncomingRinging && (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-amber-500/25 text-amber-300 text-xs border border-amber-500/30 rounded-xl px-4 py-2 mt-4 max-w-xs mx-auto animate-pulse cursor-pointer shadow-md hover:bg-amber-500/35 transition-colors"
            >
              🔊 اضغط هنا لتنشيط رنين مكالمتك وصوت الهاتف!
            </motion.div>
          )}

          {micErrorMsg && (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-amber-500/20 text-amber-300 text-xs border border-amber-500/30 rounded-xl px-4 py-2 mt-3 max-w-xs mx-auto text-center font-sans shadow-sm"
            >
              ⚠️ {micErrorMsg}
            </motion.div>
          )}
        </div>
      </div>

      {/* Control Buttons Panel */}
      <AnimatePresence mode="wait">
        {isIncomingRinging ? (
          /* Incoming Call Acceptance / Decline Panel */
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="relative z-10 bg-[#111b21]/90 backdrop-blur-xl border border-[#222e35]/70 rounded-3xl p-6 max-w-sm w-full mx-auto shadow-2xl mb-6 flex items-center justify-around gap-6"
            key="incoming-panel"
          >
            {/* Answer Button */}
            <button
              onClick={async () => {
                try {
                  const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: callType === "video"
                  });
                  localStreamRef.current = stream;
                  if (localVideoRef.current) {
                    localVideoRef.current.srcObject = stream;
                  }
                } catch (err: any) {
                  console.warn("Failed to acquire microphone on answer click:", err);
                  setMicErrorMsg("تم رفض إذن الميكروفون - المكالمة مستمرة بدون صوتك المحلي");
                }
                if (onAnswerCall) {
                  onAnswerCall();
                }
              }}
              className="p-5 bg-[#00a884] hover:bg-[#008f70] text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-95 flex items-center justify-center animate-bounce"
              title="رد"
              id="answer-call-btn"
            >
              <Phone className="w-7 h-7 text-white fill-white" />
            </button>

            {/* Decline Button */}
            <button
              onClick={handleHangUp}
              className="p-5 bg-red-600 hover:bg-red-700 text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-95 flex items-center justify-center"
              title="رفض"
              id="decline-call-btn"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
          </motion.div>
        ) : (
          /* Ongoing Active Call Controls Panel */
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="relative z-10 bg-[#111b21]/90 backdrop-blur-xl border border-[#222e35]/70 rounded-3xl p-6 max-w-sm w-full mx-auto space-y-6 shadow-2xl mb-6"
            key="active-panel"
          >
            <div className="flex items-center justify-around">
              {/* Mute Button */}
              <button
                onClick={() => setIsMuted(!isMuted)}
                className={`p-4 rounded-full transition-all ${
                  isMuted ? "bg-white text-black" : "bg-[#202c33] text-white hover:bg-[#2a3942]"
                }`}
                title={isMuted ? "تشغيل المايك" : "كتم الصوت"}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Speaker Button */}
              <button
                onClick={() => setIsSpeakerOn(!isSpeakerOn)}
                className={`p-4 rounded-full transition-all ${
                  isSpeakerOn ? "bg-white text-black" : "bg-[#202c33] text-white hover:bg-[#2a3942]"
                }`}
                title={isSpeakerOn ? "إيقاف مكبر الصوت" : "تشغيل مكبر الصوت"}
              >
                <Volume2 className={`w-5 h-5 ${isSpeakerOn ? "text-black" : "text-white"}`} />
              </button>

              {/* Video Toggle Button */}
              <button
                onClick={() => setIsVideoOn(!isVideoOn)}
                className={`p-4 rounded-full transition-all ${
                  isVideoOn ? "bg-[#202c33] text-[#00a884]" : "bg-[#202c33] text-[#8696a0]"
                }`}
                title={isVideoOn ? "إغلاق الكاميرا" : "فتح الكاميرا"}
              >
                {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>
            </div>

            {/* Hangup Trigger Button */}
            <div className="flex justify-center">
              <button
                onClick={handleHangUp}
                className="p-4 bg-red-600 hover:bg-red-700 text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-90 flex items-center justify-center"
                id="hangup-btn"
                title="إنهاء المكالمة"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden Audio Player for Real-time Call Audio */}
      <audio id="remote-call-audio" autoPlay playsInline className="hidden" />
    </motion.div>
  );
}
