import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";

export type ToolMode = "convert" | "compress" | "image-to-pdf";
export type PresetMode = "small" | "balanced" | "high";
export type OutputFormat = "png" | "npg" | "jpg" | "webp" | "pdf";

export interface StoredMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  expiresAt: number;
}

const RAW_STORAGE_DIR = process.env.TEMP_STORAGE_DIR || "/tmp/snapforge-files";
const RESOLVED_STORAGE_DIR = path.resolve(
  /*turbopackIgnore: true*/ RAW_STORAGE_DIR
);
const TTL_MS = (Number(process.env.FILE_TTL_SECONDS) || 3600) * 1000;
const MAX_UPLOAD_BYTES =
  Number(process.env.MAX_UPLOAD_BYTES) || 15 * 1024 * 1024;
const NPG_MAGIC = Buffer.from("NPG1\0", "utf8");

function ensureStorageDir() {
  fs.mkdirSync(RESOLVED_STORAGE_DIR, { recursive: true });
}

function safeFilePath(fileName: string): string | null {
  const cleanName = path.basename(fileName);
  const target = path.join(RESOLVED_STORAGE_DIR, cleanName);
  const prefix = RESOLVED_STORAGE_DIR.endsWith(path.sep)
    ? RESOLVED_STORAGE_DIR
    : `${RESOLVED_STORAGE_DIR}${path.sep}`;
  if (!target.startsWith(prefix)) {
    return null;
  }
  return target;
}

export function purgeExpiredFiles(): number {
  ensureStorageDir();
  const now = Date.now();
  let deletedCount = 0;

  for (const entry of fs.readdirSync(
    /*turbopackIgnore: true*/ RESOLVED_STORAGE_DIR
  )) {
    if (!entry.endsWith(".json")) continue;
    const metaPath = safeFilePath(entry);
    if (!metaPath) continue;

    try {
      const raw = fs.readFileSync(
        /*turbopackIgnore: true*/ metaPath,
        "utf8"
      );
      const meta = JSON.parse(raw) as StoredMeta;
      if (now >= meta.expiresAt) {
        const binPath = safeFilePath(`${meta.id}.bin`);
        if (
          binPath &&
          fs.existsSync(/*turbopackIgnore: true*/ binPath)
        ) {
          fs.unlinkSync(binPath);
        }
        fs.unlinkSync(metaPath);
        deletedCount += 1;
      }
    } catch {
      // Skip partial or unreadable entries
    }
  }

  return deletedCount;
}

function getPresetConfig(preset: PresetMode) {
  if (preset === "small") {
    return { quality: 55, maxWidth: 1280, pngCompression: 9 };
  }
  if (preset === "high") {
    return { quality: 92, maxWidth: 4096, pngCompression: 6 };
  }
  return { quality: 78, maxWidth: 2048, pngCompression: 7 };
}

function unwrapInputBuffer(buffer: Buffer): Buffer {
  if (buffer.subarray(0, NPG_MAGIC.length).equals(NPG_MAGIC)) {
    return buffer.subarray(NPG_MAGIC.length);
  }
  return buffer;
}

export async function processUploadedFiles(params: {
  files: File[];
  mode: ToolMode;
  outputFormat: OutputFormat;
  preset: PresetMode;
}) {
  purgeExpiredFiles();
  ensureStorageDir();

  const { files, mode, outputFormat, preset } = params;
  if (!files.length) {
    throw new Error("Please select at least one image file.");
  }

  for (const file of files) {
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `File "${file.name}" exceeds the 15 MB limit or is empty.`
      );
    }
  }

  const cfg = getPresetConfig(preset);
  let outBuffer: Buffer;
  let outMime = "application/octet-stream";
  let outExt: string = outputFormat;

  if (mode === "image-to-pdf" || outputFormat === "pdf") {
    const pdfDoc = await PDFDocument.create();

    for (const file of files) {
      const raw = unwrapInputBuffer(Buffer.from(await file.arrayBuffer()));
      const normalizedPng = await sharp(raw, { failOn: "error" })
        .resize({ width: cfg.maxWidth, withoutEnlargement: true })
        .png({ compressionLevel: cfg.pngCompression })
        .toBuffer();

      const dims = await sharp(normalizedPng).metadata();
      const embedded = await pdfDoc.embedPng(normalizedPng);
      const width = dims.width || 800;
      const height = dims.height || 600;
      const page = pdfDoc.addPage([width, height]);
      page.drawImage(embedded, { x: 0, y: 0, width, height });
    }

    outBuffer = Buffer.from(await pdfDoc.save());
    outMime = "application/pdf";
    outExt = "pdf";
  } else {
    const firstRaw = unwrapInputBuffer(
      Buffer.from(await files[0].arrayBuffer())
    );
    let pipeline = sharp(firstRaw, { failOn: "error" }).resize({
      width: cfg.maxWidth,
      withoutEnlargement: true,
    });

    if (outputFormat === "npg") {
      const payload = await pipeline
        .png({ compressionLevel: cfg.pngCompression })
        .toBuffer();
      outBuffer = Buffer.concat([NPG_MAGIC, payload]);
      outMime = "application/x-npg";
      outExt = "npg";
    } else if (outputFormat === "jpg") {
      outBuffer = await pipeline
        .jpeg({ quality: cfg.quality, mozjpeg: true })
        .toBuffer();
      outMime = "image/jpeg";
      outExt = "jpg";
    } else if (outputFormat === "webp") {
      outBuffer = await pipeline.webp({ quality: cfg.quality }).toBuffer();
      outMime = "image/webp";
      outExt = "webp";
    } else {
      outBuffer = await pipeline
        .png({ compressionLevel: cfg.pngCompression })
        .toBuffer();
      outMime = "image/png";
      outExt = "png";
    }
  }

  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const expiresAt = createdAt + TTL_MS;
  const fileName = `result-${id.slice(0, 8)}.${outExt}`;

  const binPath = safeFilePath(`${id}.bin`);
  const metaPath = safeFilePath(`${id}.json`);
  if (!binPath || !metaPath) {
    throw new Error("Invalid temporary storage path.");
  }

  const meta: StoredMeta = {
    id,
    fileName,
    mimeType: outMime,
    sizeBytes: outBuffer.length,
    createdAt,
    expiresAt,
  };

  fs.writeFileSync(binPath, outBuffer);
  fs.writeFileSync(metaPath, JSON.stringify(meta));

  return {
    id,
    fileName,
    sizeBytes: outBuffer.length,
    expiresAt,
    downloadUrl: `/api/download/${id}`,
  };
}

export function readValidOutput(id: string) {
  purgeExpiredFiles();
  const cleanId = id.replace(/[^a-zA-Z0-9-]/g, "");
  if (!cleanId) return null;

  const metaPath = safeFilePath(`${cleanId}.json`);
  const binPath = safeFilePath(`${cleanId}.bin`);
  if (!metaPath || !binPath) return null;
  if (
    !fs.existsSync(/*turbopackIgnore: true*/ metaPath) ||
    !fs.existsSync(/*turbopackIgnore: true*/ binPath)
  ) {
    return null;
  }

  const meta = JSON.parse(
    fs.readFileSync(/*turbopackIgnore: true*/ metaPath, "utf8")
  ) as StoredMeta;
  if (Date.now() >= meta.expiresAt) {
    if (fs.existsSync(/*turbopackIgnore: true*/ binPath)) {
      fs.unlinkSync(binPath);
    }
    fs.unlinkSync(metaPath);
    return null;
  }

  return {
    meta,
    buffer: fs.readFileSync(/*turbopackIgnore: true*/ binPath),
  };
}
