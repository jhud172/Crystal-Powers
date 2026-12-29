export const actions = {
  SHARE: "Share a deliverable", REVISE: "Share next version", FEEDBACK: "Leave feedback",
  APPROVE: "Approve version", REQUEST_CHANGE: "Request a change", OFFER_CHANGE: "Propose a change",
  ACCEPT_CHANGE: "Accept change", DECLINE_CHANGE: "Decline change", WITHDRAW_CHANGE: "Explain why it can’t proceed",
  ADD_STEP: "Add handover item", COMPLETE_STEP: "Mark as delivered", REOPEN_STEP: "Reopen item",
  RECEIVE_STEP: "Confirm receipt", ASK_AFTERCARE: "Request aftercare", ACK_AFTERCARE: "Reply about aftercare",
} as const;

export type Action = keyof typeof actions;
export type Entry = {
  revision: number;
  createdAt: string;
  change: {
    action: Action;
    target: number | null;
    title: string | null;
    body: string | null;
    previewUrl: string | null;
    pricePence: number | null;
    calendarDays: number | null;
  };
};
export type Delivery = { actorScope: string; clientId: string | null; active: boolean; entries: Entry[] };
export type Draft = {
  key: string; action: Action; target?: number; title?: string; body?: string; previewUrl?: string; price?: string; days?: string;
};
export type DeliveryIndex = { revision: number } & Pick<Entry["change"], "action" | "target" | "title">;
type Signal = { revision: number; change: Pick<Entry["change"], "action" | "target" | "title"> };
type Review<T> = { entry: T; label: string; title: string; history: T[] };
type Step<T> = { entry: T; state: Action };

export function deliveryRecord<T extends Signal>(entries: T[]) {
  const children = new Map<number, T[]>();
  const groups = new Map<number, T[]>();
  const steps: Step<T>[] = [];
  const requests: T[] = [];
  for (const entry of entries) {
    const { action, target } = entry.change;
    if (target != null) {
      if (!children.has(target)) children.set(target, []);
      children.get(target)!.push(entry);
    }
    if (action === "SHARE") groups.set(entry.revision, [entry]);
    if (action === "REVISE" && target != null) {
      const group = groups.get(target)!;
      group.push(entry);
      groups.delete(target);
      groups.set(entry.revision, group);
    }
    if (action === "ADD_STEP") steps.push({ entry, state: "ADD_STEP" });
    if (action === "ASK_AFTERCARE") requests.push(entry);
  }
  const related = (id: number) => children.get(id) ?? [];
  const find = (id: number, action: Action) => related(id).find(e => e.change.action === action);
  const reviews: Review<T>[] = [...groups.values()].reverse().map(group => ({
    entry: group[group.length - 1], label: "Version " + group.length,
    title: group[0].change.title!, history: group.slice(0, -1),
  }));
  for (const step of steps) {
    const events = related(step.entry.revision);
    if (events.length) step.state = events[events.length - 1].change.action;
  }
  const requestsFor = (id: number) => related(id).filter(e => e.change.action === "REQUEST_CHANGE").map(request => {
    const offer = find(request.revision, "OFFER_CHANGE");
    const refusal = find(request.revision, "WITHDRAW_CHANGE");
    const decision = offer && related(offer.revision)[0];
    return { request, offer, refusal, decision, pending: !refusal && !decision };
  });
  return { related, find, reviews, steps, requests: requests.reverse(), requestsFor };
}

export function impact(offer: Entry) {
  const { pricePence, calendarDays } = offer.change;
  if (pricePence == null || calendarDays == null) return "Proposal shared with the client. Billing permission required to view terms.";
  const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(Math.abs(pricePence) / 100);
  const cost = pricePence === 0 ? "No price change" : gbp + (pricePence < 0 ? " less" : " extra");
  const timing = calendarDays === 0 ? "No date change" :
    Math.abs(calendarDays) + " calendar day" + (Math.abs(calendarDays) === 1 ? "" : "s") + (calendarDays < 0 ? " earlier" : " later");
  return cost + " · " + timing;
}
