// Safe to import from both server and browser code.

/**
 * Ready-made directions, one click instead of typing. Each adds a line to the brief the AI plans from;
 * anything typed in the bar is added after it.
 */
export const ANGLES: { id: string; label: string; hint: string; brief: string }[] = [
  { id: "offer", label: "Offer", hint: "A deal or discount", brief: "Angle: an offer. Lead with the deal, make the saving obvious, and end on a clear call to action." },
  { id: "feature", label: "Feature call-out", hint: "One standout feature", brief: "Angle: spotlight one standout feature and show it clearly, close up and in use." },
  { id: "benefits", label: "Benefits", hint: "Why life is better with it", brief: "Angle: show how it makes the customer's life better, one benefit at a time." },
  { id: "new", label: "Announcement", hint: "New or back in stock", brief: "Angle: announce it as new or newly available, with energy and anticipation." },
  { id: "story", label: "Customer story", hint: "A real person's view", brief: "Angle: a customer's experience of it, told from their point of view in a natural, user-made style." },
  { id: "behind", label: "Behind the scenes", hint: "How it is made or run", brief: "Angle: behind the scenes, how it is made, prepared or run, honest and warm." },
  { id: "mood", label: "Mood", hint: "Atmosphere, no hard sell", brief: "Angle: pure atmosphere. Make the viewer feel the place or product, with no hard sell and little or no text." },
];
