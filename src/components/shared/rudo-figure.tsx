/** Purpose: Share the Rudo silhouette without network requests. Inputs: Optional SVG positioning and fill.
 * Output: Vector path in the original 700-unit coordinate space. Side effects: None. */
export function RudoFigure({
  transform,
  fill = "currentColor",
}: {
  transform?: string;
  fill?: string;
}) {
  return (
    <path
      transform={transform}
      fill={fill}
      d="M158 16 288 228 339 27 386 193 501 22 475 209 550 164 489 267 676 225 474 402 591 503 420 470 415 495 Q445 508 433 528 L406 560 499 658 Q350 742 202 658 L294 560 Q246 532 301 516 L279 506 230 555 243 470 84 488 202 397 7 268 190 269 134 194 203 228Z"
    />
  );
}
