import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthForms } from "@/components/AuthForms";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/items");
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <AuthForms />
      </div>
    </div>
  );
}
