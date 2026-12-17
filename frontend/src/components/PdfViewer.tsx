'use client'
import { useState, useEffect } from 'react';
import { Viewer, Worker, type PdfJs } from '@react-pdf-viewer/core';
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout';
import { highlightPlugin, RenderHighlightsProps } from '@react-pdf-viewer/highlight';
import { Socket } from 'socket.io-client';
import { Highlight } from '../types/highlights';
import { colors, highlightStyles } from '../styles/tokens';

const uiCopy = {
  es: {
    underline: 'Subrayar',
    glossary: 'Glosario',
    duplicateTitle: 'Palabra ya en el glosario',
    duplicateMsg: (word: string) => `"${word}" ya está añadida al glosario.`,
    defineLink: 'Ver definición',
    close: 'Cerrar',
  },
  en: {
    underline: 'Underline',
    glossary: 'Glossary',
    duplicateTitle: 'Word already in glossary',
    duplicateMsg: (word: string) => `"${word}" is already in the glossary.`,
    defineLink: 'See definition',
    close: 'Close',
  },
}

function isSingleWord(text: string): boolean {
  return /^\S+$/.test(text.trim())
}

// Must match MaxLength on SendHighlightDto.content in the backend
const MAX_CONTENT_LENGTH = 1000;

// pdf.js <= 4.1.392 can run code embedded in a malicious PDF's fonts when
// eval is allowed (CVE-2024-4367). The option is missing from the
// viewer's types but is passed straight to pdfjs getDocument.
const disableEval = (params: PdfJs.GetDocumentParams): PdfJs.GetDocumentParams =>
  ({ ...params, isEvalSupported: false }) as PdfJs.GetDocumentParams;

// Must match MAX_HIGHLIGHT_AREAS (ArrayMaxSize on coords) in the backend
const MAX_HIGHLIGHT_AREAS = 200;

export default function PdfViewer({ fileUrl, roomId, socket, initialHighlights, lang = 'es', onError }: { fileUrl: string; roomId: string; socket: Socket | null; initialHighlights: Highlight[]; lang?: 'es' | 'en'; onError?: (code: string) => void }) {
  const [highlights, setHighlights] = useState<Highlight[]>(initialHighlights || []);
  const [duplicateWord, setDuplicateWord] = useState<string | null>(null);
  const t = uiCopy[lang];

  const defaultLayoutPluginInstance = defaultLayoutPlugin();

  // Sync real-time events from other users in the room
  useEffect(() => {
    if (!socket) return;
    // Named handlers so socket.off only removes these specific listeners,
    // not any others registered externally (e.g. in the parent room page)
    const onHighlight = (h: Highlight) => setHighlights(c => [...c, h]);
    const onGlossary  = (h: Highlight) => setHighlights(c => [...c, h]);
    socket.on('receivedHighlight', onHighlight);
    socket.on('newGlossaryEntry', onGlossary);
    return () => {
      socket.off('receivedHighlight', onHighlight);
      socket.off('newGlossaryEntry', onGlossary);
    };
  }, [socket]);

  // render the highlights
  const highlightPluginInstance = highlightPlugin({
    renderHighlights: (props: RenderHighlightsProps) => (
      <div>
         {highlights
      .filter((h) => {
        return h.page === props.pageIndex;
      })
          .map((h, index) => (
            (Array.isArray(h.coords) ? h.coords : [h.coords])
            .filter((coord)=> coord.width > 0 && coord.height > 0)
            .map((coord, idx) => (
            <div
              key={`highlight-${index}-${idx}`}
              style={Object.assign(
                {},
                {
                  // Margen: one marker color for everyone, no reader is singled out
                  ...(h.type === 'glossary' ? highlightStyles.glossary : highlightStyles.underline),
                  mixBlendMode: 'multiply',
                  pointerEvents: 'none',
                  position: 'absolute',
                },
                props.getCssProperties(coord, props.rotation)
              )}
            />
            ))
          ))}
      </div>
    ),
    renderHighlightTarget: (props) => {
      const pageIndex = props.highlightAreas[0]?.pageIndex ?? 0;
      const singleWord = isSingleWord(props.selectedText);

      // socket is null until the room is joined (and while reconnecting);
      // say so instead of silently dropping the action.
      const canSend = (): boolean => {
        if (!socket) {
          onError?.('OFFLINE');
          return false;
        }
        if (props.highlightAreas.length > MAX_HIGHLIGHT_AREAS) {
          onError?.('SELECTION_TOO_LARGE');
          return false;
        }
        return true;
      };

      const handleUnderline = () => {
        if (!canSend()) {
          props.toggle();
          return;
        }
        // The server echoes the saved highlight to the whole room (sender
        // included) via receivedHighlight, so it is not added locally here.
        socket?.emit('sendHighlight', {
          roomId,
          page: pageIndex,
          coords: props.highlightAreas,
          content: props.selectedText.slice(0, MAX_CONTENT_LENGTH),
        });
        props.toggle();
      };

      const handleGlossary = () => {
        const word = props.selectedText.trim();
        const alreadyExists = highlights.some(
          (h) => h.type === 'glossary' && h.content?.toLowerCase() === word.toLowerCase()
        );

        if (alreadyExists) {
          props.toggle();
          setDuplicateWord(word);
          return;
        }

        if (!canSend()) {
          props.toggle();
          return;
        }
        // Rendered when the server echoes it back via newGlossaryEntry
        socket?.emit('addWord', { roomId, term: word, page: pageIndex, coords: props.highlightAreas });
        props.toggle();
      };

      return (
        <div
          style={{
            position: 'absolute',
            left: `${props.selectionRegion.left}%`,
            top: `${props.selectionRegion.top + props.selectionRegion.height}%`,
            zIndex: 10,
            display: 'flex',
            gap: '4px',
            padding: '4px',
            borderRadius: '9999px',
            background: colors.ink,
            boxShadow: '0 8px 24px rgba(23, 21, 15, 0.18)',
          }}
        >
          <button
            className="bg-marker text-ink px-3 py-1 rounded-full text-sm font-medium hover:bg-marker-soft transition-colors"
            onClick={handleUnderline}
          >
            {t.underline}
          </button>
          {singleWord && (
            <button
              className="text-paper px-3 py-1 rounded-full text-sm font-medium hover:bg-ink-soft transition-colors"
              onClick={handleGlossary}
            >
              {t.glossary}
            </button>
          )}
        </div>
      );
    },
  });

  return (
    <div className="h-full">
      <Worker workerUrl="https://unpkg.com/pdfjs-dist@3.4.120/build/pdf.worker.min.js">
        <Viewer
          fileUrl={fileUrl}
          transformGetDocumentParams={disableEval}
          plugins={[defaultLayoutPluginInstance, highlightPluginInstance]}
        />
      </Worker>

      {duplicateWord && (
        <DuplicateWordModal
          word={duplicateWord}
          t={t}
          onClose={() => setDuplicateWord(null)}
        />
      )}
    </div>
  );
}

function DuplicateWordModal({ word, t, onClose }: {
  word: string;
  t: typeof uiCopy['es'];
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const defineUrl = `https://www.google.com/search?q=define+${encodeURIComponent(word)}`

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-ink/30 z-50 backdrop-blur-sm"
        aria-hidden="true"
      />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dup-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
      >
        <div className="bg-sheet rounded-[var(--radius-card)] shadow-[var(--shadow-float)] w-full max-w-sm p-6 pointer-events-auto">
          {/* Icon + title */}
          <div className="flex items-center gap-3 mb-3">
            <span className="flex items-center justify-center w-9 h-9 rounded-full bg-gloss-soft">
              <BookCheckIcon />
            </span>
            <h2 id="dup-title" className="font-bold text-ink text-base leading-tight">
              {t.duplicateTitle}
            </h2>
          </div>

          {/* Message */}
          <p className="text-sm text-muted mb-5">{t.duplicateMsg(word)}</p>

          {/* Actions */}
          <div className="flex gap-3">
            <a
              href={defineUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 bg-ink hover:bg-ink-soft text-white text-sm font-semibold py-2.5 rounded-lg transition-colors"
            >
              <ExternalLinkIcon />
              {t.defineLink}
            </a>
            <button
              onClick={onClose}
              className="flex-1 bg-paper-deep hover:bg-line-soft text-ink-soft text-sm font-semibold py-2.5 rounded-lg transition-colors"
            >
              {t.close}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

function BookCheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={colors.gloss} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      <polyline points="9 11 11 13 15 9" />
    </svg>
  )
}

function ExternalLinkIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  )
}
