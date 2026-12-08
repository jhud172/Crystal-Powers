import { useLayoutEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { OwnerError } from "../admin/OwnerError";
import { PasswordField, validateOwnerPasswords } from "../admin/PasswordField";
import { api } from "../portfolio/projectApi";

export function ClientSignup({ verify }: { verify: boolean }) {
  const { pathname, hash } = useLocation();
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get("token") ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    if (verify && hash) window.history.replaceState(window.history.state, "", pathname);
  }, [verify, hash, pathname]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy || (verify && (!token || !validateOwnerPasswords(form)))) return;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await api(verify ? "/api/client/auth/signup/verify" : "/api/client/auth/signup", {
        method: "POST",
        body: JSON.stringify(verify ? { token, password: data.get("password") } : { name: data.get("name"), email: data.get("email") }),
      });
      form.reset();
      setDone(true);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="admin-studio studio-section client-entry">
    <h1>{verify ? "Verify your email" : "Create a Crystal Powers account"}</h1>
    <OwnerError message={error} />
    {done ? <p role="status">{verify ? "Your email is verified. You can now sign in." : "If this address can be registered, a verification link will arrive in its staging mailbox."}</p>
      : verify && !token ? <p>Open the private link from your verification email.</p>
      : <form className="admin-form" onSubmit={event => void submit(event)} aria-busy={busy}>
          <fieldset disabled={busy}>
            {verify ? <><PasswordField label="Choose a password" name="password" fresh /><PasswordField label="Confirm password" confirm="password" /></>
              : <><label>Name<input name="name" autoComplete="name" required maxLength={170} /></label>
                <label>Staging email<input name="email" type="email" autoComplete="email" required maxLength={150} /></label>
                <p>Use your assigned @example.test fixture address.</p></>}
            <button className="admin-primary">{verify ? "Verify and set password" : "Send verification email"}</button>
          </fieldset>
        </form>}
    <Link to="/client/products">Sign in to Products &amp; Services</Link>
  </section>;
}
