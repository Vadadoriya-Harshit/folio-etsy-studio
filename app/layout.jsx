import "@fontsource-variable/figtree";
import "@fontsource-variable/cormorant-garamond";
import "./style.css";
import "./theme.css";
import "./premium.css";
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
