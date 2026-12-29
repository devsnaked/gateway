defmodule Core.Webhooks do
  @moduledoc "Endpoints de webhook dos clientes e entregas de eventos."
  use Ash.Domain,
    otp_app: :gateway

  resources do
    resource Core.Webhooks.WebhookEndpoint do
      define :list_webhook_endpoints, action: :read
      define :get_webhook_endpoint, action: :read, get_by: [:id]
      define :create_webhook_endpoint, action: :create
      define :update_webhook_endpoint, action: :update
      define :rotate_webhook_secret, action: :rotate_secret
      define :destroy_webhook_endpoint, action: :destroy
    end
  end
end
