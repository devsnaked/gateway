import { Check, Copy } from "lucide-react";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LANGUAGE_LABEL, type Language } from "@/lib/docs-samples";
import { highlight, type CodeLanguage } from "@/lib/highlight";

const SYNTAX: Record<Language, CodeLanguage> = { curl: "bash", node: "javascript", python: "python", php: "php" };

/** Linguagem escolhida nos exemplos: vale para a página inteira, como nas docs de gateways. */
export const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void }>({
  language: "curl",
  setLanguage: () => {},
});

const INLINE = {
  c: <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]" />,
  b: <strong className="font-medium text-foreground" />,
};

/** Parágrafo traduzido com `<c>` (código) e `<b>` (destaque). */
export function Text({ k, className }: { k: string; className?: string }) {
  return (
    <p className={className ?? "text-sm leading-relaxed text-muted-foreground"}>
      <Trans i18nKey={k} components={INLINE} />
    </p>
  );
}

/** Trecho traduzido inline (células de tabela, itens de lista). */
export function Inline({ k }: { k: string }) {
  return <Trans i18nKey={k} components={INLINE} />;
}

export function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-20 text-lg font-semibold tracking-tight">
      {children}
    </h2>
  );
}

export function SubTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold">{children}</h3>;
}

/** Método + caminho do endpoint, como nas referências de API. */
export function Endpoint({ method, path }: { method: "GET" | "POST"; path: string }) {
  return (
    <div className="flex items-center gap-2 font-mono text-xs">
      <Badge variant={method === "POST" ? "default" : "secondary"} className="font-mono">
        {method}
      </Badge>
      <span>{path}</span>
    </div>
  );
}

function CopyButton({ code }: { code: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-7"
      aria-label={t("docs.copy")}
      onClick={async () => {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        toast.success(t("docs.copied"));
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </Button>
  );
}

function Pre({ code, language }: { code: string; language: CodeLanguage }) {
  const html = useMemo(() => highlight(code, language), [code, language]);
  return (
    <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">
      {/* highlight.js escapa o código; o HTML só tem spans de token */}
      <code dangerouslySetInnerHTML={{ __html: html }} />
    </pre>
  );
}

/** Bloco de código com título e botão de copiar. */
export function CodeBlock({ title, code, language = "json" }: { title: string; code: string; language?: CodeLanguage }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-muted/30">
      <div className="flex h-9 items-center justify-between border-b px-3 text-xs font-medium text-muted-foreground">
        {title}
        <CopyButton code={code} />
      </div>
      <Pre code={code} language={language} />
    </div>
  );
}

/** Exemplos por linguagem, em abas sincronizadas com o resto da página. */
export function CodeTabs({ title, samples }: { title: string; samples: Partial<Record<Language, string>> }) {
  const { language, setLanguage } = useContext(LanguageContext);
  const languages = Object.keys(samples) as Language[];
  const active = languages.includes(language) ? language : languages[0];

  return (
    <Tabs
      value={active}
      onValueChange={(value) => setLanguage(value as Language)}
      className="gap-0 overflow-hidden rounded-lg border bg-muted/30"
    >
      <div className="flex h-9 items-center justify-between gap-2 border-b pr-1 pl-3">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        <div className="flex items-center gap-1">
          <TabsList className="h-7 bg-transparent p-0">
            {languages.map((item) => (
              <TabsTrigger key={item} value={item} className="h-6 px-2 text-xs">
                {LANGUAGE_LABEL[item]}
              </TabsTrigger>
            ))}
          </TabsList>
          <CopyButton code={samples[active] ?? ""} />
        </div>
      </div>
      {languages.map((item) => (
        <TabsContent key={item} value={item} className="mt-0">
          <Pre code={samples[item] ?? ""} language={SYNTAX[item]} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

export interface FieldRow {
  name: string;
  type: string;
  required?: boolean;
  /** Chave de i18n da descrição. */
  description: string;
}

/** Tabela de parâmetros/campos: nome e tipo em mono, descrição traduzida. */
export function FieldTable({ rows }: { rows: FieldRow[] }) {
  const { t } = useTranslation();

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.name} className="hover:bg-transparent">
              <TableCell className="w-48 px-3 py-2.5 align-top">
                <div className="font-mono text-xs font-medium">{row.name}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {row.type}
                  {row.required !== undefined && (
                    <span className={row.required ? "text-amber-700 dark:text-amber-300" : undefined}>
                      {" · "}
                      {row.required ? t("docs.required") : t("docs.optional")}
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell className="px-3 py-2.5 text-sm whitespace-normal text-muted-foreground">
                <Inline k={row.description} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Tabela simples de valor (mono) + descrição: status, eventos, códigos de erro. */
export function ValueTable({ header, rows }: { header: [string, string]; rows: [ReactNode, string][] }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-9 w-48 px-3 text-xs text-muted-foreground">{header[0]}</TableHead>
            <TableHead className="h-9 px-3 text-xs text-muted-foreground">{header[1]}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([value, description], index) => (
            <TableRow key={index} className="hover:bg-transparent">
              <TableCell className="px-3 py-2 align-top font-mono text-xs">{value}</TableCell>
              <TableCell className="px-3 py-2 text-sm whitespace-normal text-muted-foreground">
                <Inline k={description} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
