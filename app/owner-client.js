export async function ownerCall(op, fields = {}) {
  const response = await fetch("/api/owner", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-veyra-owner": "1" },
    body: JSON.stringify({ ...fields, op }),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || "Please retry."), { status: response.status });
  return result;
}
