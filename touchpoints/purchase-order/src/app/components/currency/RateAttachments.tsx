import * as React from "react";
import { Paperclip, Upload, X } from "lucide-react";

/* ── Supporting Documents for a rate (7 Dec 2026, Mahreen) ─────────────
 * One look for every rate's proof, in every module: the Dispute card's
 * Supporting Documents (customer invoicing), a small label, the dashed
 * drop zone ("Click to upload or drag and drop") and the files as
 * removable chips under it. Changing a rate and locking a rate each keep
 * their own reason and their own documents (7 Dec 2026), so a dialog
 * renders this once per reason. Controlled, so the dialog saves the files
 * with the change. */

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

/** A file as a small chip: paperclip, name, size; removable when given
 *  onRemove. */
export function AttachmentChip({ name, size, onRemove }: { name: string; size?: string; onRemove?: () => void }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 max-w-[240px] px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-600"
      style={{ fontWeight: 500 }}
      title={size ? `${name} · ${size}` : name}
    >
      <Paperclip className="w-2.5 h-2.5 text-slate-400 shrink-0" aria-hidden />
      <span className="truncate">{name}</span>
      {size && <span className="text-slate-400 shrink-0" style={{ fontWeight: 400 }}>{size}</span>}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="ml-0.5 p-0.5 rounded-sm text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </span>
  );
}

export function RateAttachments({
  files,
  onChange,
  title = "Supporting Documents",
  hint,
  compact = false,
  fill = false,
}: {
  files: RateAttachment[];
  onChange: (next: RateAttachment[]) => void;
  /** The label over the drop zone. */
  title?: string;
  /** A line under the label, e.g. "Such as the bank advice." */
  hint?: string;
  /** A shorter drop zone, for tight cards. */
  compact?: boolean;
  /** The drop zone grows to the height of what sits beside it (the
   *  Reason box in Currency configuration, 11 Dec 2026). */
  fill?: boolean;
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

  return (
    <div className={fill ? "h-full flex flex-col" : "space-y-1.5"}>
      <div className={fill ? "mb-1" : undefined}>
        <span className="block text-[11px] text-slate-600" style={{ fontWeight: 600 }}>{title}</span>
        {hint && <span className="block text-[11px] text-slate-400 mt-0.5">{hint}</span>}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
        className="hidden"
        aria-hidden
        tabIndex={-1}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`w-full flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 ${fill ? "flex-1 min-h-[92px]" : ""} ${compact ? "py-2.5" : "py-4"} transition-colors cursor-pointer ${
          dragActive ? "border-primary bg-primary/[0.04]" : "border-slate-300 bg-white hover:border-primary/50 hover:bg-primary/[0.03]"
        }`}
      >
        {!compact && (
          <span className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">
            <Upload className="w-4 h-4 text-slate-500" />
          </span>
        )}
        <span className={`text-[11px] text-slate-600 ${compact ? "" : "mt-1"}`} style={{ fontWeight: 500 }}>
          <span className="text-primary" style={{ fontWeight: 600 }}>Click to upload</span> or drag and drop
        </span>
        <span className="text-[10px] text-slate-400">PDF, DOC, XLS, PNG, JPG up to 10MB</span>
      </button>
      {files.length > 0 && (
        <div className={`flex flex-wrap gap-1.5 ${fill ? "pt-2" : "pt-0.5"}`}>
          {files.map((file) => (
            <AttachmentChip
              key={file.id}
              name={file.name}
              size={file.size}
              onRemove={() => onChange(files.filter((f) => f.id !== file.id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
