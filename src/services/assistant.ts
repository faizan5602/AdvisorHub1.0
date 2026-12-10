import { apiRequest } from "@/services/api";

export interface AssistantReply {
  text: string;
  topic: string;
}

export const assistantSuggestedPrompts = [
  "What file formats can I submit?",
  "How do I resubmit after a revision request?",
  "Where can I see advisor feedback?",
  "When will published marks become visible?",
];

export async function generateAssistantReply(
  prompt: string,
  onChunk: (partial: string) => void,
  signal?: { cancelled: boolean },
): Promise<AssistantReply> {
  const response = await apiRequest<{ answer: string; source?: string }>("/api/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ question: prompt }),
  });
  const words = response.answer.split(/(\s+)/);
  let emitted = "";
  for (let index = 0; index < words.length; index += 5) {
    if (signal?.cancelled) break;
    emitted += words.slice(index, index + 5).join("");
    onChunk(emitted);
  }
  return { text: response.answer, topic: response.source ?? "official guidelines" };
}
