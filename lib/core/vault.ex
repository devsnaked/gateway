defmodule Core.Vault do
  @moduledoc """
  Cofre de criptografia (AES-256-GCM) dos segredos guardados no banco:
  credenciais de provedores e secrets de webhook.

  A chave vem de `config :gateway, Core.Vault` (dev/test) ou da variável
  `CLOAK_KEY` (base64 de 32 bytes) em produção. Trocar a chave sem migrar os
  dados torna os segredos existentes ilegíveis.
  """
  use Cloak.Vault, otp_app: :gateway
end
