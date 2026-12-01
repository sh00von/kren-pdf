import * as pdfjsLib from "pdfjs-dist";
import { readPdfRange } from "./api";

export class TauriPdfRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private filePath: string;
  private aborted = false;

  constructor(filePath: string, length: number, initialData: Uint8Array) {
    super(length, initialData);
    this.filePath = filePath;
  }

  override requestDataRange(begin: number, end: number): void {
    if (this.aborted) return;
    const length = Math.max(0, end - begin);
    if (length === 0) {
      this.onDataRange(begin, new Uint8Array(0));
      return;
    }
    void readPdfRange(this.filePath, begin, length)
      .then((chunk) => {
        if (!this.aborted) {
          this.onDataRange(begin, chunk);
        }
      })
      .catch((err) => {
        console.error(`Range read failed [${begin}-${end}]:`, err);
      });
  }

  override abort(): void {
    this.aborted = true;
    super.abort();
  }
}
