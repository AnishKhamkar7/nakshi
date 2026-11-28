export default function HomePage() {
  return (
    <main className="site-shell">
      <nav className="nav">
        <a className="brand" href="/" aria-label="Nakshi home"><span className="brand-mark">N</span> nakshi</a>
        <a className="nav-link" href="#approach">Our approach <span aria-hidden="true">↗</span></a>
      </nav>
      <section className="hero" id="about">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot" /> Independent by design</p>
          <h1>Make room for<br /><em>what matters.</em></h1>
          <p className="intro">A small studio for thoughtful digital experiences. We turn ambitious ideas into useful, beautifully considered things.</p>
          <a className="cta" href="#approach">Discover our approach <span aria-hidden="true">↓</span></a>
        </div>
        <div className="art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="sun" /><div className="stone stone-one" /><div className="stone stone-two" />
          <span className="art-note">Ideas take shape<br />when given space.</span>
        </div>
      </section>
      <section className="approach" id="approach">
        <p className="eyebrow">A little about us</p>
        <h2>Good work starts with <em>clear intent.</em></h2>
        <p>We keep the process considered and collaborative, shaping each idea around the people it is meant to serve.</p>
      </section>
      <footer><span>© 2026 Nakshi Studio</span><span>Thoughtfully made, wherever you are.</span></footer>
    </main>
  );
}
