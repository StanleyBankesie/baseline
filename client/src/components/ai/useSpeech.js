/**
 * @fileoverview Dual-Engine Speech-to-Text & Speech-to-Speech Hook for Banks AI.
 * 
 * Features:
 * - Dual Engine STT: Native Browser Web Speech API + High-Precision Groq Whisper API fallback.
 * - Explicit Microphone Permission Request via navigator.mediaDevices.getUserMedia.
 * - Live Web Audio API Sound Level Visualizer (audioLevel: 0-100) with Voice Activity Detection (VAD).
 * - Continuous Speech-to-Speech (STS) Hands-Free Voice Mode with automatic turn-taking.
 * - Natural Text-to-Speech (TTS) with Markdown/code cleansing and voice pitch/rate tuning.
 * - Resilient across Chrome, Edge, Brave, Firefox, Safari, and restrictive corporate proxies.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { api } from "../../api/client.js";
import { toast } from "react-toastify";

// Helper to strip markdown formatting so audio synthesis sounds natural
export function sanitizeMarkdownForSpeech(text) {
  if (!text) return "";
  return text
    // Remove code blocks
    .replace(/```[\s\S]*?```/g, " code snippet omitted ")
    // Remove inline code
    .replace(/`([^`]+)`/g, "$1")
    // Remove markdown links [title](url) -> title
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Remove table pipes and separator rows
    .replace(/\|[\s-:]+\|/g, "")
    .replace(/\|/g, ", ")
    // Remove headers (#, ##, ###)
    .replace(/^#{1,6}\s+/gm, "")
    // Remove bold and italics
    .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, "$1")
    // Remove bullet points and numbered lists
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    // Remove emojis & special symbols
    .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, "")
    // Clean up excessive whitespace and punctuation
    .replace(/\s+/g, " ")
    .trim();
}

// Detect male voice names so we always prefer a female voice
const MALE_VOICE_NAME_RE =
  /\b(abeo|chilemba|luke|elimu|david|mark|george|daniel|ryan|guy|eric|andrew|brian|christopher|liam|connor|james|thomas|richard|william|paul|male|man|boy)\b/i;

const FEMALE_VOICE_NAME_RE =
  /\b(ezinne|asilia|leah|imani|akua|ama|abena|efua|adjoa|sonia|libby|maisie|hazel|susan|serena|kate|martha|jenny|aria|ava|emma|michelle|samantha|victoria|zira|eva|natasha|clara|female|woman)\b/i;

const AFRICAN_ENGLISH_LOCALES = [
  "en-gh", // Ghana (closest exact match)
  "en-ng", // Nigeria (West African cadence, closest to Ghanaian English)
  "en-ke", // Kenya
  "en-tz", // Tanzania
  "en-za", // South Africa
  "en-ug", // Uganda
  "en-zw", // Zimbabwe
  "en-zm", // Zambia
  "en-rw", // Rwanda
  "en-bw", // Botswana
  "en-na", // Namibia
];

/**
 * Selects the best available African female (preferably Ghanaian/West African)
 * or warm British/Commonwealth female newscaster voice from the browser's installed voices.
 */
export function selectAfricanNewscasterVoice(voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const isLikelyFemale = (v) => {
    const name = String(v?.name || "");
    if (MALE_VOICE_NAME_RE.test(name)) return false;
    return FEMALE_VOICE_NAME_RE.test(name) || !MALE_VOICE_NAME_RE.test(name);
  };

  // 1. Exact Ghanaian English female voice
  const ghFemale = voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en-gh") && FEMALE_VOICE_NAME_RE.test(v.name || "")) ||
    voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en-gh") && !MALE_VOICE_NAME_RE.test(v.name || ""));
  if (ghFemale) return ghFemale;

  // 2. Other African English female voices (prioritize West African / Natural voices like Microsoft Ezinne Online en-NG)
  for (const loc of AFRICAN_ENGLISH_LOCALES.slice(1)) {
    const naturalMatch = voices.find(
      (v) =>
        String(v.lang || "").toLowerCase().startsWith(loc) &&
        /natural|online/i.test(v.name || "") &&
        isLikelyFemale(v),
    );
    if (naturalMatch) return naturalMatch;

    const anyFemaleMatch = voices.find(
      (v) => String(v.lang || "").toLowerCase().startsWith(loc) && isLikelyFemale(v),
    );
    if (anyFemaleMatch) return anyFemaleMatch;
  }

  // 3. Sweet, poised Commonwealth/British female newscaster voices (closest broadcast cadence to Ghanaian English)
  const preferredNewscasters = [
    /ezinne/i,
    /asilia/i,
    /imani/i,
    /sonia.*natural|sonia.*online|microsoft sonia/i,
    /libby.*natural|libby.*online|microsoft libby/i,
    /google uk english female/i,
    /aria.*natural|aria.*online|microsoft aria/i,
    /jenny.*natural|jenny.*online|microsoft jenny/i,
    /samantha/i,
    /serena/i,
    /kate/i,
    /hazel/i,
    /natasha/i,
    /clara/i,
    /zira/i,
  ];
  for (const re of preferredNewscasters) {
    const match = voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en") && re.test(v.name || ""));
    if (match) return match;
  }

  // 4. Fallback: any English female Natural/Google voice, then any en-GB / en-US / en voice
  return (
    voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en") && /natural|google/i.test(v.name || "") && FEMALE_VOICE_NAME_RE.test(v.name || "")) ||
    voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en-gb") && !MALE_VOICE_NAME_RE.test(v.name || "")) ||
    voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en-us") && !MALE_VOICE_NAME_RE.test(v.name || "")) ||
    voices.find((v) => String(v.lang || "").toLowerCase().startsWith("en")) ||
    null
  );
}

// Detect best audio MIME type supported by browser MediaRecorder
function getBestAudioMimeType() {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { mimeType: "", ext: "wav" };
  }
  const candidates = [
    { mime: "audio/webm;codecs=opus", ext: "webm" },
    { mime: "audio/webm", ext: "webm" },
    { mime: "audio/ogg;codecs=opus", ext: "ogg" },
    { mime: "audio/mp4", ext: "mp4" },
    { mime: "audio/aac", ext: "m4a" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, ext: c.ext };
    }
  }
  return { mimeType: "", ext: "webm" };
}

// Detect spoken interruption phrases while Banks AI is talking
const STOP_COMMAND_RE =
  /\b(stop(\s+talking|\s+speaking|\s+audio|\s+it|\s+please|\s+now)?|quiet|be\s+quiet|hush|shut\s+up|hold\s+on|pause|enough|wait(\s+a\s+second|\s+a\s+moment)?|okay\s+stop|ok\s+stop|banks\s+stop|hey\s+banks\s+stop)\b/i;

const LEADING_STOP_RE =
  /^(okay\s+|ok\s+|hey\s+banks\s+|banks\s+|please\s+)?(stop|pause|wait|hold on|quiet|enough|hush)\b/i;

// Helper to keep AI speech brief, natural, and crisp (never reads long tables or essays verbatim)
export function summarizeForBriefSpeech(text, maxChars = 220, maxSentences = 2) {
  if (!text) return "";
  const raw = String(text);
  const hasTable = /^\s*\|.+\|\s*$/m.test(raw);
  const hasCodeBlock = /```[\s\S]*?```/.test(raw);

  // Drop markdown table lines & code blocks before speaking
  const withoutTablesAndCode = raw
    .replace(/```[\s\S]*?```/g, " ")
    .split("\n")
    .filter((line) => !/^\s*\|.*\|\s*$/.test(line))
    .join(" ");

  const cleaned = sanitizeMarkdownForSpeech(withoutTablesAndCode)
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    if (hasTable || hasCodeBlock) return "I have displayed the details on your screen.";
    return "";
  }

  // Split into sentences and take up to maxSentences within maxChars
  const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned];
  let summary = "";
  let sentenceCount = 0;

  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    if (sentenceCount >= maxSentences) break;
    const candidate = summary ? `${summary} ${piece}` : piece;
    if (candidate.length > maxChars && summary.length > 0) break;
    summary = candidate;
    sentenceCount++;
  }

  let wasTruncated = false;
  if (summary.length > maxChars) {
    const cut = summary.slice(0, maxChars);
    const lastSpace = cut.lastIndexOf(" ");
    summary = (lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, "") + ".";
    wasTruncated = true;
  } else if (cleaned.length > summary.length + 25) {
    wasTruncated = true;
  }

  if (hasTable && !/screen|table|below/i.test(summary)) {
    return `${summary.replace(/[.!?]*$/, ".")} Details are on your screen.`;
  }
  if (wasTruncated && !/screen|more|below/i.test(summary)) {
    return `${summary.replace(/[.!?]*$/, ".")} See the screen for more.`;
  }
  return summary;
}

export function useSpeech({ onAutoSend, allowWhisperFallback = false } = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [speechError, setSpeechError] = useState(null);
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 100 live mic volume
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [activeEngine, setActiveEngine] = useState("web-speech"); // "web-speech" | "whisper"

  // Internal refs
  const recognitionRef = useRef(null);
  const bargeInRecognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);

  const isVoiceModeRef = useRef(isVoiceMode);
  isVoiceModeRef.current = isVoiceMode;

  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;

  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;

  const manualStopSpeakingRef = useRef(false);
  const resumeTimerRef = useRef(null);

  const onAutoSendRef = useRef(onAutoSend);
  onAutoSendRef.current = onAutoSend;

  const allowWhisperRef = useRef(allowWhisperFallback);
  allowWhisperRef.current = allowWhisperFallback;

  const onInterimRef = useRef(null);
  const onFinalRef = useRef(null);
  const currentTranscriptRef = useRef("");
  const silenceTimerRef = useRef(null);
  const hasSpokenRef = useRef(false);

  // Check Web Speech Recognition support
  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
  const isSpeechRecognitionSupported = Boolean(SpeechRecognition);

  // Preload browser SpeechSynthesis voices early (Chrome/Edge populate them asynchronously)
  const voicesCacheRef = useRef([]);
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) voicesCacheRef.current = list;
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stopBargeInListener = useCallback(() => {
    if (bargeInRecognitionRef.current) {
      try {
        bargeInRecognitionRef.current.onresult = null;
        bargeInRecognitionRef.current.onerror = null;
        bargeInRecognitionRef.current.onend = null;
        bargeInRecognitionRef.current.abort();
      } catch {}
      bargeInRecognitionRef.current = null;
    }
  }, []);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  // Stop audio visualizer and audio stream
  const cleanupAudioStream = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }
  }, []);

  // Initialize live microphone volume level analyzer via Web Audio API
  const startAudioVisualizer = useCallback((stream) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const audioCtx = new AudioCtx();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const sample = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        // Map average volume to 0-100 range
        const level = Math.min(100, Math.round((avg / 65) * 100));
        setAudioLevel(level);

        // Track voice activity
        if (level > 18) {
          hasSpokenRef.current = true;
        }

        animFrameRef.current = requestAnimationFrame(sample);
      };
      sample();
    } catch (e) {
      console.warn("Could not start Web Audio visualizer:", e);
    }
  }, []);

  // Transcribe recorded audio with server-side Groq Whisper (only when external Groq key is active)
  const sendAudioToWhisper = useCallback(async (audioBlob, ext) => {
    if (!allowWhisperRef.current) {
      return "";
    }
    try {
      setIsTranscribing(true);
      const formData = new FormData();
      formData.append("audio", audioBlob, `voice_recording.${ext}`);

      const res = await api.post("/ai/transcribe", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const text = (res.data?.text || "").trim();
      setIsTranscribing(false);

      if (text) {
        if (onFinalRef.current) {
          onFinalRef.current(text);
        }
        if (isVoiceModeRef.current && onAutoSendRef.current) {
          setTimeout(() => {
            onAutoSendRef.current(text);
          }, 50);
        }
        return text;
      }
    } catch (err) {
      console.error("Whisper transcription error:", err);
      setIsTranscribing(false);
      const errMsg = err.response?.data?.message || err.message || "Voice transcription failed";
      toast.error(`Whisper error: ${errMsg}`);
    }
    return "";
  }, []);

  // Stop listening helper
  const stopListening = useCallback((triggerSend = false) => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    // Stop native recognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    // Stop MediaRecorder
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;

    cleanupAudioStream();
    setIsListening(false);
    isListeningRef.current = false;

    // If native speech recognition captured text and triggerSend is requested
    const finalText = (currentTranscriptRef.current || "").trim();
    if (finalText && triggerSend) {
      if (onFinalRef.current) {
        onFinalRef.current(finalText);
      }
      if (onAutoSendRef.current) {
        setTimeout(() => {
          onAutoSendRef.current(finalText);
        }, 50);
      }
    }
  }, [cleanupAudioStream]);

  // Start listening with real-time browser recognition + parallel Whisper backup
  const startListening = useCallback(
    async (onInterim, onFinal) => {
      clearResumeTimer();
      stopBargeInListener();
      // Cancel speech synthesis if Banks is talking
      if (typeof window !== "undefined" && window.speechSynthesis) {
        manualStopSpeakingRef.current = true;
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        setSpeakingId(null);
      }

      if (onInterim) onInterimRef.current = onInterim;
      if (onFinal) onFinalRef.current = onFinal;

      currentTranscriptRef.current = "";
      hasSpokenRef.current = false;
      setSpeechError(null);

      // 1. Explicitly request microphone stream
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;
        startAudioVisualizer(stream);
      } catch (err) {
        console.error("Microphone access denied or unavailable:", err);
        const denied = err.name === "NotAllowedError" || err.name === "PermissionDeniedError";
        const message = denied
          ? "Microphone access was denied. Please allow microphone permissions in your browser address bar."
          : `Microphone error: ${err.message || "Device unavailable"}`;
        setSpeechError(message);
        toast.error(message);
        setIsListening(false);
        return;
      }

      // 2. Start parallel MediaRecorder for guaranteed Whisper fallback
      const { mimeType, ext } = getBestAudioMimeType();
      audioChunksRef.current = [];
      let recorder = null;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        recorder.onstop = async () => {
          // If native speech recognition yielded no text, fallback to Whisper ONLY when configured
          const nativeText = (currentTranscriptRef.current || "").trim();
          if (allowWhisperRef.current && !nativeText && audioChunksRef.current.length > 0 && hasSpokenRef.current) {
            const blobType = mimeType || "audio/webm";
            const audioBlob = new Blob(audioChunksRef.current, { type: blobType });
            if (audioBlob.size > 1500) {
              await sendAudioToWhisper(audioBlob, ext);
            }
          }
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      } catch (recErr) {
        console.warn("MediaRecorder start failed:", recErr);
      }

      // 3. Start Web Speech Recognition if available
      if (isSpeechRecognitionSupported) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = "en-US";
          recognition.maxAlternatives = 1;

          recognition.onstart = () => {
            setIsListening(true);
            setActiveEngine("web-speech");
            setSpeechError(null);
          };

          recognition.onresult = (event) => {
            let fullFinal = "";
            let fullInterim = "";

            for (let i = 0; i < event.results.length; i++) {
              const res = event.results[i];
              if (res.isFinal) {
                fullFinal += res[0].transcript;
              } else {
                fullInterim += res[0].transcript;
              }
            }

            const combined = (fullFinal + " " + fullInterim).replace(/\s+/g, " ").trim();
            if (combined) {
              currentTranscriptRef.current = combined;
              hasSpokenRef.current = true;
              if (onInterimRef.current) {
                onInterimRef.current(combined);
              }

              // Voice Activity Detection / Auto-silence finalizer:
              // In continuous Voice Mode, auto-finalize quickly when user finishes speaking (0.9s silence)
              if (silenceTimerRef.current) {
                clearTimeout(silenceTimerRef.current);
              }
              if (isVoiceModeRef.current) {
                silenceTimerRef.current = setTimeout(() => {
                  stopListening(true);
                }, 900);
              }
            }
          };

          recognition.onerror = (event) => {
            console.warn("Speech recognition notice:", event.error);
            if (event.error === "not-allowed") {
              setSpeechError("Microphone permission denied.");
              toast.error("Microphone permission denied.");
              stopListening(false);
            } else if (event.error === "network" || event.error === "service-not-allowed") {
              // Seamlessly fallback to Groq Whisper engine
              setActiveEngine("whisper");
            }
          };

          recognition.onend = () => {
            // If in continuous Voice Mode and user didn't stop intentionally, re-arm
            if (isVoiceModeRef.current && isListeningRef.current && !isSpeakingRef.current) {
              try {
                recognition.start();
              } catch {}
            }
          };

          recognition.start();
          recognitionRef.current = recognition;
          setIsListening(true);
        } catch (e) {
          console.warn("Could not start Web Speech Recognition:", e);
          setActiveEngine("whisper");
          setIsListening(true);
        }
      } else {
        // Web Speech API not supported (Firefox, etc.) -> Pure Whisper mode
        setActiveEngine("whisper");
        setIsListening(true);
      }
    },
    [isSpeechRecognitionSupported, startAudioVisualizer, sendAudioToWhisper, stopListening, clearResumeTimer, stopBargeInListener]
  );

  // Toggle listening button
  const toggleListening = useCallback(
    (onInterim, onFinal, autoSubmitOnStop = true) => {
      if (isListening) {
        stopListening(autoSubmitOnStop);
      } else {
        startListening(onInterim, onFinal);
      }
    },
    [isListening, startListening, stopListening]
  );

  // Helper to resume microphone shortly after speech stops or is interrupted
  const scheduleResumeListening = useCallback(() => {
    clearResumeTimer();
    if (!isVoiceModeRef.current) return;
    resumeTimerRef.current = setTimeout(() => {
      if (isVoiceModeRef.current && !isListeningRef.current && !isSpeakingRef.current) {
        startListening(onInterimRef.current, onFinalRef.current);
      }
    }, 260);
  }, [clearResumeTimer, startListening]);

  // Lightweight barge-in listener so saying "stop" while Banks is speaking interrupts immediately
  const startBargeInListener = useCallback(() => {
    stopBargeInListener();
    if (!isSpeechRecognitionSupported || !isVoiceModeRef.current) return;
    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        if (!isSpeakingRef.current) return;
        let combined = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          combined += " " + (event.results[i]?.[0]?.transcript || "");
        }
        const heard = combined.replace(/\s+/g, " ").trim();
        if (!heard) return;

        const wordCount = heard.split(" ").length;
        const isStopCommand =
          (wordCount <= 6 && STOP_COMMAND_RE.test(heard)) ||
          LEADING_STOP_RE.test(heard);

        if (isStopCommand) {
          stopBargeInListener();
          manualStopSpeakingRef.current = true;
          if (typeof window !== "undefined" && window.speechSynthesis) {
            window.speechSynthesis.cancel();
          }
          setIsSpeaking(false);
          setSpeakingId(null);
          isSpeakingRef.current = false;
          toast.info("Stopped — listening...", { autoClose: 1500 });
          scheduleResumeListening();
        }
      };

      rec.onerror = () => {
        // Ignore transient recognition errors during barge-in monitoring
      };

      rec.onend = () => {
        if (isSpeakingRef.current && isVoiceModeRef.current && bargeInRecognitionRef.current === rec) {
          try {
            rec.start();
          } catch {}
        }
      };

      bargeInRecognitionRef.current = rec;
      rec.start();
    } catch {}
  }, [isSpeechRecognitionSupported, SpeechRecognition, stopBargeInListener, scheduleResumeListening]);

  // Text-to-Speech (Voice Output) — concise summary by default so Banks speaks briefly
  const speak = useCallback(
    (text, messageId = null, onEnd = null, options = {}) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        toast.warn("Speech synthesis is not supported on this browser.");
        return;
      }

      clearResumeTimer();
      stopBargeInListener();
      // Ensure main recording recognition is paused while AI speaks so it won't transcribe itself
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      mediaRecorderRef.current = null;
      cleanupAudioStream();
      setIsListening(false);
      isListeningRef.current = false;

      manualStopSpeakingRef.current = true;
      window.speechSynthesis.cancel();
      manualStopSpeakingRef.current = false;

      const spokenText = options?.full
        ? sanitizeMarkdownForSpeech(text)
        : summarizeForBriefSpeech(text);
      if (!spokenText) {
        if (onEnd) onEnd();
        scheduleResumeListening();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(spokenText);
      // Warm, poised female newscaster prosody (clear, sweet, unhurried broadcast cadence)
      utterance.rate = 0.96;
      utterance.pitch = 1.06;
      utterance.volume = 1.0;

      // Select African/Ghanaian female newscaster voice (falls back cleanly to best warm Commonwealth female voice)
      const voices = window.speechSynthesis.getVoices() || voicesCacheRef.current || [];
      const preferredVoice = selectAfricanNewscasterVoice(voices);
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        utterance.lang = preferredVoice.lang || "en-GH";
      } else {
        utterance.lang = "en-GH";
      }

      utterance.onstart = () => {
        setIsSpeaking(true);
        isSpeakingRef.current = true;
        setSpeakingId(messageId);
        // Enable hands-free "stop" barge-in while Banks speaks in Voice Mode
        if (isVoiceModeRef.current) {
          startBargeInListener();
        }
      };

      utterance.onend = () => {
        stopBargeInListener();
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setSpeakingId(null);
        const wasManual = manualStopSpeakingRef.current;
        manualStopSpeakingRef.current = false;
        if (onEnd) onEnd();

        // Speech-to-Speech mode: Once Banks finishes speaking naturally, auto-listen for next question
        if (!wasManual && isVoiceModeRef.current) {
          scheduleResumeListening();
        }
      };

      utterance.onerror = (e) => {
        stopBargeInListener();
        const isExpectedCancel =
          manualStopSpeakingRef.current ||
          e?.error === "interrupted" ||
          e?.error === "canceled";
        if (!isExpectedCancel) {
          console.warn("SpeechSynthesis error:", e);
        }
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setSpeakingId(null);
        manualStopSpeakingRef.current = false;
        if (onEnd) onEnd();
      };

      window.speechSynthesis.speak(utterance);
    },
    [clearResumeTimer, stopBargeInListener, cleanupAudioStream, startBargeInListener, scheduleResumeListening]
  );

  // Stop Speaking — when Voice Mode is ON, automatically resume listening so user never has to reset Voice Mode
  const stopSpeaking = useCallback(
    (arg = undefined) => {
      const shouldResume =
        typeof arg === "boolean"
          ? arg
          : typeof arg?.resumeListening === "boolean"
          ? arg.resumeListening
          : true;

      stopBargeInListener();
      manualStopSpeakingRef.current = true;
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setSpeakingId(null);

      if (shouldResume && isVoiceModeRef.current) {
        scheduleResumeListening();
      } else {
        clearResumeTimer();
      }
    },
    [stopBargeInListener, scheduleResumeListening, clearResumeTimer]
  );

  // Toggle Speaking for a specific message
  const toggleSpeak = useCallback(
    (text, messageId) => {
      if (isSpeaking && speakingId === messageId) {
        stopSpeaking({ resumeListening: false });
      } else {
        speak(text, messageId);
      }
    },
    [isSpeaking, speakingId, speak, stopSpeaking]
  );

  // Toggle Continuous Speech-to-Speech Voice Mode
  const toggleVoiceMode = useCallback(
    (onInterim, onFinal) => {
      const nextMode = !isVoiceMode;
      setIsVoiceMode(nextMode);
      isVoiceModeRef.current = nextMode;

      if (nextMode) {
        toast.info("🎙️ Voice Mode Active: Speak naturally — say 'stop' anytime to interrupt.", { autoClose: 3500 });
        startListening(onInterim, onFinal);
      } else {
        clearResumeTimer();
        stopBargeInListener();
        stopListening(false);
        stopSpeaking({ resumeListening: false });
        toast.info("Voice Mode deactivated.", { autoClose: 2000 });
      }
    },
    [isVoiceMode, startListening, stopListening, stopSpeaking, clearResumeTimer, stopBargeInListener]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearResumeTimer();
      stopBargeInListener();
      if (typeof window !== "undefined" && window.speechSynthesis) {
        manualStopSpeakingRef.current = true;
        window.speechSynthesis.cancel();
      }
      stopListening(false);
    };
  }, [stopListening, clearResumeTimer, stopBargeInListener]);

  return {
    isListening,
    isSpeaking,
    speakingId,
    isVoiceMode,
    speechError,
    audioLevel,
    isTranscribing,
    activeEngine,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
    toggleSpeak,
    toggleVoiceMode,
    isSpeechRecognitionSupported,
  };
}
