"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "cn";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

interface DetailCodeBlockProps {
  title: string;
  value: string;
  language: string;
  label: string;
  copyLabel: string;
  copyMessage: string;
  disabled?: boolean;
  loading?: boolean;
  contentClassName?: string;
}

export function DetailCodeBlock({
  title,
  value,
  language,
  label,
  copyLabel,
  copyMessage,
  disabled = false,
  loading = false,
  contentClassName,
}: DetailCodeBlockProps) {
  const t = useTranslations("Detail");
  // Large SVGs stay selectable without creating thousands of highlighted tokens.
  const lines = useHighlightedCode(
    value,
    !disabled && value && value.length <= 100_000 ? language : "text",
  );

  return (
    <CodeBlock size="sm" aria-busy={loading}>
      <CodeBlockHeader>
        <CodeBlockTitle className="font-mono" title={title}>
          {title}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton
            value={value}
            copyLabel={copyLabel}
            copiedLabel={t("copied")}
            disabled={disabled || !value}
            onCopy={() => toast.success(copyMessage, { duration: 1800 })}
            onCopyError={() => toast.error(t("clipboardError"))}
          />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        aria-label={label}
        className={cn("max-h-80 selection:bg-primary/20", contentClassName)}
      >
        {value && lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}
