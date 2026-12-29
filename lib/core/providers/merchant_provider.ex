defmodule Core.Providers.MerchantProvider do
  @moduledoc """
  Rota de processamento: este cliente usa este provedor para este método
  (`:pix_in` cobranças, `:pix_out` pagamentos). Menor `priority` é tentado
  primeiro. Só a plataforma enxerga e configura rotas.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Providers,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer]

  alias Core.Authz.Checks.Can

  postgres do
    table "merchant_providers"
    repo Core.Repo

    references do
      reference :merchant, on_delete: :delete
      reference :provider, on_delete: :delete
    end
  end

  actions do
    defaults [:read, :destroy]

    create :create do
      primary? true
      accept [:merchant_id, :provider_id, :method, :priority, :active]
      validate Core.Providers.Validations.MethodSupported
    end

    update :update do
      primary? true
      accept [:priority, :active]
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {Can, permission: "providers.read", scope: :platform}
      authorize_if {Can, permission: "routing.manage", scope: :platform}
    end

    policy action_type([:create, :update, :destroy]) do
      authorize_if {Can, permission: "routing.manage", scope: :platform}
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :method, :atom do
      allow_nil? false
      public? true
      constraints one_of: [:pix_in, :pix_out]
    end

    attribute :priority, :integer do
      allow_nil? false
      public? true
      default 1
      constraints min: 1, max: 100
    end

    attribute :active, :boolean do
      allow_nil? false
      public? true
      default true
    end

    timestamps()
  end

  relationships do
    belongs_to :merchant, Core.Merchants.Merchant do
      allow_nil? false
      public? true
    end

    belongs_to :provider, Core.Providers.Provider do
      allow_nil? false
      public? true
    end
  end

  identities do
    identity :unique_route, [:merchant_id, :provider_id, :method]
  end
end
