"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface ExpandableTextProps {
  text: string;
  className?: string;
  collapsedClassName?: string;
  threshold?: number;
}

export default function ExpandableText({ text, className = "", collapsedClassName = "line-clamp-4", threshold = 220 }: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = text.length > threshold;

  return <div className="min-w-0">
    <p className={`${className} ${canExpand && !expanded ? collapsedClassName : ""}`}>{text}</p>
    {canExpand && <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-full text-sm font-semibold text-foreground/80 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {expanded ? <>Show less <ChevronUp className="size-4" /></> : <>Show more <ChevronDown className="size-4" /></>}
    </button>}
  </div>;
}
