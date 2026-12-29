import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import http from "highlight.js/lib/languages/http";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import php from "highlight.js/lib/languages/php";
import python from "highlight.js/lib/languages/python";

/** Só as linguagens dos exemplos da documentação (mantém o chunk da página pequeno). */
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("http", http);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("php", php);
hljs.registerLanguage("python", python);

export type CodeLanguage = "bash" | "http" | "javascript" | "json" | "php" | "python";

/** HTML com as classes `hljs-*` (o tema está em app.css); o highlight.js escapa o código. */
export function highlight(code: string, language: CodeLanguage): string {
  return hljs.highlight(code, { language }).value;
}
