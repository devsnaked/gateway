defmodule Core.Accounts.Senders.PasswordReset do
  @moduledoc """
  Envia o link de recuperação de senha. Chamado pelo AshAuthentication só
  quando o usuário existe e está ativo. O token nunca vai para o log.
  """
  use AshAuthentication.Sender

  import Swoosh.Email
  require Logger

  @impl true
  def send(user, token, _opts) do
    url = Web.Endpoint.url() <> "/reset-password/" <> token

    new()
    |> to({user.name, to_string(user.email)})
    |> from(Core.Mailer.from())
    |> subject("Redefinição de senha do Gateway")
    |> text_body(text(user.name, url))
    |> html_body(html(user.name, url))
    |> Core.Mailer.deliver()
    |> case do
      {:ok, _} ->
        :ok

      {:error, reason} ->
        Logger.error("Falha ao enviar email de recuperação de senha: #{inspect(reason)}")
        :ok
    end
  end

  defp text(name, url) do
    """
    Olá, #{name}.

    Recebemos um pedido para redefinir a sua senha do Gateway. Para escolher uma senha nova, acesse:

    #{url}

    O link vale por 1 hora e só pode ser usado uma vez. Se você não fez esse pedido, ignore este email: a sua senha continua a mesma.
    """
  end

  defp html(name, url) do
    name = name |> Phoenix.HTML.html_escape() |> Phoenix.HTML.safe_to_string()

    """
    <p>Olá, #{name}.</p>
    <p>Recebemos um pedido para redefinir a sua senha do Gateway.</p>
    <p><a href="#{url}">Definir uma senha nova</a></p>
    <p>O link vale por 1 hora e só pode ser usado uma vez. Se você não fez esse pedido, ignore este email: a sua senha continua a mesma.</p>
    """
  end
end
