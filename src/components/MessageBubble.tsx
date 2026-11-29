import { AlertTriangle, ChevronDown, LoaderCircle, RotateCw, Sparkles, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { JsonRecord, Message, ToolExecution } from '../types'
import { CopyButton } from './CopyButton'
import { MessageContent } from './MessageContent'

const TOOL_STATUS: Record<ToolExecution['status'], { label: string; dot: string }> = {
  running: { label: 'Running', dot: 'bg-accent-soft' },
  completed: { label: 'Completed', dot: 'bg-live' },
  failed: { label: 'Failed', dot: 'bg-red-400' },
  cancelled: { label: 'Cancelled', dot: 'bg-amber-400' },
}

const MESSAGE_STATUS: Record<Exclude<Message['status'], 'complete'>, { label: string; tone: string }> = {
  streaming: { label: 'streaming', tone: 'text-accent-soft' },
  stopped: { label: 'stopped', tone: 'text-amber-300' },
  error: { label: 'failed', tone: 'text-red-400' },
}

function formatJson(value: JsonRecord | undefined): string {
  return value ? JSON.stringify(value, null, 2) : ''
}

function RetryButton({
  onRetry,
  label,
  ariaLabel,
}: {
  onRetry: () => void
  label: string
  ariaLabel: string
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-500/35 bg-red-500/10 px-2 py-1 font-mono text-[10.5px] font-medium text-red-300 transition hover:bg-red-500/20 active:translate-y-px"
    >
      <RotateCw className="size-3" aria-hidden="true" />
      {label}
    </button>
  )
}

function ToolExecutionCard({ tool, onRetry }: { tool: ToolExecution; onRetry?: () => void }) {
  // The card mounts during `tool_start`, so it opens for the running state and
  // stays open once the payload settles. `setIsOpen` only comes from the toggle.
  const [isOpen, setIsOpen] = useState(tool.status === 'running')
  const status = TOOL_STATUS[tool.status]
  const isRunning = tool.status === 'running'
  const isUnsettled = tool.status === 'failed' || tool.status === 'cancelled'
  const inputJson = formatJson(tool.input)
  const outputJson = formatJson(tool.output)

  return (
    <div
      className={`mt-2 overflow-hidden rounded-xl border bg-void/50 ${
        isUnsettled ? 'border-red-500/30' : 'border-line'
      }`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-raised/60"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md border border-line bg-raised">
          {isRunning ? (
            <LoaderCircle className="size-3 animate-spin text-accent-soft" aria-hidden="true" />
          ) : isUnsettled ? (
            <AlertTriangle className="size-3 text-red-400" aria-hidden="true" />
          ) : (
            <Wrench className="size-3 text-accent-soft" aria-hidden="true" />
          )}
        </span>

        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-ink-dim">
          Action: <span className="text-ink-soft">{tool.action}</span>
        </span>

        <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10px] text-ink-soft">
          <span className={`size-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
          {status.label}
        </span>

        <span className="shrink-0 font-mono text-[10px] text-ink-dim">
          {isRunning ? '…' : `${tool.durationMs}ms`}
        </span>

        <ChevronDown
          className={`size-3.5 shrink-0 text-ink-dim transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isUnsettled && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-500/20 bg-red-500/[0.06] px-3 py-2">
          <p
            role="status"
            className="flex min-w-0 items-center gap-1.5 text-[11px] leading-relaxed text-ink-soft"
          >
            <AlertTriangle className="size-3 shrink-0 text-red-400" aria-hidden="true" />
            <span className="min-w-0">
              {tool.status === 'failed'
                ? 'This tool did not return a result — no artifact was written.'
                : 'This tool was cancelled before it returned a result.'}
            </span>
          </p>
          {onRetry && (
            <RetryButton
              onRetry={onRetry}
              label="Retry turn"
              ariaLabel={`Retry the turn that ran ${tool.action}`}
            />
          )}
        </div>
      )}

      {isOpen && (
        <div className="space-y-2.5 border-t border-line bg-black/25 px-3 py-3">
          {tool.summary && (
            <p className="text-[11.5px] leading-relaxed text-ink-soft">{tool.summary}</p>
          )}

          {inputJson && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-dim">input</p>
                <CopyButton value={inputJson} label="Copy tool input" />
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-line/70 bg-void/80 p-2 font-mono text-[10.5px] leading-relaxed text-ink-dim">
                {inputJson}
              </pre>
            </div>
          )}

          {outputJson && (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-dim">
                  output
                </p>
                <CopyButton value={outputJson} label="Copy tool output" />
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-line/70 bg-void/80 p-2 font-mono text-[10.5px] leading-relaxed text-live/80">
                {outputJson}
              </pre>
            </div>
          )}

          {!inputJson && !outputJson && isRunning && (
            <p className="flex items-center gap-2 font-mono text-[10.5px] text-ink-dim">
              <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
              awaiting tool result…
            </p>
          )}

          {!inputJson && !outputJson && !isRunning && !isUnsettled && !tool.summary && (
            <p className="font-mono text-[10.5px] text-ink-dim">
              No payload was captured for this action.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function MessageBubble({
  message,
  onRetry,
}: {
  message: Message
  /** Present when the caller supports replaying the prompt. */
  onRetry?: () => void
}) {
  if (message.role === 'user') {
    return (
      <li className="flex justify-end animate-fade-up">
        <div className="max-w-[88%] sm:max-w-[78%]">
          <div className="flex items-center justify-end gap-2 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-dim">
              You
            </span>
            <span className="font-mono text-[10px] text-ink-dim/70">{message.timestamp}</span>
          </div>
          <div className="whitespace-pre-line break-words rounded-2xl rounded-br-md border border-accent/25 bg-accent-deep/70 px-4 py-3 text-[13.5px] leading-relaxed text-ink">
            {message.content}
          </div>
        </div>
      </li>
    )
  }

  const statusMeta = message.status === 'complete' ? null : MESSAGE_STATUS[message.status]
  const isEmpty = message.content.trim() === ''
  const isUnsettled = message.status === 'error' || message.status === 'stopped'

  return (
    <li className="flex gap-3 animate-fade-up">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-raised">
        <Sparkles className="size-4 text-accent-soft" aria-hidden="true" />
      </span>

      <div className="min-w-0 max-w-full flex-1">
        <div className="flex items-center gap-2 pb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Orchion Agent
          </span>
          <span className="size-1 rounded-full bg-ink-dim/50" aria-hidden="true" />
          <span className="font-mono text-[10px] text-ink-dim/70">{message.timestamp}</span>

          {statusMeta && (
            <span className={`flex items-center gap-1 font-mono text-[10px] ${statusMeta.tone}`}>
              {message.status === 'streaming' && (
                <span
                  className="inline-block h-2.5 w-[2px] bg-accent-soft motion-safe:animate-caret"
                  aria-hidden="true"
                />
              )}
              {statusMeta.label}
            </span>
          )}

          {!isEmpty && (
            <CopyButton value={message.content} label="Copy reply" className="ml-auto -my-1" />
          )}
        </div>

        <div className="rounded-2xl rounded-tl-md border border-line bg-panel px-4 py-3 text-[13.5px] leading-relaxed text-ink-soft">
          {isEmpty ? (
            <span className="text-[12.5px] italic text-ink-dim">
              {message.status === 'stopped'
                ? 'Generation stopped before any text arrived.'
                : message.status === 'error'
                  ? 'The stream failed before any text arrived.'
                  : 'Working…'}
            </span>
          ) : (
            <MessageContent content={message.content} />
          )}
        </div>

        {isUnsettled && (
          <div
            className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
              message.status === 'error'
                ? 'border-red-500/30 bg-red-500/[0.06]'
                : 'border-amber-400/25 bg-amber-400/[0.06]'
            }`}
          >
            <p role="status" className="min-w-0 text-[11.5px] leading-relaxed text-ink-dim">
              {message.status === 'error'
                ? 'This reply did not finish. Your prompt is still in the thread, so you can replay it.'
                : 'You stopped this reply. Replay it to get a complete answer.'}
            </p>
            {onRetry && (
              <RetryButton
                onRetry={onRetry}
                label={message.status === 'error' ? 'Retry reply' : 'Replay prompt'}
                ariaLabel={
                  message.status === 'error' ? 'Retry this failed reply' : 'Replay this stopped prompt'
                }
              />
            )}
          </div>
        )}

        {/* Only a turn that never settled may offer a card-level retry: retiring a
            failed tool inside a completed turn would delete that turn's answer. */}
        {message.tool && (
          <ToolExecutionCard tool={message.tool} onRetry={isUnsettled ? onRetry : undefined} />
        )}
      </div>
    </li>
  )
}
