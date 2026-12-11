// A document URI granted by the phone's system picker, not by a remote path lookup.
export interface PickedFile {
  uri: string
  name: string
  size: number
}
export interface PendingFile {
  name: string
  read(): Uint8Array
}
