"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getStore } from "@/lib/session";

export function AuthForms() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);

  // Already signed in? Go straight to the inventory.
  useEffect(() => {
    if (getStore().currentUser()) router.replace("/items/");
  }, [router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    setPending(true);
    setError(null);
    const store = getStore();
    const result =
      mode === "signin"
        ? await store.signIn(String(fd.get("email") ?? ""), password)
        : await store.signUp(String(fd.get("name") ?? ""), String(fd.get("email") ?? ""), password);
    setPending(false);
    if (result.error) {
      setError(result.error);
      if (result.email !== undefined) setEmail(result.email);
      return;
    }
    router.push("/items/");
  }

  const isSignIn = mode === "signin";
  return (
    <form onSubmit={onSubmit} className="stack" key={mode}>
      <h1>{isSignIn ? "Sign in" : "Create account"}</h1>
      {error && <div className="alert" role="alert">{error}</div>}
      {!isSignIn && (
        <label>
          Name
          <input name="name" required maxLength={100} autoComplete="name" defaultValue={name} onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password {!isSignIn && <span className="hint">(at least 8 characters)</span>}
        <input
          name="password"
          type="password"
          autoComplete={isSignIn ? "current-password" : "new-password"}
          required
          minLength={isSignIn ? undefined : 8}
        />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Please wait…" : isSignIn ? "Sign in" : "Create account"}
      </button>
      <p className="hint">
        {isSignIn ? "No account yet? " : "Already have an account? "}
        <button type="button" className="btn btn-small" onClick={() => { setError(null); setMode(isSignIn ? "signup" : "signin"); }}>
          {isSignIn ? "Create one" : "Sign in"}
        </button>
      </p>
    </form>
  );
}
