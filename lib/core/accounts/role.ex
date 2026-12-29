defmodule Core.Accounts.Role do
  @moduledoc """
  Papel de acesso: um conjunto de permissões do catálogo `Core.Authz`
  com um escopo (`:platform` ou `:merchant`).

  Papéis de sistema (`system? true`, criados no seed) são imutáveis. Papéis
  com usuários vinculados não podem ser apagados.
  """
  use Ash.Resource,
    otp_app: :gateway,
    domain: Core.Accounts,
    data_layer: AshPostgres.DataLayer,
    authorizers: [Ash.Policy.Authorizer]

  alias Core.Authz.Checks.Can

  postgres do
    table "roles"
    repo Core.Repo
  end

  actions do
    defaults [:read]

    create :create do
      primary? true
      accept [:name, :description, :scope, :permissions]
    end

    create :seed do
      description "Cria ou atualiza um papel de sistema (usado pelo seed)."
      accept [:key, :name, :description, :scope, :permissions]
      change set_attribute(:system?, true)
      upsert? true
      upsert_identity :unique_key
      upsert_fields [:name, :description, :scope, :permissions]
    end

    update :update do
      primary? true
      accept [:name, :description, :permissions]
      validate attribute_equals(:system?, false), message: "system roles cannot be changed"
    end

    destroy :destroy do
      primary? true
      require_atomic? false
      validate attribute_equals(:system?, false), message: "system roles cannot be removed"
      validate Core.Accounts.Validations.RoleWithoutUsers
    end
  end

  policies do
    policy action_type(:read) do
      authorize_if {Can, permission: "roles.read", scope: :platform}
      authorize_if {Can, permission: "users.manage", scope: :platform}
      authorize_if Core.Accounts.Checks.AssignableMerchantRoles
    end

    policy action(:seed) do
      forbid_if always()
    end

    policy action_type([:create, :update, :destroy]) do
      authorize_if {Can, permission: "roles.manage", scope: :platform}
    end
  end

  validations do
    validate Core.Accounts.Validations.PermissionsAllowed
  end

  attributes do
    uuid_primary_key :id

    attribute :key, :string do
      description "Identificador estável dos papéis de sistema (tradução no painel)."
      public? true
    end

    attribute :name, :string do
      allow_nil? false
      public? true
      constraints min_length: 2, max_length: 80
    end

    attribute :description, :string do
      public? true
      constraints max_length: 300
    end

    attribute :scope, :atom do
      allow_nil? false
      public? true
      constraints one_of: [:platform, :merchant]
    end

    attribute :permissions, {:array, :string} do
      allow_nil? false
      public? true
      default []
    end

    attribute :system?, :boolean do
      allow_nil? false
      public? true
      default false
      writable? false
    end

    timestamps()
  end

  relationships do
    has_many :users, Core.Accounts.User
  end

  aggregates do
    count :users_count, :users do
      public? true
      authorize? false
    end
  end

  identities do
    identity :unique_name, [:name]
    identity :unique_key, [:key], nils_distinct?: true
  end
end
