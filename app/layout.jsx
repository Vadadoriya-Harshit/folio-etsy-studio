import "@fontsource-variable/dm-sans";
import "@fontsource/lora/500.css";
import "./style.css";
import "./theme.css";
import ThemeToggle from "./theme-toggle";
export const metadata = {
  title: "Folio — Listing studio",
  description: "Private product listing workspace",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
