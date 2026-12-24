import { useEffect, useRef, useState } from "react";

type SpeechInput = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onend: () => void;
  onerror: () => void;
};
type SpeechBrowser = Window & {
  SpeechRecognition?: new () => SpeechInput;
  webkitSpeechRecognition?: new () => SpeechInput;
};

export function Voice({ onText }: { onText: (value: string) => void }) {
  const browser = window as SpeechBrowser;
  const Recognition =
    browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const active = useRef<SpeechInput | null>(null);
  const [listening, setListening] = useState(false);
  const [message, set] = useState("");
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  if (!Recognition) return null;
  function listen() {
    if (active.current) {
      active.current.abort();
      set("");
      return;
    }
    if (!Recognition) return;
    const recognition = new Recognition();
    active.current = recognition;
    recognition.lang = "en-IN";
    recognition.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript?.trim();
      if (text) {
        onText(text);
        set("Review your question, then select Ask.");
      }
    };
    recognition.onerror = () =>
      set("Voice unavailable. Check microphone access or type your question.");
    recognition.onend = () => {
      setListening(false);
      active.current = null;
    };
    try {
      recognition.start();
      setListening(true);
      set("Listening…");
    } catch {
      recognition.onerror();
      recognition.onend();
    }
  }
  return (
    <>
      <button
        type="button"
        className="mr-2 mb-2"
        aria-pressed={listening}
        onClick={listen}
      >
        {listening ? "Stop listening" : "Voice input"}
      </button>
      <p role="status">{message}</p>
    </>
  );
}
