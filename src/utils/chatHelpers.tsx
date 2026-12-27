import React, { useState } from 'react';
import { Copy, Check, ExternalLink, PlayCircle, BarChart2 } from 'lucide-react';
import type { PollData, MessageReplyRef } from '../services/firestoreChatService';

// Feature: Animated Ripple Effect helper
export function triggerRippleEffect(
  event: React.MouseEvent<HTMLElement> | React.PointerEvent<HTMLElement>,
  darkRipple = false,
): void {
  const button = event.currentTarget;
  if (!button) return;
  const circle = document.createElement('span');
  const rect = button.getBoundingClientRect();
  const diameter = Math.max(rect.width, rect.height, 44);
  const radius = diameter / 2;

  circle.style.width = `${diameter}px`;
  circle.style.height = `${diameter}px`;
  circle.style.left = `${(event.clientX ? event.clientX - rect.left : rect.width / 2) - radius}px`;
  circle.style.top = `${(event.clientY ? event.clientY - rect.top : rect.height / 2) - radius}px`;
  circle.classList.add('ripple-circle');
  if (darkRipple) circle.classList.add('ripple-circle-dark');

  const prev = button.querySelector('.ripple-circle');
  if (prev) prev.remove();
  button.appendChild(circle);
  window.setTimeout(() => {
    circle.remove();
  }, 560);
}

// Feature #40: Study-friendly Chat Wallpaper presets
export const CHAT_WALLPAPERS = [
  { id: 'default', name: 'الافتراضي', className: 'wallpaper-default', swatch: '#efeae2' },
  { id: 'mint', name: 'نعناع هادئ', className: 'wallpaper-mint', swatch: '#d1fae5' },
  { id: 'sand', name: 'رملي دافئ', className: 'wallpaper-sand', swatch: '#fef3c7' },
  { id: 'lavender', name: 'لافندر مريح', className: 'wallpaper-lavender', swatch: '#ede9fe' },
  { id: 'night', name: 'ليلي عميق', className: 'wallpaper-night', swatch: '#0f172a' },
] as const;

export type ChatWallpaperId = (typeof CHAT_WALLPAPERS)[number]['id'];

// Feature #15: Format Last Seen in Arabic
export function formatLastSeenArabic(isOnline?: boolean, updatedAtMs?: number): string {
  if (isOnline) return 'متصل الآن';
  if (!updatedAtMs) return 'غير متصل';
  const diffSec = Math.max(0, Math.floor((Date.now() - updatedAtMs) / 1000));
  if (diffSec < 60) return 'آخر ظهور منذ لحظات';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `آخر ظهور منذ ${diffMin} دقيقة`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `آخر ظهور منذ ${diffHr} ساعة`;
  return `آخر ظهور ${new Date(updatedAtMs).toLocaleDateString('ar-EG')}`;
}

// Feature #10: Extract YouTube video ID and general URLs safely (Zero paid API)
export function extractUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`]+/gi) || [];
  return Array.from(new Set(matches)).slice(0, 2);
}

export function getYouTubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  return m ? m[1] : null;
}

export function LinkPreviewCard({ url }: { url: string }) {
  const ytId = getYouTubeId(url);
  let domain = url;
  try {
    domain = new URL(url).hostname.replace(/^www\./, '');
  } catch {}

  if (ytId) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 block rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 hover:opacity-95 transition"
      >
        <div className="relative aspect-video max-h-40 w-full bg-slate-900 overflow-hidden">
          <img
            src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
            alt="YouTube Preview"
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
            <PlayCircle className="w-10 h-10 text-white drop-shadow-lg" />
          </div>
        </div>
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-rose-600 dark:text-rose-400 truncate">YouTube · {domain}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
        </div>
      </a>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 text-[11px] hover:bg-black/10 transition"
    >
      <div className="min-w-0 flex-1">
        <div className="font-bold text-emerald-700 dark:text-emerald-400 truncate">{domain}</div>
        <div className="opacity-70 truncate" dir="ltr">{url}</div>
      </div>
      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
    </a>
  );
}

// Feature #11 + #12 + #20: Rich Text (*bold*, _italic_, bullets, `code`, ```codeblock```, @mention, #ملخص, search highlight)
function renderInlineTokens(
  line: string,
  searchQuery?: string,
): React.ReactNode[] {
  const tokenRegex = /(\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|@[\u0600-\u06FFa-zA-Z0-9_.-]+|#ملخص|https?:\/\/[^\s<>"'`]+)/g;
  const parts = line.split(tokenRegex);

  const highlightSearch = (chunk: string, keyPrefix: string): React.ReactNode => {
    if (!searchQuery || !searchQuery.trim()) return chunk;
    const q = searchQuery.trim();
    const idx = chunk.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return chunk;
    const before = chunk.slice(0, idx);
    const match = chunk.slice(idx, idx + q.length);
    const after = chunk.slice(idx + q.length);
    return (
      <React.Fragment key={keyPrefix}>
        {before}
        <mark className="bg-amber-300 text-slate-950 rounded px-0.5">{match}</mark>
        {after}
      </React.Fragment>
    );
  };

  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <strong key={i} className="font-bold">
          {highlightSearch(part.slice(1, -1), `b-${i}`)}
        </strong>
      );
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
      return (
        <em key={i} className="italic">
          {highlightSearch(part.slice(1, -1), `i-${i}`)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-900/10 dark:bg-white/15 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('@')) {
      return (
        <span
          key={i}
          className="inline-block px-1.5 py-0.2 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold"
        >
          {part}
        </span>
      );
    }
    if (part === '#ملخص') {
      return (
        <span
          key={i}
          className="inline-block px-1.5 py-0.2 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold"
        >
          #ملخص
        </span>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-sky-600 dark:text-sky-400 break-all"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={i}>{highlightSearch(part, `t-${i}`)}</React.Fragment>;
  });
}

function CodeBlockBox({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };
  return (
    <div className="my-1.5 rounded-xl overflow-hidden border border-slate-700/60 bg-slate-900 text-slate-100 text-xs" dir="ltr">
      <div className="flex items-center justify-between px-2.5 py-1 bg-slate-800 text-[10px] text-slate-300">
        <span className="font-mono uppercase">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white transition"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
        </button>
      </div>
      <pre className="p-2.5 overflow-x-auto font-mono leading-relaxed whitespace-pre">{code}</pre>
    </div>
  );
}

export function FormattedMessageContent({
  text,
  fontSize,
  searchQuery,
}: {
  text: string;
  fontSize?: number;
  searchQuery?: string;
}) {
  if (!text) return null;
  const segments = text.split(/(```[\s\S]*?```)/g);
  const urls = extractUrls(text);

  return (
    <div className="space-y-1 select-text pr-1 py-0.5" style={fontSize ? { fontSize: `${fontSize}px` } : undefined}>
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```') && seg.length >= 6) {
          const inner = seg.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const lang = firstNewline !== -1 ? inner.slice(0, firstNewline).trim() : '';
          const code = firstNewline !== -1 ? inner.slice(firstNewline + 1) : inner;
          return <CodeBlockBox key={idx} code={code} lang={lang} />;
        }

        const lines = seg.split('\n');
        return (
          <div key={idx} className="whitespace-pre-wrap break-words leading-relaxed">
            {lines.map((line, lIdx) => {
              const trimmed = line.trimStart();
              if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pr-1">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                    <span>{renderInlineTokens(trimmed.slice(2), searchQuery)}</span>
                  </div>
                );
              }
              return (
                <React.Fragment key={lIdx}>
                  {renderInlineTokens(line, searchQuery)}
                  {lIdx < lines.length - 1 && '\n'}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}
      {urls.map((u) => (
        <LinkPreviewCard key={u} url={u} />
      ))}
    </div>
  );
}

// Feature #19: Interactive Poll Bubble Card
export function PollMessageCard({
  poll,
  myVoterId,
  onVote,
}: {
  poll: PollData;
  myVoterId: string;
  onVote: (optionId: string) => void;
}) {
  const totalVotes = poll.options.reduce(
    (sum, opt) => sum + (Array.isArray(opt.voterUids) ? opt.voterUids.length : 0),
    0,
  );

  return (
    <div className="min-w-[215px] max-w-[300px] p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
        <BarChart2 className="w-4 h-4 shrink-0" />
        <span>{poll.question}</span>
      </div>
      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const voters = Array.isArray(opt.voterUids) ? opt.voterUids : [];
          const hasVoted = voters.includes(myVoterId);
          const pct = totalVotes > 0 ? Math.round((voters.length / totalVotes) * 100) : 0;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={(e) => {
                triggerRippleEffect(e, true);
                onVote(opt.id);
              }}
              className={`ripple-btn relative w-full text-right rounded-lg border px-2.5 py-1.5 overflow-hidden transition ${
                hasVoted
                  ? 'border-emerald-500 bg-emerald-500/15 font-bold'
                  : 'border-black/10 dark:border-white/15 bg-white/70 dark:bg-slate-800/70 hover:bg-emerald-500/10'
              }`}
            >
              <div
                className="absolute inset-y-0 right-0 bg-emerald-500/20 transition-all duration-300 pointer-events-none"
                style={{ width: `${pct}%` }}
              />
              <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{opt.text}</span>
                <span className="text-[10px] opacity-80 shrink-0">
                  {pct}% ({voters.length})
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="text-[10px] opacity-65 flex items-center justify-between">
        <span>إجمالي الأصوات: {totalVotes}</span>
        <span>{poll.allowMultiple ? 'اختيار متعدد' : 'صوت واحد'}</span>
      </div>
    </div>
  );
}

// Feature #46: Export Chat or Summaries as TXT & Print PDF
export function exportChatAsTxt(
  title: string,
  messages: { senderName?: string; sender: 'me' | 'them'; text: string; timestamp: string }[],
  filenamePrefix = 'chat',
): void {
  const header = `=== ${title} ===\nتاريخ التصدير: ${new Date().toLocaleString('ar-EG')}\nعدد الرسائل: ${messages.length}\n\n`;
  const body = messages
    .map((m) => `[${m.timestamp}] ${m.sender === 'me' ? 'أنا' : m.senderName || title}: ${m.text}`)
    .join('\n\n');
  const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}_${Date.now()}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function printChatOrSummaryPdf(
  title: string,
  messages: { senderName?: string; sender: 'me' | 'them'; text: string; timestamp: string }[],
): void {
  const htmlRows = messages
    .map(
      (m) => `
      <div style="margin-bottom:10px;padding:8px 12px;border-radius:8px;border:1px solid #e5e7eb;background:${
        m.sender === 'me' ? '#ecfdf5' : '#f8fafc'
      }">
        <div style="font-size:11px;color:#059669;font-weight:bold;margin-bottom:4px;">
          ${m.sender === 'me' ? 'أنا' : (m.senderName || title).replace(/</g, '&lt;')} · ${m.timestamp}
        </div>
        <div style="font-size:13px;white-space:pre-wrap;line-height:1.6;">${(m.text || '')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</div>
      </div>`,
    )
    .join('');

  const printWin = window.open('', '_blank', 'width=820,height=650');
  if (!printWin) {
    window.print();
    return;
  }
  printWin.document.write(`<!DOCTYPE html>
  <html lang="ar" dir="rtl">
    <head>
      <meta charset="utf-8" />
      <title>${title.replace(/</g, '&lt;')}</title>
      <style>body{font-family:Cairo,Tahoma,sans-serif;padding:24px;color:#111827;} h1{font-size:18px;border-bottom:2px solid #059669;padding-bottom:8px;}</style>
    </head>
    <body>
      <h1>${title.replace(/</g, '&lt;')}</h1>
      <p style="font-size:12px;color:#6b7280;">تاريخ الطباعة: ${new Date().toLocaleString('ar-EG')}</p>
      ${htmlRows}
      <script>window.onload=function(){window.print();}</script>
    </body>
  </html>`);
  printWin.document.close();
}

// Feature #49 + #3 (Bluetooth + Offline-First Persistent Queue)
export interface PendingOfflineMessage {
  messageId: string;
  contactId: string;
  isGroup: boolean;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document';
  channel?: string;
  replyTo?: MessageReplyRef;
  pollJson?: string;
  mentions?: string[];
  origin: 'offline' | 'bluetooth';
  createdAtMs: number;
}

const PENDING_QUEUE_KEY = 'bt_wa_pending_queue';

export function getPendingOfflineQueue(): PendingOfflineMessage[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as PendingOfflineMessage[]) : [];
  } catch {
    return [];
  }
}

export function enqueuePendingOfflineMessage(item: PendingOfflineMessage): PendingOfflineMessage[] {
  const queue = getPendingOfflineQueue();
  if (queue.some((q) => q.messageId === item.messageId)) return queue;
  const next = [...queue, item].slice(-250);
  try {
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function removePendingOfflineMessages(syncedIds: string[]): PendingOfflineMessage[] {
  const set = new Set(syncedIds);
  const next = getPendingOfflineQueue().filter((q) => !set.has(q.messageId));
  try {
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}
