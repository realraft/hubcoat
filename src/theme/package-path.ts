/** The folder in a .vsix package that has the extension's own files. */
export const PACKAGE_ROOT = "extension";

/** Returns undefined for paths that leave the package's extension folder. */
export function resolvePath(from: string, path: string): string | undefined {
  const parts = from.split("/");
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
    if (parts.length === 0) return undefined;
  }
  return parts[0] === PACKAGE_ROOT ? parts.join("/") : undefined;
}

export function directory(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}
