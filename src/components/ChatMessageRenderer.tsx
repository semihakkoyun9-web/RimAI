import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-sky-300/20 bg-[#040a16]/90">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[11px] text-sky-200/75">
        <span className="font-mono uppercase tracking-wider">{language || 'kod'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-sky-100 hover:bg-white/10 transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-300" />
              <span>Kopyalandı</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Kopyala</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed font-mono text-sky-50/95">
        <code>{code}</code>
      </pre>
    </div>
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
      tokens.push(
        <code
          key={key++}
          className="rounded-md border border-sky-300/25 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[12px] text-cyan-200"
        >
          {token.slice(1, -1)}
        </code>
      );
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

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const k = `${baseKey}-${idx}`;

    if (!trimmed) {
      elements.push(<div key={k} className="h-2" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={k} className="mt-2 mb-1 text-sm font-bold text-cyan-200">
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={k} className="mt-2.5 mb-1 text-[15px] font-bold text-white">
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

  return <div key={baseKey}>{elements}</div>;
}

interface ChatMessageRendererProps {
  content: string;
}

export function ChatMessageRenderer({ content }: ChatMessageRendererProps) {
  const parts: ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(renderTextSegment(content.slice(lastIndex, match.index), idx++));
    }
    parts.push(<CodeBlock key={`code-${idx++}`} language={match[1]} code={match[2].trimEnd()} />);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push(renderTextSegment(content.slice(lastIndex), idx++));
  }

  return <div className="text-sm text-white/95 break-words">{parts}</div>;
}
