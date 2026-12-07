import * as React from "react";
import { Paperclip, Trash2, Upload, X } from "lucide-react";

/* ── Attachments for Change rate (Mahad, 2 Dec 2026) ──────────────────
 * Optional proof for a changed rate: the other rate type or a rate
 * entered by hand. Ported from Partners' Attachments section
 * (CreatePartnerStep2 AttachmentsSection): the header with its count, the
 * dashed drop zone ("Click to upload or drag and drop") and the file list
 * with a remove button. Controlled, so the dialog saves the files with the
 * change. */

export interface RateAttachment {
  id: string;
  name: string;
  /** "245.3 KB" */
  size: string;
  type: string;
}

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
};

const getFileIcon = (type: string) => {
  if (type.startsWith("image/")) return "\u{1F5BC}\u{FE0F}";
  if (type.includes("pdf")) return "\u{1F4C4}";
  if (type.includes("spreadsheet") || type.includes("excel") || type.includes("csv")) return "\u{1F4CA}";
  if (type.includes("word") || type.includes("document")) return "\u{1F4DD}";
  return "\u{1F4CE}";
};

/** The rate lock's attachments (7 Dec 2026, round 2): a compact
 *  "Attach file (optional)" link with a paperclip in place of the drop
 *  zone; the files picked show as small removable chips. Same data. */
export function RateAttachments({
  files,
  onChange,
  compact = false,
}: {
  files: RateAttachment[];
  onChange: (next: RateAttachment[]) => void;
  compact?: boolean;
}) {
  const [dragActive, setDragActive] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const added = Array.from(fileList).map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      name: f.name,
      size: formatFileSize(f.size),
      type: f.type,
    }));
    onChange([...files, ...added]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    handleFiles(e.dataTransfer.files);
  };

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline cursor-pointer"
          style={{ fontWeight: 500 }}
        >
          <Paperclip className="w-3.5 h-3.5" />
          Attach file <span className="text-slate-400" style={{ fontWeight: 400 }}>(optional)</span>
        </button>
        {files.map((file) => (
          <span
            key={file.id}
            className="inline-flex items-center gap-1 max-w-[220px] pl-2 pr-1 py-0.5 rounded-md border border-slate-200 bg-white text-[11px] text-slate-700"
            title={`${file.name} · ${file.size}`}
          >
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              onClick={() => onChange(files.filter((f) => f.id !== file.id))}
              aria-label={`Remove ${file.name}`}
              className="w-4 h-4 shrink-0 rounded flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <div className="w-6 h-6 rounded-md bg-primary/[0.08] flex items-center justify-center shrink-0">
          <Paperclip className="w-3.5 h-3.5 text-primary" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-foreground" style={{ fontWeight: 600 }}>Attachments</span>
          <span className="text-[11px] text-slate-400">(optional)</span>
          {files.length > 0 && (
            <span className="text-[10px] text-slate-500 bg-muted px-1.5 py-0.5 rounded-full" style={{ fontWeight: 500 }}>{files.length}</span>
          )}
        </div>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-lg border-2 border-dashed p-3 text-center cursor-pointer transition-all ${
          dragActive ? "border-primary bg-accent/30" : "border-border bg-white hover:border-slate-300 hover:bg-[#FAFBFC]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-2">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${dragActive ? "bg-[#D6E8FF] text-primary" : "bg-muted text-slate-400"}`}>
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-foreground" style={{ fontWeight: 500 }}>
              <span className="text-primary">Click to upload</span> or drag and drop
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">Images up to 10 MB. All other file types up to 100 MB</p>
          </div>
        </div>
      </div>

      {/* Uploaded files list */}
      {files.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-border bg-white hover:bg-[#FAFBFC] transition-colors group"
            >
              <span className="text-base">{getFileIcon(file.type)}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] text-foreground truncate" style={{ fontWeight: 500 }}>{file.name}</p>
                <p className="text-[11px] text-slate-400">{file.size}</p>
              </div>
              <button
                type="button"
                onClick={() => onChange(files.filter((f) => f.id !== file.id))}
                aria-label={`Remove ${file.name}`}
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors sm:opacity-0 sm:group-hover:opacity-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
