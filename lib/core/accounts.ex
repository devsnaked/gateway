defmodule Core.Accounts do
  @moduledoc "Usuários do painel, papéis e permissões, tokens de sessão."
  use Ash.Domain,
    otp_app: :gateway

  resources do
    resource Core.Accounts.Token

    resource Core.Accounts.Role do
      define :list_roles, action: :read
      define :get_role, action: :read, get_by: [:id]
      define :create_role, action: :create
      define :update_role, action: :update
      define :destroy_role, action: :destroy
      define :seed_role, action: :seed
    end

    resource Core.Accounts.User do
      define :list_users, action: :read
      define :get_user, action: :read, get_by: [:id]
      define :create_user, action: :create
      define :update_user, action: :update
      define :set_user_password, action: :set_password, args: [:password]
      define :change_password, action: :change_password
    end
  end

  @doc """
  Autentica por email e senha. Retorna o usuário (com o papel carregado) e o
  JWT da sessão em `user.__metadata__.token`.
  """
  def sign_in(email, password) do
    strategy = AshAuthentication.Info.strategy!(Core.Accounts.User, :password)

    case AshAuthentication.Strategy.action(strategy, :sign_in, %{
           "email" => email,
           "password" => password
         }) do
      {:ok, %Core.Accounts.User{} = user} -> user |> load_actor!() |> valid_actor()
      _ -> {:error, :invalid_credentials}
    end
  end

  @doc "Carrega o que as policies precisam no ator (papel e cliente)."
  def load_actor!(user), do: Ash.load!(user, [:role, :merchant], authorize?: false)

  # Usuário de cliente suspenso não tem escopo válido: não entra.
  defp valid_actor(user) do
    if Core.Authz.scope(user), do: {:ok, user}, else: {:error, :invalid_credentials}
  end
end
