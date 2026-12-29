defmodule Core.Webhooks.WebhookEndpoint do
  @moduledoc """
  URL do cliente que recebe nossos eventos. O secret (`whsec_...`) assina as
  entregas (HMAC-SHA256); é gerado aqui, guardado cifrado (AshCloak + Vault)
  e devolvido em `__metadata__.secret` só na criação e na rotação.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Webhooks,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer],
    extensions: [AshCloak]

  alias Core.Authz.Checks.{Can, CanAccess}

  postgres do
    table "webhook_endpoints"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :delete
    end
  end

  cloak do
    vault Core.Vault
    attributes [:secret]
    on_decrypt {__MODULE__, :authorize_decrypt, []}
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:url, :events, :description, :active, :merchant_id, :secret]
      change Core.Authz.Changes.ScopeToActorMerchant
      change Core.Webhooks.Changes.GenerateSecret

      metadata :secret, :string do
        allow_nil? false
        description "Secret de assinatura; exibido somente nesta resposta."
      end
    end

    update :update do
      primary? true
      require_atomic? false
      accept [:url, :events, :description, :active]
    end

    update :rotate_secret do
      require_atomic? false
      accept [:secret]
      change Core.Webhooks.Changes.GenerateSecret

      metadata :secret, :string do
        allow_nil? false
      end
    end

    destroy :destroy do
      primary? true
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {CanAccess, permission: "webhooks.read"}
    end

    policy action(:create) do
      authorize_if {Can, permission: "webhooks.manage"}
    end

    policy action_type([:update, :destroy]) do
      authorize_if {CanAccess, permission: "webhooks.manage"}
    end
  end

  validations do
    validate Core.Webhooks.Validations.Url, where: [changing(:url)]
    validate Core.Webhooks.Validations.Events, where: [changing(:events)]
  end

  attributes do
    uuid_primary_key :id

    attribute :url, :string do
      allow_nil? false
      public? true
      constraints max_length: 2048
    end

    attribute :events, {:array, :string} do
      allow_nil? false
      public? true
      default []
    end

    attribute :description, :string do
      public? true
      constraints max_length: 200
    end

    attribute :active, :boolean do
      allow_nil? false
      public? true
      default true
    end

    attribute :secret, :string do
      description "Sempre gerado pelo servidor (GenerateSecret); nunca vem do cliente."
      sensitive? true
    end

    timestamps()
  end

  relationships do
    belongs_to :merchant, Core.Merchants.Merchant do
      allow_nil? false
      public? true
    end
  end

  @doc false
  # O secret só é decifrado internamente (assinatura das entregas); o cliente
  # o recebe apenas na criação e na rotação.
  def authorize_decrypt(_resource, _records, _field, context) do
    if is_nil(Map.get(context, :actor)),
      do: :ok,
      else: {:error, Ash.Error.Forbidden.exception([])}
  end
end
