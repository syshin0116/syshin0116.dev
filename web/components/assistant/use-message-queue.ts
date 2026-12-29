"use client"

import { useAui, useAuiEvent, useAuiState } from "@assistant-ui/react"
import { useLangChainError, useLangChainInterrupts } from "@assistant-ui/react-langchain"
import { useCallback, useEffect, useRef, useState } from "react"
import type { AgentModel } from "@/lib/agent-model"

export const MAX_COMPOSER_CODE_UNITS = 8_000
export const MAX_COMPOSER_UTF8_BYTES = 16_000
const encoder = new TextEncoder()
export function messageFits(text: string): boolean {
  return text.length <= MAX_COMPOSER_CODE_UNITS &&
    encoder.encode(text).byteLength <= MAX_COMPOSER_UTF8_BYTES
}

type PendingMessage = { id: string; text: string }
type Batch = { items: PendingMessage[]; paused: boolean }
const RUN_SETTLE_MS = 150
const EMPTY_BATCH: Batch = { items: [], paused: false }
export type DispatchFailure = "queue-too-long" | "send-failed"

export function useMessageQueue({ ready, model, onSend, wasRejected }: { ready: boolean; model?: AgentModel; onSend: () => void; wasRejected: (error: unknown) => boolean }) {
  const aui = useAui()
  const threadId = useAuiState((s) => s.threadListItem.id)
  const running = useAuiState((s) => s.thread.isRunning)
  const error = useLangChainError()
  const interrupts = useLangChainInterrupts()
  const [acknowledgedError, setAcknowledgedError] = useState<unknown>()
  const blockedByError = Boolean(error && error !== acknowledgedError)
  const [batches, setBatches] = useState<Record<string, Batch>>({})
  const batchesRef = useRef(batches)
  const updateBatch = useCallback((id: string, update: (batch: Batch) => Batch) => {
    const next = { ...batchesRef.current, [id]: update(batchesRef.current[id] ?? EMPTY_BATCH) }
    batchesRef.current = next
    setBatches(next)
  }, [])
  const [dispatchError, setDispatchError] = useState<{ threadId: string; kind: DispatchFailure }>()
  const dispatching = useRef(new Set<string>())
  const sent = useRef(new Map<string, { items: PendingMessage[] }>())
  const runEndedAt = useRef(new Map<string, number>())
  const batch = batches[threadId] ?? EMPTY_BATCH

  useAuiEvent({ scope: "*", event: "thread.runStart" }, ({ threadId }) => {
    dispatching.current.delete(threadId)
  })
  useAuiEvent({ scope: "*", event: "thread.runEnd" }, ({ threadId }) => {
    dispatching.current.delete(threadId)
    runEndedAt.current.set(threadId, performance.now())
    updateBatch(threadId, (batch) => ({ ...batch }))
  })

  useEffect(() => {
    if (running || error) dispatching.current.delete(threadId)
  }, [error, running, threadId, updateBatch])

  useEffect(() => {
    if (!blockedByError || running) return
    const timer = setTimeout(() => {
      const latest = sent.current.get(threadId)
      if (!latest) return
      sent.current.delete(threadId)
      updateBatch(threadId, (current) => ({
        paused: true,
        items: wasRejected(error) ? [...latest.items, ...current.items] : current.items,
      }))
    }, 0)
    return () => clearTimeout(timer)
  }, [blockedByError, error, running, threadId, updateBatch, wasRejected])

  useEffect(() => {
    if (!ready || running || blockedByError || interrupts.length || batch.paused || !batch.items.length) return
    // Let the error or interrupt of a run that just ended arrive first. An idle
    // thread sends at once, so the message does not appear to vanish.
    const sinceRunEnd = performance.now() - (runEndedAt.current.get(threadId) ?? -Infinity)
    const timer = setTimeout(() => {
      if (dispatching.current.has(threadId)) return
      if (!messageFits(batch.items.map((item) => item.text).join("\n\n"))) {
        setDispatchError({ threadId, kind: "queue-too-long" })
        updateBatch(threadId, (current) => ({ ...current, paused: true }))
        return
      }
      dispatching.current.add(threadId)
      sent.current.set(threadId, { items: batch.items })
      onSend()
      aui.thread().append({
        role: "user",
        content: [{ type: "text", text: batch.items.map((item) => item.text).join("\n\n") }],
        runConfig: model ? { custom: { model } } : {},
      })
      updateBatch(threadId, (current) => ({
        ...current,
        items: current.items.filter((item) => !batch.items.includes(item)),
      }))
      void aui.threads().item({ id: threadId }).initialize().catch(() => {
        dispatching.current.delete(threadId)
        setDispatchError({ threadId, kind: "send-failed" })
        sent.current.delete(threadId)
        updateBatch(threadId, (current) => ({ paused: true, items: [...batch.items.filter((item) => !current.items.some((queued) => queued.id === item.id)), ...current.items] }))
      })
    }, Math.max(0, RUN_SETTLE_MS - sinceRunEnd))
    return () => clearTimeout(timer)
  }, [aui, batch, blockedByError, interrupts.length, model, onSend, ready, running, threadId, updateBatch])

  return {
    items: batch.items,
    paused: batch.paused || blockedByError,
    dispatchError: dispatchError?.threadId === threadId ? dispatchError.kind : undefined,
    enqueue(text: string) {
      const normalized = text.trim()
      if (!normalized) return true
      if (!messageFits([...(batchesRef.current[threadId]?.items ?? []).map((item) => item.text), normalized].join("\n\n"))) return false
      setDispatchError(undefined)
      setAcknowledgedError(error)
      updateBatch(threadId, (current) => ({
        paused: false,
        items: [...current.items, { id: crypto.randomUUID(), text: normalized }],
      }))
      return true
    },
    dismissError() {
      setDispatchError(undefined)
    },
    remove(id: string) {
      updateBatch(threadId, (current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }))
    },
    pause() {
      updateBatch(threadId, (current) => ({ ...current, paused: true }))
    },
    resume() {
      setDispatchError(undefined)
      setAcknowledgedError(error)
      updateBatch(threadId, (current) => ({ ...current, paused: false }))
    },
  }
}
