import "../styles/pages/staff-demo.css";

const months = ["July", "August", "September", "October", "November", "December"];

export default function StaffDemo() {
  return (
    <main className="staff-demo appearance-palette">
      <div className="staff-wrap">
        <div className="staff-brand">
          <a href="/"><img src="/branding/crystal-powers-emblem.webp" width="38" height="38" alt="" />Crystal Powers</a>
          <span>Public demo</span>
        </div>
        <p className="staff-caption">The Copper Wren · 2026</p>
        <h1>Staff portal</h1>
        <p>Open the demo profile to view six fictional staffing plans. These show planned shifts only.</p>
        <details>
          <summary>
            <b aria-hidden="true">JH</b>
            <span>James Hudson<small>Demo profile · 6 PDFs</small></span>
            <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
              <path d="M4 8l7 7 7-7" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
          </summary>
          <h2>Monthly plans</h2>
          <ul>
            {months.map((month, index) => {
              const url = `/demo/staff-portal/sample-plan-2026-${String(index + 7).padStart(2, "0")}.pdf`;
              return (
                <li key={month}>
                  <strong>{month} 2026</strong>
                  <a href={url} target="_blank" rel="noopener" aria-label={`View ${month} 2026 PDF in a new tab`}>View</a>
                  <a href={url} download aria-label={`Download ${month} 2026 PDF`}>Download</a>
                </li>
              );
            }).reverse()}
          </ul>
        </details>
      </div>
    </main>
  );
}
