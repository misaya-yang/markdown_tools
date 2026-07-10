import {
  Check,
  Clipboard,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Leaf,
  Loader2,
  Maximize2,
  Menu,
  Minus,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  downloadRenderedHtml,
  downloadRenderedPdf,
  downloadRenderedWord,
} from "./exporters";
import { sampleRecord } from "./sample";
import {
  defaultSettings,
  normalizeSettings,
  readSettings,
  writeSettings,
} from "./settings";
import {
  cleanupRecords,
  clearRecords,
  deleteRecord,
  getRecords,
  saveRecord,
  saveRecords,
} from "./storage";
import type {
  CodeThemeChoice,
  FontChoice,
  MarkLensBackup,
  MarkdownRecord,
  ReaderSettings,
  RetentionChoice,
  SourceMode,
  ThemeChoice,
  WidthChoice,
  WorkspaceMode,
} from "./types";
import {
  countReadableTokens,
  createRecordId,
  downloadTextFile,
  estimateBytes,
  formatBytes,
  formatRelativeTime,
  makeDocumentTitle,
  retentionPolicies,
} from "./utils";

const MarkdownPreview = lazy(() =>
  import("./MarkdownPreview").then((module) => ({
    default: module.MarkdownPreview,
  })),
);

const themeOptions: Array<{ value: ThemeChoice; label: string }> = [
  { value: "day", label: "浅色" },
  { value: "night", label: "深色" },
  { value: "sage", label: "护眼" },
];

function ThemeIcon({ theme }: { theme: ThemeChoice }) {
  if (theme === "night") return <Moon size={15} />;
  if (theme === "sage") return <Leaf size={15} />;
  return <Sun size={15} />;
}

const fontOptions: Array<{ value: FontChoice; label: string }> = [
  { value: "system", label: "系统" },
  { value: "serif", label: "衬线" },
  { value: "song", label: "宋体" },
  { value: "mono", label: "等宽" },
];

const widthOptions: Array<{ value: WidthChoice; label: string }> = [
  { value: "narrow", label: "64ch" },
  { value: "comfort", label: "78ch" },
  { value: "wide", label: "96ch" },
  { value: "full", label: "全宽" },
];

const retentionOptions: Array<{ value: RetentionChoice; label: string }> = [
  { value: "balanced", label: "均衡" },
  { value: "compact", label: "轻量" },
  { value: "archive", label: "归档" },
];

const codeThemeOptions: Array<{ value: CodeThemeChoice; label: string }> = [
  { value: "auto", label: "跟随主题" },
  { value: "quiet", label: "柔和" },
  { value: "contrast", label: "高对比" },
];

const workspaceOptions: Array<{
  value: WorkspaceMode;
  label: string;
  shortLabel: string;
  splitRatio: number;
}> = [
  { value: "source", label: "源码优先", shortLabel: "编辑", splitRatio: 62 },
  { value: "balanced", label: "均衡", shortLabel: "并排", splitRatio: 46 },
  { value: "reading", label: "阅读优先", shortLabel: "阅读", splitRatio: 34 },
  { value: "preview", label: "仅阅读", shortLabel: "专注", splitRatio: 34 },
];

type ActiveExportKind = "pdf" | "word";
type ExportExtension = "docx" | "html" | "pdf";
type ZoomControlVariant = "panel" | "preview";
type SaveMode = "smart" | "current" | "new";

function buildRecord(
  base: MarkdownRecord | undefined,
  title: string,
  content: string,
  origin: MarkdownRecord["origin"],
  fileName?: string,
): MarkdownRecord {
  const now = Date.now();
  return {
    id: base?.id && base.id !== "sample" ? base.id : createRecordId(),
    title: title.trim() || makeDocumentTitle(fileName, content),
    content,
    origin,
    fileName: fileName ?? base?.fileName,
    createdAt: base?.id && base.id !== "sample" ? base.createdAt : now,
    updatedAt: now,
    sizeBytes: estimateBytes(content),
    wordCount: countReadableTokens(content),
  };
}

function safeFileName(title: string, extension: string) {
  const safe = title
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 72);
  return `${safe || "marklens-document"}.${extension}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeBackupRecord(value: unknown): MarkdownRecord | null {
  if (!isObject(value) || typeof value.content !== "string") return null;

  const titleValue = typeof value.title === "string" ? value.title : "";
  const fileName =
    typeof value.fileName === "string" && value.fileName.trim()
      ? value.fileName
      : undefined;
  const origin =
    value.origin === "upload" || value.origin === "sample" ? value.origin : "paste";
  const createdAt =
    typeof value.createdAt === "number" && Number.isFinite(value.createdAt)
      ? value.createdAt
      : Date.now();
  const updatedAt =
    typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
      ? value.updatedAt
      : createdAt;

  return {
    id:
      typeof value.id === "string" && value.id.trim()
        ? value.id
        : createRecordId(),
    title: titleValue.trim() || makeDocumentTitle(fileName, value.content),
    content: value.content,
    origin,
    fileName,
    createdAt,
    updatedAt,
    sizeBytes: estimateBytes(value.content),
    wordCount: countReadableTokens(value.content),
  };
}

function normalizeBackup(value: unknown): MarkLensBackup | null {
  if (!isObject(value) || !Array.isArray(value.documents)) return null;

  const documents = value.documents
    .map(normalizeBackupRecord)
    .filter((record): record is MarkdownRecord => record !== null);

  return {
    version: typeof value.version === "number" ? value.version : 1,
    exportedAt:
      typeof value.exportedAt === "string"
        ? value.exportedAt
        : new Date().toISOString(),
    settings: normalizeSettings(
      isObject(value.settings)
        ? (value.settings as Partial<ReaderSettings>)
        : defaultSettings,
    ),
    documents,
  };
}

interface ZoomControlsProps {
  onChange: (value: number) => void;
  value: number;
  variant: ZoomControlVariant;
}

function ZoomControls({ onChange, value, variant }: ZoomControlsProps) {
  const isPanel = variant === "panel";
  const testIdPrefix = isPanel ? "panel-" : "";
  const sliderLabel = isPanel ? "阅读缩放" : "预览缩放";
  const shrinkTitle = isPanel ? "缩小阅读字号" : "缩小预览";
  const growTitle = isPanel ? "放大阅读字号" : "放大预览";
  const resetTitle = isPanel ? "重置阅读缩放" : "重置缩放";
  const sliderClassName = isPanel ? "zoom-slider reader-zoom" : "zoom-slider";

  return (
    <>
      <button
        className="icon-only"
        onClick={() => onChange(value - 10)}
        title={shrinkTitle}
        data-testid={`${testIdPrefix}zoom-out-button`}
      >
        <Minus size={15} />
      </button>
      <label className={sliderClassName} title={sliderLabel}>
        <span>{value}%</span>
        <input
          aria-label={sliderLabel}
          data-testid={`${testIdPrefix}zoom-slider`}
          name={`${testIdPrefix || "preview-"}zoom`}
          type="range"
          min="70"
          max="180"
          step="5"
          value={value}
          onInput={(event) => onChange(Number(event.currentTarget.value))}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </label>
      <button
        className="icon-only"
        onClick={() => onChange(value + 10)}
        title={growTitle}
        data-testid={`${testIdPrefix}zoom-in-button`}
      >
        <Plus size={15} />
      </button>
      <button
        className="icon-only"
        onClick={() => onChange(100)}
        title={resetTitle}
        data-testid={`${testIdPrefix}zoom-reset-button`}
      >
        <RotateCcw size={15} />
      </button>
    </>
  );
}

function App() {
  const [settings, setSettings] = useState<ReaderSettings>(() => {
    if (typeof localStorage === "undefined") return defaultSettings;
    return readSettings();
  });
  const [sourceMode, setSourceMode] = useState<SourceMode>("paste");
  const [records, setRecords] = useState<MarkdownRecord[]>([]);
  const [activeRecord, setActiveRecord] =
    useState<MarkdownRecord>(sampleRecord);
  const [markdown, setMarkdown] = useState(sampleRecord.content);
  const [title, setTitle] = useState(sampleRecord.title);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("本地就绪");
  const [isDragging, setIsDragging] = useState(false);
  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeExport, setActiveExport] = useState<ActiveExportKind | null>(
    null,
  );
  const [readerProgress, setReaderProgress] = useState(0);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const readerPanelBodyRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const deferredMarkdown = useDeferredValue(markdown);
  const previewZoom = settings.previewZoom;
  const readerZoom = settings.readerZoom;
  const isSidebarOpen = !settings.sidebarCollapsed;

  const stats = useMemo(() => {
    const bytes = estimateBytes(markdown);

    return {
      bytes,
      words: countReadableTokens(markdown),
      chars: markdown.length,
      longDocument: bytes > 220 * 1024,
    };
  }, [markdown]);

  const filteredRecords = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return records;

    return records.filter((record) => {
      const haystack = `${record.title} ${record.fileName ?? ""} ${record.content.slice(
        0,
        6000,
      )}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [query, records]);

  const storageBytes = useMemo(
    () => records.reduce((total, record) => total + record.sizeBytes, 0),
    [records],
  );

  const retentionPolicy = retentionPolicies[settings.retention];
  const isExportBusy = activeExport !== null;

  const refreshRecords = useCallback(async () => {
    const nextRecords = await getRecords();
    setRecords(nextRecords);
    return nextRecords;
  }, []);

  const applySettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const updatePreviewZoom = useCallback(
    (value: number) => {
      const nextZoom = clamp(Math.round(value), 70, 180);
      applySettings({ previewZoom: nextZoom });
    },
    [applySettings],
  );

  const updateReaderZoom = useCallback(
    (value: number) => {
      const nextZoom = clamp(Math.round(value), 70, 220);
      applySettings({ readerZoom: nextZoom });
    },
    [applySettings],
  );

  const updateEditorSplit = useCallback(
    (value: number) => {
      applySettings({
        splitRatio: clamp(Math.round(value), 28, 72),
        workspaceMode: "balanced",
      });
    },
    [applySettings],
  );

  const applyWorkspaceMode = useCallback(
    (mode: WorkspaceMode) => {
      const option = workspaceOptions.find((item) => item.value === mode);
      applySettings({
        workspaceMode: mode,
        splitRatio: option?.splitRatio ?? settings.splitRatio,
      });
    },
    [applySettings, settings.splitRatio],
  );

  const updateEditorSplitFromPointer = useCallback(
    (clientX: number) => {
      const workspace = workspaceRef.current;
      if (!workspace) return;

      const rect = workspace.getBoundingClientRect();
      const sidebarWidth =
        sidebarRef.current?.getBoundingClientRect().width ?? 0;
      const contentLeft = rect.left + sidebarWidth;
      const availableWidth = Math.max(1, rect.width - sidebarWidth - 8);
      updateEditorSplit(((clientX - contentLeft) / availableWidth) * 100);
    },
    [updateEditorSplit],
  );

  function startPaneResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    updateEditorSplitFromPointer(event.clientX);

    function handlePointerMove(pointerEvent: PointerEvent) {
      updateEditorSplitFromPointer(pointerEvent.clientX);
    }

    function handlePointerUp() {
      document.body.classList.remove("is-resizing-panes");
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    }

    document.body.classList.add("is-resizing-panes");
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  const runCleanup = useCallback(
    async (mode: "auto" | "manual") => {
      const result = await cleanupRecords(retentionPolicies[settings.retention]);
      await refreshRecords();

      if (mode === "manual") {
        setStatus(
          result.deleted
            ? `已清理 ${result.deleted} 篇，释放 ${formatBytes(result.freedBytes)}`
            : "无需清理",
        );
      }
    },
    [refreshRecords, settings.retention],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.font = settings.font;
    document.documentElement.dataset.codeTheme = settings.codeTheme;
    writeSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!isReaderOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsReaderOpen(false);
      }
    }

    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isReaderOpen]);

  function updateReaderProgressFromScroll() {
    const body = readerPanelBodyRef.current;
    if (!body) return;

    const scrollable = body.scrollHeight - body.clientHeight;
    setReaderProgress(
      scrollable <= 0 ? 100 : Math.round((body.scrollTop / scrollable) * 100),
    );
  }

  function openReaderPanel() {
    setReaderProgress(0);
    setIsReaderOpen(true);
  }

  useEffect(() => {
    let ignore = false;

    async function hydrate() {
      await runCleanup("auto");
      const nextRecords = await refreshRecords();
      if (ignore || nextRecords.length === 0) return;

      startTransition(() => {
        const latest = nextRecords[0];
        setActiveRecord(latest);
        setMarkdown(latest.content);
        setTitle(latest.title);
        setSourceMode(latest.origin === "upload" ? "upload" : "paste");
      });
    }

    hydrate().catch(() => setStatus("历史载入失败"));

    return () => {
      ignore = true;
    };
  }, [refreshRecords, runCleanup]);

  async function persistCurrent(
    origin: MarkdownRecord["origin"] = "paste",
    mode: SaveMode = "smart",
  ) {
    if (!markdown.trim()) {
      setStatus("空文档未保存");
      return;
    }

    const titleWasCarriedOver = title.trim() === activeRecord.title.trim();
    const shouldCreateRecord =
      mode === "new" ||
      activeRecord.id === "sample" ||
      (mode === "smart" && activeRecord.content !== markdown);
    const nextTitle =
      shouldCreateRecord && titleWasCarriedOver
        ? makeDocumentTitle(undefined, markdown)
        : title;
    const nextRecord = buildRecord(
      shouldCreateRecord ? undefined : activeRecord,
      nextTitle,
      markdown,
      origin,
    );
    await saveRecord(nextRecord);
    setActiveRecord(nextRecord);
    setTitle(nextRecord.title);
    await runCleanup("auto");
    await refreshRecords();
    setStatus(`${shouldCreateRecord ? "已新增" : "已保存"}：${nextRecord.title}`);
  }

  function createBlankDocument() {
    const draft: MarkdownRecord = {
      ...sampleRecord,
      id: "sample",
      title: "未命名文档",
      content: "",
      origin: "paste",
      fileName: undefined,
      updatedAt: Date.now(),
      sizeBytes: 0,
      wordCount: 0,
    };

    startTransition(() => {
      setActiveRecord(draft);
      setMarkdown("");
      setTitle(draft.title);
      setSourceMode("paste");
      setStatus("已新建空文档");
    });
  }

  async function loadRecord(record: MarkdownRecord) {
    startTransition(() => {
      setActiveRecord(record);
      setMarkdown(record.content);
      setTitle(record.title);
      setSourceMode(record.origin === "upload" ? "upload" : "paste");
      setStatus(`已打开：${record.title}`);
    });
  }

  async function removeRecord(record: MarkdownRecord) {
    await deleteRecord(record.id);
    const nextRecords = await refreshRecords();

    if (activeRecord.id === record.id) {
      const nextActive = nextRecords[0] ?? sampleRecord;
      setActiveRecord(nextActive);
      setMarkdown(nextActive.content);
      setTitle(nextActive.title);
    }

    setStatus(`已删除：${record.title}`);
  }

  async function removeAllRecords() {
    await clearRecords();
    await refreshRecords();
    setActiveRecord(sampleRecord);
    setMarkdown(sampleRecord.content);
    setTitle(sampleRecord.title);
    setStatus("历史已清空");
  }

  async function ingestFile(file: File) {
    const content = await file.text();
    const nextRecord = buildRecord(
      undefined,
      makeDocumentTitle(file.name, content),
      content,
      "upload",
      file.name,
    );

    await saveRecord(nextRecord);
    setActiveRecord(nextRecord);
    setMarkdown(content);
    setTitle(nextRecord.title);
    setSourceMode("upload");
    await runCleanup("auto");
    await refreshRecords();
    setStatus(`已上传：${file.name}`);
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    ingestFile(file).catch(() => setStatus("文件读取失败"));
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    ingestFile(file).catch(() => setStatus("文件读取失败"));
  }

  async function copyMarkdown() {
    await navigator.clipboard.writeText(markdown);
    setStatus("Markdown 已复制");
  }

  function exportMarkdown() {
    downloadTextFile(
      safeFileName(title, "md"),
      markdown,
      "text/markdown;charset=utf-8",
    );
    setStatus("Markdown 已导出");
  }

  function createExportContext(extension: ExportExtension) {
    const effectiveZoom = isReaderOpen ? readerZoom : previewZoom;

    return {
      codeTheme: settings.codeTheme,
      fileName: safeFileName(title, extension),
      font: settings.font,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      paragraphSpacing: settings.paragraphSpacing,
      previewZoom: effectiveZoom,
      theme: settings.theme,
      title,
    };
  }

  function getRenderedArticle() {
    const panelArticle = readerPanelBodyRef.current?.querySelector(
      ".markdown-body",
    );
    const previewArticle = previewScrollRef.current?.querySelector(
      ".markdown-body",
    );
    const article = panelArticle ?? previewArticle;

    if (!(article instanceof HTMLElement)) {
      throw new Error("Rendered article is not ready");
    }

    return article;
  }

  function exportHtml() {
    try {
      downloadRenderedHtml(getRenderedArticle(), createExportContext("html"));
      setStatus("HTML 已导出");
    } catch {
      setStatus("预览尚未准备好，稍后再导出");
    }
  }

  async function exportWord() {
    try {
      setActiveExport("word");
      setStatus("Word 正在生成...");
      await downloadRenderedWord(getRenderedArticle(), createExportContext("docx"));
      setStatus("Word 已导出（.docx）");
    } catch (error) {
      console.error("Word export failed", error);
      setStatus("Word 导出失败");
    } finally {
      setActiveExport(null);
    }
  }

  async function exportPdf() {
    try {
      setActiveExport("pdf");
      setStatus(stats.longDocument ? "长文档 PDF 分页生成中..." : "PDF 生成中...");
      await downloadRenderedPdf(getRenderedArticle(), createExportContext("pdf"));
      setStatus("PDF 已导出");
    } catch (error) {
      console.error("PDF export failed", error);
      setStatus("PDF 导出失败");
    } finally {
      setActiveExport(null);
    }
  }

  function exportBackup() {
    const backup: MarkLensBackup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      documents: records,
    };

    downloadTextFile(
      `marklens-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
      "application/json;charset=utf-8",
    );
    setStatus(`已导出 ${records.length} 篇历史备份`);
  }

  async function importBackupFile(file: File) {
    const raw = await file.text();
    const parsed = normalizeBackup(JSON.parse(raw));

    if (!parsed || parsed.documents.length === 0) {
      setStatus("备份文件无可导入文档");
      return;
    }

    await saveRecords(parsed.documents);
    applySettings(parsed.settings);
    const nextRecords = await refreshRecords();
    const latest = nextRecords[0] ?? parsed.documents[0];
    setActiveRecord(latest);
    setMarkdown(latest.content);
    setTitle(latest.title);
    setSourceMode(latest.origin === "upload" ? "upload" : "paste");
    setStatus(`已导入 ${parsed.documents.length} 篇历史`);
  }

  function handleBackupInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    importBackupFile(file).catch(() => setStatus("备份导入失败"));
    event.target.value = "";
  }

  function updateMarkdown(value: string) {
    setMarkdown(value);
    if (activeRecord.id === "sample") {
      setActiveRecord({ ...sampleRecord, content: value });
    }
  }

  const readerWidth = settings.fitWidth ? "full" : settings.width;
  const hasUnsavedChanges =
    activeRecord.content !== markdown || activeRecord.title !== title;
  const smartSaveCreatesRecord =
    activeRecord.id === "sample" || activeRecord.content !== markdown;
  const readerVars = {
    "--reader-font-size": `${settings.fontSize}px`,
    "--reader-line-height": settings.lineHeight,
    "--reader-paragraph-spacing": `${settings.paragraphSpacing}px`,
  } as CSSProperties;
  const previewStyle = {
    ...readerVars,
    "--preview-zoom": previewZoom / 100,
  } as CSSProperties;
  const panelStyle = {
    ...readerVars,
    "--preview-zoom": readerZoom / 100,
  } as CSSProperties;
  const workspaceStyle = {
    "--editor-column": `${settings.splitRatio}fr`,
    "--preview-column": `${100 - settings.splitRatio}fr`,
    "--sidebar-width": isSidebarOpen ? "280px" : "56px",
  } as CSSProperties;

  return (
    <div
      className={`app-shell ${isSidebarOpen ? "" : "sidebar-collapsed"}`}
    >
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span>M</span>
          </div>
          <div>
            <h1>MarkLens</h1>
            <p role="status" aria-live="polite">
              {status}
            </p>
          </div>
        </div>

        <div className="toolbar" aria-label="文档工具栏">
          <div className="toolbar-group theme-quick-switch" aria-label="阅读主题">
            {themeOptions.map((option) => (
              <button
                key={option.value}
                className={`theme-quick-button ${
                  settings.theme === option.value ? "is-active" : ""
                }`}
                onClick={() => applySettings({ theme: option.value })}
                aria-pressed={settings.theme === option.value}
                title={`切换到${option.label}主题`}
              >
                <ThemeIcon theme={option.value} />
                <span className="visually-hidden">{option.label}</span>
              </button>
            ))}
            <button
              className={`icon-only ${isSettingsOpen ? "is-active" : ""}`}
              onClick={() => setIsSettingsOpen((current) => !current)}
              title="打开阅读设置"
              data-testid="reader-settings-button"
              aria-expanded={isSettingsOpen}
            >
              <SlidersHorizontal size={17} />
            </button>
          </div>

          <div className="toolbar-group layout-group" aria-label="布局">
            <button
              className="icon-only"
              onClick={() =>
                applySettings({ sidebarCollapsed: !settings.sidebarCollapsed })
              }
              title={isSidebarOpen ? "收起历史侧栏" : "展开历史侧栏"}
              data-testid="sidebar-toggle-button"
            >
              {isSidebarOpen ? (
                <PanelRightClose size={16} />
              ) : (
                <PanelRightOpen size={16} />
              )}
            </button>
            {workspaceOptions.map((option) => (
              <button
                key={option.value}
                className={`mode-button ${
                  settings.workspaceMode === option.value ? "is-active" : ""
                }`}
                onClick={() => applyWorkspaceMode(option.value)}
                title={option.label}
                data-testid={`workspace-mode-${option.value}`}
              >
                {option.shortLabel}
              </button>
            ))}
          </div>

          <div className="toolbar-group" aria-label="导出">
            <details className="toolbar-menu">
              <summary className="icon-button export-trigger">
                <Download size={17} />
                <span>导出</span>
              </summary>
              <div className="menu-popover">
                <button onClick={copyMarkdown}>
                  <Copy size={16} />
                  复制 Markdown
                </button>
                <button onClick={exportMarkdown} disabled={isExportBusy}>
                  <Download size={16} />
                  Markdown
                </button>
                <button onClick={exportHtml} disabled={isExportBusy}>
                  <Download size={16} />
                  渲染 HTML
                </button>
                <button
                  onClick={exportPdf}
                  data-testid="export-pdf-button"
                  disabled={isExportBusy}
                >
                  {activeExport === "pdf" ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <Download size={16} />
                  )}
                  渲染 PDF
                </button>
                <button
                  onClick={exportWord}
                  data-testid="export-word-button"
                  disabled={isExportBusy}
                >
                  {activeExport === "word" ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <FileText size={16} />
                  )}
                  Word (.docx)
                </button>
                <button onClick={() => window.print()} disabled={isExportBusy}>
                  <Printer size={16} />
                  打印
                </button>
              </div>
            </details>
            <details className="toolbar-menu">
              <summary className="icon-only" title="更多">
                <Settings2 size={17} />
              </summary>
              <div className="menu-popover">
                <button onClick={exportBackup}>
                  <Download size={16} />
                  导出全部历史
                </button>
                <button onClick={() => backupInputRef.current?.click()}>
                  <Upload size={16} />
                  导入备份
                </button>
                <button onClick={() => runCleanup("manual")}>
                  <RefreshCw size={16} />
                  立即清理
                </button>
              </div>
            </details>
            <input
              ref={backupInputRef}
              className="visually-hidden"
              type="file"
              name="backup-file"
              accept="application/json,.json"
              onChange={handleBackupInput}
            />
          </div>
        </div>
      </header>

      {isSettingsOpen ? (
        <section
          className="reader-settings-popover"
          aria-label="阅读设置面板"
          data-testid="reader-settings-panel"
        >
          <div className="settings-header">
            <div>
              <span>页面定制</span>
              <strong>阅读设置</strong>
            </div>
            <button
              className="icon-only"
              onClick={() => setIsSettingsOpen(false)}
              title="关闭阅读设置"
            >
              <X size={16} />
            </button>
          </div>

          <div className="settings-grid">
            <div className="settings-field">
              <span>主题</span>
              <div className="theme-switcher" role="group" aria-label="主题">
                {themeOptions.map((option) => (
                  <button
                    key={option.value}
                    className={settings.theme === option.value ? "is-active" : ""}
                    onClick={() => applySettings({ theme: option.value })}
                    data-testid={`theme-${option.value}`}
                    aria-pressed={settings.theme === option.value}
                  >
                    <span className={`theme-swatch theme-${option.value}`} />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="settings-field">
              <span>字体</span>
              <select
                aria-label="字体"
                data-testid="font-select"
                name="reader-font"
                value={settings.font}
                onChange={(event) =>
                  applySettings({ font: event.target.value as FontChoice })
                }
              >
                {fontOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span>正文宽度</span>
              <select
                aria-label="阅读宽度"
                data-testid="width-select"
                name="reader-width"
                value={settings.width}
                onChange={(event) =>
                  applySettings({ width: event.target.value as WidthChoice })
                }
              >
                {widthOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span>代码样式</span>
              <select
                aria-label="代码样式"
                name="code-theme"
                value={settings.codeTheme}
                onChange={(event) =>
                  applySettings({
                    codeTheme: event.target.value as CodeThemeChoice,
                  })
                }
              >
                {codeThemeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field range-field">
              <span>字号 {settings.fontSize}px</span>
              <input
                type="range"
                name="reader-font-size"
                aria-label="正文字号"
                min="14"
                max="24"
                step="1"
                value={settings.fontSize}
                onChange={(event) =>
                  applySettings({ fontSize: Number(event.target.value) })
                }
              />
            </label>

            <label className="settings-field range-field">
              <span>行高 {settings.lineHeight.toFixed(2)}</span>
              <input
                type="range"
                name="reader-line-height"
                aria-label="正文行高"
                min="1.4"
                max="2.2"
                step="0.05"
                value={settings.lineHeight}
                onChange={(event) =>
                  applySettings({ lineHeight: Number(event.target.value) })
                }
              />
            </label>

            <label className="settings-field range-field">
              <span>段距 {settings.paragraphSpacing}px</span>
              <input
                type="range"
                name="reader-paragraph-spacing"
                aria-label="正文段距"
                min="10"
                max="32"
                step="1"
                value={settings.paragraphSpacing}
                onChange={(event) =>
                  applySettings({
                    paragraphSpacing: Number(event.target.value),
                  })
                }
              />
            </label>

            <label className="settings-field toggle-field">
              <span>适配页面宽度</span>
              <input
                type="checkbox"
                name="fit-width"
                aria-label="适配页面宽度"
                checked={settings.fitWidth}
                onChange={(event) =>
                  applySettings({ fitWidth: event.target.checked })
                }
              />
            </label>

            <div className="settings-field zoom-field">
              <span>预览缩放</span>
              <div className="settings-zoom-row">
                <ZoomControls
                  onChange={updatePreviewZoom}
                  value={previewZoom}
                  variant="preview"
                />
              </div>
            </div>

            <div className="settings-field zoom-field">
              <span>阅读缩放</span>
              <div className="settings-zoom-row">
                <ZoomControls
                  onChange={updateReaderZoom}
                  value={readerZoom}
                  variant="panel"
                />
              </div>
            </div>
          </div>

          <button
            className="secondary-button"
            onClick={() => applySettings(defaultSettings)}
          >
            <RotateCcw size={15} />
            重置为默认
          </button>
        </section>
      ) : null}

      <main
        className={`workspace mode-${settings.workspaceMode}`}
        ref={workspaceRef}
        style={workspaceStyle}
      >
        <aside
          ref={sidebarRef}
          className={`sidebar ${isSidebarOpen ? "" : "is-collapsed"}`}
          aria-label="历史记录"
        >
          <div className="sidebar-header">
            <h2>{isSidebarOpen ? "历史" : "库"}</h2>
            <button
              className="icon-only"
              onClick={() =>
                applySettings({ sidebarCollapsed: !settings.sidebarCollapsed })
              }
              title={isSidebarOpen ? "收起历史侧栏" : "展开历史侧栏"}
            >
              {isSidebarOpen ? (
                <PanelRightClose size={16} />
              ) : (
                <PanelRightOpen size={16} />
              )}
            </button>
          </div>

          {isSidebarOpen ? (
            <>
              <label className="search-field">
                <Search size={16} />
                <input
                  data-testid="search-input"
                  name="history-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索文档"
                />
                <button
                  className="icon-only"
                  onClick={() =>
                    refreshRecords().catch(() => setStatus("刷新失败"))
                  }
                  title="刷新历史"
                >
                  <RefreshCw size={15} />
                </button>
              </label>

              <div className="history-list">
                {filteredRecords.map((record) => (
                  <button
                    key={record.id}
                    className={`history-row ${
                      activeRecord.id === record.id ? "is-active" : ""
                    }`}
                    onClick={() => loadRecord(record)}
                  >
                    <FileText size={18} />
                    <span>
                      <strong>{record.title}</strong>
                      <small>
                        {formatRelativeTime(record.updatedAt)} ·{" "}
                        {formatBytes(record.sizeBytes)}
                      </small>
                    </span>
                    <Trash2
                      size={16}
                      onClick={(event) => {
                        event.stopPropagation();
                        removeRecord(record).catch(() => setStatus("删除失败"));
                      }}
                    />
                  </button>
                ))}

                {filteredRecords.length === 0 ? (
                  <div className="empty-state">暂无历史文档</div>
                ) : null}
              </div>

              <div className="storage-panel">
                <div className="storage-title">
                  <span>存储</span>
                  <button onClick={() => runCleanup("manual")}>清理</button>
                </div>
                <div className="meter" aria-label="存储占用">
                  <span
                    style={{
                      width: `${Math.min(
                        100,
                        (storageBytes / retentionPolicy.maxBytes) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <div className="storage-meta">
                  <span>
                    {formatBytes(storageBytes)} /{" "}
                    {formatBytes(retentionPolicy.maxBytes)}
                  </span>
                  <span>{records.length} 篇</span>
                </div>
                <label className="retention-select">
                  <span>策略</span>
                  <select
                    aria-label="清理策略"
                    data-testid="retention-select"
                    name="retention"
                    value={settings.retention}
                    onChange={(event) =>
                      applySettings({
                        retention: event.target.value as RetentionChoice,
                      })
                    }
                  >
                    {retentionOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="danger-button" onClick={removeAllRecords}>
                  <Trash2 size={15} />
                  清空历史
                </button>
              </div>
            </>
          ) : (
            <div className="sidebar-rail">
              <button
                className="icon-only"
                onClick={() => applySettings({ sidebarCollapsed: false })}
                title="展开历史"
              >
                <Menu size={17} />
              </button>
              <span>{records.length}</span>
            </div>
          )}
        </aside>

        <section className="editor-pane" aria-label="Markdown 输入">
          <div className="segmented">
            <button
              className={sourceMode === "upload" ? "is-selected" : ""}
              onClick={() => setSourceMode("upload")}
            >
              <Upload size={16} />
              上传
            </button>
            <button
              className={sourceMode === "paste" ? "is-selected" : ""}
              onClick={() => setSourceMode("paste")}
            >
              <Clipboard size={16} />
              粘贴
            </button>
          </div>

          <div className="document-bar">
            <input
              data-testid="title-input"
              name="document-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-label="文档标题"
            />
            <span className={`dirty-indicator ${hasUnsavedChanges ? "is-dirty" : ""}`}>
              {hasUnsavedChanges ? "未保存" : "已同步"}
            </span>
            <button
              className="icon-only compact-action"
              onClick={createBlankDocument}
              title="新建空文档"
              aria-label="新建空文档"
            >
              <Plus size={16} />
            </button>
            <button
              className="save-button"
              data-testid="save-button"
              onClick={() => persistCurrent(sourceMode, "smart")}
              disabled={!markdown.trim()}
              title={smartSaveCreatesRecord ? "保存为新文档" : "保存当前文档"}
            >
              <Save size={16} />
              保存
            </button>
            <details className="toolbar-menu document-actions-menu">
              <summary className="icon-only" title="更多文档操作">
                <Ellipsis size={17} />
              </summary>
              <div className="menu-popover">
                <button
                  onClick={() => persistCurrent(sourceMode, "current")}
                  disabled={!markdown.trim() || activeRecord.id === "sample"}
                >
                  <Save size={16} />
                  更新当前
                </button>
                <button
                  onClick={() => persistCurrent(sourceMode, "new")}
                  disabled={!markdown.trim()}
                >
                  <FileText size={16} />
                  另存为
                </button>
              </div>
            </details>
          </div>

          {sourceMode === "upload" ? (
            <div
              className={`drop-zone ${isDragging ? "is-dragging" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <Upload size={20} />
              <span>拖入 .md / .txt 文件</span>
              <button onClick={() => fileInputRef.current?.click()}>
                选择文件
              </button>
              <input
                ref={fileInputRef}
                data-testid="file-input"
                type="file"
                name="markdown-file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={handleFileInput}
              />
            </div>
          ) : null}

          <textarea
            className="source-textarea"
            data-testid="source-textarea"
            name="markdown-source"
            value={markdown}
            onChange={(event) => updateMarkdown(event.target.value)}
            spellCheck={false}
            aria-label="Markdown 源文本"
          />

          <footer className="editor-status">
            <span>
              {formatBytes(stats.bytes)} · {stats.words} 词元 · {stats.chars} 字符
            </span>
            <span className={stats.longDocument ? "long-doc" : ""}>
              {stats.longDocument ? "长文档模式" : "实时预览"}
            </span>
          </footer>
        </section>

        <div
          className="pane-resizer"
          role="separator"
          aria-label="调整原始文本和预览宽度"
          aria-orientation="vertical"
          aria-valuemin={28}
          aria-valuemax={72}
          aria-valuenow={settings.splitRatio}
          data-testid="pane-resizer"
          tabIndex={0}
          onPointerDown={startPaneResize}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") updateEditorSplit(settings.splitRatio - 4);
            if (event.key === "ArrowRight") updateEditorSplit(settings.splitRatio + 4);
          }}
        />

        <section className="preview-pane" aria-label="阅读预览">
          <div className="preview-header">
            <div>
              <span>预览</span>
              {isPending ? <Loader2 className="spin" size={15} /> : <Check size={15} />}
            </div>
            <small>{title}</small>
            <div className="preview-tools" aria-label="预览缩放和阅读面板">
              <ZoomControls
                onChange={updatePreviewZoom}
                value={previewZoom}
                variant="preview"
              />
              <button
                className="reader-open-button"
                onClick={openReaderPanel}
                title="打开独立阅读面板"
                data-testid="open-reader-button"
              >
                <Maximize2 size={15} />
                <span>阅读</span>
              </button>
            </div>
          </div>

          <div
            className="preview-scroll"
            data-testid="preview-scroll"
            ref={previewScrollRef}
            style={previewStyle}
          >
            <Suspense
              fallback={<div className="preview-loading">预览加载中</div>}
            >
              <MarkdownPreview
                codeTheme={settings.codeTheme}
                markdown={deferredMarkdown}
                readerWidth={readerWidth}
              />
            </Suspense>
          </div>
        </section>
      </main>

      {isReaderOpen ? (
        <div
          className="reader-panel-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="独立阅读面板"
          data-testid="reader-panel"
        >
          <section className="reader-panel">
            <header className="reader-panel-header">
              <div>
                <span>阅读</span>
                <strong>{title}</strong>
              </div>
              <div className="reader-panel-actions">
                <span className="reader-progress">{readerProgress}%</span>
                <ZoomControls
                  onChange={updateReaderZoom}
                  value={readerZoom}
                  variant="panel"
                />
                <button
                  className="icon-button"
                  onClick={exportPdf}
                  title="导出渲染 PDF"
                  data-testid="panel-export-pdf-button"
                  disabled={isExportBusy}
                >
                  {activeExport === "pdf" ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <Download size={16} />
                  )}
                  <span>PDF</span>
                </button>
                <button
                  className="icon-button"
                  onClick={exportWord}
                  title="导出可编辑 Word"
                  data-testid="panel-export-word-button"
                  disabled={isExportBusy}
                >
                  {activeExport === "word" ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <FileText size={16} />
                  )}
                  <span>Word</span>
                </button>
                <button
                  className="icon-button"
                  onClick={() => window.print()}
                  title="打印或另存 PDF"
                  disabled={isExportBusy}
                >
                  <Printer size={16} />
                  <span>打印</span>
                </button>
                <button
                  className="icon-only close-button"
                  onClick={() => setIsReaderOpen(false)}
                  title="关闭阅读面板"
                  data-testid="close-reader-button"
                >
                  <X size={17} />
                </button>
              </div>
            </header>

            <div
              className="reader-panel-body"
              data-testid="reader-panel-body"
              ref={readerPanelBodyRef}
              onScroll={updateReaderProgressFromScroll}
              style={panelStyle}
            >
              <Suspense
                fallback={<div className="preview-loading">阅读面板加载中</div>}
              >
                <MarkdownPreview
                  codeTheme={settings.codeTheme}
                  markdown={deferredMarkdown}
                  readerWidth={readerWidth}
                />
              </Suspense>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default App;
