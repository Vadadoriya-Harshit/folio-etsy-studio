import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-gujarati";
import "@fontsource-variable/noto-sans-devanagari";
import "./style.css";
import "./theme.css";
import "./premium.css";
import "./themes.css";
import "./tw.css";
import LangRoot from "./lang";
export const metadata = {
  title: "Veyra Studio — Jewellery listings",
  icons: { icon: "/veyra.svg" },
  description: "Private product listing workspace",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <LangRoot />
      </body>
    </html>
  );
}
