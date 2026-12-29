export interface Ref {
  id: string;
  name: string;
}

export interface Charge {
  id: string;
  mode: "live" | "test";
  status: string;
  amountCents: number;
  paidAmountCents: number | null;
  description: string | null;
  externalId: string | null;
  txid: string;
  pixCopyPaste: string | null;
  endToEndId: string | null;
  payer: { name?: string; document?: string; email?: string } | null;
  payerInfo: { name?: string; document?: string } | null;
  failureReason: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  merchant: Ref;
  provider: (Ref & { environment: string }) | null;
}

export interface Payout {
  id: string;
  mode: "live" | "test";
  status: string;
  amountCents: number;
  feeCents: number | null;
  keyType: string;
  key: string;
  description: string | null;
  externalId: string | null;
  endToEndId: string | null;
  receiver: { name?: string; document?: string } | null;
  failureCode: string | null;
  failureReason: string | null;
  completedAt: string | null;
  createdAt: string;
  merchant: Ref;
  provider: (Ref & { environment: string }) | null;
}
