import Link from "next/link";

export default function NotFound() {
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <h1>Not found</h1>
        <p className="hint">This page or item doesn’t exist, or you don’t have access to it.</p>
        <Link href="/items" className="btn btn-primary">Back to inventory</Link>
      </div>
    </div>
  );
}
