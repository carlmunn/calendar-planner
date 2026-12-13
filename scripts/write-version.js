// Writes src/version.json with the current git commit, so the page can
// show which version it is. Runs before start and build. Without git
// (e.g. a zip export) it writes nulls and the footer says "unknown".
//
const { execSync } = require("child_process");
const { writeFileSync } = require("fs");
const path = require("path");

const git = function (args) {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
};

// https://github.com/owner/repo(.git) or git@github.com:owner/repo(.git)
//
const githubUrl = function (remote) {
  const match = /github\.com[:/](.+?)(\.git)?$/.exec(remote || "");
  return match ? `https://github.com/${match[1]}` : null;
};

const sha = git("rev-parse HEAD");
const version = {
  sha,
  shortSha: sha && sha.slice(0, 7),
  committedAt: git("log -1 --format=%cI"),
  modified: sha ? git("status --porcelain") !== "" : false,
  repoUrl: githubUrl(git("remote get-url origin")),
};

writeFileSync(
  path.join(__dirname, "..", "src", "version.json"),
  `${JSON.stringify(version, null, 2)}\n`,
);
