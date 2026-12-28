import { ChapterLinks } from "../components/ChapterLinks";
import { PageMotif } from "../features/experience/PageMotif";
import { LiquidLightArtwork } from "../features/experience/LiquidLightArtwork";
import { NavLink } from "react-router-dom";
import { CollaborationChapters } from "../features/studio/CollaborationChapters";
import { WorkspaceLayers } from "../features/studio/WorkspaceLayers";

export function About() {
  return <div className="studio-about studio-interior founder-page liquid-founder">
    <header className="studio-section founder-heading refined-heading"><PageMotif kind="orbit" />
      <div><h1>Meet James</h1><p className="studio-page-lead">I run Crystal Powers. I work with you to plan what your customers need, design the screens and build the software behind them.</p><NavLink to="/contact" className="studio-button">Talk about a project ↗</NavLink></div>
      <aside className="founder-note" data-spotlight><span className="founder-initial" aria-hidden="true">J.</span><p className="studio-eyebrow">JAMES / FOUNDER</p><p>When we talk about a project, I start with a simple question. What should someone be able to do by the time they leave your site?</p><p>It might be booking a ceremony, comparing services or checking an order. We can work backwards from there.</p></aside>
    </header>
    <ChapterLinks chapters={[{id:"artefacts-title",label:"The details"},{id:"collaboration-title",label:"The process"},{id:"expectations-title",label:"Working together"}]} />
    <section className="studio-section founder-artefacts" aria-labelledby="artefacts-title">
      <div><p className="studio-eyebrow">A LOOK INSIDE THE WORK</p><h2 id="artefacts-title">The artwork behind Crystal Powers</h2><p>I designed Liquid Light for this site. The wave stays in place as the page scrolls. The project preview lets you see how the work fits different screens.</p><p>You can go straight to the portfolio, or take a closer look at the opening. Choosing less motion keeps the same content and actions available.</p><NavLink className="studio-text-link" to="/">Explore the homepage ↗</NavLink></div>
      <figure className="founder-art"><LiquidLightArtwork alt="Translucent coral light flowing across a warm ivory background"/><figcaption>Liquid Light · Crystal Powers</figcaption></figure>
    </section>
    <section className="studio-section founder-process" aria-labelledby="collaboration-title"><p className="studio-eyebrow">HOW WE WORK TOGETHER</p><h2 id="collaboration-title">From brief to handover</h2><p className="studio-page-lead">Explore each stage to see what you bring, what you’ll see and what we agree together. The exact scope and feedback points are set out for your project.</p><WorkspaceLayers /><CollaborationChapters /></section>
    <section className="studio-section founder-expectations" aria-labelledby="expectations-title"><div><p className="studio-eyebrow">THE PRACTICAL DETAILS</p><h2 id="expectations-title">Clarity is part<br /><span className="studio-soft">of the design.</span></h2></div><div><article><h3>Direct communication</h3><p>You speak with the person designing and building your project. We agree how feedback is shared and keep decisions in context.</p></article><article><h3>A considered handover</h3><p>Access, ownership, third-party costs and handover are confirmed in the project agreement. You know what is included before committing.</p></article><article><h3>A route for future changes</h3><p>Aftercare is discussed around your project. You can choose a maintenance option or ask about support before deciding.</p><NavLink className="studio-text-link" to="/support">Explore ongoing support ↗</NavLink></article></div></section>
    <section className="studio-final studio-section"><p className="studio-eyebrow">LET’S FIND YOUR STARTING POINT</p><h2>Your idea.<br /><span>My full attention.</span></h2><NavLink to="/contact" className="studio-button">Tell me what you’re thinking ↗</NavLink></section>
  </div>;
}
