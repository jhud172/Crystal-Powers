import { Link } from "react-router-dom";
import { EnquiryForm } from "../features/contact/EnquiryForm";
import { EnquiryProvider } from "../features/contact/EnquiryContext";
import { usePageMetadata } from "../hooks/usePageMetadata";
import "../styles/pages/docks-support.css";

const topics = [
  {
    title: "Installing or opening the Windows app",
    answer: <>Crystal Docks runs on Windows 11 (x64). Get it from Microsoft Store. A direct installer is also listed when available. Once the app opens, sign in with your Crystal Powers account to run a device check.</>,
    link: "/projects/docks#get-docks",
    action: "See Windows download options",
  },
  {
    title: "Signing in or finding your email code",
    answer: <>Use the email address you registered with, or continue with Google if that’s how you sign in. If your code hasn’t arrived, check your junk folder and the address you entered before requesting another code.</>,
    link: "/account/dashboard/docks",
    action: "Sign in to Crystal Docks",
  },
  {
    title: "Managing a subscription",
    answer: <>Open Billing in your Crystal Powers dashboard to review your plan and access subscription management. If you can’t sign in, send a request below using an email address you can access.</>,
    link: "/account/dashboard/billing",
    action: "Open Billing",
  },
  {
    title: "Sharing a report or diagnostic log",
    answer: <>Use the Support view in your dashboard to review what you’ve shared and manage temporary access. If you already have a support reference, include it in your request so support can find the right item.</>,
    link: "/account/dashboard/docks?view=support",
    action: "Manage shared access",
  },
];

export default function DocksSupport() {
  usePageMetadata("Crystal Docks support | Crystal Powers",
    "Get help with the Windows app, your account or a Crystal Docks subscription.", "/docks/support", "/renders/docks/overview.png");

  return <article className="studio-section enquiry-page docks-support" aria-labelledby="docks-support-title">
    <header className="docks-support-hero">
      <Link className="studio-text-link" to="/projects/docks">← Crystal Docks</Link>
      <h1 id="docks-support-title">Crystal Docks support</h1>
      <p>Get help with the Windows app, your Crystal Powers account or a Docks subscription.</p>
      <a className="studio-button" href="#docks-support-request">Send a support request</a>
    </header>

    <section className="docks-support-help" aria-labelledby="docks-support-help-title">
      <div>
        <h2 id="docks-support-help-title">Find an answer</h2>
        <p>Choose a topic to see what to try and where to go next.</p>
      </div>
      <div className="docks-support-topics">
        {topics.map(topic => <details key={topic.title}>
          <summary>{topic.title}<span className="docks-support-chevron" aria-hidden="true" /></summary>
          <div className="docks-support-answer">
            <p>{topic.answer}</p>
            <Link className="studio-text-link" to={topic.link}>{topic.action} →</Link>
          </div>
        </details>)}
      </div>
    </section>

    <section className="docks-support-intake" aria-labelledby="docks-support-request">
      <div className="docks-support-intake-intro">
        <h2 id="docks-support-request" tabIndex={-1}>Send a support request</h2>
        <p>You can reach us without signing in. We’ll use the contact details you provide to reply.</p>
        <details>
          <summary>What to include<span className="docks-support-chevron" aria-hidden="true" /></summary>
          <ul>
            <li>What you were trying to do and any error message you saw.</li>
            <li>Your Docks version or a support reference, if you have one.</li>
            <li>A screenshot if it helps explain the issue.</li>
          </ul>
        </details>
        <p className="docks-support-privacy">Keep passwords, sign-in codes and payment details out of the request. Check screenshots before attaching them.</p>
      </div>
      <div className="docks-support-form">
        <EnquiryProvider startingIntent="support"><EnquiryForm docksSupport /></EnquiryProvider>
      </div>
    </section>
    <Link className="studio-text-link" to="/support">Support for a studio website project ↗</Link>
  </article>;
}
