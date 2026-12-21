export type EventSuggestion = {
  title: string; occasion: string; description: string; location: string;
  startsAtLocal: string; dressCode: string; giftNote: string; design: string;
};

export const suggestionLimits: Record<keyof EventSuggestion, number> = {
  title: 100, occasion: 100, description: 1000, location: 160,
  startsAtLocal: 16, dressCode: 160, giftNote: 500, design: 100,
};
