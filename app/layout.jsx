import "@fontsource-variable/plus-jakarta-sans";
import "./style.css";
import "./theme.css";
import "./premium.css";
import "./themes.css";
import "./tw.css";
export const metadata = {
  title: "Folio — Listing studio",
  description: "Private product listing workspace",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
