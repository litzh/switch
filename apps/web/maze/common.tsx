import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, X } from 'lucide-react'

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        // Escape 只关闭当前层，保留下层的分析或回放。
        event.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-content">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function CopyButton({
  text,
  label,
  iconOnly,
}: {
  text: string
  label: string
  iconOnly?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (copied) {
      const t = setTimeout(() => setCopied(false), 1600)
      return () => clearTimeout(t)
    }
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setManual(true)
    }
  }
  return (
    <>
      <button
        className={iconOnly ? 'icon mini' : 'btn'}
        disabled={!text}
        aria-label={label}
        title={label}
        onClick={copy}
      >
        {copied ? <Check /> : <Copy />}
        {!iconOnly && (copied ? '已复制' : label)}
      </button>
      {manual && (
        <Dialog title="请手动复制" close={() => setManual(false)}>
          <textarea
            aria-label="复制内容"
            readOnly
            rows={8}
            value={text}
            onFocus={(e) => e.target.select()}
          />
        </Dialog>
      )}
    </>
  )
}

export function download(name: string, text: string | Blob) {
  const url = URL.createObjectURL(
    text instanceof Blob
      ? text
      : new Blob([text], {
          type: name.endsWith('.json') ? 'application/json' : 'text/plain;charset=utf-8',
        }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

export const numberTag = (n: number) => String(n).padStart(2, '0')

let audio: AudioContext | undefined
export function tone(kind: 'step' | 'toggle' | 'won' | 'block') {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  const ctx = audio
  if (ctx.state === 'suspended') void ctx.resume()
  const notes = { step: [310], toggle: [540, 760], won: [523, 659, 784, 1047], block: [130] }[kind]
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const start = ctx.currentTime + i * 0.085
    osc.frequency.value = f
    osc.type = 'sine'
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.07, start + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + (kind === 'step' ? 0.085 : 0.23))
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.25)
  })
}
