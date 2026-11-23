export const interactiveTransition =
  "transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out";

export const focusVisibleRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2";

export const subtlePressed = "enabled:active:scale-[0.99]";

export const textLinkInteraction = [
  "cursor-pointer rounded-sm underline-offset-4",
  interactiveTransition,
  "hover:text-zinc-950 hover:underline active:text-zinc-950",
  focusVisibleRing,
].join(" ");

export const secondaryLinkButtonInteraction = [
  "inline-flex min-h-10 items-center justify-center rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-950",
  "cursor-pointer hover:border-zinc-400 hover:bg-zinc-100 active:scale-[0.99] active:bg-zinc-200",
  interactiveTransition,
  focusVisibleRing,
].join(" ");
