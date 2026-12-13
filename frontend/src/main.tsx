import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { takeToken } from "./api";
import { App } from "./App";
import "./index.css";

const hasToken = Boolean(takeToken());

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App hasToken={hasToken} />
  </StrictMode>,
);
