import * as React from "react";
import { Paperclip, X } from "lucide-react";

/* ── Attachments for Change rate (Mahad, 2 Dec 2026) ──────────────────
 * Optional proof for a PO's changed rate: the other rate type or a rate
 * entered by hand. Ported from Partners' Attachments section
 * (CreatePartnerStep2 AttachmentsSection), then made compact (7 Dec 2026,
 * round 2): an "Attach file (optional)" link button and the files as small
 * removable chips. Controlled, so the dialog saves the files with the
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

/** A file as a small chip: paperclip, name, size; removable when given
 *  onRemove (7 Dec 2026, round 2). */
export function AttachmentChip({ name, size, onRemove }: { name: string; size?: string; onRemove?: () => void }) {
  return (
    <span
      className="inline-flex items-center gap-1 max-w-[240px] h-6 pl-1.5 pr-1 rounded-md border border-slate-200 bg-white text-[11px] text-slate-700"
      title={size ? `${name} · ${size}` : name}
    >
      <Paperclip className="w-3 h-3 text-slate-400 shrink-0" aria-hidden />
      <span className="truncate" style={{ fontWeight: 500 }}>{name}</span>
      {size && <span className="text-slate-400 shrink-0">{size}</span>}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="ml-0.5 w-4 h-4 rounded flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      ) : (
        <span className="w-0.5" />
      )}
    </span>
  );
}

/** "📎 Attach file (optional)" as a link button, the chosen files as chips
 *  under it (7 Dec 2026, round 2: in place of the dashed drop zone). Same
 *  data as before; dropping files on the button still adds them. */
export function RateAttachments({ files, onChange }: { files: RateAttachment[]; onChange: (next: RateAttachment[]) => void }) {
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
    <div className="space-y-1.5">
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
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className="inline-flex items-center gap-1.5 text-[11.5px] text-primary hover:underline underline-offset-2 cursor-pointer"
        style={{ fontWeight: 500 }}
      >
        <Paperclip className="w-3.5 h-3.5" aria-hidden />
        Attach file <span className="text-slate-400" style={{ fontWeight: 400 }}>(optional)</span>
      </button>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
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
