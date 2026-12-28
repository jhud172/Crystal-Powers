import { useRef, useState, type ComponentType } from "react";
import { Link } from "react-router-dom";
import "../../styles/pages/support-help.css";

export function SupportHelp() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [chat, setChat] = useState<ComponentType | null>(null);
  const [state, setState] = useState<"closed" | "loading" | "open" | "failed">("closed");

  function close() {
    setState("closed");
    trigger.current?.focus();
  }

  async function toggle() {
    if (state === "loading") return;
    if (state === "open") return close();
    if (!chat) {
      setState("loading");
      try {
        const { SupportChat } = await import("./SupportChat");
        setChat(() => SupportChat);
      } catch {
        setState("failed");
        return;
      }
    }
    setState("open");
  }

  const Chat = chat;
  return <section className="studio-section support-help" aria-labelledby="help-title"
    onKeyDown={event => { if (state === "open" && event.key === "Escape") { event.preventDefault(); close(); } }}>
    <div>
      <h2 id="help-title">A general question?</h2>
      <p>Ask about the studio’s services or <Link to="/contact?intent=general">contact James directly</Link>.</p>
    </div>
    <button className="studio-button" type="button" ref={trigger} onClick={toggle}
      aria-expanded={state === "open"} aria-disabled={state === "loading"} aria-controls="support-chat">
      {state === "open" ? "Close chat" : state === "loading" ? "Opening chat…" : "Ask the AI assistant"}
    </button>
    <div id="support-chat" hidden={state !== "open"}>
      {Chat && state === "open" && <Chat />}
    </div>
    {state === "failed" && <p role="alert">Chat could not load. Try again or use the contact link above.</p>}
  </section>;
}
