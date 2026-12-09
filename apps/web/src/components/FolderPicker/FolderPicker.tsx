'use client'

import type { ClipFolder } from '@sportgment/backend/clips'
import { Button, Input, Label, SizableText, XStack, YStack } from '@sportgment/ui'
import { useId, useState, useTransition } from 'react'
import { createFolder } from '@/app/clips/actions'
import { FolderTree } from '@/components/FolderTree'
import { folderPath } from '@/lib/clip-format'

type FolderPickerProps = {
  folders: readonly ClipFolder[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** A folder was created: add it to the list (it's also selected). */
  onCreated: (folder: ClipFolder) => void
  teamId: string
}

/** Pick a folder, or create one inside the selected folder (or at the top), right here. */
export function FolderPicker({ folders, selectedId, onSelect, onCreated, teamId }: FolderPickerProps) {
  const id = useId()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [atTop, setAtTop] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const parentId = atTop ? null : selectedId

  const create = () => {
    setError('')
    startTransition(async () => {
      const result = await createFolder({ teamId, parentId, name })
      if (!result.ok) return setError(result.error)
      onCreated(result.value)
      onSelect(result.value.id)
      setName('')
      setCreating(false)
    })
  }

  return (
    <YStack gap="2">
      <YStack maxH={220} overflowY="auto" overflowX="hidden" borderWidth={1} borderColor="border-color" rounded="sm" p="1">
        <FolderTree folders={folders} selectedId={selectedId} onSelect={onSelect} label="Folders" />
      </YStack>
      {creating ? (
        <YStack gap="2" p="3" bg="color-2" rounded="sm">
          <Label htmlFor={`${id}-folder`} m="0">
            New folder {parentId ? `inside ${folderPath(folders, parentId)}` : 'at the top level'}
          </Label>
          <Input
            id={`${id}-folder`}
            value={name}
            onChangeText={setName}
            autoFocus
            maxLength={100}
            onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
              // Enter creates the folder instead of submitting the clip form.
              if (event.key === 'Enter') {
                event.preventDefault()
                if (name.trim()) create()
              }
            }}
          />
          {selectedId ? (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={atTop}
                onChange={(e) => setAtTop(e.target.checked)}
                style={{ appearance: 'auto', width: 16, height: 16, margin: 0 }}
              />
              <SizableText size="sm">Create at the top level instead</SizableText>
            </label>
          ) : null}
          {error ? (
            <SizableText color="red-600" size="sm" role="alert">
              {error}
            </SizableText>
          ) : null}
          <XStack gap="2">
            <Button size="sm" onPress={create} disabled={pending || !name.trim()}>
              {pending ? 'Creating…' : 'Create folder'}
            </Button>
            <Button size="sm" variant="quiet" onPress={() => setCreating(false)}>
              Cancel
            </Button>
          </XStack>
        </YStack>
      ) : (
        <XStack>
          <Button size="sm" variant="outlined" onPress={() => setCreating(true)}>
            New folder
          </Button>
        </XStack>
      )}
    </YStack>
  )
}
