import { mediaMimeTypeFromExtension } from "@t3tools/shared/mediaPreview";
import { isAbsolutePath, isNetworkPath, isWindowsAbsolutePath } from "@t3tools/shared/path";

export function isLocalMediaFilePath(path: string): boolean {
  return (
    isAbsolutePath(path) &&
    !isNetworkPath(path) &&
    mediaMimeTypeFromExtension(path.slice(path.lastIndexOf("."))) !== null
  );
}

// The file host can use a different path style from the client.
export function formatFilePathForClipboard(path: string, hostPath = path): string {
  return isWindowsAbsolutePath(hostPath) ? path.replaceAll("/", "\\") : path;
}

export type MediaActionId =
  | "copy-full-path"
  | "copy-relative-path"
  | "copy-url"
  | "open-file"
  | "open-default-app"
  | "save"
  | "save-to-library"
  | "copy-image";
