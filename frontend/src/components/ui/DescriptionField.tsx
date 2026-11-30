import { useState, useRef, useEffect, useCallback } from 'react'
import {
  ImagePlus,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Heading3,
  Undo2,
  Redo2,
  RemoveFormatting,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { uploadsApi, resolveMediaUrl } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import ImageFullscreenModal from './ImageFullscreenModal'

interface DescriptionFieldProps {
  value: string
  onChange: (value: string) => void
  label?: string
  placeholder?: string
  rows?: number
  required?: boolean
  className?: string
  helperText?: string
}

function buildImageFigure(url: string, alt: string): string {
  const safeSrc = resolveMediaUrl(url) || url
  const safeAlt = (alt || 'Imagem').replace(/"/g, '&quot;')
  return `<figure class="nextstep-img-block my-2.5 p-1 bg-slate-50 border border-slate-200 rounded-lg inline-block max-w-full text-center relative select-none" contenteditable="false" data-url="${url}"><img src="${safeSrc}" alt="${safeAlt}" class="max-h-64 max-w-full rounded-md object-contain mx-auto shadow-xs cursor-pointer hover:opacity-95" /><div class="mt-1 flex items-center justify-center gap-2"><button type="button" class="remove-img-btn text-[11px] text-red-600 hover:text-red-800 font-medium px-2 py-0.5 rounded hover:bg-red-50 transition-colors">Remover Imagem</button></div></figure><p><br></p>`
}

/**
 * Converte Markdown legado, texto puro ou HTML salvo para HTML visual com blocos de imagem interativos.
 */
function convertToVisualHtml(raw: string): string {
  if (!raw) return ''

  let html = raw

  // Converte Markdown ![alt](url) para figuras visuais interativas
  const mdImgRegex = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g
  html = html.replace(mdImgRegex, (_, alt, url) => buildImageFigure(url, alt))

  // Se não tiver tags HTML estruturais, quebra linhas em parágrafos
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    const lines = html.split('\n')
    html = lines.map((line) => (line.trim() ? `<p>${line}</p>` : '<p><br></p>')).join('')
    return html
  }

  // Re-encapsula <img> soltos (que foram limpos ao salvar) em <figure class="nextstep-img-block">
  // e resolve URLs relativas (/uploads/...) para a origem da API
  const temp = document.createElement('div')
  temp.innerHTML = html
  const imgs = Array.from(temp.querySelectorAll('img'))
  imgs.forEach((img) => {
    const rawSrc = img.getAttribute('src') || ''
    const resolvedSrc = resolveMediaUrl(rawSrc) || rawSrc
    img.setAttribute('src', resolvedSrc)

    if (!img.closest('figure.nextstep-img-block')) {
      const wrapper = document.createElement('div')
      wrapper.innerHTML = buildImageFigure(rawSrc, img.getAttribute('alt') || 'Imagem')
      const figure = wrapper.firstElementChild
      if (figure) {
        img.replaceWith(figure)
      }
    }
  })

  return temp.innerHTML
}

/**
 * Limpa o HTML para salvar no banco (mantendo tags <img>, <p>, <b>, <i>, <u>, <h3>, <ul>, <ol>, etc.)
 */
function cleanHtmlForSaving(rawHtml: string): string {
  if (!rawHtml) return ''

  const temp = document.createElement('div')
  temp.innerHTML = rawHtml

  // Remove scripts/iframes se existirem
  temp.querySelectorAll('script, iframe, object, embed').forEach((el) => el.remove())

  // Remove botões de "Remover Imagem" que pertencem apenas à interface do editor
  const removeButtons = temp.querySelectorAll('.remove-img-btn')
  removeButtons.forEach((btn) => btn.parentElement?.remove())

  // Transforma cada <figure class="nextstep-img-block"> em uma imagem limpa
  const figures = temp.querySelectorAll('figure.nextstep-img-block')
  figures.forEach((fig) => {
    const img = fig.querySelector('img')
    if (img) {
      const originalUrl = fig.getAttribute('data-url')
      if (originalUrl) {
        img.setAttribute('src', originalUrl)
      }
      fig.replaceWith(img)
    }
  })

  return temp.innerHTML.trim()
}

export default function DescriptionField({
  value,
  onChange,
  label,
  placeholder = 'Escreva a descrição... Você pode colar imagens (Ctrl+V), arrastar arquivos ou clicar em Inserir Imagem.',
  rows = 4,
  required = false,
  className = '',
  helperText,
}: DescriptionFieldProps) {
  const { token } = useAuth()
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null)

  const editorRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isInternalChange = useRef(false)

  // Sincroniza o valor externo apenas quando não for alteração interna
  useEffect(() => {
    if (editorRef.current && !isInternalChange.current) {
      const visualHtml = convertToVisualHtml(value || '')
      if (editorRef.current.innerHTML !== visualHtml) {
        editorRef.current.innerHTML = visualHtml
      }
    }
    isInternalChange.current = false
  }, [value])

  const notifyChange = useCallback(() => {
    if (!editorRef.current) return
    isInternalChange.current = true
    const currentHtml = editorRef.current.innerHTML
    const cleaned = cleanHtmlForSaving(currentHtml)
    onChange(cleaned)
  }, [onChange])

  // Insere um elemento HTML no local atual do cursor ou ao final
  const insertHtmlAtCursor = (html: string) => {
    const editor = editorRef.current
    if (!editor) return

    editor.focus()
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      if (editor.contains(range.commonAncestorContainer)) {
        range.deleteContents()
        const fragment = range.createContextualFragment(html)
        const lastNode = fragment.lastChild
        range.insertNode(fragment)
        if (lastNode) {
          range.setStartAfter(lastNode)
          range.collapse(true)
          selection.removeAllRanges()
          selection.addRange(range)
        }
        notifyChange()
        return
      }
    }

    editor.innerHTML += html
    notifyChange()
  }

  const handleUploadFile = async (file: File) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setUploadError('Apenas imagens JPG, PNG, WEBP ou GIF são permitidas.')
      return
    }

    setIsUploading(true)
    setUploadError(null)

    try {
      const result = await uploadsApi.uploadImage(file, token || undefined)
      const altText = file.name ? file.name.replace(/\.[^/.]+$/, '') : 'Imagem'
      const imageBlock = buildImageFigure(result.url, altText)
      insertHtmlAtCursor(imageBlock)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Falha ao enviar imagem')
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  // Intercepta colagem: faz upload se for imagem, ou cola como texto limpo para evitar HTML/estilos quebrados
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile()
          if (file) {
            e.preventDefault()
            handleUploadFile(file)
            return
          }
        }
      }
    }

    const plainText = e.clipboardData?.getData('text/plain')
    if (plainText !== undefined && plainText !== '') {
      e.preventDefault()
      document.execCommand('insertText', false, plainText)
      notifyChange()
    }
  }

  // Suporte a arrastar e soltar imagem
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      handleUploadFile(files[0])
    }
  }

  // Cliques dentro do editor (remover imagem ou zoom)
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement

    if (target.classList.contains('remove-img-btn')) {
      e.preventDefault()
      e.stopPropagation()
      const figure = target.closest('figure.nextstep-img-block')
      if (figure) {
        figure.remove()
        notifyChange()
      }
      return
    }

    if (target.tagName === 'IMG') {
      const src = (target as HTMLImageElement).src
      if (src) {
        setFullscreenImage(src)
      }
    }
  }

  // Executa comandos de formatação
  const executeCommand = (command: string, arg?: string) => {
    editorRef.current?.focus()
    document.execCommand(command, false, arg)
    notifyChange()
  }

  const minHeightStyle = { minHeight: `${Math.max(rows * 28, 110)}px` }

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}

      <div
        className={`border rounded-lg bg-white overflow-hidden transition-all shadow-xs ${
          isDragging
            ? 'border-blue-500 ring-2 ring-blue-100 bg-blue-50/20'
            : 'border-slate-200 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500'
        }`}
      >
        {/* Barra de Ferramentas */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleUploadFile(file)
              }}
            />

            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium transition-all shadow-2xs disabled:opacity-50"
              title="Inserir imagem do seu dispositivo"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                  <span>Imagem</span>
                </>
              )}
            </button>

            <span className="text-slate-300 mx-0.5">|</span>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('bold')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Negrito (Ctrl+B)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('italic')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Itálico (Ctrl+I)"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('underline')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Sublinhado (Ctrl+U)"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('formatBlock', '<h3>')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Subtítulo"
            >
              <Heading3 className="w-3.5 h-3.5" />
            </button>

            <span className="text-slate-300 mx-0.5">|</span>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('insertUnorderedList')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Lista com marcadores"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('insertOrderedList')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Lista numerada"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>

            <span className="text-slate-300 mx-0.5">|</span>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('undo')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Desfazer (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('redo')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Refazer (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeCommand('removeFormat')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 transition-colors"
              title="Limpar formatação"
            >
              <RemoveFormatting className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Cole prints (Ctrl+V) ou arraste imagens
          </span>
        </div>

        {/* Área Visual Editável */}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={notifyChange}
          onBlur={notifyChange}
          onPaste={handlePaste}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={handleEditorClick}
          style={minHeightStyle}
          data-placeholder={placeholder}
          className="p-3.5 text-sm text-slate-800 leading-relaxed outline-none focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none [&_p]:mb-1.5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-2 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5"
        />
      </div>

      {uploadError && (
        <p className="text-xs text-red-600 flex items-center gap-1 mt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {uploadError}
        </p>
      )}

      {helperText && !uploadError && (
        <p className="text-xs text-slate-500 mt-0.5">{helperText}</p>
      )}

      <ImageFullscreenModal
        url={fullscreenImage}
        onClose={() => setFullscreenImage(null)}
      />
    </div>
  )
}
