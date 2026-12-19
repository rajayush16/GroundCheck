import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EditorProps {
  id: string;
  label: string;
  text: string;
  max: number;
  placeholder: string;
  onChange: (text: string) => void;
  onFile?: (file: File) => void;
}

export function Editor({ id, label, text, max, placeholder, onChange, onFile }: EditorProps) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-1 border-b border-line bg-canvas px-3 sm:px-4">
        <label htmlFor={id} className="text-[15px] font-medium">{label}</label>
        <div className="flex items-center">
          {onFile && (
            <>
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded px-2 text-[13px] text-secondary hover:bg-zinc-100 focus-within:outline-2 focus-within:outline-accent pointer-coarse:min-h-11">
                <Upload size={14} aria-hidden /> Upload .txt
                <input type="file" aria-label="Upload TXT reference" accept=".txt,text/plain" className="sr-only"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) onFile(file);
                    event.currentTarget.value = "";
                  }} />
              </label>
              <span className="mx-1 h-3 border-l border-line" aria-hidden />
            </>
          )}
          <Button variant="ghost" className="-mr-2 px-2 font-normal" onClick={() => onChange("")}
            aria-label={`Clear ${label.toLowerCase()}`} disabled={!text}>Clear</Button>
        </div>
      </div>
      <textarea id={id} value={text} onChange={(event) => onChange(event.target.value)}
        aria-describedby={id + "-count"} placeholder={placeholder} maxLength={max}
        className="min-h-40 w-full flex-1 resize-y px-4 py-3 text-base leading-6 placeholder:text-muted md:min-h-0 md:resize-none md:text-[15px]" />
      <div id={id + "-count"} className="px-4 pb-3 pt-2 text-right font-mono text-xs text-muted">
        {text.length.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
        <span className="sr-only"> characters</span>
      </div>
    </div>
  );
}
