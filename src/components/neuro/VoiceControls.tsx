import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, Square, AudioLines } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSpeech } from "@/hooks/use-speech";
import { cn } from "@/lib/utils";

export function VoiceControls({
  onTranscript,
  answer,
  ready,
  busy,
}: {
  onTranscript: (text: string, final: boolean) => void;
  answer: string;
  ready: boolean;
  busy: boolean;
}) {
  const speech = useSpeech(onTranscript);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [rate, setRate] = useState(1);
  const [voice, setVoice] = useState("");
  const spoken = useRef("");
  const prevSpeaking = useRef(false);
  const { speak, stopSpeaking, startListening, speaking } = speech;
  useEffect(() => {
    if (!ready) {
      spoken.current = "";
      stopSpeaking();
      return;
    }
    if (autoSpeak && answer && spoken.current !== answer) {
      spoken.current = answer;
      speak(answer, voice, rate);
    }
  }, [answer, ready, autoSpeak, voice, rate, speak, stopSpeaking]);
  useEffect(() => {
    if (prevSpeaking.current && !speaking && handsFree && !busy) startListening();
    prevSpeaking.current = speaking;
  }, [speaking, handsFree, busy, startListening]);

  return (
    <div className="border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={speech.listening ? "destructive" : "secondary"}
          size="icon"
          onClick={speech.startListening}
          disabled={busy || speech.supported === null}
          aria-label={speech.listening ? "Stop listening" : "Start voice input"}
          title={
            speech.listening
              ? "Stop listening"
              : "Microphone dictation (browser speech recognition)"
          }
          aria-pressed={speech.listening}
        >
          {speech.listening ? <MicOff /> : <Mic />}
        </Button>
        <div
          className="flex min-w-32 items-center gap-2 text-xs text-muted-foreground"
          role="status"
        >
          {speech.listening || speech.speaking ? (
            <AudioLines className="size-4 text-accent motion-safe:animate-pulse" />
          ) : (
            <Mic className="size-3.5" />
          )}
          {speech.listening
            ? "Listening…"
            : speech.speaking
              ? "Speaking…"
              : speech.supported === false
                ? "Voice unavailable"
                : "Voice ready"}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(event) => {
              setAutoSpeak(event.target.checked);
              if (!event.target.checked) setHandsFree(false);
            }}
            className="size-4 accent-primary"
          />
          Speak answers
        </label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={handsFree}
            onChange={(event) => {
              setHandsFree(event.target.checked);
              if (event.target.checked) setAutoSpeak(true);
            }}
            className="size-4 accent-primary"
          />
          Hands-free talk
        </label>
        <select
          aria-label="Speech speed"
          value={rate}
          onChange={(event) => setRate(Number(event.target.value))}
          className="h-8 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground"
        >
          <option value={0.95}>0.95×</option>
          <option value={1}>1.0×</option>
          <option value={1.15}>1.15×</option>
        </select>
        <select
          aria-label="Response voice"
          value={voice}
          onChange={(event) => setVoice(event.target.value)}
          className="h-8 min-w-0 max-w-48 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground"
        >
          <option value="">Default English voice</option>
          {speech.voices.map((item) => (
            <option key={item.voiceURI} value={item.voiceURI}>
              {item.name}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={speech.speaking ? "Stop spoken answer" : "Read answer aloud"}
          title={speech.speaking ? "Stop spoken answer" : "Read answer aloud"}
          disabled={!ready || !answer}
          onClick={() =>
            speech.speaking ? speech.stopSpeaking() : speech.speak(answer, voice, rate)
          }
        >
          {speech.speaking ? <Square /> : <Volume2 />}
        </Button>
      </div>
      {speech.listening && (
        <div aria-hidden="true" className="mt-3 flex h-8 items-center justify-center gap-1.5">
          {["h-2", "h-4", "h-6", "h-8", "h-5", "h-7", "h-4", "h-2"].map((height, index) => (
            <span
              key={index}
              className={cn("w-1 rounded-full bg-accent motion-safe:animate-pulse", height)}
            />
          ))}
        </div>
      )}
      {speech.error && (
        <p role="alert" className="mt-3 text-xs text-warning">
          {speech.error}
        </p>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Browser speech recognition · microphone permission required · your browser may send audio to
        its speech service.
      </p>
    </div>
  );
}
