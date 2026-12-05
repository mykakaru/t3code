import {
  AuthOrchestrationOperateScope,
  EnvironmentId,
  ThreadId,
  type AuthSessionState,
} from "@t3tools/contracts";
import type { RemoteOpenResolution } from "../../remoteOpen";
import { AsyncResult } from "effect/reactivity";
import { createElement, isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  sessions: new Map<string, Pick<AuthSessionState, "authenticated" | "scopes">>(),
  mint: vi.fn(),
  download: vi.fn(),
  png: vi.fn(),
  showMenu: vi.fn(),
  openFile: vi.fn(),
  openInEditor: vi.fn(),
  remoteOpen: { isResolved: true, state: { mode: "local-exec" } } as RemoteOpenResolution,
  availableEditors: [] as string[],
  clipboard: vi.fn(),
  copyText: vi.fn(),
  menuFinished: null as (() => void) | null,
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useCallback: <A,>(callback: A) => callback,
  useRef: <A,>(current: A) => ({ current }),
  useState: <A,>(initial: A) => [initial, () => {}],
}));
vi.mock("../../hooks/useCopyToClipboard", () => ({ writeTextToClipboard: state.copyText }));
vi.mock("../../localApi", () => ({
  readLocalApi: () => ({ contextMenu: { show: state.showMenu } }),
}));
vi.mock("../../state/assets", () => ({ assetEnvironment: { createUrl: {} } }));
vi.mock("../../remoteOpen", () => ({ useRemoteOpenResolution: () => state.remoteOpen }));
vi.mock("../../editorMenuIcons", () => ({ useEditorMenuIcons: vi.fn() }));
vi.mock("../../state/shell", () => ({ shellEnvironment: { openInEditor: {} } }));
vi.mock("../../state/server", () => ({
  serverEnvironment: { configValueAtom: () => ({ availableEditors: state.availableEditors }) },
}));
vi.mock("@effect/atom-react", () => ({ useAtomValue: (value: unknown) => value }));
vi.mock("../../state/use-atom-command", () => ({ useAtomCommand: () => state.openInEditor }));
vi.mock("../../state/use-atom-query-runner", () => ({ useAtomQueryRunner: () => state.mint }));
vi.mock("../../state/session", () => ({
  useEnvironmentScope: (id: string, scope: typeof AuthOrchestrationOperateScope) =>
    state.sessions.get(id)?.scopes?.includes(scope) === true,
  environmentSession: { sessionStateAtom: (environmentId: string) => environmentId },
  readPreparedConnection: () => ({ httpBaseUrl: "https://host.test" }),
}));
vi.mock("../../state/query", () => ({
  useEnvironmentQuery: (environmentId: string) => ({
    data: state.sessions.get(environmentId) ?? null,
    error: null,
  }),
}));
vi.mock("../../rpc/atomRegistry", () => ({
  appAtomRegistry: {
    get: (environmentId: string) => {
      const session = state.sessions.get(environmentId);
      return session === undefined ? AsyncResult.initial() : AsyncResult.success(session);
    },
  },
}));
vi.mock("./mediaContent", () => ({ downloadMedia: state.download, readMediaPng: state.png }));
vi.mock("../ui/tooltip", () => ({
  Tooltip: "Tooltip",
  TooltipTrigger: "TooltipTrigger",
  TooltipPopup: "TooltipPopup",
}));
vi.mock("../ui/toast", () => ({
  stackedThreadToast: <A,>(toast: A) => toast,
  toastManager: {
    add: (toast: { type: string }) => {
      if (toast.type !== "loading") state.menuFinished?.();
      return "toast";
    },
    update: () => state.menuFinished?.(),
  },
}));

import { MediaActions, useMediaActions, type MediaActionSource } from "./MediaActions";

const environmentId = EnvironmentId.make("media-environment");
const threadId = ThreadId.make("media-thread");
const denied: Pick<AuthSessionState, "authenticated" | "scopes"> = {
  authenticated: true,
  scopes: [],
};

function hostSource(_tag: "workspace-file" | "media-file" = "media-file"): MediaActionSource {
  return {
    kind: "image",
    name: "image.png",
    src: null,
    asset: { environmentId, resource: { _tag, threadId, path: "/repo/image.png" } },
    reference: { kind: "file", path: "/repo/image.png", relativePath: "image.png" },
    onOpenFile: state.openFile,
  };
}

function openMenu(source: MediaActionSource) {
  const find = (node: ReactNode): ((event: unknown) => void) | undefined => {
    if (Array.isArray(node)) return node.map(find).find((handler) => handler !== undefined);
    if (!isValidElement<{ children?: ReactNode; onContextMenu?: (event: unknown) => void }>(node))
      return undefined;
    return node.props.onContextMenu ?? find(node.props.children);
  };
  const handler = find(MediaActions({ source, children: createElement("img") }));
  if (!handler) throw new Error("Media menu handler missing");
  handler({
    defaultPrevented: false,
    preventDefault() {},
    stopPropagation() {},
    currentTarget: { getBoundingClientRect: () => ({ left: 0, bottom: 0 }) },
    type: "contextmenu",
    button: 2,
    clientX: 1,
    clientY: 1,
  });
}

beforeEach(() => {
  state.sessions.clear();
  state.sessions.set(environmentId, denied);
  state.mint
    .mockReset()
    .mockResolvedValue(AsyncResult.success({ relativeUrl: "/api/assets/image.png", expiresAt: 1 }));
  state.download.mockReset().mockResolvedValue(undefined);
  state.png.mockReset().mockResolvedValue(new Blob(["png"], { type: "image/png" }));
  state.showMenu.mockReset().mockResolvedValue(null);
  state.openFile.mockReset();
  state.openInEditor.mockReset().mockResolvedValue(AsyncResult.success(undefined));
  state.remoteOpen = { isResolved: true, state: { mode: "local-exec" } };
  state.availableEditors = ["file-manager"];
  state.copyText.mockReset().mockResolvedValue(true);
  state.menuFinished = null;
  class TestClipboardItem {
    constructor(readonly items: Record<string, Promise<Blob>>) {}
  }
  state.clipboard.mockReset().mockImplementation(async (items: TestClipboardItem[]) => {
    await Promise.all(items.flatMap((item) => Object.values(item.items)));
  });
  vi.stubGlobal("ClipboardItem", TestClipboardItem);
  vi.stubGlobal("navigator", { clipboard: { write: state.clipboard } });
});

afterEach(() => vi.unstubAllGlobals());

const videoPath = "/outside/shot 1.mp4";
const video: MediaActionSource = {
  kind: "video",
  name: "shot 1.mp4",
  src: null,
  reference: { kind: "file", path: videoPath },
  asset: { environmentId, resource: { _tag: "media-file", threadId, path: videoPath } },
};

it("opens a local video in the default app from its media menu", async () => {
  state.sessions.set(environmentId, {
    authenticated: true,
    scopes: [AuthOrchestrationOperateScope],
  });
  state.showMenu.mockResolvedValue("open-default-app");
  openMenu(video);
  expect(state.showMenu.mock.calls[0]?.[0]).toContainEqual({
    id: "open-default-app",
    label: "Open in default app",
  });
  await vi.waitFor(() =>
    expect(state.openInEditor).toHaveBeenCalledWith({
      environmentId,
      input: { cwd: videoPath, editor: "file-manager" },
    }),
  );
});

it.each(["remote", "unresolved", "no scope", "no handler", "URL", "blob", "attachment"] as const)(
  "omits and blocks the default app action for %s",
  async (reason) => {
    if (reason !== "no scope")
      state.sessions.set(environmentId, {
        authenticated: true,
        scopes: [AuthOrchestrationOperateScope],
      });
    if (reason === "remote")
      state.remoteOpen = { isResolved: true, state: { mode: "remote-unavailable" } };
    if (reason === "unresolved") state.remoteOpen = { ...state.remoteOpen, isResolved: false };
    if (reason === "no handler") state.availableEditors = [];
    const source: MediaActionSource =
      reason === "URL"
        ? { ...video, reference: { kind: "url", url: "https://example.com/shot.mp4" } }
        : reason === "blob"
          ? { kind: "video", name: "shot.mp4", src: "blob:video" }
          : reason === "attachment"
            ? {
                ...video,
                asset: { environmentId, resource: { _tag: "attachment", attachmentId: "shot" } },
              }
            : video;
    openMenu(source);
    expect(state.showMenu.mock.calls[0]?.[0]).not.toContainEqual(
      expect.objectContaining({ id: "open-default-app" }),
    );
    await useMediaActions(source).openInDefaultApp();
    expect(state.openInEditor).not.toHaveBeenCalled();
  },
);

it("saves the original image and copies the decoded preview", async () => {
  const { save, copyImage } = useMediaActions({
    kind: "image",
    name: "scan.tiff",
    src: "https://host.test/scan.tiff",
    copyImageSrc: "blob:decoded-preview",
  });

  await save();
  await copyImage();

  expect(state.download).toHaveBeenCalledWith("https://host.test/scan.tiff", "scan.tiff");
  expect(state.png).toHaveBeenCalledWith("blob:decoded-preview");
});

it.each(["workspace-file"] as const)(
  "disables denied %s byte actions and prevents imperative requests",
  async (_tag) => {
    const source = hostSource(_tag);
    openMenu(source);
    expect(state.showMenu).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: "save", disabled: true }),
        expect.objectContaining({ id: "copy-image", disabled: true }),
        expect.objectContaining({ id: "open-file", disabled: true }),
      ]),
      { x: 1, y: 1 },
      "mouse",
    );
    await expect(useMediaActions(source).save()).rejects.toThrow("cannot read host files");
    await expect(useMediaActions(source).copyImage()).rejects.toThrow("cannot read host files");
    expect(state.mint).not.toHaveBeenCalled();
    expect(state.download).not.toHaveBeenCalled();
    expect(state.clipboard).not.toHaveBeenCalled();
  },
);
