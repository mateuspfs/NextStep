import { useState, useEffect } from 'react'
import { Image as ImageIcon, Trash2 } from 'lucide-react'
import ImageUploadButton from './ImageUploadButton'
import { resolveMediaUrl } from '../../services/api'

interface ImageUploadFieldProps {
  label: string
  value: string
  onChange: (url: string) => void
  uploadLabel?: string
  emptyText?: string
  shape?: 'circle' | 'square' | 'banner'
  clearLabel?: string
}

export default function ImageUploadField({
  label,
  value,
  onChange,
  uploadLabel = 'Fazer Upload',
  emptyText = 'Nenhuma imagem enviada (opcional)',
  shape = 'square',
  clearLabel = 'Remover',
}: ImageUploadFieldProps) {
  const [imgError, setImgError] = useState(false)
  const resolvedUrl = resolveMediaUrl(value)

  useEffect(() => {
    setImgError(false)
  }, [value])

  const previewBoxClass =
    shape === 'circle'
      ? 'w-16 h-16 rounded-full'
      : shape === 'banner'
      ? 'w-28 h-16 rounded-xl'
      : 'w-16 h-16 rounded-xl'

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-slate-700">{label}</label>}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-3.5">
        <div
          className={`${previewBoxClass} overflow-hidden border border-slate-200 bg-white flex items-center justify-center shrink-0 shadow-2xs`}
        >
          {resolvedUrl && !imgError ? (
            <img
              src={resolvedUrl}
              alt="Preview da imagem"
              className="w-full h-full object-cover"
              onError={() => setImgError(true)}
            />
          ) : (
            <ImageIcon className="w-6 h-6 text-slate-300" />
          )}
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
          <p className="text-xs font-semibold text-slate-800">
            {resolvedUrl && !imgError ? 'Imagem pronta para salvar' : emptyText}
          </p>
          <p className="text-[11px] text-slate-500">
            Envie um arquivo PNG, JPG, WEBP ou GIF do seu dispositivo.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
            <ImageUploadButton
              onImageUploaded={(url) => onChange(url)}
              label={resolvedUrl ? 'Trocar Imagem' : uploadLabel}
            />
            {resolvedUrl && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
