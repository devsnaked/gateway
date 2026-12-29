defmodule Core.Accounts.User do
  @moduledoc """
  Usuário do painel. Não há cadastro público: usuários são criados por quem
  tem `users.manage`. O papel (`role`) define permissões e escopo; usuários
  inativos não entram e perdem a sessão.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Accounts,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshAuthentication]

  alias Core.Authz.Checks.{Can, CanAccess}

  authentication do
    add_ons do
      log_out_everywhere do
        apply_on_password_change? true
      end
    end

    tokens do
      enabled? true
      token_resource Core.Accounts.Token
      signing_secret Core.Secrets
      store_all_tokens? true
      require_token_presence_for_authentication? true
    end

    strategies do
      password :password do
        identity_field :email
        hash_provider AshAuthentication.BcryptProvider
        registration_enabled? false
        sign_in_tokens_enabled? false

        resettable do
          sender Core.Accounts.Senders.PasswordReset
          token_lifetime {1, :hours}
          password_reset_action_name :reset_password_with_token
          request_password_reset_action_name :request_password_reset_token
        end
      end
    end
  end

  postgres do
    table "users"
    repo Core.Repo

    references do
      reference :role, on_delete: :restrict
      reference :merchant, on_delete: :restrict
    end
  end

  actions do
    defaults [:read]

    read :get_by_subject do
      description "Usuário ativo pelo subject do JWT (carregamento da sessão)."
      argument :subject, :string, allow_nil?: false
      get? true
      filter expr(active == true)
      prepare AshAuthentication.Preparations.FilterBySubject
    end

    read :get_active_by_email do
      description "Usuário ativo pelo email (destinatário da recuperação de senha)."
      argument :email, :ci_string, allow_nil?: false
      get? true
      filter expr(email == ^arg(:email) and active == true)
    end

    action :request_password_reset_token do
      description "Envia o link de recuperação se houver usuário ativo com o email."
      argument :email, :ci_string, allow_nil?: false

      run {AshAuthentication.Strategy.Password.RequestPasswordReset, action: :get_active_by_email}
    end

    update :reset_password_with_token do
      description "Troca a senha com o token do email; as sessões existentes são revogadas."
      require_atomic? false
      accept []
      argument :reset_token, :string, allow_nil?: false, sensitive?: true

      argument :password, :string,
        sensitive?: true,
        allow_nil?: false,
        constraints: [min_length: 8]

      argument :password_confirmation, :string, sensitive?: true, allow_nil?: false

      validate AshAuthentication.Strategy.Password.ResetTokenValidation
      validate AshAuthentication.Strategy.Password.PasswordConfirmationValidation
      change AshAuthentication.Strategy.Password.HashPasswordChange
      # exigido pela estratégia; o JWT gerado não é usado (o usuário entra de novo pelo login)
      change AshAuthentication.GenerateTokenChange

      metadata :token, :string do
        allow_nil? false
      end
    end

    read :sign_in_with_password do
      description "Login com email e senha; só usuários ativos."
      get? true
      filter expr(active == true)

      argument :email, :ci_string, allow_nil?: false

      argument :password, :string do
        allow_nil? false
        sensitive? true
      end

      prepare AshAuthentication.Strategy.Password.SignInPreparation

      metadata :token, :string do
        allow_nil? false
      end
    end

    create :create do
      primary? true
      accept [:name, :email, :role_id, :active, :merchant_id]

      argument :password, :string do
        allow_nil? false
        sensitive? true
        constraints min_length: 8
      end

      change {Core.Authz.Changes.ScopeToActorMerchant, require?: false}
      change {AshAuthentication.Strategy.Password.HashPasswordChange, strategy_name: :password}
      validate Core.Accounts.Validations.RoleAssignable
      validate Core.Accounts.Validations.MerchantMatchesRole
    end

    update :update do
      primary? true
      require_atomic? false
      accept [:name, :email, :role_id, :active]
      validate Core.Accounts.Validations.RoleAssignable
      validate Core.Accounts.Validations.MerchantMatchesRole
      validate Core.Accounts.Validations.NotSelfLockout
    end

    update :set_password do
      description "Define uma nova senha para outro usuário (administração)."
      require_atomic? false
      accept []

      argument :password, :string do
        allow_nil? false
        sensitive? true
        constraints min_length: 8
      end

      change {AshAuthentication.Strategy.Password.HashPasswordChange, strategy_name: :password}
    end

    update :change_password do
      description "O próprio usuário troca a senha informando a atual."
      require_atomic? false
      accept []
      argument :current_password, :string, sensitive?: true, allow_nil?: false

      argument :password, :string,
        sensitive?: true,
        allow_nil?: false,
        constraints: [min_length: 8]

      argument :password_confirmation, :string, sensitive?: true, allow_nil?: false

      validate confirm(:password, :password_confirmation)

      validate {AshAuthentication.Strategy.Password.PasswordValidation,
                strategy_name: :password, password_argument: :current_password}

      change {AshAuthentication.Strategy.Password.HashPasswordChange, strategy_name: :password}
    end
  end

  policies do
    bypass AshAuthentication.Checks.AshAuthenticationInteraction do
      authorize_if always()
    end

    policy action_type(:read) do
      authorize_if expr(id == ^actor(:id))
      authorize_if {CanAccess, permission: "users.read"}
    end

    policy action(:create) do
      authorize_if {Can, permission: "users.manage"}
    end

    policy action([:update, :set_password]) do
      authorize_if {CanAccess, permission: "users.manage"}
    end

    policy action(:change_password) do
      authorize_if expr(id == ^actor(:id))
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :email, :ci_string do
      allow_nil? false
      public? true
    end

    attribute :name, :string do
      allow_nil? false
      public? true
      constraints min_length: 2, max_length: 120
    end

    attribute :hashed_password, :string do
      allow_nil? false
      sensitive? true
    end

    attribute :active, :boolean do
      allow_nil? false
      public? true
      default true
    end

    timestamps()
  end

  relationships do
    belongs_to :role, Core.Accounts.Role do
      allow_nil? false
      public? true
    end

    belongs_to :merchant, Core.Merchants.Merchant do
      description "Cliente do usuário; obrigatório para papéis de escopo merchant."
      public? true
    end
  end

  identities do
    identity :unique_email, [:email]
  end
end
