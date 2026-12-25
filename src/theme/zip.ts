import { ImportError } from "./types";

interface Entry {
  method: number;
  compressedSize: number;
  size: number;
  headerOffset: number;
}

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const STORED = 0;
const DEFLATED = 8;

/** Large enough for most files, and small enough that a file that unpacks to far too much is noticed early. */
const PART_BYTES = 0x10000;

/**
 * Reads single files from a zip archive. Decompression is done by the browser, off the main
 * thread, and stops as soon as a file exceeds the size limit, whatever size the archive claims.
 */
export class ZipReader {
  /** Keyed by lowercase path, because packages built on Windows can disagree on case. */
  private readonly entries = new Map<string, Entry>();
  private readonly view: DataView;

  constructor(private readonly bytes: Uint8Array<ArrayBuffer>) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    try {
      this.readDirectory();
    } catch (error) {
      if (error instanceof RangeError) throw damaged();
      throw error;
    }
  }

  has(path: string): boolean {
    return this.entries.has(path.toLowerCase());
  }

  async readText(path: string, maxBytes: number): Promise<string> {
    const decoder = new TextDecoder();
    let text = "";
    for await (const chunk of this.read(path, maxBytes)) text += decoder.decode(chunk, { stream: true });
    return text + decoder.decode();
  }

  async readBytes(path: string, maxBytes: number): Promise<Uint8Array> {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    for await (const chunk of this.read(path, maxBytes)) chunks.push(chunk);
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
  }

  private async *read(path: string, maxBytes: number): AsyncGenerator<Uint8Array<ArrayBuffer>> {
    const entry = this.entries.get(path.toLowerCase());
    if (!entry) throw new ImportError(`${path} is missing from the package.`);
    const tooLarge = () =>
      new ImportError(`${path} is larger than ${maxBytes / 1024 / 1024} MB when unpacked.`);
    if (entry.size > maxBytes) throw tooLarge();

    let stream = streamOf(this.compressedBytes(entry));
    if (entry.method === DEFLATED) {
      stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
    } else if (entry.method !== STORED) {
      throw new ImportError(`${path} uses a compression method that is not supported.`);
    }

    const reader = stream.getReader();
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        length += value.byteLength;
        if (length > maxBytes) throw tooLarge();
        yield value;
      }
    } catch (error) {
      void reader.cancel().catch(() => {});
      if (error instanceof ImportError) throw error;
      throw new ImportError(`${path} is damaged and cannot be unpacked.`);
    }
  }

  private compressedBytes(entry: Entry): Uint8Array<ArrayBuffer> {
    const { view } = this;
    const start = entry.headerOffset;
    if (start + 30 > view.byteLength || view.getUint32(start, true) !== LOCAL_HEADER) throw damaged();
    const dataStart = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    return this.bytes.subarray(dataStart, dataStart + entry.compressedSize);
  }

  private readDirectory(): void {
    const { view } = this;
    // The end record is 22 bytes, followed by a comment of up to 65535 bytes.
    let end = view.byteLength - 22;
    const earliest = Math.max(0, end - 0xffff);
    while (end >= earliest && view.getUint32(end, true) !== END_OF_DIRECTORY) end -= 1;
    if (end < earliest) throw damaged();

    const count = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true);
    for (let index = 0; index < count; index += 1) {
      if (view.getUint32(offset, true) !== DIRECTORY_ENTRY) throw damaged();
      const nameLength = view.getUint16(offset + 28, true);
      const name = new TextDecoder().decode(this.bytes.subarray(offset + 46, offset + 46 + nameLength));
      this.entries.set(name.replaceAll("\\", "/").toLowerCase(), {
        method: view.getUint16(offset + 10, true),
        compressedSize: view.getUint32(offset + 20, true),
        size: view.getUint32(offset + 24, true),
        headerOffset: view.getUint32(offset + 42, true),
      });
      offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    }
  }
}

function damaged(): ImportError {
  return new ImportError("This file is not a valid .vsix package, or it is damaged.");
}

/** Much faster than the stream of a `Blob`, which matters for packages with thousands of small files. */
function streamOf(bytes: Uint8Array<ArrayBuffer>): ReadableStream<Uint8Array<ArrayBuffer>> {
  let start = 0;
  return new ReadableStream({
    pull(controller) {
      if (start < bytes.length) controller.enqueue(bytes.subarray(start, (start += PART_BYTES)));
      else controller.close();
    },
  });
}
