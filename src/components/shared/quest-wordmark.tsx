import { cn } from "@/lib/utils/cn";

/** Purpose: Render the Quest header signature with the Rudo figure inside Q. Inputs: Optional size and color classes. Output: Scalable outlined lettering. Side effects: None. */
export function QuestWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 170 50"
      role="img"
      aria-label="Quest"
      className={cn("h-8 w-auto shrink-0 text-text-primary sm:h-10", className)}
      fill="currentColor"
    >
      <path
        className="fill-brand"
        d="M44.5 23a21.5 21.5 0 1 0-13 19.75L36 49H47L38.4 37.9A21.4 21.4 0 0 0 44.5 23Z"
      />
      <path
        fill="white"
        transform="translate(6.7 6.7) scale(.047)"
        d="M158 16 288 228 339 27 386 193 501 22 475 209 550 164 489 267 676 225 474 402 591 503 420 470 415 495 Q445 508 433 528 L406 560 499 658 Q350 742 202 658 L294 560 Q246 532 301 516 L279 506 230 555 243 470 84 488 202 397 7 268 190 269 134 194 203 228Z"
      />
      <g transform="translate(8 0) skewX(-11)">
        <path d="M44 11.5h8.5v17.2q0 5.9 5.4 5.9c4.1 0 7.1-3.1 7.1-8.1v-15h8.5V41h-8.2v-3.7C62.8 40.5 59.6 42 55 42c-7.2 0-11-4.1-11-11.9Z" />
        <path
          fillRule="evenodd"
          d="M108 28.7H85c.6 4.2 3.5 6.7 8.3 6.7 3.5 0 6.2-1.3 8.4-3.7l5.2 4.3c-3.1 4-7.7 6.1-14 6.1-9.9 0-16.5-6.1-16.5-15.6 0-9.2 6.8-15.9 16.1-15.9 10.1 0 16.6 7.1 15.5 18.1ZM85.1 23h14.6c-.7-3.8-3.2-6-7.1-6-3.8 0-6.5 2.2-7.5 6Z"
        />
        <path d="m137 15-4.2 5.6a17 17 0 0 0-9.4-3.3c-3 0-4.7.9-4.7 2.6 0 1.8 2.4 2.3 7 3.4 7.4 1.7 11 4.1 11 9.5 0 6-5.3 9.4-13.6 9.4-5.8 0-11-1.8-15.1-5.2l4.4-5.5c3.4 2.7 7.1 4.1 11.2 4.1 3.1 0 4.9-.9 4.9-2.7 0-1.7-2.4-2.4-7.4-3.6-6.9-1.6-10.6-3.8-10.6-9.2 0-5.9 5.4-9.5 13.2-9.5 5.1 0 9.6 1.4 13.3 4.4Z" />
        <path d="M144 4h8.5v7.5h9.5v7h-9.5v12c0 3 1.4 4.3 4.1 4.3 1.8 0 3.2-.4 4.6-1.1v6.8c-2.1 1-4.5 1.5-7.4 1.5-6.6 0-9.8-3.4-9.8-10V18.5h-5.2v-7h5.2Z" />
      </g>
    </svg>
  );
}
