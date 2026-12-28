import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../portfolio/projectApi";
import { PrivacyLink } from "../privacy/PrivacyPublication";

type Reply = { answer: string; sources: { label: string; href: string }[] };
type Message = { role: "user" | "assistant"; content: string; sources?: Reply["sources"] };

export function SupportChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    input.current?.focus();
    return () => request.current?.abort();
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  function clear() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setQuestion("");
    setMessages([]);
    input.current?.focus();
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const message = question.trim();
    if (!message || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setQuestion("");
    const history = messages.slice(-6).map(({role, content}) => ({role, content: content.slice(0, 1200)}));
    setMessages(old => [...old, {role: "user", content: message}]);
    try {
      const reply = await api<Reply>("/api/assistant/chat", {
        method: "POST", signal: controller.signal, body: JSON.stringify({message, history, page: "/support"})
      });
      if (!controller.signal.aborted) setMessages(old => [...old, {role: "assistant", content: reply.answer, sources: reply.sources}]);
    } catch {
      if (!controller.signal.aborted) {
        setQuestion(current => current || message);
        setMessages(old => [...old, {role: "assistant", content: "I couldn’t answer that. Try again or contact James.", sources: [{label: "Contact James", href: "/contact"}]}]);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return <form onSubmit={ask}>
    <p id="chat-privacy">AI answers can be inaccurate. When enabled, OpenAI processes your question and recent messages. Leave out private information. Closing chat clears the conversation from this page. <PrivacyLink /></p>
    <div ref={log} role="log" aria-label="Questions and answers" aria-live="polite">
      {messages.map((message, index) => <div key={index}>
        <strong>{message.role === "user" ? "You" : "Assistant"}</strong>
        <p>{message.content}</p>
        {message.sources?.filter(source => /^\/(about|services|support|contact|portfolio)(\/[-a-z0-9]+)?$/.test(source.href))
          .map(source => <Link key={source.href} to={source.href}>{source.label}</Link>)}
      </div>)}
    </div>
    <label htmlFor="support-question">Your question</label>
    <textarea id="support-question" ref={input} rows={3} maxLength={1200} aria-describedby="chat-privacy"
      value={question} onChange={event => setQuestion(event.target.value)} />
    <div className="studio-actions">
      <button className="studio-button" aria-disabled={busy || !question.trim()} type="submit">Send question</button>
      {messages.length > 0 && <button type="button" className="studio-text-link" onClick={clear}>Clear conversation</button>}
      <span role="status">{busy ? "Waiting for a reply…" : ""}</span>
    </div>
  </form>;
}
