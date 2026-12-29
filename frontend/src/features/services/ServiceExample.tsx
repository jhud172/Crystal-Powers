import { Link } from "react-router-dom";
import { lazy, Suspense } from "react";
import { samples, type SampleKind } from "./samples";

// Keep prices, example links and section anchors usable while the prints load.
const SampleArtwork = lazy(() => import("./SampleArtwork").then(
  module => ({ default: module.SampleArtwork }),
  () => ({ default: () => <span className="sample-art-unavailable">Illustration unavailable</span> })
));

export function OptionalArtwork({ kind }: { kind: SampleKind }) {
  return <Suspense fallback={<div aria-hidden="true" style={{ aspectRatio: "1.66" }} />}>
    <SampleArtwork kind={kind} />
  </Suspense>;
}

export function ServiceExample({ kind }: { kind: SampleKind }) {
  const example = samples[kind];
  return <section className="service-example" aria-labelledby="service-example-title">
    <div className="service-example-copy">
      <p className="studio-eyebrow">WORKING EXAMPLE</p>
      <h2 id="service-example-title">{example.title}</h2>
      <p>{example.description}</p>
      <p className="service-example-note">This is a fictional studio, not a client project or a list of package inclusions.</p>
      <Link className="studio-button" to={example.url}>Open the example <span aria-hidden="true">↗</span></Link>
    </div>
    <figure className={`service-interface service-interface-${kind}`}>
      <OptionalArtwork kind={kind} />
      <figcaption>Illustrative {kind} flow · {example.steps}</figcaption>
    </figure>
  </section>;
}
