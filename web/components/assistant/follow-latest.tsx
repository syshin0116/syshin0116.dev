"use client"

import { useAuiState, useThreadViewportStore } from "@assistant-ui/react"
import { useEffect, useRef, type RefObject } from "react"

const NEAR_BOTTOM_PX = 48
const USER_INPUT_MS = 150
const SETTLE_MS = 250

/**
 * assistant-ui stops following a running answer after any upward scroll or an
 * opened tool, and resumes only at the exact bottom. New tool rows keep moving
 * that bottom away, so resume after a small nudge or once the tool is closed.
 */
export function FollowLatest({ viewportRef }: { viewportRef: RefObject<HTMLDivElement | null> }) {
  const store = useThreadViewportStore()
  const running = useAuiState((state) => state.thread.isRunning)
  const resumeOnClose = useRef(false)

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !running) return
    resumeOnClose.current = false
    let inputAt = 0
    let settle: ReturnType<typeof setTimeout> | undefined
    const follow = () => store.getState().scrollToBottom({ behavior: "instant" })
    const onInput = () => { inputAt = performance.now() }
    const onScroll = () => {
      if (performance.now() - inputAt > USER_INPUT_MS) return
      clearTimeout(settle)
      const gap = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
      if (gap > NEAR_BOTTOM_PX) {
        resumeOnClose.current = false
        return
      }
      settle = setTimeout(() => {
        if (!viewport.querySelector("[data-message-id] details[open]")) follow()
      }, SETTLE_MS)
    }
    const onClick = (event: MouseEvent) => {
      const details = event.target instanceof Element ? event.target.closest("summary")?.parentElement : null
      if (details instanceof HTMLDetailsElement && !details.open && store.getState().isAtBottom) resumeOnClose.current = true
    }
    const onToggle = () => {
      if (!resumeOnClose.current || viewport.querySelector("[data-message-id] details[open]")) return
      resumeOnClose.current = false
      follow()
    }
    const inputs = ["wheel", "touchmove", "keydown"] as const
    for (const input of inputs) viewport.addEventListener(input, onInput, { passive: true })
    viewport.addEventListener("scroll", onScroll, { passive: true })
    viewport.addEventListener("click", onClick, true)
    viewport.addEventListener("toggle", onToggle, true)
    return () => {
      clearTimeout(settle)
      for (const input of inputs) viewport.removeEventListener(input, onInput)
      viewport.removeEventListener("scroll", onScroll)
      viewport.removeEventListener("click", onClick, true)
      viewport.removeEventListener("toggle", onToggle, true)
    }
  }, [running, store, viewportRef])

  return null
}
