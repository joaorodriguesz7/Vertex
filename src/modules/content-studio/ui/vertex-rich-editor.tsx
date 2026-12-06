"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  BookMarked,
  CheckSquare,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Sparkles,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { TiptapDoc } from "../domain/prosemirror";
import {
  VertexCitationNode,
  VertexInternalLinkNode,
  type VertexCitationAttrs,
  type VertexInternalLinkAttrs,
} from "./tiptap-extensions";

export interface EditorSelectionSnapshot {
  from: number;
  to: number;
  text: string;
}

export interface VertexRichEditorHandle {
  insertCitation: (citation: VertexCitationAttrs) => void;
  insertInternalLink: (link: VertexInternalLinkAttrs) => void;
  replaceRange: (from: number, to: number, newText: string) => void;
  scrollToHeading: (headingIndex: number) => void;
  getDocJson: () => TiptapDoc | null;
}

interface VertexRichEditorProps {
  workspaceId: string;
  mode: "note" | "document";
  initialContent: TiptapDoc;
  contentKey: string;
  editable: boolean;
  placeholder?: string;
  onChange: (nextDoc: TiptapDoc) => void;
  onOpenCitationPicker: () => void;
  onOpenInternalLinkPicker: () => void;
  onSelectionChange?: (selection: EditorSelectionSnapshot | null) => void;
  onRequestAiSuggest?: (selection: EditorSelectionSnapshot) => void;
  aiSuggestAvailable?: boolean;
  editorRef?: React.MutableRefObject<VertexRichEditorHandle | null>;
}

interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  run: (editor: Editor) => void;
}

function moveTopLevelBlock(editor: Editor, direction: "up" | "down"): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  if ($from.depth < 1) return false;

  const doc = state.doc;
  const index = $from.index(0);
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= doc.childCount) return false;

  const children: typeof doc.firstChild[] = [];
  for (let i = 0; i < doc.childCount; i += 1) {
    children.push(doc.child(i));
  }

  const currentNode = children[index];
  const swapNode = children[targetIndex];
  if (!currentNode || !swapNode) return false;

  children[index] = swapNode;
  children[targetIndex] = currentNode;

  const validChildren = children.filter((n): n is NonNullable<typeof n> => Boolean(n));
  const tr = state.tr.replaceWith(0, doc.content.size, validChildren);
  view.dispatch(tr.scrollIntoView());
  return true;
}

export function VertexRichEditor({
  workspaceId,
  mode,
  initialContent,
  contentKey,
  editable,
  placeholder,
  onChange,
  onOpenCitationPicker,
  onOpenInternalLinkPicker,
  onSelectionChange,
  onRequestAiSuggest,
  aiSuggestAvailable = false,
  editorRef,
}: VertexRichEditorProps) {
  const router = useRouter();
  const [slashOpen, setSlashOpen] = React.useState(false);
  const [slashQuery, setSlashQuery] = React.useState("");
  const [slashIndex, setSlashIndex] = React.useState(0);
  const [currentSelection, setCurrentSelection] = React.useState<EditorSelectionSnapshot | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const lastContentKeyRef = React.useRef(contentKey);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    editorProps: {
      attributes: {
        "aria-label": mode === "note" ? "Conteúdo da nota" : "Conteúdo do documento",
        "aria-multiline": "true",
      },
    },
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          protocols: ["http", "https", "mailto"],
          HTMLAttributes: {
            rel: "noopener noreferrer nofollow",
            target: "_blank",
          },
        },
      }),
      Placeholder.configure({
        placeholder:
          placeholder ??
          (mode === "note"
            ? 'Comece a escrever ou digite "/" para inserir blocos, citações e links internos...'
            : 'Redija seu documento editorial ou digite "/" para títulos, tabelas e citações...'),
      }),
      CharacterCount,
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      VertexCitationNode,
      VertexInternalLinkNode,
    ],
    content: initialContent,
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as TiptapDoc;
      onChange(json);

      // Detecta comando "/" no bloco atual para abrir Slash Menu acessível
      const { $from } = ed.state.selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
      const slashMatch = /(?:^|\s)\/([a-zA-ZÀ-ÿ0-9_-]{0,20})$/.exec(textBefore);
      if (slashMatch && ed.isEditable) {
        setSlashOpen(true);
        setSlashQuery(slashMatch[1] ?? "");
        setSlashIndex(0);
      } else if (slashOpen) {
        setSlashOpen(false);
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      if (to > from) {
        const text = ed.state.doc.textBetween(from, to, " ").trim();
        const snap = text.length >= 6 ? { from, to, text } : null;
        setCurrentSelection(snap);
        onSelectionChange?.(snap);
      } else {
        setCurrentSelection(null);
        onSelectionChange?.(null);
      }
    },
  });

  // Atualiza editabilidade
  React.useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Recarrega conteúdo apenas quando troca de nota/documento ou após restore/reload explícito
  React.useEffect(() => {
    if (!editor) return;
    if (lastContentKeyRef.current !== contentKey) {
      lastContentKeyRef.current = contentKey;
      editor.commands.setContent(initialContent, { emitUpdate: false });
      setSlashOpen(false);
      setCurrentSelection(null);
    }
  }, [editor, contentKey, initialContent]);

  const removeTrailingSlashCommand = React.useCallback((ed: Editor) => {
    const { from, $from } = ed.state.selection;
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
    const match = /(\/[a-zA-ZÀ-ÿ0-9_-]{0,20})$/.exec(textBefore);
    if (match) {
      ed.chain()
        .deleteRange({ from: from - match[1]!.length, to: from })
        .run();
    }
  }, []);

  const slashItems = React.useMemo<SlashCommandItem[]>(() => {
    const base: SlashCommandItem[] = [
      {
        id: "h1",
        label: "Título 1",
        description: "Seção principal",
        run: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: "h2",
        label: "Título 2",
        description: "Subtítulo editorial",
        run: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: "h3",
        label: "Título 3",
        description: "Subseção",
        run: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: "bullet",
        label: "Lista com marcadores",
        description: "Tópicos não ordenados",
        run: (ed) => ed.chain().focus().toggleBulletList().run(),
      },
      {
        id: "ordered",
        label: "Lista numerada",
        description: "Passos ordenados",
        run: (ed) => ed.chain().focus().toggleOrderedList().run(),
      },
      {
        id: "checklist",
        label: "Checklist de tarefas",
        description: "Itens marcáveis",
        run: (ed) => ed.chain().focus().toggleTaskList().run(),
      },
      {
        id: "quote",
        label: "Bloco de citação",
        description: "Destaque textual",
        run: (ed) => ed.chain().focus().toggleBlockquote().run(),
      },
      {
        id: "code",
        label: "Bloco de código",
        description: "Trecho monoespaçado",
        run: (ed) => ed.chain().focus().toggleCodeBlock().run(),
      },
      {
        id: "table",
        label: "Tabela 3×3",
        description: "Comparação estruturada",
        run: (ed) => ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        id: "citation",
        label: "Citar fonte do workspace",
        description: "Anexa referência verificável",
        run: () => onOpenCitationPicker(),
      },
      {
        id: "internal-link",
        label: "Link interno",
        description: "Conecta a nota, fonte, documento ou conceito",
        run: () => onOpenInternalLinkPicker(),
      },
    ];

    const q = slashQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q),
    );
  }, [slashQuery, onOpenCitationPicker, onOpenInternalLinkPicker]);

  const executeSlashItem = React.useCallback(
    (item: SlashCommandItem) => {
      if (!editor) return;
      removeTrailingSlashCommand(editor);
      setSlashOpen(false);
      setSlashQuery("");
      item.run(editor);
    },
    [editor, removeTrailingSlashCommand],
  );

  // Expõe handle imperativo para inserção de citações, links, substituição por diff IA e scroll de outline
  React.useImperativeHandle(
    editorRef,
    () => ({
      insertCitation: (citation) => {
        if (!editor) return;
        editor
          .chain()
          .focus()
          .insertContent([
            { type: "vertexCitation", attrs: citation },
            { type: "text", text: " " },
          ])
          .run();
      },
      insertInternalLink: (link) => {
        if (!editor) return;
        editor
          .chain()
          .focus()
          .insertContent([
            { type: "vertexInternalLink", attrs: link },
            { type: "text", text: " " },
          ])
          .run();
      },
      replaceRange: (from, to, newText) => {
        if (!editor) return;
        // Insere estritamente texto plano (nunca interpreta HTML na saída da IA)
        editor
          .chain()
          .focus()
          .command(({ tr }) => {
            tr.insertText(newText, from, to);
            return true;
          })
          .run();
      },
      scrollToHeading: (headingIndex) => {
        const root = containerRef.current;
        if (!root) return;
        const headings = root.querySelectorAll(".ProseMirror h1, .ProseMirror h2, .ProseMirror h3");
        const target = headings[headingIndex];
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      },
      getDocJson: () => (editor ? (editor.getJSON() as TiptapDoc) : null),
    }),
    [editor],
  );

  // Navegação ao clicar em chip de citação ou link interno
  const handleContentClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const citEl = target.closest('[data-vertex-citation="true"]') as HTMLElement | null;
      if (citEl) {
        const sourceId = citEl.getAttribute("data-source-id");
        const chunkId = citEl.getAttribute("data-chunk-id");
        const page = citEl.getAttribute("data-page-start") ?? "1";
        if (sourceId) {
          const safeSourceId = encodeURIComponent(sourceId);
          const safePage = encodeURIComponent(page);
          const qs = chunkId
            ? `?chunk=${encodeURIComponent(chunkId)}&page=${safePage}`
            : `?page=${safePage}`;
          router.push(`/w/${encodeURIComponent(workspaceId)}/sources/${safeSourceId}${qs}`);
        }
        return;
      }

      const linkEl = target.closest('[data-vertex-internal-link="true"]') as HTMLElement | null;
      if (linkEl) {
        const kind = linkEl.getAttribute("data-target-kind");
        const id = linkEl.getAttribute("data-target-id");
        if (!kind || !id) return;
        const safeWs = encodeURIComponent(workspaceId);
        const safeId = encodeURIComponent(id);
        if (kind === "source") router.push(`/w/${safeWs}/sources/${safeId}`);
        else if (kind === "note") router.push(`/w/${safeWs}/notes?noteId=${safeId}`);
        else if (kind === "document") router.push(`/w/${safeWs}/documents?documentId=${safeId}`);
        else if (kind === "canvas") router.push(`/w/${safeWs}/canvas?canvasId=${safeId}`);
        else if (kind === "concept") router.push(`/w/${safeWs}/graph`);
      }
    },
    [router, workspaceId],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!slashOpen || slashItems.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSlashIndex((prev) => (prev + 1) % slashItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSlashIndex((prev) => (prev - 1 + slashItems.length) % slashItems.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = slashItems[slashIndex];
      if (item) executeSlashItem(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setSlashOpen(false);
    }
  };

  if (!editor) {
    return (
      <div className="vertex-skeleton min-h-[340px] rounded-[var(--radius-panel)] border border-border-subtle" />
    );
  }

  const words = editor.storage.characterCount?.words?.() ?? 0;
  const chars = editor.storage.characterCount?.characters?.() ?? 0;

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className="vertex-card relative flex flex-col overflow-hidden rounded-[var(--radius-panel)]"
    >
      {/* Barra de ferramentas editorial compacta e agrupada */}
      {editable ? (
        <div
          role="toolbar"
          aria-label="Formatação do editor"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-recessed/55 px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-0.5">
            <ToolbarButton
              label="Desfazer"
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!editor.can().undo()}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Refazer"
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!editor.can().redo()}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="Título 1"
              active={editor.isActive("heading", { level: 1 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              <Heading1 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Título 2"
              active={editor.isActive("heading", { level: 2 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Título 3"
              active={editor.isActive("heading", { level: 3 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            >
              <Heading3 className="h-3.5 w-3.5" />
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="Negrito"
              active={editor.isActive("bold")}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <Bold className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Itálico"
              active={editor.isActive("italic")}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Sublinhado"
              active={editor.isActive("underline")}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Destaque"
              active={editor.isActive("highlight")}
              onClick={() => editor.chain().focus().toggleHighlight().run()}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Código inline"
              active={editor.isActive("code")}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              <Code className="h-3.5 w-3.5" />
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="Lista com marcadores"
              active={editor.isActive("bulletList")}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              <List className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Lista numerada"
              active={editor.isActive("orderedList")}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Checklist"
              active={editor.isActive("taskList")}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
            >
              <CheckSquare className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Bloco de citação"
              active={editor.isActive("blockquote")}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Bloco de código"
              active={editor.isActive("codeBlock")}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              <Code2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Linha divisória"
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            >
              <Minus className="h-3.5 w-3.5" />
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="Mover bloco para cima"
              onClick={() => moveTopLevelBlock(editor, "up")}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Mover bloco para baixo"
              onClick={() => moveTopLevelBlock(editor, "down")}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </ToolbarButton>

            {mode === "document" ? (
              <>
                <ToolbarDivider />
                <ToolbarButton
                  label="Inserir tabela 3×3"
                  active={editor.isActive("table")}
                  onClick={() =>
                    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
                  }
                >
                  <TableIcon className="h-3.5 w-3.5" />
                </ToolbarButton>
                {editor.isActive("table") ? (
                  <>
                    <button
                      type="button"
                      onClick={() => editor.chain().focus().addRowAfter().run()}
                      className="rounded px-2 py-1 font-mono text-[11px] text-fg-secondary hover:bg-surface-muted hover:text-fg"
                    >
                      +Linha
                    </button>
                    <button
                      type="button"
                      onClick={() => editor.chain().focus().addColumnAfter().run()}
                      className="rounded px-2 py-1 font-mono text-[11px] text-fg-secondary hover:bg-surface-muted hover:text-fg"
                    >
                      +Coluna
                    </button>
                    <button
                      type="button"
                      onClick={() => editor.chain().focus().deleteTable().run()}
                      className="rounded px-2 py-1 font-mono text-[11px] text-danger hover:bg-danger/10"
                    >
                      Remover tabela
                    </button>
                  </>
                ) : null}
              </>
            ) : null}
          </div>

          {/* Ações semânticas de conhecimento (agrupadas à direita) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCitationPicker}
              className="vertex-btn-secondary inline-flex h-7.5 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-medium text-action"
            >
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Citar fonte</span>
            </button>

            <button
              type="button"
              onClick={onOpenInternalLinkPicker}
              className="vertex-btn-secondary inline-flex h-7.5 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-medium text-fg-secondary hover:text-fg"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Link interno</span>
            </button>

            {mode === "document" && onRequestAiSuggest ? (
              <button
                type="button"
                disabled={!currentSelection}
                title={
                  currentSelection
                    ? "Gerar sugestão revisável em diff para o trecho selecionado"
                    : "Selecione um trecho de texto para solicitar sugestão IA revisável"
                }
                onClick={() => currentSelection && onRequestAiSuggest(currentSelection)}
                className={cn(
                  "inline-flex h-7.5 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-xs font-medium transition-all duration-[var(--duration-quick)]",
                  currentSelection
                    ? "vertex-btn-primary"
                    : "border border-border-subtle bg-surface text-fg-muted opacity-55 cursor-not-allowed",
                )}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{aiSuggestAvailable ? "Sugerir melhoria (diff)" : "Sugestão IA (diff)"}</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Slash Menu acessível */}
      {slashOpen && slashItems.length > 0 ? (
        <div
          role="listbox"
          aria-label="Comandos rápidos de bloco"
          className="z-20 mx-4 mt-2 max-w-sm rounded-[var(--radius-panel)] border border-border-control bg-surface p-1.5 shadow-[var(--shadow-panel)]"
        >
          <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Inserir bloco ({slashQuery ? `/${slashQuery}` : "/"})
          </div>
          {slashItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === slashIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                executeSlashItem(item);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-left text-xs",
                idx === slashIndex
                  ? "bg-action/12 font-medium text-action"
                  : "text-fg hover:bg-surface-muted",
              )}
            >
              <span>{item.label}</span>
              <span className="text-[11px] text-fg-muted">{item.description}</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Área editável */}
      <div
        onClick={handleContentClick}
        className={cn(
          "vertex-prose min-w-0 flex-1 px-4 py-4 sm:px-7 sm:py-6",
          mode === "document" && "mx-auto w-full max-w-[74ch]",
        )}
      >
        <EditorContent editor={editor} />
      </div>

      {/* Rodapé com métricas naturais e dica */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-recessed/35 px-4 py-2 font-mono text-[11px] text-fg-muted">
        <span className="tabular-nums">
          {words} {words === 1 ? "palavra" : "palavras"} · {chars}{" "}
          {chars === 1 ? "caractere" : "caracteres"}
        </span>
        <span>
          {editable
            ? 'Digite "/" para comandos de bloco · clique em citações para abrir o leitor'
            : "Modo somente leitura"}
        </span>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-7.5 w-7.5 items-center justify-center rounded-[6px] text-fg-secondary transition-all duration-[var(--duration-quick)]",
        active
          ? "bg-surface text-action shadow-[var(--shadow-control)]"
          : "hover:bg-surface/80 hover:text-fg",
        disabled && "opacity-40 cursor-not-allowed",
      )}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-0.5 h-5 w-px bg-border-subtle" aria-hidden="true" />;
}
