'use client'

import type { Resource } from '@sportgment/backend'
import { Paragraph } from '@sportgment/ui'
import { resourceInfo } from '@/lib/permissions'
import styles from './PermissionTable.module.css'

type PermissionTableProps = {
  /** Column headings, e.g. one per role, or just "You". */
  columns: readonly { key: string; label: string }[]
  /** One row per resource: a CRUD cell per column. */
  rows: readonly { resource: Resource; cells: Readonly<Record<string, string>> }[]
  caption: string
}

/**
 * A permission matrix: resources down, roles across, cells in the CRUD notation of
 * docu/explanations/authorization.md. Scrolls sideways inside its own box on narrow screens.
 */
export function PermissionTable({ columns, rows, caption }: PermissionTableProps) {
  return (
    <div className={styles.wrap}>
      <Paragraph color="color-10" size="sm" mb="3">
        C create, R read, U update and D delete any record. Lowercase letters mean only your own records,
        and a dash means no access.
      </Paragraph>
      <div className={styles.scroll} role="region" aria-label={caption} tabIndex={0}>
        <table className={styles.table}>
          <caption className={styles.caption}>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Resource</th>
              {columns.map((column) => (
                <th key={column.key} scope="col" className={styles.cellHead}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ resource, cells }) => (
              <tr key={resource}>
                <th scope="row">
                  <span className={styles.resource}>{resourceInfo[resource].label}</span>
                  <span className={styles.covers}>{resourceInfo[resource].covers}</span>
                </th>
                {columns.map((column) => {
                  const cell = cells[column.key] ?? '-'
                  return (
                    <td key={column.key} className={cell === '-' ? styles.none : styles.grant}>
                      {cell}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
