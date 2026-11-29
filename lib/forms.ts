export function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export function optionalInt(formData: FormData, name: string): number | null {
  const raw = field(formData, name);
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isInteger(value)) return null;
  return value;
}

export function checkedValues(formData: FormData, name: string): string[] {
  return formData.getAll(name).map((value) => String(value)).filter(Boolean);
}
