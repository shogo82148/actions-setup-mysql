import * as core from "@actions/core";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as semver from "semver";
import * as crypto from "crypto";
import * as tc from "@actions/tool-cache";
import mysqlVersions from "../versions/mysql.json" with { type: "json" };
import mariadbVersions from "../versions/mariadb.json" with { type: "json" };

const osPlat = os.platform();
const osArch = os.arch();
const virtualEnv = getVirtualEnvironmentName();

interface Version {
  distribution: string;
  arch: string;
  os: string;
  sha256: string;
  url: string;
  version: string;
}

export interface MySQL {
  distribution: string;
  version: string;
  toolPath: string;
}

function determineVersion(distribution: string, version: string): Version {
  if (version.startsWith("mysql-")) {
    distribution = "mysql";
    version = version.substring("mysql-".length);
  } else if (version.startsWith("mariadb-")) {
    distribution = "mariadb";
    version = version.substring("mariadb-".length);
  }
  const availableVersions = distribution === "mysql" ? mysqlVersions : mariadbVersions;
  for (const v of availableVersions) {
    if (
      v.arch == osArch &&
      (v.os == osPlat || v.os == virtualEnv) &&
      matchVersion(v.version, version)
    ) {
      return v;
    }
  }
  throw new Error("unable to get latest version");
}

const fourPartVersion = /^(\d+\.\d+\.\d+)\.\d+$/;

// matchVersion reports whether the available version satisfies the requested version range.
// MySQL may have four-part versions (e.g. 8.4.13.1) that semver can't parse.
// A four-part request must match exactly; otherwise the first three parts are compared using semver.
export function matchVersion(available: string, requested: string): boolean {
  if (fourPartVersion.test(requested)) {
    return available === requested;
  }
  const m = fourPartVersion.exec(available);
  const base = m ? m[1] : available;
  return semver.satisfies(base, requested);
}

// findCachedTool finds the tool in the tool cache.
// tc.find rejects four-part versions (e.g. 26.10.0.1) because semver can't parse them,
// so the cache directory is checked directly in that case.
// Note that the cache directory must be named by the four-part version as it is,
// because binaries such as openssl refer to files under that path.
export function findCachedTool(
  toolName: string,
  version: string,
  arch: string = os.arch(),
): string {
  if (!fourPartVersion.test(version)) {
    return tc.find(toolName, version, arch);
  }
  const cacheDirectory = process.env["RUNNER_TOOL_CACHE"] || "";
  if (!cacheDirectory) {
    return "";
  }
  const cachePath = path.join(cacheDirectory, toolName, version, arch);
  core.debug(`checking cache: ${cachePath}`);
  if (fs.existsSync(cachePath) && fs.existsSync(`${cachePath}.complete`)) {
    core.debug(`Found tool in cache ${toolName} ${version} ${arch}`);
    return cachePath;
  }
  core.debug(`Unable to find tool in cache ${toolName} ${version} ${arch}`);
  return "";
}

export async function getMySQL(
  distribution: string,
  version: string,
  githubToken: string,
): Promise<MySQL> {
  const selected = determineVersion(distribution, version);

  // check cache
  let toolPath: string;
  toolPath = findCachedTool(selected.distribution, selected.version);

  if (!toolPath) {
    // download, extract, cache
    toolPath = await acquireMySQL(selected);
    core.debug(`MySQL tool is cached under ${toolPath}`);
  }

  //
  // prepend the tools path. instructs the agent to prepend for future tasks
  //
  const bin = path.join(toolPath, "bin");
  core.addPath(bin);

  return { distribution: selected.distribution, version: selected.version, toolPath };
}

async function acquireMySQL(version: Version): Promise<string> {
  //
  // Download - a tool installer intimately knows how to get the tool (and construct urls)
  //
  let downloadPath: string | null = null;
  try {
    core.info(`downloading from ${version.url}`);
    downloadPath = await tc.downloadTool(version.url);
  } catch (error) {
    if (error instanceof Error) {
      core.info(error.message);
    } else {
      core.info(`${error}`);
    }

    throw new Error(`Failed to download version ${version}: ${error}`);
  }

  //
  // Verify SHA256
  //
  const hash = await calculateDigest(downloadPath, "sha256");
  if (hash !== version.sha256) {
    throw new Error(
      `Hash for downloaded MySQL version ${version.version} (${hash}) does not match expected value (${version.sha256})`,
    );
  }

  //
  // Extract Zstandard compressed tar
  //
  const extPath = version.url.endsWith(".zip")
    ? await tc.extractZip(downloadPath)
    : await tc.extractTar(downloadPath, "", ["--use-compress-program", "zstd -d --long=30", "-x"]);

  return await tc.cacheDir(extPath, version.distribution, version.version);
}

async function calculateDigest(filename: string, algorithm: string): Promise<string> {
  const hash = await new Promise<string>((resolve, reject) => {
    const hash = crypto.createHash(algorithm);
    const stream = fs.createReadStream(filename);
    stream.on("data", (data) => hash.update(data));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", (err) => reject(err));
  });
  return hash;
}

function getImageOS(): string {
  return process.env["ImageOS"] || "unknown";
}

function getVirtualEnvironmentName(): string {
  const imageOS = getImageOS();

  let match = imageOS.match(/^ubuntu(\d+)/); // e.g. ubuntu18
  if (match) {
    return `ubuntu-${match[1]}.04`;
  }

  match = imageOS.match(/^macos(\d{2})(\d+)?/); // e.g. macos1015, macos11
  if (match) {
    return `macos-${match[1]}.${match[2] || "0"}`;
  }

  match = imageOS.match(/^win(\d+)/); // e.g. win19
  if (match) {
    return `windows-20${match[1]}`;
  }

  return "unknown";
}
