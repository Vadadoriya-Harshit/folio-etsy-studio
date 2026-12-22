// Etsy category dropdown: shows the category name, stores the Etsy ID.
export default function CategorySelect({ list, value, ...props }) {
  const id = String(value || "");
  return (
    <select {...props} value={props.defaultValue === undefined ? id : undefined}>
      <option value="">Choose category</option>
      {id && !list.some((o) => o.id === id) && <option value={id}>ID {id}</option>}
      {list.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
