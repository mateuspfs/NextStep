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

function buildImageFigure(url: string, alt: string, width = '100%'): string {
  const safeSrc = resolveMediaUrl(url) || url
  const safeAlt = (alt || 'Imagem').replace(/"/g, '&quot;')
  const safeWidth = width && /^\d+(\.\d+)?(%|px)$/.test(width.trim()) ? width.trim() : '100%'
  return `<figure class="nextstep-img-block my-3 p-2 bg-slate-50 border border-slate-200 rounded-lg block max-w-full text-center relative select-none cursor-grab active:cursor-grabbing" contenteditable="false" draggable="true" data-url="${url}" data-width="${safeWidth}" style="width: ${safeWidth}; max-width: 100%;"><img src="${safeSrc}" alt="${safeAlt}" draggable="false" class="w-full h-auto rounded-md object-contain mx-auto shadow-xs cursor-zoom-in hover:opacity-95" style="width: 100%; height: auto;" /><div class="nextstep-img-controls mt-2 pt-1.5 border-t border-slate-200/80 flex flex-wrap items-center justify-center gap-1 text-[11px]"><span class="text-slate-400 mr-1 font-medium select-none" title="Arraste a imagem para mover entre o texto">Mover:</span><button type="button" class="move-up-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium" title="Mover imagem para cima">↑</button><button type="button" class="move-down-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium" title="Mover imagem para baixo">↓</button><span class="text-slate-300 mx-0.5">|</span><span class="text-slate-400 mr-0.5 font-medium">Tam:</span><button type="button" data-size="25%" class="resize-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium">25%</button><button type="button" data-size="50%" class="resize-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium">50%</button><button type="button" data-size="75%" class="resize-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium">75%</button><button type="button" data-size="100%" class="resize-img-btn px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 font-medium">100%</button><span class="text-slate-300 mx-0.5">|</span><button type="button" class="remove-img-btn text-red-600 hover:text-red-800 font-medium px-2 py-0.5 rounded hover:bg-red-50 transition-colors">Remover</button></div><div class="nextstep-resize-handle absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-10 bg-blue-500/70 hover:bg-blue-600 rounded-l cursor-ew-resize" title="Arraste para redimensionar"></div></figure><p><br></p>`
}

/**
 * Converte Markdown legado, texto puro ou HTML salvo para HTML visual com blocos de imagem manipuláveis.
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
  // preservando largura salva e resolvendo URLs relativas (/uploads/...)
  const temp = document.createElement('div')
  temp.innerHTML = html
  const imgs = Array.from(temp.querySelectorAll('img'))
  imgs.forEach((img) => {
    const rawSrc = img.getAttribute('src') || ''
    const resolvedSrc = resolveMediaUrl(rawSrc) || rawSrc
    img.setAttribute('src', resolvedSrc)

    if (!img.closest('figure.nextstep-img-block')) {
      const savedWidth = img.style.width || img.getAttribute('data-width') || '100%'
      const wrapper = document.createElement('div')
      wrapper.innerHTML = buildImageFigure(rawSrc, img.getAttribute('alt') || 'Imagem', savedWidth)
      const figure = wrapper.firstElementChild
      if (figure) {
        img.replaceWith(figure)
      }
    }
  })

  return temp.innerHTML
}

/**
 * Limpa o HTML para salvar no banco (mantendo <img> com dimensões escolhidas, <p>, <b>, <i>, <u>, <h3>, <ul>, <ol>, etc.)
 */
function cleanHtmlForSaving(rawHtml: string): string {
  if (!rawHtml) return ''

  const temp = document.createElement('div')
  temp.innerHTML = rawHtml

  // Remove scripts/iframes se existirem
  temp.querySelectorAll('script, iframe, object, embed').forEach((el) => el.remove())

  // Remove controles auxiliares do editor
  temp.querySelectorAll('.nextstep-img-controls, .nextstep-resize-handle, .remove-img-btn').forEach((el) => el.remove())

  // Transforma cada <figure class="nextstep-img-block"> em uma <img> limpa preservando a largura escolhida
  const figures = temp.querySelectorAll('figure.nextstep-img-block')
  figures.forEach((fig) => {
    const img = fig.querySelector('img')
    if (img) {
      const originalUrl = fig.getAttribute('data-url')
      if (originalUrl) {
        img.setAttribute('src', originalUrl)
      }
      const chosenWidth = fig.getAttribute('data-width') || (fig as HTMLElement).style.width || '100%'
      img.setAttribute('data-width', chosenWidth)
      img.setAttribute('style', `width: ${chosenWidth}; max-width: 100%; height: auto;`)
      img.removeAttribute('draggable')
      fig.replaceWith(img)
    }
  })

  return temp.innerHTML.trim()
}

export default function DescriptionField({
  value,
  onChange,
  label,
  placeholder = 'Escreva a descrição... Cole prints (Ctrl+V), arraste imagens para mover entre o texto ou redimensione.',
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
  const draggedFigureRef = useRef<HTMLElement | null>(null)
  const resizingStateRef = useRef<{
    figure: HTMLElement
    startX: number
    startWidthPx: number
    containerWidthPx: number
  } | null>(null)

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

  // Redimensionamento interativo por arrasto na alça lateral da imagem
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const state = resizingStateRef.current
      if (!state) return
      e.preventDefault()
      const deltaX = e.clientX - state.startX
      const nextPx = Math.max(80, Math.min(state.containerWidthPx, state.startWidthPx + deltaX))
      const pct = Math.max(15, Math.min(100, Math.round((nextPx / state.containerWidthPx) * 100)))
      state.figure.style.width = `${pct}%`
      state.figure.setAttribute('data-width', `${pct}%`)
    }

    const handleMouseUp = () => {
      if (!resizingStateRef.current) return
      resizingStateRef.current = null
      notifyChange()
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [notifyChange])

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
    if (!file.type.startsWith('image/')) {
      setUploadError('Apenas arquivos de imagem são permitidos.')
      return
    }

    setIsUploading(true)
    setUploadError(null)

    try {
      const result = await uploadsApi.uploadImage(file, token || undefined)
      const altText = file.name ? file.name.replace(/\.[^/.]+$/, '') : 'Imagem'
      const imageBlock = buildImageFigure(result.url, altText, '75%')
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

  // Intercepta colagem: faz upload se for imagem, ou cola como texto limpo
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

  // Início de arrasto de uma imagem já inserida no editor
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const figure = target.closest('figure.nextstep-img-block') as HTMLElement | null
    if (figure && editorRef.current?.contains(figure)) {
      draggedFigureRef.current = figure
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', 'nextstep-move-image')
      figure.classList.add('opacity-50', 'ring-2', 'ring-blue-400')
    }
  }

  const handleDragEnd = () => {
    if (draggedFigureRef.current) {
      draggedFigureRef.current.classList.remove('opacity-50', 'ring-2', 'ring-blue-400')
      draggedFigureRef.current = null
    }
    setIsDragging(false)
  }

  // Suporte a arrastar e soltar: move imagem existente entre o texto OU faz upload de arquivo externo
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)

    const editor = editorRef.current
    const draggedFigure = draggedFigureRef.current

    // Caso 1: Movendo uma imagem que já está dentro do editor
    if (draggedFigure && editor) {
      draggedFigure.classList.remove('opacity-50', 'ring-2', 'ring-blue-400')
      draggedFigureRef.current = null

      let range: Range | null = null
      const docAny = document as unknown as {
        caretRangeFromPoint?: (x: number, y: number) => Range | null
        caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
      }
      if (docAny.caretRangeFromPoint) {
        range = docAny.caretRangeFromPoint(e.clientX, e.clientY)
      } else if (docAny.caretPositionFromPoint) {
        const pos = docAny.caretPositionFromPoint(e.clientX, e.clientY)
        if (pos) {
          range = document.createRange()
          range.setStart(pos.offsetNode, pos.offset)
          range.collapse(true)
        }
      }

      if (range && editor.contains(range.commonAncestorContainer) && !draggedFigure.contains(range.commonAncestorContainer)) {
        // Encontra o bloco filho direto do editor onde o usuário soltou
        let node: Node | null = range.startContainer
        while (node && node.parentNode && node.parentNode !== editor) {
          node = node.parentNode
        }
        if (node && node.parentNode === editor && node !== draggedFigure) {
          const rect = (node as HTMLElement).getBoundingClientRect?.()
          if (rect && e.clientY > rect.top + rect.height / 2) {
            editor.insertBefore(draggedFigure, node.nextSibling)
          } else {
            editor.insertBefore(draggedFigure, node)
          }
        } else {
          editor.appendChild(draggedFigure)
        }
        notifyChange()
      }
      return
    }

    // Caso 2: Arrastando arquivo de imagem do computador
    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      handleUploadFile(files[0])
    }
  }

  // Inicia redimensionamento por arrasto na alça lateral
  const handleEditorMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.classList.contains('nextstep-resize-handle') && editorRef.current) {
      e.preventDefault()
      e.stopPropagation()
      const figure = target.closest('figure.nextstep-img-block') as HTMLElement | null
      if (!figure) return
      const containerWidth = editorRef.current.clientWidth - 28
      resizingStateRef.current = {
        figure,
        startX: e.clientX,
        startWidthPx: figure.getBoundingClientRect().width,
        containerWidthPx: Math.max(200, containerWidth),
      }
    }
  }

  // Cliques dentro do editor (mover ↑/↓, redimensionar %, remover imagem ou zoom)
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const figure = target.closest('figure.nextstep-img-block') as HTMLElement | null

    if (target.classList.contains('remove-img-btn') && figure) {
      e.preventDefault()
      e.stopPropagation()
      figure.remove()
      notifyChange()
      return
    }

    if (target.classList.contains('resize-img-btn') && figure) {
      e.preventDefault()
      e.stopPropagation()
      const size = target.getAttribute('data-size') || '100%'
      figure.style.width = size
      figure.setAttribute('data-width', size)
      notifyChange()
      return
    }

    if (target.classList.contains('move-up-img-btn') && figure && figure.parentNode) {
      e.preventDefault()
      e.stopPropagation()
      const prev = figure.previousElementSibling
      if (prev) {
        figure.parentNode.insertBefore(figure, prev)
        notifyChange()
      }
      return
    }

    if (target.classList.contains('move-down-img-btn') && figure && figure.parentNode) {
      e.preventDefault()
      e.stopPropagation()
      const next = figure.nextElementSibling
      if (next) {
        figure.parentNode.insertBefore(next, figure)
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
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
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
            Cole prints (Ctrl+V), arraste ou redimensione imagens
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
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onMouseDown={handleEditorMouseDown}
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
