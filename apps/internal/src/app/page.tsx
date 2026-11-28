import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="panel hero-panel">
        <p className="eyebrow">Nakshi · Internal</p>
        <h1>Your private workspace.</h1>
        <p className="description">
          Sign in to continue to your internal Nakshi workspace.
        </p>
        <div className="button-row">
          <Link className="button button-primary" href="/login">Continue with Google</Link>
          <Link className="button button-secondary" href="/signup">Create an account</Link>
        </div>
      </section>
      <p className="stack-note">Private workspace · Google sign-in</p>
    </main>
  );
}
