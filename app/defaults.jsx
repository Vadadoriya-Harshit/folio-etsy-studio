import { useState } from "react";
import { Save, RefreshCw } from "lucide-react";
const labels = {
  shipping: "Shipping profile *",
  processing: "Processing time *",
  returns: "Return policy (optional)",
  category: "Default jewellery category (optional)",
};
export function Defaults({ shop, options, save, refresh }) {
  const [values, set] = useState(() =>
    Object.fromEntries(
      Object.keys(labels).map((key) => {
        const list = options[key];
        const saved = shop[key];
        return [
          key,
          saved
            ? list.some((x) => x.id === saved)
              ? saved
              : ""
            : list.length === 1 && key !== "category"
              ? list[0].id
              : "",
        ];
      }),
    ),
  );
  const [pending, wait] = useState(false),
    [message, alert] = useState("");
  const stale = Object.keys(labels).some(
    (k) => shop[k] && !options[k].some((x) => x.id === shop[k]),
  );
  const configured = !!(shop.shipping && shop.processing && !stale);
  async function submit() {
    wait(true);
    alert("");
    try {
      await save({ id: shop.id, ...values });
    } catch (e) {
      alert(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="shopDefaults" disabled={pending}>
      <div className="row">
        <div className="actions">
          <b>Listing defaults · {shop.currency}</b>
          <span className={configured ? "good" : "soft"}>
            {configured ? "Saved" : "Required"}
          </span>
        </div>
        <button onClick={refresh}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <p>
        Choose once for {shop.name}. You can change the category for each piece.
      </p>
      {stale && (
        <p role="alert">
          A saved option is unavailable. Refresh or pick a replacement.
        </p>
      )}
      {Object.entries(labels).map(([key, title]) => (
        <label key={key}>
          {title}
          <select
            disabled={!options[key].length}
            value={values[key]}
            onChange={(e) => set({ ...values, [key]: e.target.value })}
          >
            <option value="">
              {key === "category"
                ? "Choose per listing"
                : key === "returns"
                  ? "Unset · select if required"
                  : "Choose a profile"}
            </option>
            {options[key].map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          {options.errors[key] ? (
            <small role="alert">{options.errors[key]}</small>
          ) : !options[key].length && key !== "category" ? (
            <small>
              No options found. Create one in Etsy Shop Manager, then refresh.
            </small>
          ) : null}
        </label>
      ))}
      <p>
        Changed defaults reset approval for affected drafts. Published listings
        stay unchanged.
      </p>
      {message && (
        <div className="error" role="alert">
          {message}
        </div>
      )}
      <button
        className="primary wide"
        disabled={!values.shipping || !values.processing}
        onClick={submit}
      >
        <Save />
        {pending ? "Checking Etsy…" : "Save as default"}
      </button>
    </fieldset>
  );
}
