import type { DocumentPickerAsset } from 'expo-document-picker'
import { getDocumentAsync } from 'expo-document-picker'
import { File } from 'expo-file-system'
import { MAX_ATTACHMENT_BYTES, MAX_CHAT_FILES } from '@antumi/protocol'
import { t } from './i18n'

export type PickedFile = { name: string; size: number; uri: string }
export type PendingFile = { name: string; read(): Promise<Uint8Array> }

export async function pickFile(count: number): Promise<PickedFile | null> {
  if (count >= MAX_CHAT_FILES) throw new Error(t('draftFilesFull', { count: MAX_CHAT_FILES }))
  const result = await getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true })
  const asset: DocumentPickerAsset | undefined = result.canceled ? undefined : result.assets[0]
  if (!asset) return null
  const size = asset.size ?? new File(asset.uri).size
  if (size > MAX_ATTACHMENT_BYTES) throw new Error(t('fileTooLarge'))
  if (size <= 0) throw new Error(t('fileUnreadable'))
  return { name: asset.name, size, uri: asset.uri }
}

export async function readPickedFile(file: PickedFile): Promise<Uint8Array> {
  const source = new File(file.uri)
  if (source.size <= 0 || source.size > MAX_ATTACHMENT_BYTES) throw new Error(t(source.size > MAX_ATTACHMENT_BYTES ? 'fileTooLarge' : 'fileUnreadable'))
  const bytes = await source.bytes()
  if (bytes.byteLength <= 0 || bytes.byteLength > MAX_ATTACHMENT_BYTES) throw new Error(t(bytes.byteLength > MAX_ATTACHMENT_BYTES ? 'fileTooLarge' : 'fileUnreadable'))
  return bytes
}
