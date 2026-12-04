import { useCallback, useEffect, useRef, useState } from "react";

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  results: { length: number; [index: number]: RecognitionResult | undefined };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function useSpeech(onTranscript: (text: string, final: boolean) => void, lang = "en-US") {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const recognition = useRef<Recognition | null>(null);
  const callback = useRef(onTranscript);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    const speechWindow = window as SpeechWindow;
    setSupported(Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition));
    const synthesis = window.speechSynthesis;
    if (!synthesis) return;
    const refresh = () =>
      setVoices(synthesis.getVoices().filter((voice) => voice.lang.startsWith("en")));
    refresh();
    synthesis.addEventListener("voiceschanged", refresh);
    return () => {
      if (recognition.current) {
        recognition.current.onend = null;
        recognition.current.onresult = null;
        recognition.current.onerror = null;
        recognition.current.abort();
      }
      synthesis.removeEventListener("voiceschanged", refresh);
      synthesis.cancel();
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  function startListening() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Constructor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Constructor) {
      setError(
        "Voice input is unavailable in this browser. Try Chrome or Edge, or type your request.",
      );
      return;
    }
    stopSpeaking();
    setError(null);
    const instance = new Constructor();
    instance.lang = lang;
    instance.continuous = false;
    instance.interimResults = true;
    let finalText = "";
    let failed = false;
    instance.onresult = (event) => {
      let text = "";
      finalText = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        text += result[0].transcript;
        if (result.isFinal) finalText += result[0].transcript;
      }
      callback.current(text, false);
    };
    instance.onerror = (event) => {
      failed = true;
      setError(
        event.error === "not-allowed"
          ? "Microphone permission denied. Allow microphone access in your browser settings."
          : event.error === "no-speech"
            ? "No speech detected. Please try again."
            : `Voice input stopped (${event.error}). Try again or type your request.`,
      );
      setListening(false);
    };
    instance.onend = () => {
      setListening(false);
      recognition.current = null;
      if (!failed && finalText.trim()) callback.current(finalText.trim(), true);
    };
    recognition.current = instance;
    try {
      instance.start();
      setListening(true);
    } catch {
      setError("Could not start the microphone. Try again.");
      setListening(false);
    }
  }

  const speak = useCallback(
    (text: string, voiceURI: string, rate = 1) => {
      const synthesis = window.speechSynthesis;
      if (!synthesis || typeof SpeechSynthesisUtterance === "undefined") {
        setError("Spoken answers are unavailable in this browser.");
        return;
      }
      recognition.current?.abort();
      synthesis.cancel();
      const cleanSpeech = text
        .replace(/```[\s\S]*?```/g, "code block omitted")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/https?:\/\/\S+/g, "link")
        .replace(/[*_#>|]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 5000);
      const speech = new SpeechSynthesisUtterance(cleanSpeech);
      const voice = synthesis.getVoices().find((item) => item.voiceURI === voiceURI);
      if (voice) speech.voice = voice;
      speech.lang = lang;
      speech.rate = Math.max(0.75, Math.min(1.5, rate));
      speech.onstart = () => setSpeaking(true);
      speech.onend = () => setSpeaking(false);
      speech.onerror = () => setSpeaking(false);
      utterance.current = speech;
      synthesis.speak(speech);
    },
    [lang],
  );

  return { supported, listening, speaking, error, voices, startListening, speak, stopSpeaking };
}
