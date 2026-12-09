# MarkLens

Read technical Markdown in your browser. Paste notes or open a `.md` or `.txt` file to preview GitHub Flavored Markdown, highlighted code, and LaTeX equations. Export the rendered document as PDF, Word (`.docx`), or HTML.

[Open MarkLens](https://marklens-reader.netlify.app/) · [Run locally](#run-locally)

## Try it

The reader opens with a sample containing a formula, a TypeScript snippet, and a table. Adjust the reading width or zoom, then export the sample. Your document history is stored in the current browser.

## Reading and export

- Render tables, task lists, strikethrough, footnotes, autolinks, and math with KaTeX.
- Read common HTML elements such as `details`, `summary`, `kbd`, and `mark`.
- Pick a light, dark, or eye-care theme. Adjust reading width, font, and zoom.
- Collapse the history sidebar, resize the editor and preview, or take the reader full screen.
- Keep local document history with retention cleanup.
- Export rendered HTML, a PDF, or an editable Word document.

## Run locally

From the repository root, use Node.js 22.12 or later:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Validate a change with:

```sh
npm run lint
npm run build
```

## Deployment

Netlify runs `npm run build` and publishes `dist/`. See the [deployment configuration](netlify.toml).

## 中文说明

在浏览器中粘贴或上传 Markdown，即可阅读公式、代码和表格，并导出 PDF、可编辑的 Word 文档或 HTML。支持明亮、暗色和护眼主题，文档历史保存在当前浏览器中。可直接打开上方在线工具试用，也可按本地启动步骤运行。
