type Tone = "ink" | "lime";

export function BrainHQMark({ tone = "ink", className = "" }: { tone?: Tone; className?: string }) {
  const color = tone === "lime" ? "bg-[#d7ff45]" : "bg-[#f7f7f2]";
  return <span aria-hidden="true" className={`grid grid-cols-2 gap-[13%] ${className}`}><i className={`${color} block rounded-[48%_43%_46%_41%]`} /><i className={`${color} block rounded-[42%_51%_44%_49%]`} /><i className={`${color} block rounded-[47%_40%_51%_45%]`} /><i className={`${color} block rounded-[45%_48%_42%_50%]`} /></span>;
}

export function BrainHQWordmark({ tone = "ink", className = "" }: { tone?: Tone; className?: string }) {
  return <span className={`inline-flex items-center gap-2.5 ${tone === "lime" ? "text-[#d7ff45]" : "text-[#f7f7f2]"} ${className}`}><BrainHQMark tone={tone} className="h-7 w-7" /><strong className="text-base tracking-[-0.06em]">BrainHQ</strong></span>;
}
