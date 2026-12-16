/**
 * A small JSON Schema reader for tool inputs. The same schema objects are sent to clients in `tools/list` and used here to
 * check and tidy what a client sends back: defaults are filled in, numbers sent as text ("15000") are accepted, unknown
 * keys are dropped, and every problem is reported in plain words so the model can correct itself on the next call.
 */
export interface Schema {
  type?: "string" | "integer" | "number" | "boolean" | "array" | "object";
  description?: string;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  items?: Schema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  properties?: Record<string, Schema>;
  required?: readonly string[];
  additionalProperties?: boolean;
  default?: unknown;
  examples?: readonly unknown[];
  /** a short label for people (clients may show it) */
  title?: string;
  oneOf?: readonly Schema[];
}

export interface Checked { value: unknown; errors: string[] }

const where = (path: string) => (path ? `"${path}"` : "the arguments");

export function check(schema: Schema, input: unknown, path = ""): Checked {
  const errors: string[] = [];
  let v = input;

  if (v === undefined || v === null) {
    if (schema.default !== undefined) return { value: schema.default, errors };
    return { value: undefined, errors };
  }

  if (schema.oneOf) {
    let best: Checked | null = null;
    for (const s of schema.oneOf) {
      const r = check(s, v, path);
      if (!r.errors.length) return r;
      best ??= r;
    }
    return best ?? { value: v, errors };
  }

  switch (schema.type) {
    case "integer":
    case "number": {
      if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) v = Number(v);
      if (typeof v !== "number" || !Number.isFinite(v)) { errors.push(`${where(path)} must be a number`); break; }
      if (schema.type === "integer") v = Math.round(v);
      if (schema.minimum !== undefined && (v as number) < schema.minimum) errors.push(`${where(path)} must be at least ${schema.minimum}`);
      if (schema.maximum !== undefined && (v as number) > schema.maximum) errors.push(`${where(path)} must be at most ${schema.maximum}`);
      break;
    }
    case "boolean": {
      if (v === "true") v = true; else if (v === "false") v = false;
      if (typeof v !== "boolean") errors.push(`${where(path)} must be true or false`);
      break;
    }
    case "string": {
      if (typeof v === "number") v = String(v);
      if (typeof v !== "string") { errors.push(`${where(path)} must be text`); break; }
      v = v.trim();
      if (schema.minLength !== undefined && (v as string).length < schema.minLength) errors.push(`${where(path)} is too short`);
      if (schema.maxLength !== undefined && (v as string).length > schema.maxLength) v = (v as string).slice(0, schema.maxLength);
      break;
    }
    case "array": {
      if (typeof v === "string") v = v.split(",").map((x) => x.trim()).filter(Boolean); // "beach, food" is fine
      if (!Array.isArray(v)) { errors.push(`${where(path)} must be a list`); break; }
      if (schema.maxItems !== undefined && v.length > schema.maxItems) errors.push(`${where(path)} can have at most ${schema.maxItems} items`);
      if (schema.minItems !== undefined && v.length < schema.minItems) errors.push(`${where(path)} needs at least ${schema.minItems} items`);
      if (schema.items) {
        const out: unknown[] = [];
        v.forEach((x, i) => { const r = check(schema.items!, x, `${path}[${i}]`); errors.push(...r.errors); out.push(r.value); });
        v = schema.uniqueItems ? [...new Set(out.map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x)) : out;
      }
      break;
    }
    case "object": {
      if (typeof v !== "object" || Array.isArray(v)) { errors.push(`${where(path)} must be an object`); break; }
      const src = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, sub] of Object.entries(schema.properties ?? {})) {
        const r = check(sub, src[k], path ? `${path}.${k}` : k);
        errors.push(...r.errors);
        if (r.value !== undefined) out[k] = r.value;
      }
      for (const k of schema.required ?? []) if (out[k] === undefined) errors.push(`"${path ? `${path}.${k}` : k}" is required`);
      v = out;
      break;
    }
    default:
      break;
  }

  if (schema.enum && !errors.length) {
    const hit = schema.enum.find((e) => (typeof e === "string" && typeof v === "string" ? e.toLowerCase() === (v as string).toLowerCase() : e === v));
    if (hit === undefined) errors.push(`${where(path)} must be one of: ${schema.enum.join(", ")}`);
    else v = hit;
  }
  return { value: v, errors };
}
