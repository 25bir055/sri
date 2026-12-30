"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Crop,
  Expand,
  GripVertical,
  ImagePlus,
  RefreshCw,
  RotateCw,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { client } from "../db";
import type { AdminImage } from "./types";
import { COLOUR_SWATCHES, processImageFile } from "./utils";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024; // 5MB Supabase bucket limit

export default function ImageManager({
  images,
  onChange,
  videoUrl,
  onVideoChange,
  notify,
}: {
  images: AdminImage[];
  onChange: (next: AdminImage[]) => void;
  videoUrl: string;
  onVideoChange: (url: string) => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);

  async function uploadToBucket(file: File): Promise<string> {
    if (!client) throw new Error("Supabase not configured");
    const ext =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";
    const path = `products/${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage.from("silks").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (error) throw error;
    return client.storage.from("silks").getPublicUrl(path).data.publicUrl;
  }

  async function validateAndProcess(file: File): Promise<File> {
    if (!ALLOWED_TYPES.has(file.type)) {
      throw new Error(`${file.name}: Only JPG, PNG, and WEBP images are supported.`);
    }
    const compressed = await processImageFile(file, {
      maxDim: 1600,
      quality: 0.85,
    });
    if (compressed.size > MAX_BYTES) {
      throw new Error(`${file.name}: Image exceeds the 5 MB storage limit even after compression.`);
    }
    return compressed;
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || !fileList.length) return;
    const remaining = 10 - images.length;
    if (remaining <= 0) {
      notify("error", "Maximum 10 images allowed per product.");
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    const startLen = images.length;

    const placeholders: AdminImage[] = files.map((f, i) => ({
      url: URL.createObjectURL(f),
      alt_text: f.name.replace(/\.[^.]+$/, ""),
      colour: "",
      is_primary: startLen === 0 && i === 0,
      sort_order: startLen + i,
      uploading: true,
      progress: 25,
      localFile: f,
    }));

    let working = [...images, ...placeholders];
    onChange(working);

    for (let i = 0; i < files.length; i++) {
      const idx = startLen + i;
      try {
        const processed = await validateAndProcess(files[i]);
        working = working.map((img, j) =>
          j === idx ? { ...img, progress: 65 } : img,
        );
        onChange(working);

        const publicUrl = await uploadToBucket(processed);
        working = working.map((img, j) =>
          j === idx
            ? {
                ...img,
                url: publicUrl,
                uploading: false,
                progress: 100,
                error: undefined,
                localFile: undefined,
              }
            : img,
        );
        onChange(working);
      } catch (err: any) {
        working = working.map((img, j) =>
          j === idx
            ? {
                ...img,
                uploading: false,
                progress: 0,
                error: err?.message || "Upload failed",
              }
            : img,
        );
        onChange(working);
        notify("error", err?.message || "Image upload failed");
      }
    }
  }

  async function retryUpload(idx: number) {
    const target = images[idx];
    if (!target?.localFile) return;
    let working = images.map((img, i) =>
      i === idx ? { ...img, uploading: true, error: undefined, progress: 30 } : img,
    );
    onChange(working);
    try {
      const processed = await validateAndProcess(target.localFile);
      const publicUrl = await uploadToBucket(processed);
      working = working.map((img, i) =>
        i === idx
          ? { ...img, url: publicUrl, uploading: false, progress: 100, localFile: undefined }
          : img,
      );
      onChange(working);
      notify("success", "Image uploaded");
    } catch (err: any) {
      working = working.map((img, i) =>
        i === idx ? { ...img, uploading: false, error: err?.message || "Retry failed" } : img,
      );
      onChange(working);
      notify("error", err?.message || "Retry failed");
    }
  }

  async function handleReplace(idx: number, fileList: FileList | null) {
    if (!fileList?.[0]) return;
    try {
      const processed = await validateAndProcess(fileList[0]);
      const publicUrl = await uploadToBucket(processed);
      onChange(
        images.map((img, i) =>
          i === idx ? { ...img, url: publicUrl, error: undefined } : img,
        ),
      );
      notify("success", "Image replaced");
    } catch (err: any) {
      notify("error", err?.message || "Unable to replace image");
    } finally {
      setReplaceIdx(null);
    }
  }

  async function transformImage(idx: number, opts: { rotateDeg?: number; cropSquare?: boolean }) {
    const target = images[idx];
    if (!target) return;
    try {
      const res = await fetch(target.url);
      const blob = await res.blob();
      const srcFile = new File([blob], "image.webp", { type: blob.type || "image/webp" });
      const edited = await processImageFile(srcFile, opts);
      const publicUrl = await uploadToBucket(edited);
      onChange(images.map((img, i) => (i === idx ? { ...img, url: publicUrl } : img)));
      notify("success", opts.cropSquare ? "Cropped to 1:1 square" : "Rotated 90°");
    } catch {
      notify("error", "Unable to edit this image");
    }
  }

  function setPrimary(idx: number) {
    const next = images.map((img, i) => ({
      ...img,
      is_primary: i === idx,
    }));
    const [chosen] = next.splice(idx, 1);
    const reordered = [chosen, ...next].map((img, i) => ({
      ...img,
      is_primary: i === 0,
      sort_order: i,
    }));
    onChange(reordered);
  }

  function removeImage(idx: number) {
    const filtered = images.filter((_, i) => i !== idx);
    onChange(
      filtered.map((img, i) => ({
        ...img,
        is_primary: i === 0,
        sort_order: i,
      })),
    );
  }

  function handleDropReorder(dropIdx: number) {
    if (dragIndex === null || dragIndex === dropIdx) return;
    const copy = [...images];
    const [moved] = copy.splice(dragIndex, 1);
    copy.splice(dropIdx, 0, moved);
    onChange(
      copy.map((img, i) => ({
        ...img,
        is_primary: i === 0,
        sort_order: i,
      })),
    );
    setDragIndex(null);
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingFiles(true);
        }}
        onDragLeave={() => setDraggingFiles(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingFiles(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
          draggingFiles
            ? "border-[#800020] bg-[#fff8e7]"
            : "border-[#d3bca7] bg-[#fffaf2]"
        }`}
      >
        <div className="mx-auto flex max-w-md flex-col items-center gap-3">
          <div className="rounded-full bg-[#800020]/10 p-3 text-[#800020]">
            <ImagePlus size={26} />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#421521]">
              Drag &amp; drop product photos here ({images.length}/10)
            </p>
            <p className="mt-0.5 text-xs text-[#766967]">
              JPG, PNG, WEBP up to 5 MB each · Auto-compressed for fast loading
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="solid inline-flex items-center gap-1.5 text-xs"
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={14} /> Browse / Gallery
            </button>
            <button
              type="button"
              className="outline inline-flex items-center gap-1.5 text-xs"
              onClick={() => cameraInput.current?.click()}
            >
              <Camera size={14} /> Take Photo
            </button>
          </div>
        </div>

        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={replaceInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (replaceIdx !== null) handleReplace(replaceIdx, e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((img, idx) => (
            <div
              key={`${img.url}-${idx}`}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropReorder(idx)}
              className={`group rounded-xl border bg-white p-2.5 shadow-xs transition ${
                img.is_primary
                  ? "border-[#800020] ring-1 ring-[#800020]/30"
                  : "border-[#eadfd6]"
              }`}
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-[#fffaf2]">
                <img
                  src={img.url}
                  alt={img.alt_text || "Product"}
                  className="h-full w-full object-cover"
                />
                {img.is_primary && (
                  <span className="absolute top-2 left-2 rounded-full bg-[#800020] px-2 py-0.5 text-[10px] font-semibold text-white">
                    Primary
                  </span>
                )}
                <span className="absolute top-2 right-2 cursor-grab rounded bg-black/50 p-1 text-white">
                  <GripVertical size={13} />
                </span>
                {img.uploading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-xs text-white">
                    <span>Uploading {img.progress || 50}%</span>
                  </div>
                )}
                {img.error && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-red-950/80 p-2 text-center text-xs text-white">
                    <span>{img.error}</span>
                    {img.localFile && (
                      <button
                        type="button"
                        onClick={() => retryUpload(idx)}
                        className="rounded bg-white px-2.5 py-1 text-[11px] font-semibold text-[#800020]"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-2 space-y-1.5">
                <input
                  value={img.alt_text}
                  onChange={(e) =>
                    onChange(
                      images.map((x, i) =>
                        i === idx ? { ...x, alt_text: e.target.value } : x,
                      ),
                    )
                  }
                  placeholder="Image alt text"
                  className="w-full rounded border border-[#eadfd6] px-2 py-1 text-xs"
                />
                <select
                  value={img.colour}
                  onChange={(e) =>
                    onChange(
                      images.map((x, i) =>
                        i === idx ? { ...x, colour: e.target.value } : x,
                      ),
                    )
                  }
                  className="w-full rounded border border-[#eadfd6] px-2 py-1 text-xs"
                >
                  <option value="">All colours</option>
                  {COLOUR_SWATCHES.map((c) => (
                    <option key={c.name} value={c.name}>
                      Colour: {c.name}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                  <div className="flex gap-1">
                    {!img.is_primary && (
                      <button
                        type="button"
                        title="Set as primary"
                        onClick={() => setPrimary(idx)}
                        className="rounded border border-[#eadfd6] p-1 text-[#800020] hover:bg-[#fff8e7]"
                      >
                        <Star size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Rotate 90°"
                      onClick={() => transformImage(idx, { rotateDeg: 90 })}
                      className="rounded border border-[#eadfd6] p-1 text-[#421521] hover:bg-[#fffaf2]"
                    >
                      <RotateCw size={13} />
                    </button>
                    <button
                      type="button"
                      title="Crop 1:1"
                      onClick={() => transformImage(idx, { cropSquare: true })}
                      className="rounded border border-[#eadfd6] p-1 text-[#421521] hover:bg-[#fffaf2]"
                    >
                      <Crop size={13} />
                    </button>
                    <button
                      type="button"
                      title="Replace"
                      onClick={() => {
                        setReplaceIdx(idx);
                        replaceInput.current?.click();
                      }}
                      className="rounded border border-[#eadfd6] p-1 text-[#421521] hover:bg-[#fffaf2]"
                    >
                      <RefreshCw size={13} />
                    </button>
                    <button
                      type="button"
                      title="Full preview"
                      onClick={() => setLightboxUrl(img.url)}
                      className="rounded border border-[#eadfd6] p-1 text-[#421521] hover:bg-[#fffaf2]"
                    >
                      <Expand size={13} />
                    </button>
                  </div>
                  <button
                    type="button"
                    title="Remove image"
                    onClick={() => removeImage(idx)}
                    className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Optional product video */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eadfd6] bg-[#fffaf2] px-3 py-2 text-xs">
        <span className="flex items-center gap-2 font-medium text-[#421521]">
          <Video size={14} className="text-[#800020]" />
          Optional product video URL (or MP4/WebM)
        </span>
        <div className="flex flex-1 items-center gap-2 sm:max-w-sm">
          <input
            value={videoUrl}
            onChange={(e) => onVideoChange(e.target.value)}
            placeholder="https://... (optional)"
            className="w-full rounded border border-[#eadfd6] bg-white px-2.5 py-1 text-xs"
          />
          <input
            ref={videoInput}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f || !client) return;
              if (f.size > MAX_BYTES) {
                notify("error", "Video must be <= 5 MB for the silks storage bucket.");
                return;
              }
              const path = `videos/${crypto.randomUUID()}.mp4`;
              const { error } = await client.storage.from("silks").upload(path, f, {
                contentType: f.type,
              });
              if (error) {
                notify("error", "Bucket restricts uploads to JPEG/PNG/WEBP; paste a video URL instead.");
              } else {
                onVideoChange(client.storage.from("silks").getPublicUrl(path).data.publicUrl);
                notify("success", "Video uploaded");
              }
            }}
          />
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 rounded-full bg-white p-2 text-[#222]"
            onClick={() => setLightboxUrl(null)}
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Full screen preview"
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}
