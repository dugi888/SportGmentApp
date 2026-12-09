'use client'

import type { ClipFolder } from '@sportgment/backend/clips'
import { SizableText } from '@sportgment/ui'
import { folderTree } from '@/lib/clip-format'
import styles from './FolderTree.module.css'

type FolderTreeProps = {
  folders: readonly ClipFolder[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** Accessible name of the list, e.g. "Folders". */
  label: string
  /** Clips per folder, shown after the name. */
  counts?: Record<string, number>
}

/** The team's folders as an indented list; the selected one is marked (`aria-current`). */
export function FolderTree({ folders, selectedId, onSelect, label, counts }: FolderTreeProps) {
  const nodes = folderTree(folders)
  if (nodes.length === 0) {
    return (
      <SizableText color="color-10" size="sm">
        No folders yet.
      </SizableText>
    )
  }
  return (
    <ul className={styles.tree} aria-label={label}>
      {nodes.map((node) => (
        <li key={node.id} style={{ paddingInlineStart: `${node.depth * 16}px` }}>
          <button
            type="button"
            className={styles.item}
            aria-current={node.id === selectedId ? 'true' : undefined}
            onClick={() => onSelect(node.id)}
          >
            <span className={styles.name}>{node.name}</span>
            {counts ? <span className={styles.count}>{counts[node.id] ?? 0}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  )
}
