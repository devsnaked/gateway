defmodule Core.Merchants.ApiKey do
  @moduledoc """
  Chave de API de um cliente. O segredo (`gw_live_...`/`gw_test_...`) só
  existe na resposta da criação (`__metadata__.secret`); o banco guarda o
  SHA-256 dele e um prefixo para identificação na tela.

  O modo (`:live`/`:test`) decide se as operações vão para provedores de
  produção ou de sandbox. As permissões são um subconjunto de
  `Core.Authz.api_key_permissions/0`.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Merchants,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer]

  alias Core.Authz.Checks.{Can, CanAccess}

  @prefix_length 16

  postgres do
    table "api_keys"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :delete
    end
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:name, :mode, :permissions, :merchant_id]
      change Core.Authz.Changes.ScopeToActorMerchant
      change Core.Merchants.Changes.GenerateApiKeySecret
      validate Core.Merchants.Validations.ApiKeyPermissions

      metadata :secret, :string do
        allow_nil? false
        description "Segredo completo; exibido somente nesta resposta."
      end
    end

    update :revoke do
      accept []
      require_atomic? false
      validate attribute_equals(:revoked_at, nil), message: "key already revoked"
      change set_attribute(:revoked_at, &DateTime.utc_now/0)
    end

    read :by_secret_hash do
      description "Uso interno da autenticação; sem ator."
      argument :secret_hash, :string, allow_nil?: false
      get? true
      filter expr(secret_hash == ^arg(:secret_hash) and is_nil(revoked_at))
      prepare build(load: [:merchant])
    end

    update :touch do
      description "Registra o último uso (uso interno)."
      accept []
      change set_attribute(:last_used_at, &DateTime.utc_now/0)
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {CanAccess, permission: "api_keys.read"}
    end

    policy action(:create) do
      authorize_if {Can, permission: "api_keys.manage"}
    end

    policy action(:revoke) do
      authorize_if {CanAccess, permission: "api_keys.manage"}
    end

    policy action([:by_secret_hash, :touch]) do
      forbid_if always()
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :name, :string do
      allow_nil? false
      public? true
      constraints min_length: 2, max_length: 80
    end

    attribute :mode, :atom do
      allow_nil? false
      public? true
      default :test
      constraints one_of: [:live, :test]
    end

    attribute :prefix, :string do
      description "Começo do segredo, para reconhecer a chave na tela."
      allow_nil? false
      public? true
      writable? false
    end

    attribute :secret_hash, :string do
      allow_nil? false
      sensitive? true
      writable? false
    end

    attribute :permissions, {:array, :string} do
      allow_nil? false
      public? true
      default []
    end

    attribute :last_used_at, :utc_datetime_usec, public?: true, writable?: false
    attribute :revoked_at, :utc_datetime_usec, public?: true, writable?: false

    timestamps()
  end

  relationships do
    belongs_to :merchant, Core.Merchants.Merchant do
      allow_nil? false
      public? true
    end
  end

  identities do
    identity :unique_secret_hash, [:secret_hash]
  end

  @doc false
  def prefix_length, do: @prefix_length
end
