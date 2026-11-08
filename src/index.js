import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import CalApp from "./CalApp";

const rootElement = document.getElementById("root");
const root = createRoot(rootElement);

console.clear();

const dateStart = new Date();
const oneMonthAgo = new Date(dateStart);
oneMonthAgo.setMonth(dateStart.getMonth() - 1);

root.render(
  <StrictMode>
    <CalApp start={oneMonthAgo} count={1} />
  </StrictMode>,
);
