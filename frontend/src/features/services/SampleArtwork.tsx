import { DaylightPrint } from "./DaylightPrint";
import { HarbourPrint } from "./HarbourPrint";
import { PotteryPrint } from "./PotteryPrint";
import type { SampleKind } from "./samples";
import "./sampleArtwork.css";

/** The same illustrations appear in the working examples. Each sample is fictional. */
export function SampleArtwork({ kind }: { kind: SampleKind }) {
  return <div className={`sample-art sample-art-${kind}`} aria-hidden="true">
    {kind === "website" ? <PotteryPrint /> : kind === "app" ? <DaylightPrint /> :
      <><HarbourPrint revised /><HarbourPrint /></>}
  </div>;
}
