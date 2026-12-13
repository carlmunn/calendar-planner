// Runs a react-scripts command (start, build) with version info from git:
//
// - writes src/version.json for the version line in About
// - sets REACT_APP_BUILD_ID, which public/index.html adds to the
//   stylesheet URL so a new deploy never pairs new JS with a cached,
//   older styles.css
//
// Without git (e.g. a zip export) About says "Version unknown".
//
const { execSync, spawnSync } = require("child_process");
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

// a modified or git-less build gets a timestamp so it is still unique
//
const buildId =
  version.shortSha && !version.modified
    ? version.shortSha
    : Date.now().toString(36);

const command = process.argv[2];
if (!command) process.exit(0);

const result = spawnSync("react-scripts", [command], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, REACT_APP_BUILD_ID: buildId },
});
process.exit(result.status ?? 1);
