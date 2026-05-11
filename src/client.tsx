import "./styles.css";
import { createRoot } from "react-dom/client";
import App from "./app";

const rootEl = document.getElementById("root");

if (!rootEl) {
    throw new Error("Root element not found");
}

const savedTheme = localStorage.getItem("theme");
const initialMode = savedTheme === "light" ? "light" : "dark";

document.documentElement.setAttribute("data-mode", initialMode);
document.documentElement.style.colorScheme = initialMode;

createRoot(rootEl).render(<App />);