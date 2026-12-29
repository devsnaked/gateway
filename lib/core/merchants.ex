defmodule Core.Merchants do
  @moduledoc "Clientes do gateway e suas chaves de API."
  use Ash.Domain,
    otp_app: :gateway

  resources do
    resource Core.Merchants.Merchant do
      define :list_merchants, action: :read
      define :get_merchant, action: :read, get_by: [:id]
      define :create_merchant, action: :create
      define :update_merchant, action: :update
      define :suspend_merchant, action: :suspend
      define :activate_merchant, action: :activate
    end

    resource Core.Merchants.ApiKey do
      define :list_api_keys, action: :read
      define :create_api_key, action: :create
      define :revoke_api_key, action: :revoke
    end
  end
end
