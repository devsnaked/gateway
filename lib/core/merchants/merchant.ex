defmodule Core.Merchants.Merchant do
  @moduledoc """
  Cliente do gateway: a empresa que integra pela API e recebe/paga via os
  provedores associados a ela. Cliente suspenso não opera (chaves e usuários
  ficam sem permissão).
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Merchants,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer]

  alias Core.Authz.Checks.{Can, CanAccess}

  postgres do
    table "merchants"
    repo Core.Repo
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:name, :document, :email]
      change {Core.Changes.Normalize, attribute: :document, with: &Core.Documents.normalize/1}
      validate Core.Validations.Document
    end

    update :update do
      primary? true
      accept [:name, :email]
    end

    update :suspend do
      accept []
      change set_attribute(:status, :suspended)
    end

    update :activate do
      accept []
      change set_attribute(:status, :active)
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {CanAccess, permission: "merchants.read", merchant_field: :id}
    end

    policy action_type([:create, :update]) do
      authorize_if {Can, permission: "merchants.manage", scope: :platform}
    end
  end

  attributes do
    uuid_primary_key :id

    attribute :name, :string do
      allow_nil? false
      public? true
      constraints min_length: 2, max_length: 120
    end

    attribute :document, :string do
      description "CPF ou CNPJ, só dígitos."
      allow_nil? false
      public? true
    end

    attribute :email, :ci_string do
      allow_nil? false
      public? true
      constraints match: ~r/^[^@\s]+@[^@\s]+\.[^@\s]+$/
    end

    attribute :status, :atom do
      allow_nil? false
      public? true
      default :active
      constraints one_of: [:active, :suspended]
      writable? false
    end

    timestamps()
  end

  relationships do
    has_many :users, Core.Accounts.User
    has_many :api_keys, Core.Merchants.ApiKey
  end

  identities do
    identity :unique_document, [:document]
  end
end
