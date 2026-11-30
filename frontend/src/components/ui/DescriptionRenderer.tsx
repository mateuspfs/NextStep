import { useState } from 'react'
import ImageFullscreenModal from './ImageFullscreenModal'
import { resolveMediaUrl } from '../../services/api'

interface DescriptionRendererProps {
  content?: string
  className?: string
  clampLines?: number
}

const CLAMP_CLASSES: Record<number, string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
  6: 'line-clamp-6',
}

function sanitizeHtml(rawHtml: string): string {
  const resolved = rawHtml.replace(
    /src="(\/uploads\/[^"]+)"/gi,
    (_match, relPath: string) => `src="${resolveMediaUrl(relPath)}"`
  )

  if (typeof document === 'undefined') return resolved

  const temp = document.createElement('div')
  temp.innerHTML = resolved

  // Remove elementos perigosos
  temp.querySelectorAll('script, iframe, object, embed, form, style').forEach((el) => el.remove())

  // Remove atributos inline on* e URLs javascript:
  const allElements = temp.querySelectorAll('*')
  allElements.forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase()
      const val = attr.value.trim().toLowerCase()
      if (name.startsWith('on') || val.startsWith('javascript:')) {
        el.removeAttribute(attr.name)
      }
    })
  })

  return temp.innerHTML
}

export default function DescriptionRenderer({
  content = '',
  className = '',
  clampLines,
}: DescriptionRendererProps) {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)

  if (!content) {
    return null
  }

  const clampClass = clampLines ? CLAMP_CLASSES[clampLines] || 'line-clamp-3' : ''

  // Se o conteúdo for HTML
  const isHtml = /<[a-z][\s\S]*>/i.test(content)

  if (isHtml) {
    const safeHtml = sanitizeHtml(content)
    return (
      <>
        <div
          className={`prose prose-sm max-w-none text-slate-700 leading-relaxed [&_img]:rounded-lg [&_img]:shadow-xs [&_img]:max-w-full [&_img]:h-auto [&_img]:object-contain [&_img]:cursor-zoom-in [&_img]:my-3 hover:[&_img]:opacity-95 ${clampClass} ${className}`}
          dangerouslySetInnerHTML={{ __html: safeHtml }}
          onClick={(e) => {
            const target = e.target as HTMLElement
            if (target.tagName === 'IMG') {
              const src = (target as HTMLImageElement).src
              if (src) setZoomedImage(src)
            }
          }}
        />

        <ImageFullscreenModal
          url={zoomedImage}
          onClose={() => setZoomedImage(null)}
        />
      </>
    )
  }

  // Fallback para Markdown legado
  const renderFormattedText = (rawText: string) => {
    const imageRegex = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g
    const parts: (string | { type: 'image'; alt: string; url: string })[] = []
    let lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = imageRegex.exec(rawText)) !== null) {
      if (match.index > lastIndex) {
        parts.push(rawText.substring(lastIndex, match.index))
      }
      parts.push({
        type: 'image',
        alt: match[1] || 'Imagem descritiva',
        url: match[2],
      })
      lastIndex = imageRegex.lastIndex
    }

    if (lastIndex < rawText.length) {
      parts.push(rawText.substring(lastIndex))
    }

    return parts.map((part, index) => {
      if (typeof part === 'string') {
        return (
          <span key={`txt-${index}`} className="whitespace-pre-line">
            {part}
          </span>
        )
      }

      const resolvedSrc = resolveMediaUrl(part.url)
      return (
        <figure key={`img-${index}`} className="my-3 block">
          <img
            src={resolvedSrc}
            alt={part.alt}
            loading="lazy"
            onClick={() => setZoomedImage(resolvedSrc)}
            className="max-h-96 max-w-full rounded-lg border border-slate-200 shadow-sm object-contain cursor-zoom-in hover:opacity-95 transition-all bg-slate-50"
          />
          {part.alt && part.alt !== 'Imagem' && (
            <figcaption className="text-xs text-slate-500 mt-1 italic">
              {part.alt}
            </figcaption>
          )}
        </figure>
      )
    })
  }

  return (
    <>
      <div className={`text-slate-700 leading-relaxed text-sm ${clampClass} ${className}`}>
        {renderFormattedText(content)}
      </div>

      <ImageFullscreenModal
        url={zoomedImage}
        onClose={() => setZoomedImage(null)}
      />
    </>
  )
}
