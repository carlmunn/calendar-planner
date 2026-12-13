import { format, formatDistanceToNow, parseISO } from "date-fns";

import version from "./version.json";

// "modified" means the build had uncommitted changes, so the hash
// alone doesn't describe it (only happens in local builds)
//
export default function Version() {
  if (!version.sha) {
    return <footer className="app-version">Version unknown</footer>;
  }

  const committed = parseISO(version.committedAt);
  const label = `${version.shortSha}${version.modified ? " (modified)" : ""}`;
  const commitUrl =
    version.repoUrl && `${version.repoUrl}/commit/${version.sha}`;

  return (
    <footer className="app-version">
      Version {commitUrl ? <a href={commitUrl}>{label}</a> : label}
      {" · "}
      <time dateTime={version.committedAt} title={committed.toString()}>
        {format(committed, "d MMM yyyy, HH:mm")}
      </time>{" "}
      ({formatDistanceToNow(committed, { addSuffix: true })})
    </footer>
  );
}
