import { BidiText } from "./bidi-text";

function formatValue(value: unknown): string {
  if (value == null || value === "") return "—";
  if (Array.isArray(value)) return value.map(formatValue).join(", ");
  if (typeof value === "object")
    return Object.entries(value)
      .map(([field, item]) => fieldLabel(field) + " · " + formatValue(item))
      .join(" · ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}
function fieldLabel(key: string) {
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
}
function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
/** Purpose: Show field-level changes from snapshots or individual edits.
 * Inputs: Authorized audit metadata. Output: Wrapping before and after values. Side effects: None.
 */
export function ActivityChanges({ metadata }: { metadata?: Record<string, unknown> }) {
  if (!metadata) return null;
  const before = record(metadata.before),
    after = record(metadata.after);
  const fields = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changes =
    record(metadata.changes) ??
    (fields.size
      ? Object.fromEntries(
          [...fields].map((k) => [k, { before: before?.[k], after: after?.[k] }]),
        )
      : { [String(metadata.entityType ?? "Value")]: metadata });
  return (
    <>
      {Object.entries(changes).map(([field, item]) => {
        const change = record(item);
        if (!change || !("before" in change || "after" in change)) return null;
        const previous = formatValue(change.before),
          next = formatValue(change.after);
        if (previous === next) return null;
        return (
          <div
            key={field}
            className="grid min-w-0 grid-cols-1 gap-1 border-t border-border/70 py-2 text-xs [overflow-wrap:anywhere]"
          >
            <span className="font-semibold capitalize text-text-secondary">
              {fieldLabel(field)}
            </span>
            <div>
              {previous !== "—" && (
                <>
                  <BidiText className="text-text-secondary line-through">
                    {previous}
                  </BidiText>{" "}
                  →{" "}
                </>
              )}
              <BidiText>{next}</BidiText>
            </div>
          </div>
        );
      })}
      {typeof metadata.previousCompletion === "string" && (
        <p className="text-xs">
          Previous completion · {new Date(metadata.previousCompletion).toLocaleString()}
        </p>
      )}
      {typeof metadata.reason === "string" && (
        <p className="text-sm">
          <BidiText>{metadata.reason}</BidiText>
        </p>
      )}
    </>
  );
}
