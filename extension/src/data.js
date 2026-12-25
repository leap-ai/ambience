export const BUILTIN_WALLPAPERS = [
  {
    id: "morning-clear",
    title: "Swiss Alpine Lake",
    prompt: "A calm Swiss alpine lake with a wooden boathouse mirroring mountain peaks in morning light",
    timeOfDay: "morning",
    weather: "clear",
    src: "assets/wallpapers/morning-clear.jpg",
  },
  {
    id: "afternoon-sunny",
    title: "Seaside Ride Under Summer Clouds",
    prompt: "An anime cyclist riding along a sunlit seaside road under towering summer clouds",
    timeOfDay: "afternoon",
    weather: "sunny",
    src: "assets/wallpapers/afternoon-sunny.jpg",
  },
  {
    id: "evening-cloudy",
    title: "Basalt Cliff Lighthouse",
    prompt: "A weathered lighthouse on dark basalt cliffs overlooking misty ocean waves at dusk",
    timeOfDay: "evening",
    weather: "cloudy",
    src: "assets/wallpapers/evening-cloudy.jpg",
  },
  {
    id: "evening-clear",
    title: "Twilight Courtyard Pool",
    prompt: "A minimalist white stucco pool house with black-framed glass doors beside still water at sunset",
    timeOfDay: "evening",
    weather: "clear",
    src: "assets/wallpapers/evening-clear.jpg",
  },
  {
    id: "night-rain",
    title: "Rainy Corner Flower Shop",
    prompt: "A pixel-art corner flower shop glowing warmly at night with wet reflective pavement",
    timeOfDay: "night",
    weather: "rain",
    src: "assets/wallpapers/night-rain.jpg",
  },
  {
    id: "night-clear",
    title: "Victorian House at Dusk",
    prompt: "A classic Victorian house surrounded by autumn trees with warm interior lights glowing at dusk",
    timeOfDay: "night",
    weather: "clear",
    src: "assets/wallpapers/night-clear.jpg",
  },
];

export const BUILTIN_QUOTES = [
  { text: "Simplicity is about subtracting the obvious and adding the meaningful.", author: "John Maeda" },
  { text: "Well begun is half done.", author: "Aristotle" },
  { text: "The details are not the details. They make the design.", author: "Charles Eames" },
  { text: "Do fewer things. Do them better. Know why you are doing them.", author: "Cal Newport" },
  { text: "Action cures fear.", author: "David J. Schwartz" },
  { text: "Make things as simple as possible, but not simpler.", author: "Albert Einstein" },
  { text: "Clarity precedes mastery.", author: "Robin Sharma" },
  { text: "Focus is a matter of deciding what things you are not going to do.", author: "John Carmack" },
  { text: "Patience is bitter, but its fruit is sweet.", author: "Jean-Jacques Rousseau" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
  { text: "Nothing will work unless you do.", author: "Maya Angelou" },
  { text: "Begin anywhere.", author: "John Cage" },
  { text: "Less, but better.", author: "Dieter Rams" },
  { text: "How we spend our days is, of course, how we spend our lives.", author: "Annie Dillard" },
  { text: "Done is better than perfect.", author: "" },
  { text: "Small steady steps beat rushed starts.", author: "" },
];

export const LEAP_MODELS = [
  {
    id: "google/nano-banana-3",
    label: "Nano Banana 3 (flagship, ~$0.15)",
  },
  {
    id: "black-forest-labs/flux-3.1-image",
    label: "FLUX 3.1 Image (fast flagship, ~$0.06)",
  },
];

export const WEATHER_OPTIONS = [
  { value: "auto", label: "Auto (time of day)" },
  { value: "clear", label: "Clear" },
  { value: "sunny", label: "Sunny" },
  { value: "cloudy", label: "Cloudy" },
  { value: "rain", label: "Rain" },
];
