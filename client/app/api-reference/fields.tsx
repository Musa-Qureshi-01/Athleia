import { resolve, type Schema } from "./library";

function Field({ name, schema, required }: { name: string; schema: Schema; required?: boolean }) {
  const value = resolve(schema);
  const variants = value.anyOf?.map(resolve) ?? [value];
  const nested = variants.flatMap((part) => {
    const item = part.items ? resolve(part.items) : part;
    return item.properties ? [item] : [];
  });
  const info = variants.flatMap((s) => [
    s.format, s.enum?.join(" | "), s.pattern,
    s.minLength != null && "min length " + s.minLength,
    s.maxLength != null && "max length " + s.maxLength,
    s.minimum != null && "min " + s.minimum, s.maximum != null && "max " + s.maximum,
    s.maxItems != null && "up to " + s.maxItems + " items",
    s.const != null && "always " + JSON.stringify(s.const),
    s.default !== undefined && "default " + JSON.stringify(s.default),
    s.additionalProperties === false && "no extra fields",
    typeof s.additionalProperties === "object" && "values of type " + s.additionalProperties.type,
  ]).filter(Boolean);
  const label = <>
    <b>{name}</b>
    <span>{variants.map((s) => s.items ? (resolve(s.items).type ?? "value") + "[]" : s.type ?? "value").join(" | ")}</span>
    {required !== undefined && <small>{required ? "Required" : "Optional"}</small>}
  </>;
  return <div className="api-field">
    {nested.length ? <details open={required === undefined}>
      <summary>{label}</summary>
      {nested.map((part, i) => <div key={i} className="api-nested">
        {Object.entries(part.properties!).map(([key, item]) =>
          <Field key={key} name={key} schema={item} required={!!part.required?.includes(key)} />)}
      </div>)}
    </details> : <div className="api-field-label">{label}</div>}
    {info.length > 0 && <div className="api-constraints">{info.join(" · ")}</div>}
    {value.description && <p>{value.description}</p>}
  </div>;
}

export function Fields({ schema, label }: { schema: Schema; label: string }) {
  return <div className="api-fields"><Field name={label} schema={schema} /></div>;
}
export function Parameters({ items }: { items: { name: string; required: boolean; description: string; schema: Schema }[] }) {
  return <div className="api-fields">{items.map((p) => <Field key={p.name} name={p.name}
    schema={{ ...p.schema, description: p.description }} required={p.required} />)}</div>;
}
