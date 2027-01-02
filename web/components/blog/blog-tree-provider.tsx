"use client"

import { createContext, useContext } from "react"
import fileTree from "@/.generated/file-tree.json"
import type { FileTreeNode } from "nuartz"

// Imported on the client so the tree ships once as a cached script. Passed from the
// server layout, it was written into the HTML and RSC payload of every blog page.
const tree = fileTree as unknown as FileTreeNode[]

const BlogTreeContext = createContext<FileTreeNode[]>([])

export function BlogTreeProvider({ children }: { children: React.ReactNode }) {
  return (
    <BlogTreeContext.Provider value={tree}>
      {children}
    </BlogTreeContext.Provider>
  )
}

export function useBlogTree() {
  return useContext(BlogTreeContext)
}
