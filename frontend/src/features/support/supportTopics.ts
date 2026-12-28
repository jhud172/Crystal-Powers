export const supportTopics = [
  {
    id: "fault",
    title: "Something isn’t working",
    prompt: "Tell James which page or feature failed, what happened and what you expected."
  },
  {
    id: "update",
    title: "Content or design update",
    prompt: "Tell James which page needs changing and what you would like to update."
  },
  {
    id: "improvement",
    title: "A new feature or improvement",
    prompt: "Describe what you would like to add, who will use it and what it should help them do."
  }
] as const;

export type SupportTopic = typeof supportTopics[number];
