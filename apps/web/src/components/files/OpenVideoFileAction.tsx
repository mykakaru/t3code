import { isLocalMediaFilePath } from "@t3tools/client-runtime/media-actions";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";
import { fileContextMenuTargetForAbsolutePath, useFileContextMenu } from "~/fileContextMenu";
import { FileSurfaceAction } from "./fileSurfaceChrome";

export function OpenVideoFileAction({
  environmentId,
  path,
}: {
  environmentId: EnvironmentId;
  path: string;
}) {
  const gt = useGT();
  const menu = useFileContextMenu(environmentId);
  const target = fileContextMenuTargetForAbsolutePath(environmentId, path);
  if (!target || !menu.capabilities.canOpenDefault || !isLocalMediaFilePath(path)) return null;
  return (
    <FileSurfaceAction
      label={gt`Open in default app`}
      onPress={() => void menu.activate("open", target)}
    >
      <ExternalLinkIcon className="size-3.5" />
    </FileSurfaceAction>
  );
}
