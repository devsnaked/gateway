defmodule Core.Secrets do
  use AshAuthentication.Secret

  def secret_for(
        [:authentication, :tokens, :signing_secret],
        Core.Accounts.User,
        _opts,
        _context
      ) do
    Application.fetch_env(:gateway, :token_signing_secret)
  end
end
