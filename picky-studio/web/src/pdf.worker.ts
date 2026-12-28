import './old'
// @ts-expect-error the reader's worker has no types
import * as reader from 'pdfjs-dist/legacy/build/pdf.worker.mjs'
export const WorkerMessageHandler = reader.WorkerMessageHandler
