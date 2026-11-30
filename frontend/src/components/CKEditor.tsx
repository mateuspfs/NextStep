import { useEffect, useRef } from 'react'
import { uploadsApi, resolveMediaUrl } from '../services/api'
import { useAuth } from '../contexts/AuthContext'

declare global {
  interface Window {
    ClassicEditor: any
  }
}

interface CKEditorProps {
  value: string
  onChange: (data: string) => void
  placeholder?: string
}

class S3UploadAdapter {
  private loader: any
  private token?: string

  constructor(loader: any, token?: string) {
    this.loader = loader
    this.token = token
  }

  async upload(): Promise<{ default: string }> {
    const file = await this.loader.file
    const result = await uploadsApi.uploadImage(file, this.token)
    return {
      default: resolveMediaUrl(result.url) || result.url,
    }
  }

  abort(): void {
    // Abort logic if needed
  }
}

export default function CKEditor({ value, onChange, placeholder = 'Digite aqui...' }: CKEditorProps) {
  const { token } = useAuth()
  const editorRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const isReady = useRef(false)
  const isInitializing = useRef(false)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const valueRef = useRef(value)
  valueRef.current = value
  const tokenRef = useRef(token)
  tokenRef.current = token

  useEffect(() => {
    if (!containerRef.current) return

    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    const initEditor = () => {
      if (cancelled || !containerRef.current) return

      if (typeof window.ClassicEditor === 'undefined') {
        retryTimer = setTimeout(initEditor, 120)
        return
      }

      if (editorRef.current || isInitializing.current) return
      isInitializing.current = true

      window.ClassicEditor.create(containerRef.current, {
        extraPlugins: [
          function (editor: any) {
            try {
              const fileRepo = editor.plugins.get('FileRepository')
              if (fileRepo) {
                fileRepo.createUploadAdapter = (loader: any) => {
                  return new S3UploadAdapter(loader, tokenRef.current || undefined)
                }
              }
            } catch (err) {
              console.warn('FileRepository plugin not available:', err)
            }
          },
        ],
        toolbar: [
          'heading', '|',
          'bold', 'italic', 'link', 'bulletedList', 'numberedList', '|',
          'imageUpload', '|',
          'indent', 'outdent', '|',
          'blockQuote', 'insertTable', '|',
          'undo', 'redo',
        ],
        image: {
          resizeUnit: '%',
          resizeOptions: [
            { name: 'resizeImage:original', value: null, label: 'Original' },
            { name: 'resizeImage:25', value: '25', label: '25%' },
            { name: 'resizeImage:50', value: '50', label: '50%' },
            { name: 'resizeImage:75', value: '75', label: '75%' },
            { name: 'resizeImage:100', value: '100', label: '100%' },
          ],
          toolbar: [
            'imageStyle:inline',
            'imageStyle:block',
            'imageStyle:side',
            '|',
            'resizeImage',
            '|',
            'toggleImageCaption',
            'imageTextAlternative',
          ],
        },
        placeholder,
        language: 'pt-br',
      })
        .then((editor: any) => {
          isInitializing.current = false
          if (cancelled) {
            try {
              editor.destroy()
            } catch {
              // ignore
            }
            return
          }

          editorRef.current = editor
          isReady.current = true

          if (valueRef.current) {
            editor.setData(valueRef.current)
          }

          editor.model.document.on('change:data', () => {
            const data = editor.getData()
            onChangeRef.current(data)
          })
        })
        .catch((error: any) => {
          isInitializing.current = false
          console.error('CKEditor initialization error:', error)
        })
    }

    initEditor()

    return () => {
      cancelled = true
      if (retryTimer) clearTimeout(retryTimer)
      if (editorRef.current) {
        try {
          editorRef.current.destroy()
        } catch {
          // ignore
        }
        editorRef.current = null
        isReady.current = false
      }
    }
  }, [placeholder])

  useEffect(() => {
    if (isReady.current && editorRef.current && value !== editorRef.current.getData()) {
      editorRef.current.setData(value)
    }
  }, [value])

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
      <div ref={containerRef} className="min-h-[220px]" />
    </div>
  )
}
