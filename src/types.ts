export type ThemeChoice = "day" | "night" | "sage";

export type FontChoice = "system" | "serif" | "song" | "mono";

export type WidthChoice = "narrow" | "comfort" | "wide" | "full";

export type SourceMode = "upload" | "paste";

export type RetentionChoice = "balanced" | "compact" | "archive";

export type HistoryOrigin = "upload" | "paste" | "sample";

export type CodeThemeChoice = "auto" | "quiet" | "contrast";

export type WorkspaceMode = "source" | "balanced" | "reading" | "preview";

export interface MarkdownRecord {
  id: string;
  title: string;
  content: string;
  origin: HistoryOrigin;
  fileName?: string;
  createdAt: number;
  updatedAt: number;
  sizeBytes: number;
  wordCount: number;
}

export interface ReaderSettings {
  settingsVersion: number;
  theme: ThemeChoice;
  font: FontChoice;
  width: WidthChoice;
  retention: RetentionChoice;
  previewZoom: number;
  readerZoom: number;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  codeTheme: CodeThemeChoice;
  fitWidth: boolean;
  splitRatio: number;
  workspaceMode: WorkspaceMode;
  sidebarCollapsed: boolean;
}

export interface CleanupResult {
  deleted: number;
  freedBytes: number;
}

export interface MarkLensBackup {
  version: number;
  exportedAt: string;
  settings: ReaderSettings;
  documents: MarkdownRecord[];
}
