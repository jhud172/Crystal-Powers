export default function PageNotFound() {
  return (
    <main className="studio-page-heading studio-section studio-not-found recovery-page">
      <div>
        <p className="studio-eyebrow">404 / SIGNAL LOST</p>
        <h1>A little<br />off course.</h1>
        <p className="studio-page-lead">This page isn’t available. Let’s get you back to something worth exploring.</p>
        <div className="studio-actions">
          <a href="/" className="studio-button">Back to the studio ↗</a>
          <a href="/portfolio" className="studio-text-link">Explore the work ↗</a>
          <a href="/contact?intent=general" className="studio-text-link">Contact James ↗</a>
        </div>
      </div>
    </main>
  );
}
