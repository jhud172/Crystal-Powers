import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { PrivacyLink } from "../privacy/PrivacyPublication";
import { ApiError } from "../portfolio/projectApi";
import "../../styles/pages/product-sign-in.css";

export type SignInMethods = { email: boolean; google: boolean; checkFailed: boolean };
const resendDelay = 120_000;
const codeExample = "123-456-789";
const codeFormatMessage = "Use digits only, or paste the code in the format " + codeExample + ".";

function formatCode(digits: string) {
  return digits.match(/[0-9]{1,3}/g)?.join("-") ?? "";
}

function caretAfterDigits(value: string, count: number) {
  let position = 0;
  while (count > 0 && position < value.length) {
    if (value[position++] !== "-") count--;
  }
  return position;
}

export function ProductSignIn({ methods, checkingSession, completingGoogle, onRetry, onSend, onVerify, onGoogle }: {
  methods: SignInMethods | null;
  checkingSession: boolean;
  completingGoogle: boolean;
  onRetry: () => void;
  onSend: (email: string, signal: AbortSignal) => Promise<void>;
  onVerify: (email: string, code: string, signal: AbortSignal) => Promise<void>;
  onGoogle: (signal: AbortSignal) => Promise<void>;
}) {
  const id = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const changingStep = useRef(false);
  const steps = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [email, setEmail] = useState("");
  const [recipient, setRecipient] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | "google" | null>(null);
  const [issue, setIssue] = useState<{ text: string; field?: "email" | "code" } | null>(null);
  const [notice, setNotice] = useState("");
  const [lastSend, setLastSend] = useState<{ email: string; until: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const onCode = Boolean(recipient);
  const seconds = lastSend?.email === email.trim().toLowerCase()
    ? Math.max(0, Math.ceil((lastSend.until - now) / 1000)) : 0;
  const disabled = busy !== null || completingGoogle;

  useEffect(() => {
    if (!lastSend) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    const end = window.setTimeout(() => { tick(); window.clearInterval(timer); }, Math.max(0, lastSend.until - Date.now()));
    return () => { window.clearInterval(timer); window.clearTimeout(end); };
  }, [lastSend]);

  useEffect(() => {
    if (!changingStep.current || busy) return;
    changingStep.current = false;
    (onCode ? codeInput.current : emailInput.current)?.focus({ preventScroll: true });
  }, [onCode, busy]);

  useLayoutEffect(() => {
    const frame = steps.current;
    const form = (onCode ? codeInput : emailInput).current?.form;
    if (!frame || !form) return;
    const fit = () => frame.style.setProperty("--signin-step-height", form.offsetHeight + "px");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(form);
    return () => observer.disconnect();
  }, [onCode, methods, checkingSession, completingGoogle]);

  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  async function run(action: NonNullable<typeof busy>, task: (signal: AbortSignal) => Promise<void>) {
    if (pending.current || completingGoogle) return;
    const request = new AbortController();
    pending.current = request;
    const timer = window.setTimeout(() => request.abort(), 12_000);
    setBusy(action);
    setIssue(null);
    setNotice("");
    try { await task(request.signal); }
    catch (error) {
      if (pending.current !== request) return;
      if (action === "verify" && error instanceof ApiError && [400, 401].includes(error.status)) {
        setIssue({ field: "code", text: "That code is invalid or has expired. Check the latest email or request a new code." });
        changingStep.current = true;
      } else {
        const text = action === "send" ? "We couldn’t request a code. Try again in a moment."
          : action === "verify" ? "We couldn’t complete sign-in. Try the code again."
          : "Google sign-in couldn’t start. Try again or use email if it’s available.";
        setIssue({ text });
      }
    } finally {
      window.clearTimeout(timer);
      if (pending.current === request) { pending.current = null; setBusy(null); }
    }
  }

  function validEmail() {
    const address = email.trim();
    if (address && !emailInput.current?.validity.typeMismatch) return address;
    setIssue({ field: "email", text: "Enter a valid email address." });
    emailInput.current?.focus();
    return null;
  }

  function showCode(address: string) {
    setIssue(null);
    setCode("");
    changingStep.current = true;
    setRecipient(address);
  }

  function send(event?: FormEvent) {
    event?.preventDefault();
    const address = recipient || validEmail();
    if (!address) return;
    if (lastSend?.email === address.toLowerCase() && Date.now() < lastSend.until) {
      if (!onCode) showCode(address);
      return;
    }
    void run("send", async signal => {
      await onSend(address, signal);
      signal.throwIfAborted();
      const time = Date.now();
      setNow(time);
      setLastSend({ email: address.toLowerCase(), until: time + resendDelay });
      showCode(address);
      setNotice("Code requested. Check your inbox and junk folder.");
    });
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    if (!/^[0-9]{3}-[0-9]{3}-[0-9]{3}$/.test(code)) {
      setIssue({ field: "code", text: "Enter all nine digits from the email." });
      codeInput.current?.focus();
      return;
    }
    void run("verify", signal => onVerify(recipient, code.replace(/-/g, ""), signal));
  }

  function updateCode(input: HTMLInputElement, digits: string, beforeCaret: number) {
    const grouped = formatCode(digits);
    const caret = caretAfterDigits(grouped, beforeCaret);
    setCode(grouped);
    if (issue?.field === "code") setIssue(null);
    requestAnimationFrame(() => {
      if (document.activeElement === input && input.value === grouped && input.selectionStart !== caret)
        input.setSelectionRange(caret, caret);
    });
  }

  return <section className="product-signin" aria-labelledby={id + "-title"}>
    <h2 id={id + "-title"}>{onCode ? "Check your email"
      : methods?.email && methods.google ? "Choose how to sign in"
        : methods?.email ? "Sign in by email" : methods?.google ? "Sign in with Google" : "Account access"}</h2>
    {checkingSession || !methods || completingGoogle ? <p role="status" className="product-signin-status">
      {completingGoogle ? "Finishing Google sign-in…" : checkingSession ? "Checking your session…" : "Checking sign-in options…"}
    </p> : <>
      {methods.checkFailed && <p role="status" className="product-signin-status">Some sign-in options couldn’t be checked.</p>}
      {!methods.email && !methods.google && !methods.checkFailed &&
        <p role="status" className="product-signin-status">Sign-in is currently unavailable. Try again in a moment.</p>}
      {(methods.checkFailed || !methods.email && !methods.google) &&
        <button type="button" className="product-signin-secondary" disabled={disabled} onClick={() => { setIssue(null); setNotice(""); onRetry(); }}>Check sign-in availability again</button>}
      {methods.email && <div className="product-signin-steps" data-code={onCode} ref={steps}>
        <form className="product-signin-step" onSubmit={send} noValidate inert={onCode} aria-hidden={onCode}>
          <label htmlFor={id + "-email"}>Email address</label>
          <input disabled={disabled} id={id + "-email"} ref={emailInput} type="email" autoComplete="email"
            spellCheck={false} autoCapitalize="none" maxLength={254} value={email} required
            aria-invalid={issue?.field === "email" || undefined} aria-describedby={id + "-how " + id + "-help"}
            onChange={event => { setEmail(event.target.value); if (issue?.field === "email") setIssue(null); }} />
          <small className="product-signin-format" id={id + "-how"}>We’ll email you a nine-digit code. You won’t need a password.</small>
          <button type="submit" className="product-signin-primary" disabled={disabled}>{busy === "send" ? "Requesting code…" : "Send sign-in code"}</button>
          <button type="button" className="product-signin-text" disabled={disabled} onClick={() => {
            const address = validEmail();
            if (address) showCode(address);
          }}>I already have a code</button>
        </form>
        <form className="product-signin-step" onSubmit={verify} noValidate inert={!onCode} aria-hidden={!onCode}>
          <p>Enter the code sent to <strong>{recipient}</strong>.</p>
          <label htmlFor={id + "-code"}>Nine-digit sign-in code</label>
          <input disabled={disabled} id={id + "-code"} ref={codeInput} className="product-signin-code"
            type="text" inputMode="numeric" autoComplete="one-time-code" spellCheck={false} placeholder={codeExample}
            value={code} required aria-invalid={issue?.field === "code" || undefined}
            aria-describedby={id + "-format " + id + "-help"}
            onChange={event => {
              const input = event.currentTarget;
              const digits = input.value.replace(/-/g, "");
              if (!/^[0-9]{0,9}$/.test(digits)) {
                setIssue({ field: "code", text: codeFormatMessage });
                return;
              }
              updateCode(input, digits, input.value.slice(0, input.selectionStart ?? 0).replace(/-/g, "").length);
            }}
            onPaste={event => {
              const input = event.currentTarget;
              const pasted = event.clipboardData.getData("text").trim();
              const digits = pasted.replace(/-/g, "");
              event.preventDefault();
              if (!/^[0-9]{1,9}$/.test(digits) || (pasted !== digits && pasted !== formatCode(digits))) {
                setIssue({ field: "code", text: codeFormatMessage });
                return;
              }
              const start = digits.length === 9 ? 0 : input.selectionStart ?? 0;
              const end = digits.length === 9 ? code.length : input.selectionEnd ?? start;
              const before = code.slice(0, start).replace(/-/g, "") + digits;
              const next = before + code.slice(end).replace(/-/g, "");
              if (next.length <= 9) updateCode(input, next, before.length);
              else setIssue({ field: "code", text: "The email code has nine digits." });
            }}
            onKeyDown={event => {
              const input = event.currentTarget;
              const caret = input.selectionStart;
              if (caret === null || caret !== input.selectionEnd || event.ctrlKey || event.metaKey || event.altKey) return;
              if (event.key === "Backspace" && code[caret - 1] === "-") input.setSelectionRange(caret - 1, caret - 1);
              if (event.key === "Delete" && code[caret] === "-") input.setSelectionRange(caret + 1, caret + 1);
            }} />
          <small id={id + "-format"} className="product-signin-format">Type the nine digits or paste the code from your email.</small>
          <button type="submit" className="product-signin-primary" disabled={disabled}>{busy === "verify" ? "Signing in…" : "Sign in"}</button>
          <div className="product-signin-recovery">
            <button type="button" className="product-signin-text" disabled={disabled} onClick={() => {
              changingStep.current = true; setRecipient(""); setCode(""); setIssue(null); setNotice("");
            }}>Change email</button>
            <button type="button" className="product-signin-text" disabled={disabled || seconds > 0} onClick={() => send()}>
              {seconds > 0 ? "Resend in " + seconds + "s" : "Resend code"}
            </button>
          </div>
        </form>
      </div>}
      <div id={id + "-help"} className="product-signin-feedback">
        {issue && <p role="alert">{issue.text}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
      {methods.google && <button type="button" className="product-signin-secondary" disabled={disabled}
        onClick={() => void run("google", onGoogle)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
          <path d="M13 4h7v7m0-7-9 9m6 0v6H5V7h6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy === "google" ? "Opening Google…" : "Continue with Google"}
      </button>}
    </>}
    <PrivacyLink className="product-signin-privacy" />
  </section>;
}
