import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Exemplo em Node.js; o formato é o mesmo em qualquer linguagem.
const EXAMPLE = `const header = req.headers["x-gateway-signature"]; // "t=1735689600,v1=5f2b..."
const { t, v1 } = Object.fromEntries(header.split(",").map((part) => part.split("=")));
const expected = crypto.createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex");
const valid =
  v1?.length === expected.length &&
  crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected)) &&
  Math.abs(Date.now() / 1000 - Number(t)) < 300;`;

/** Como o cliente valida a assinatura `x-gateway-signature` das entregas. */
export function SignatureHelp() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4" />
          {t("integration.webhooks.signature.title")}
        </CardTitle>
        <CardDescription>{t("integration.webhooks.signature.intro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          {(["step1", "step2", "step3", "step4"] as const).map((step) => (
            <li key={step}>{t(`integration.webhooks.signature.${step}`)}</li>
          ))}
        </ol>
        <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">
          <code>{EXAMPLE}</code>
        </pre>
      </CardContent>
    </Card>
  );
}
