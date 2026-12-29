import { quoteDate } from "../quotes/QuoteChanges";
import type { Quote } from "../quotes/QuotePanel";
import { deliveryRecord, type DeliveryIndex } from "./deliveryModel";

export type SharedQuote = Pick<Quote, "revision" | "state"> & { expiresOn: string };
export type ReviewIndex = {
  today?: string;
  sharedQuote?: SharedQuote | null;
  deliveryIndex?: DeliveryIndex[];
};
type Destination = { panel: "quote" } | { panel: "delivery"; target: string };
type Prompt = Destination & { label: string; detail: string };

export function clientReviews({ sharedQuote, today, deliveryIndex }: ReviewIndex) {
  const decisions: Prompt[] = [];
  const updates: Prompt[] = [];
  if (sharedQuote && today) {
    const { revision, state, expiresOn } = sharedQuote;
    const date = quoteDate(expiresOn);
    if (state === "PUBLISHED" && expiresOn >= today) {
      decisions.push({ panel: "quote", label: "Review quote version " + revision,
        detail: expiresOn === today ? "Valid through today (UK time)" : "Valid through " + date + " (UK time)" });
    } else if (state === "PUBLISHED") {
      updates.push({ panel: "quote", label: "Quote version " + revision + " expired", detail: "Ask James for an updated quote" });
    } else if (state === "CHANGES_REQUESTED") {
      updates.push({ panel: "quote", label: "Quote changes requested", detail: "Waiting for James to review version " + revision });
    } else if (state === "ACCEPTED" && !deliveryIndex?.length) {
      updates.push({ panel: "quote", label: "View agreed quote", detail: "Version " + revision + " · Scope and costs" });
    }
  }

  const entries = (deliveryIndex ?? []).map(({ revision, ...change }) => ({ revision, change }));
  const { reviews, steps, requests, find, requestsFor } = deliveryRecord(entries);
  for (const { entry, title, label } of reviews) {
    const id = entry.revision;
    const changes = requestsFor(id);
    const pending = changes.find(item => item.pending);
    if (pending?.offer) {
      decisions.push({ panel: "delivery", target: "change-" + pending.offer.revision, label: "Review change", detail: title + " · " + label });
    } else if (pending) {
      updates.push({ panel: "delivery", target: "review-" + id, label: "Waiting for price and timing", detail: title + " · " + label });
    } else if (changes.some(change => change.decision?.change.action === "ACCEPT_CHANGE")) {
      updates.push({ panel: "delivery", target: "review-" + id, label: "Change agreed", detail: title + " · " + label });
    } else if (!find(id, "APPROVE")) {
      decisions.push({ panel: "delivery", target: "review-" + id, label: title, detail: "Review " + label.toLowerCase() });
    }
  }
  for (const { entry, state } of steps) {
    if (state === "COMPLETE_STEP") {
      decisions.push({ panel: "delivery", target: "step-" + entry.revision, label: "Review handover", detail: entry.change.title! });
    }
  }
  const request = requests[0];
  if (request) {
    const reply = find(request.revision, "ACK_AFTERCARE");
    updates.push({ panel: "delivery", target: "aftercare", label: reply ? "Read aftercare reply" : "Aftercare requested",
      detail: reply ? "View the team’s response" : "Waiting for the team to reply" });
  } else if (steps.length && steps.every(step => step.state === "RECEIVE_STEP")) {
    updates.push({ panel: "delivery", target: "aftercare", label: "Explore aftercare", detail: "Optional support after handover" });
  } else if (!decisions.length && !updates.length && steps.length) {
    updates.push({ panel: "delivery", target: "handover", label: "View handover",
      detail: steps.filter(step => step.state === "RECEIVE_STEP").length + " of " + steps.length + " received" });
  } else if (!decisions.length && !updates.length && reviews.length) {
    updates.push({ panel: "delivery", target: "deliverables", label: "View approved work", detail: "All current versions approved" });
  }
  return { decisions, updates };
}
