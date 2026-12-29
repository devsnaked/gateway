defmodule Core.Providers.Provider do
  @moduledoc """
  Conta configurada num provedor de pagamentos (ex.: uma conta BrasilCash de
  produção). As credenciais ficam cifradas (AshCloak + `Core.Vault`) e só são
  decifradas internamente, sem ator (`Core.Providers.config/1`); nenhum
  usuário consegue lê-las pela API ou pelo painel.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Providers,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshCloak]

  alias Core.Authz.Checks.Can

  postgres do
    table "providers"
    repo Core.Repo
  end

  cloak do
    vault(Core.Vault)
    attributes([:credentials])
    on_decrypt({__MODULE__, :authorize_decrypt, []})
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:name, :kind, :environment, :active, :credentials]
      change Core.Providers.Changes.MergeCredentials
    end

    update :update do
      primary? true
      require_atomic? false
      accept [:name, :active, :credentials]
      change Core.Providers.Changes.MergeCredentials
    end

    update :record_check do
      description "Registra o resultado do teste de conexão (uso interno)."
      accept [:last_check_error]
      change set_attribute(:last_checked_at, &DateTime.utc_now/0)
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {Can, permission: "providers.read", scope: :platform}
      authorize_if {Can, permission: "routing.manage", scope: :platform}
    end

    policy action([:create, :update]) do
      authorize_if {Can, permission: "providers.manage", scope: :platform}
    end

    policy action(:record_check) do
      authorize_if {Can, permission: "providers.manage", scope: :platform}
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :name, :string do
      allow_nil? false
      public? true
      constraints min_length: 2, max_length: 80
    end

    attribute :kind, :atom do
      allow_nil? false
      public? true
      constraints one_of: Core.Providers.Adapters.kinds()
    end

    attribute :environment, :atom do
      allow_nil? false
      public? true
      constraints one_of: [:sandbox, :production]
    end

    attribute :active, :boolean do
      allow_nil? false
      public? true
      default true
    end

    attribute :credentials, :map do
      sensitive? true
    end

    attribute :last_checked_at, :utc_datetime_usec, public?: true, writable?: false

    attribute :last_check_error, :string do
      public? true
    end

    timestamps()
  end

  relationships do
    has_many :merchant_providers, Core.Providers.MerchantProvider
  end

  identities do
    identity :unique_name, [:name]
  end

  @doc false
  # Credenciais só são decifradas sem ator (chamadas internas do gateway).
  def authorize_decrypt(_resource, _records, _field, context) do
    if is_nil(Map.get(context, :actor)),
      do: :ok,
      else: {:error, Ash.Error.Forbidden.exception([])}
  end
end
