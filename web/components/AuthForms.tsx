"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/app/actions";

export function AuthForms() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  return mode === "signin" ? (
    <SignInForm onSwitch={() => setMode("signup")} />
  ) : (
    <SignUpForm onSwitch={() => setMode("signin")} />
  );
}

function SignInForm({ onSwitch }: { onSwitch: () => void }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  return (
    <form action={action} className="stack">
      <h1>Sign in</h1>
      {state.error && <div className="alert" role="alert">{state.error}</div>}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="hint">
        No account yet?{" "}
        <button type="button" className="btn btn-small" onClick={onSwitch}>Create one</button>
      </p>
    </form>
  );
}

function SignUpForm({ onSwitch }: { onSwitch: () => void }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, {});
  return (
    <form action={action} className="stack">
      <h1>Create account</h1>
      {state.error && <div className="alert" role="alert">{state.error}</div>}
      <label>
        Name
        <input name="name" required maxLength={100} autoComplete="name" defaultValue={state.name} />
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </label>
      <label>
        Password <span className="hint">(at least 8 characters)</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="hint">
        Already have an account?{" "}
        <button type="button" className="btn btn-small" onClick={onSwitch}>Sign in</button>
      </p>
    </form>
  );
}
