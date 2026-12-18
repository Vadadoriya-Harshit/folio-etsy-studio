export function appOrigin() {
  return (
    process.env.APP_ORIGIN ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://127.0.0.1:3000"
  );
}
