/**
 * Exemplos de código da documentação. Uma requisição é descrita uma vez e
 * gerada em cURL, Node.js, Python e PHP, para os exemplos nunca divergirem
 * entre linguagens.
 */

export type Language = "curl" | "node" | "python" | "php";

export const LANGUAGE_LABEL: Record<Language, string> = {
  curl: "cURL",
  node: "Node.js",
  python: "Python",
  php: "PHP",
};

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface RequestSpec {
  method: "GET" | "POST";
  /** Caminho relativo à base da API, ex.: "/charges?limit=20". */
  path: string;
  body?: { [key: string]: Json };
}

const KEY = "gw_test_...";

function indent(text: string, spaces: number) {
  const pad = " ".repeat(spaces);
  return text
    .split("\n")
    .map((line, index) => (index === 0 ? line : pad + line))
    .join("\n");
}

function phpValue(value: Json, depth = 1): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value !== "object") return String(value);

  const pad = "    ".repeat(depth);
  const close = "    ".repeat(depth - 1);
  const entries = Array.isArray(value)
    ? value.map((item) => `${pad}${phpValue(item, depth + 1)},`)
    : Object.entries(value).map(([key, item]) => `${pad}"${key}" => ${phpValue(item, depth + 1)},`);
  return `[\n${entries.join("\n")}\n${close}]`;
}

/** Corpo JSON como literal Python (os exemplos não usam true/false/null). */
const pythonValue = (body: Json) => JSON.stringify(body, null, 4);

export function requestSample(spec: RequestSpec, baseUrl: string, language: Language): string {
  const url = `${baseUrl}${spec.path}`;
  const json = spec.body && JSON.stringify(spec.body, null, 2);

  switch (language) {
    case "curl": {
      const lines = [`curl${spec.method === "GET" ? "" : ` -X ${spec.method}`} "${url}"`, `  -H "Authorization: Bearer ${KEY}"`];
      if (json) lines.push(`  -H "Content-Type: application/json"`, `  -d '${indent(json, 2)}'`);
      return lines.join(" \\\n");
    }
    case "node": {
      const options = [`  method: "${spec.method}",`, "  headers: {", "    Authorization: `Bearer ${process.env.GATEWAY_API_KEY}`,"];
      if (json) options.push(`    "Content-Type": "application/json",`);
      options.push("  },");
      if (json) options.push(`  body: JSON.stringify(${indent(json, 2)}),`);
      return [`const response = await fetch("${url}", {`, ...options, "});", "const data = await response.json();"].join("\n");
    }
    case "python": {
      const call = spec.method === "GET" ? "requests.get" : "requests.post";
      const args = [`    "${url}",`, `    headers={"Authorization": f"Bearer {os.environ['GATEWAY_API_KEY']}"},`];
      if (spec.body) args.push(`    json=${indent(pythonValue(spec.body), 4)},`);
      return ["import os", "import requests", "", `response = ${call}(`, ...args, ")", "data = response.json()"].join("\n");
    }
    case "php": {
      const options = [
        ...(spec.method === "POST" ? ["    CURLOPT_POST => true,"] : []),
        "    CURLOPT_RETURNTRANSFER => true,",
        "    CURLOPT_HTTPHEADER => [",
        `        "Authorization: Bearer " . getenv("GATEWAY_API_KEY"),`,
        ...(spec.body ? [`        "Content-Type: application/json",`] : []),
        "    ],",
        ...(spec.body ? [`    CURLOPT_POSTFIELDS => json_encode(${phpValue(spec.body, 2)}),`] : []),
      ];
      return ["<?php", `$ch = curl_init("${url}");`, "curl_setopt_array($ch, [", ...options, "]);", "$data = json_decode(curl_exec($ch), true);"].join(
        "\n",
      );
    }
  }
}

/** Verificação da assinatura do webhook (x-gateway-signature) por linguagem. */
export const WEBHOOK_VERIFY: Record<Exclude<Language, "curl">, string> = {
  node: `import crypto from "node:crypto";
import express from "express";

const app = express();
const secret = process.env.GATEWAY_WEBHOOK_SECRET; // whsec_...

// Use o corpo bruto: a assinatura é calculada sobre os bytes recebidos
app.post("/webhooks/gateway", express.raw({ type: "application/json" }), (req, res) => {
  const header = req.get("x-gateway-signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=")));
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${parts.t}.\${req.body}\`)
    .digest("hex");

  const valid =
    typeof parts.v1 === "string" &&
    parts.v1.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
  const recent = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300;
  if (!valid || !recent) return res.sendStatus(400);

  const event = JSON.parse(req.body);
  // event.id identifica o evento (igual em todas as tentativas)
  console.log(event.type, event.data.id);
  res.sendStatus(200);
});`,
  python: `import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

app = Flask(__name__)
SECRET = os.environ["GATEWAY_WEBHOOK_SECRET"].encode()  # whsec_...


@app.post("/webhooks/gateway")
def gateway_webhook():
    header = request.headers.get("x-gateway-signature", "")
    parts = dict(part.split("=", 1) for part in header.split(",") if "=" in part)
    payload = request.get_data()  # corpo bruto
    expected = hmac.new(SECRET, parts.get("t", "").encode() + b"." + payload, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected, parts.get("v1", "")):
        abort(400)
    if abs(time.time() - int(parts.get("t", "0"))) > 300:
        abort(400)

    event = request.get_json()
    print(event["type"], event["data"]["id"])
    return "", 200`,
  php: `<?php
$secret = getenv("GATEWAY_WEBHOOK_SECRET"); // whsec_...
$payload = file_get_contents("php://input"); // corpo bruto

parse_str(str_replace(",", "&", $_SERVER["HTTP_X_GATEWAY_SIGNATURE"] ?? ""), $parts);
$expected = hash_hmac("sha256", ($parts["t"] ?? "") . "." . $payload, $secret);

if (!hash_equals($expected, $parts["v1"] ?? "") || abs(time() - (int) ($parts["t"] ?? 0)) > 300) {
    http_response_code(400);
    exit;
}

$event = json_decode($payload, true);
error_log($event["type"] . " " . $event["data"]["id"]);
http_response_code(200);`,
};

export const CHARGE_OBJECT = `{
  "id": "0b7e5c1e-2f4a-4d0e-9a51-6c3f2d1b8e90",
  "object": "charge",
  "mode": "test",
  "status": "pending",
  "amount_cents": 2590,
  "paid_amount_cents": null,
  "description": "Pedido 42",
  "external_id": "pedido-42",
  "txid": "K4ZQ7M2XW9RT5BNC3HJD8FLP6VGS2QAY",
  "pix_copy_paste": "00020126580014br.gov.bcb.pix...6304ABCD",
  "end_to_end_id": null,
  "payer": { "name": "Ana Souza", "document": "12345678909" },
  "payer_info": null,
  "failure_reason": null,
  "expires_at": "2026-12-29T15:32:10.000000Z",
  "paid_at": null,
  "refunded_at": null,
  "created_at": "2026-12-29T14:32:10.000000Z"
}`;

export const PAYOUT_OBJECT = `{
  "id": "5d2a9f0c-7b1e-4c3a-8e6d-2f9b1a4c7e35",
  "object": "payout",
  "mode": "test",
  "status": "authorized",
  "amount_cents": 10000,
  "fee_cents": 50,
  "key_type": "cpf",
  "key": "12345678909",
  "description": "Repasse dezembro",
  "external_id": "repasse-7",
  "end_to_end_id": null,
  "receiver": null,
  "failure_code": null,
  "failure_reason": null,
  "completed_at": null,
  "created_at": "2026-12-29T14:35:02.000000Z"
}`;

export const LIST_RESPONSE = `{
  "data": [
    { "id": "0b7e5c1e-…", "object": "charge", "status": "paid", "...": "..." },
    { "id": "9c41d7a2-…", "object": "charge", "status": "pending", "...": "..." }
  ],
  "has_more": true,
  "next_cursor": "g3QAAAACZAACaWRtAAAAJDljNDFk..."
}`;

export const ERROR_RESPONSE = `{
  "error": {
    "code": "validation_error",
    "message": "Invalid request",
    "fields": {
      "amount_cents": "must be greater than or equal to 1"
    }
  }
}`;

export const CONFLICT_RESPONSE = `{
  "error": {
    "code": "conflict",
    "message": "Conflicts with an existing operation",
    "fields": {
      "external_id": "already used for a different operation"
    }
  }
}`;

export const WEBHOOK_REQUEST = `POST /webhooks/gateway HTTP/1.1
content-type: application/json
user-agent: Gateway-Webhooks/1.0
x-gateway-event: charge.paid
x-gateway-event-id: 3f6c2b8e-1d4a-4f7e-9b2c-5a8d0e1f7c64
x-gateway-delivery: 7a1e9c3d-2b5f-4e8a-9d6c-1f3b5e7a9c20
x-gateway-signature: t=1767018730,v1=5f2b9c…

{
  "id": "3f6c2b8e-1d4a-4f7e-9b2c-5a8d0e1f7c64",
  "type": "charge.paid",
  "created_at": "2026-12-29T14:32:10Z",
  "data": {
    "id": "0b7e5c1e-2f4a-4d0e-9a51-6c3f2d1b8e90",
    "object": "charge",
    "status": "paid",
    "amount_cents": 2590,
    "paid_amount_cents": 2590,
    "...": "..."
  }
}`;
