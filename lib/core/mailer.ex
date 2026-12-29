defmodule Core.Mailer do
  @moduledoc "Envio de emails do sistema (adaptador por ambiente em `config/*.exs`)."
  use Swoosh.Mailer, otp_app: :gateway

  @doc "Remetente padrão (`MAIL_FROM`), no formato `{nome, endereço}`."
  def from do
    value = Application.get_env(:gateway, :mail_from, "Gateway <no-reply@localhost>")

    case Regex.run(~r/^\s*(.*?)\s*<([^>]+)>\s*$/, value) do
      [_, name, address] -> {name, address}
      _ -> {"", String.trim(value)}
    end
  end
end
