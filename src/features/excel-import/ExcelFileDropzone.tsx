import { useId, type ReactNode, type Ref } from 'react'

type Props = {
  accept: string
  help: ReactNode
  label: string
  inputRef?: Ref<HTMLInputElement>
  disabled?: boolean
} & ({ multiple: true; onSelect: (files: File[]) => void }
  | { multiple?: false; onSelect: (file: File) => void })

export function ExcelFileDropzone(props: Props) {
  const { accept, help, label, inputRef, disabled, multiple } = props
  const inputId = useId()

  function select(files: FileList | null) {
    if (disabled || !files?.length) return
    if (props.multiple) props.onSelect(Array.from(files))
    else props.onSelect(files[0])
  }

  return (
    <div
      className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-primary/40 bg-bgLight/60 px-4 py-6 text-center text-xs text-surfaceDark/70"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        select(event.dataTransfer.files)
      }}
    >
      <label htmlFor={inputId} className="cursor-pointer font-medium text-surfaceDark">
        ลากไฟล์มาวาง หรือคลิกเพื่อเลือกไฟล์
      </label>
      <p className="text-[11px] text-surfaceDark/70">{help}</p>
      <input
        id={inputId}
        aria-label={label}
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className={multiple ? 'sr-only peer' : 'mt-3'}
        onChange={(event) => {
          select(event.target.files)
          if (multiple) event.target.value = ''
        }}
      />
    </div>
  )
}
