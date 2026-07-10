import type { ReaderSettings } from "./types";

const SETTINGS_KEY = "marklens-settings";
const SETTINGS_VERSION = 3;

export const defaultSettings: ReaderSettings = {
  settingsVersion: SETTINGS_VERSION,
  theme: "day",
  font: "system",
  width: "comfort",
  retention: "balanced",
  previewZoom: 100,
  readerZoom: 110,
  fontSize: 17,
  lineHeight: 1.78,
  paragraphSpacing: 18,
  codeTheme: "auto",
  fitWidth: false,
  splitRatio: 34,
  workspaceMode: "reading",
  sidebarCollapsed: true,
};

function normalizeTheme(theme: unknown): ReaderSettings["theme"] {
  if (theme === "night") return "night";
  if (theme === "sage") return "sage";
  return "day";
}

function normalizeFont(font: unknown): ReaderSettings["font"] {
  if (font === "serif" || font === "song" || font === "mono") return font;
  return "system";
}

function normalizeWidth(width: unknown): ReaderSettings["width"] {
  if (width === "narrow" || width === "wide" || width === "full") return width;
  return "comfort";
}

function normalizeRetention(retention: unknown): ReaderSettings["retention"] {
  if (retention === "compact" || retention === "archive") return retention;
  return "balanced";
}

function normalizeCodeTheme(
  codeTheme: unknown,
): ReaderSettings["codeTheme"] {
  if (codeTheme === "quiet" || codeTheme === "contrast") return codeTheme;
  return "auto";
}

function normalizeWorkspaceMode(
  workspaceMode: unknown,
): ReaderSettings["workspaceMode"] {
  if (
    workspaceMode === "source" ||
    workspaceMode === "reading" ||
    workspaceMode === "preview"
  ) {
    return workspaceMode;
  }

  return "balanced";
}

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function normalizeSettings(
  value: Partial<ReaderSettings> | null | undefined,
): ReaderSettings {
  const parsed = value ?? {};
  const useReadingFirstLayout =
    typeof parsed.settingsVersion !== "number" || parsed.settingsVersion < 3;

  return {
    ...defaultSettings,
    ...parsed,
    settingsVersion: SETTINGS_VERSION,
    theme: normalizeTheme(parsed.theme),
    font: normalizeFont(parsed.font),
    width: normalizeWidth(parsed.width),
    retention: normalizeRetention(parsed.retention),
    previewZoom: Math.round(
      clampNumber(parsed.previewZoom, defaultSettings.previewZoom, 70, 180),
    ),
    readerZoom: Math.round(
      clampNumber(parsed.readerZoom, defaultSettings.readerZoom, 70, 220),
    ),
    fontSize: clampNumber(parsed.fontSize, defaultSettings.fontSize, 14, 24),
    lineHeight: clampNumber(parsed.lineHeight, defaultSettings.lineHeight, 1.4, 2.2),
    paragraphSpacing: clampNumber(
      parsed.paragraphSpacing,
      defaultSettings.paragraphSpacing,
      10,
      32,
    ),
    codeTheme: normalizeCodeTheme(parsed.codeTheme),
    fitWidth: Boolean(parsed.fitWidth),
    splitRatio: useReadingFirstLayout
      ? defaultSettings.splitRatio
      : Math.round(
          clampNumber(parsed.splitRatio, defaultSettings.splitRatio, 28, 72),
        ),
    workspaceMode: useReadingFirstLayout
      ? defaultSettings.workspaceMode
      : normalizeWorkspaceMode(parsed.workspaceMode),
    sidebarCollapsed: useReadingFirstLayout
      ? defaultSettings.sidebarCollapsed
      : Boolean(parsed.sidebarCollapsed),
  };
}

export function readSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return normalizeSettings(parsed);
  } catch {
    return defaultSettings;
  }
}

export function writeSettings(settings: ReaderSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
