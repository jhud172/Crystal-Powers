export const samples = {
  website: {
    url: "/services?intent=website&planner=preview", title: "Design a ceramics website",
    description: "Switch layouts, pick a palette and see how taking workshop requests changes the estimate.",
    steps: "Choose a layout → Set a task → See the cost"
  },
  app: {
    url: "/examples/booking?intent=app", title: "Book a portrait session",
    description: "Pick a time, reply as the photographer and see what happens if you need to rearrange.",
    steps: "Request a time → Review it → Confirm"
  },
  system: {
    url: "/examples/workflow", title: "Run a print studio",
    description: "Choose a job from the queue, compare colour proofs and send an approved design to press.",
    steps: "Review a job → Approve the proof → Print"
  }
} as const;

export type SampleKind = keyof typeof samples;
