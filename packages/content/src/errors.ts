export type ContentErrorCode =
  | "not_found"
  | "invalid_transition"
  | "immutable"
  | "dependency_not_published"
  | "invalid_conditions"
  | "has_dependents"
  | "conflict"
  | "placeholder_content"
  | "validation";

/** İçerik servislerinin beklenen (kullanıcıya gösterilebilir) hataları. */
export class ContentError extends Error {
  override name = "ContentError";
  constructor(
    readonly code: ContentErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}
