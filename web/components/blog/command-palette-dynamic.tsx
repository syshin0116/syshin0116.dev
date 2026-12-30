"use client"

import dynamic from "next/dynamic"

export const CommandPaletteDynamic = dynamic(
  () => import("@/components/blog/command-palette").then((m) => m.CommandPalette),
  { ssr: false }
)
