import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import CalApp from "./CalApp";
import { readCompressedHash } from "./linkCompression";

const rootElement = document.getElementById("root");
const root = createRoot(rootElement);

console.clear();

// ?preset=<name> loads a test calendar in development (see debugPresets.js);
// the check lets production builds drop the module
//
if (process.env.NODE_ENV === "development") {
  require("./debugPresets").applyDebugPreset();
}

const dateStart = new Date();
const oneMonthAgo = new Date(dateStart);
oneMonthAgo.setMonth(dateStart.getMonth() - 1);

// a compressed link (#z=) is inflated before the first render, so the
// app can read every kind of link synchronously
//
// Opening a saved calendar remounts CalApp under a new key so it reads
// the newly stored calendar; only the first mount reads the address.
//
function Root(props) {
  const [mount, setMount] = useState(0);
  return (
    <CalApp
      key={mount}
      start={oneMonthAgo}
      count={1}
      inflatedLink={mount === 0 ? props.inflatedLink : null}
      onSwitchCalendar={() => setMount((current) => current + 1)}
    />
  );
}

// a compressed link (#z=) is inflated before the first render, so the
// app can read every kind of link synchronously
//
readCompressedHash(window.location.hash)
  .catch(() => ({ error: "The link couldn't be read" }))
  .then((inflatedLink) =>
    root.render(
      <StrictMode>
        <Root inflatedLink={inflatedLink} />
      </StrictMode>,
    ),
  );

// Pasting another #z= or #data= link into this tab only changes the hash,
// which doesn't reload the page, so reload to open it
//
window.addEventListener("hashchange", function () {
  if (/[#&](z|data)=/.test(window.location.hash)) window.location.reload();
});
