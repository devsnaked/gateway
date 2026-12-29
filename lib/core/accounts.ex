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

  @doc """
  Pede o link de recuperação de senha. Sempre retorna `:ok`, exista ou não o
  email (sem enumeração de usuários); só usuários ativos recebem o email.
  """
  def request_password_reset(email) do
    _ =
      AshAuthentication.Strategy.action(password_strategy(), :reset_request, %{"email" => email})

    :ok
  end

  @doc """
  Troca a senha com o token recebido por email. O token é de uso único e as
  sessões existentes do usuário são revogadas. Erros: `{:error, :invalid_token}`
  ou `{:error, %Ash.Error.Invalid{}}` (senha inválida ou sem confirmação).
  """
  def reset_password(token, password, password_confirmation) do
    case AshAuthentication.Strategy.action(password_strategy(), :reset, %{
           "reset_token" => token,
           "password" => password,
           "password_confirmation" => password_confirmation
         }) do
      {:ok, user} ->
        {:ok, user}

      {:error, %Ash.Error.Invalid{errors: errors} = error} ->
        if Enum.any?(errors, &match?(%{field: :reset_token}, &1)),
          do: {:error, :invalid_token},
          else: {:error, error}

      {:error, _} ->
        {:error, :invalid_token}
    end
  end

  defp password_strategy, do: AshAuthentication.Info.strategy!(Core.Accounts.User, :password)

  @doc "Carrega o que as policies precisam no ator (papel e cliente)."
  def load_actor!(user), do: Ash.load!(user, [:role, :merchant], authorize?: false)

  # Usuário de cliente suspenso não tem escopo válido: não entra.
  defp valid_actor(user) do
    if Core.Authz.scope(user), do: {:ok, user}, else: {:error, :invalid_credentials}
  end
end
