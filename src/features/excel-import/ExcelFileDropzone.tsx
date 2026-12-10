import { useId, type ReactNode, type Ref } from 'react'

type Props = {
  accept: string
  help: ReactNode
  label: string
  onSelect: (file: File) => void
  inputRef?: Ref<HTMLInputElement>
  disabled?: boolean
}

export function ExcelFileDropzone({ accept, help, label, onSelect, inputRef, disabled }: Props) {
  const inputId = useId()

  return (
    <div
      className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-primary/40 bg-bgLight/60 px-4 py-6 text-center text-xs text-surfaceDark/70"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const file = event.dataTransfer.files[0]
        if (file && !disabled) onSelect(file)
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
        disabled={disabled}
        className="mt-3"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onSelect(file)
        }}
      />
    </div>
  )
}
