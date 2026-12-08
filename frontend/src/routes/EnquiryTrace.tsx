import { Link } from "react-router-dom";

export function EnquiryTrace() {
  return <section className="studio-section admin-studio">
    <p className="studio-eyebrow">Crystal Powers</p>
    <h1>EnquiryTrace</h1>
    <p>Know when a supported website form stops delivering. EnquiryTrace runs scheduled synthetic checks and shows delivery incidents and recoveries in your Crystal Powers account.</p>
    <h2>How it works</h2>
    <ol>
      <li>Use your Crystal Powers client account to start a monthly subscription.</li>
      <li>Prove control of your test site and authorise checks on its dedicated form test endpoint.</li>
      <li>Follow delivery status and alerts in Products &amp; Services.</li>
    </ol>
    <p>The private staging trial uses synthetic fixtures and Stripe sandbox payments.</p>
    <Link className="studio-button" to="/client/products">Open Products &amp; Services</Link>
  </section>;
}
