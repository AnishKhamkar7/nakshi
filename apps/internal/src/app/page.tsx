import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="panel hero-panel">
        <p className="eyebrow">Nakshi · Internal</p>
        <h1>Inventory & studio workspace.</h1>
        <p className="description">
          Sign in to manage studio inventory, upload item photos, and track stock levels in your
          private Nakshi workspace.
        </p>
        <div className="button-row">
          <Link className="button button-primary" href="/login">
            Continue with Google
          </Link>
          <Link className="button button-secondary" href="/dashboard">
            Open inventory
          </Link>
        </div>
      </section>
      <p className="stack-note">Private workspace · Inventory & photo catalog</p>
    </main>
  );
}
