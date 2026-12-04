import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSpeech } from "@/hooks/use-speech";

class FakeRecognition {
  static current: FakeRecognition | null = null;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult:
    | ((event: {
        results: {
          length: number;
          [index: number]: { isFinal: boolean; 0: { transcript: string } };
        };
      }) => void)
    | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.current = this;
  }
}

describe("Browser voice controls", () => {
  beforeEach(() => {
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    vi.stubGlobal("speechSynthesis", {
      cancel: vi.fn(),
      getVoices: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      speak: vi.fn(),
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    FakeRecognition.current = null;
  });

  it("routes the final transcript only after recognition finishes", () => {
    const callback = vi.fn();
    const { result } = renderHook(() => useSpeech(callback));
    act(() => result.current.startListening());
    const recognition = FakeRecognition.current;
    if (!recognition) throw new Error("Recognition was not started");
    act(() =>
      recognition.onresult?.({
        results: {
          length: 1,
          0: { isFinal: true, 0: { transcript: "What is the capital of France?" } },
        },
      }),
    );
    expect(callback).toHaveBeenLastCalledWith("What is the capital of France?", false);
    act(() => recognition.onend?.());
    expect(callback).toHaveBeenLastCalledWith("What is the capital of France?", true);
    expect(result.current.listening).toBe(false);
  });

  it("does not submit speech after microphone permission is denied", () => {
    const callback = vi.fn();
    const { result } = renderHook(() => useSpeech(callback));
    act(() => result.current.startListening());
    const recognition = FakeRecognition.current;
    if (!recognition) throw new Error("Recognition was not started");
    act(() => {
      recognition.onerror?.({ error: "not-allowed" });
      recognition.onend?.();
    });
    expect(callback).not.toHaveBeenCalled();
    expect(result.current.error).not.toBeNull();
    expect(result.current.listening).toBe(false);
  });

  it("provides a typed-input fallback when speech recognition is unavailable", () => {
    vi.stubGlobal("SpeechRecognition", undefined);
    vi.stubGlobal("webkitSpeechRecognition", undefined);
    const { result } = renderHook(() => useSpeech(vi.fn()));
    act(() => result.current.startListening());
    expect(result.current.supported).toBe(false);
    expect(result.current.error).not.toBeNull();
    expect(result.current.listening).toBe(false);
  });

  it("aborts active recognition on unmount", () => {
    const { result, unmount } = renderHook(() => useSpeech(vi.fn()));
    act(() => result.current.startListening());
    const recognition = FakeRecognition.current;
    if (!recognition) throw new Error("Recognition was not started");
    unmount();
    expect(recognition.abort).toHaveBeenCalledOnce();
  });
});
