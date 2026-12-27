"use client";

import { AuthForms } from "@/components/AuthForms";

export default function LoginPage() {
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <AuthForms />
      </div>
    </div>
  );
}
