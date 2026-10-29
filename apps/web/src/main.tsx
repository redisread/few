import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../app/app";
import "./styles/globals.css";
import "./styles/interactions.css";

const root = document.getElementById("root");
if (!root) throw new Error("应用挂载节点不存在");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
