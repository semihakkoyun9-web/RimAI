import { useState, type ReactNode } from 'react';
import { Check, Copy, FileText, Terminal } from 'lucide-react';

interface CopyableBlockProps {
  language: string;
  content: string;
}

const TEXT_BLOCK_LANGS = new Set(['prompt', 'metin', 'text', 'txt', 'taslak', 'mesaj', 'quote']);

function highlightCodeLine(line: string, lineIdx: number): ReactNode {
  const tokenRegex =
    /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:def|class|return|import|from|as|if|elif|else|for|while|try|except|finally|with|in|not|and|or|pass|break|continue|lambda|yield|async|await|const|let|var|function|export|default|interface|type|extends|implements|new|this|throw|catch|switch|case|true|false|null|undefined|None|True|False|print|console)\b|\b\d+(?:\.\d+)?\b)/g;

  const nodes: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = tokenRegex.exec(line)) !== null) {
    if (m.index > last) {
      nodes.push(line.slice(last, m.index));
    }
    const tok = m[0];
    if (tok.startsWith('#') || tok.startsWith('//')) {
      nodes.push(
        <span key={`${lineIdx}-${k++}`} className="text-slate-400 italic">
          {tok}
        </span>
      );
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      nodes.push(
        <span key={`${lineIdx}-${k++}`} className="text-emerald-300">
          {tok}
        </span>
      );
    } else if (/^\d/.test(tok)) {
      nodes.push(
        <span key={`${lineIdx}-${k++}`} className="text-amber-300">
          {tok}
        </span>
      );
    } else {
      nodes.push(
        <span key={`${lineIdx}-${k++}`} className="text-cyan-300 font-semibold">
          {tok}
        </span>
      );
    }
    last = m.index + tok.length;
  }

  if (last < line.length) {
    nodes.push(line.slice(last));
  }
  return (
    <span key={lineIdx}>
      {nodes}
      {'\n'}
    </span>
  );
}

function CopyableBlock({ language, content }: CopyableBlockProps) {
  const [copied, setCopied] = useState(false);
  const langKey = (language || '').trim().toLowerCase();
  const isTextPrompt = TEXT_BLOCK_LANGS.has(langKey);
  const label = isTextPrompt
    ? langKey === 'prompt'
      ? 'PROMPT'
      : 'METİN'
    : (language || 'KOD').toUpperCase();

  const handleCopy = () => {
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-sky-300/25 bg-[#040a16]/90 shadow-[0_6px_20px_rgba(0,0,0,0.3)]">
      {/* Top label bar */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-sky-200/80">
        <span className="inline-flex items-center gap-1.5">
          {isTextPrompt ? (
            <FileText className="h-3.5 w-3.5 text-cyan-300" />
          ) : (
            <Terminal className="h-3.5 w-3.5 text-sky-300" />
          )}
          <span>{label}</span>
        </span>
      </div>

      {/* Block content */}
      {isTextPrompt ? (
        <div className="whitespace-pre-wrap px-4 py-3 text-[13.5px] leading-relaxed text-sky-50/95">
          {content}
        </div>
      ) : (
        <pre className="overflow-x-auto px-4 py-3 text-xs leading-relaxed font-mono text-sky-50/95">
          <code>{content.split('\n').map((line, i) => highlightCodeLine(line, i))}</code>
        </pre>
      )}

      {/* Bottom Copy Footer Bar */}
      <div className="flex items-center justify-end border-t border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
            copied
              ? 'border-emerald-300/45 bg-emerald-400/20 text-emerald-200'
              : 'border-sky-300/30 bg-sky-400/15 text-sky-100 hover:bg-sky-400/28'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Kopyalandı</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Kopyala</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function InlineCodeChip({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(code).catch(() => {});
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      }}
      title="Tıkla ve kopyala"
      className="inline-flex items-center gap-1 rounded-md border border-sky-300/25 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[12px] text-cyan-200 hover:bg-sky-400/25 transition-colors align-baseline"
    >
      <span>{code}</span>
      {copied && <Check className="h-3 w-3 text-emerald-300" />}
    </button>
  );
}

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(<InlineCodeChip key={key++} code={token.slice(1, -1)} />);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-sky-100">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function renderTextSegment(segment: string, baseKey: number): ReactNode {
  const lines = segment.split('\n');
  const elements: ReactNode[] = [];
  let quoteBuffer: string[] = [];

  const flushQuotes = (keySuffix: string) => {
    if (quoteBuffer.length > 0) {
      elements.push(
        <CopyableBlock
          key={`quote-${baseKey}-${keySuffix}`}
          language="metin"
          content={quoteBuffer.join('\n').trim()}
        />
      );
      quoteBuffer = [];
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const k = `${baseKey}-${idx}`;

    if (trimmed.startsWith('> ')) {
      quoteBuffer.push(trimmed.slice(2));
      return;
    }
    flushQuotes(String(idx));

    if (!trimmed) {
      elements.push(<div key={k} className="h-2" />);
      return;
    }

    if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={k} className="my-2.5 border-white/10" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={k} className="mt-2.5 mb-1 text-sm font-bold text-cyan-200">
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={k} className="mt-3 mb-1 text-[15px] font-bold text-white">
          {renderInlineFormatting(trimmed.slice(3))}
        </h3>
      );
      return;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      elements.push(
        <div key={k} className="flex items-start gap-2 pl-1 my-0.5">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />
          <span className="flex-1">{renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}</span>
        </div>
      );
      return;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      elements.push(
        <div key={k} className="flex items-start gap-2 pl-1 my-0.5">
          <span className="shrink-0 font-semibold text-cyan-300">{numMatch[1]}.</span>
          <span className="flex-1">{renderInlineFormatting(numMatch[2])}</span>
        </div>
      );
      return;
    }

    elements.push(
      <p key={k} className="my-0.5 leading-relaxed">
        {renderInlineFormatting(line)}
      </p>
    );
  });

  flushQuotes('end');
  return <div key={baseKey}>{elements}</div>;
}

interface ChatMessageRendererProps {
  content: string;
}

export function ChatMessageRenderer({ content }: ChatMessageRendererProps) {
  const parts: ReactNode[] = [];
  // Matches both closed ```lang\n...``` blocks AND open streaming ```lang\n... blocks
  const fenceRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)(?:```|$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(renderTextSegment(content.slice(lastIndex, match.index), idx++));
    }
    const lang = match[1] || 'kod';
    const body = match[2].replace(/\n$/, '');
    parts.push(<CopyableBlock key={`blk-${idx++}`} language={lang} content={body} />);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push(renderTextSegment(content.slice(lastIndex), idx++));
  }

  return <div className="text-sm text-white/95 break-words">{parts}</div>;
}
