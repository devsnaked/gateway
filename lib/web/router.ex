defmodule Web.Router do
  use Web, :router

  import Web.Plugs.Auth

  pipeline :browser do
    plug :accepts, ["html", "json"]
    plug :fetch_session
    plug :fetch_flash
    plug :protect_from_forgery
    plug :put_secure_browser_headers
    plug :put_root_layout, html: {Web.Layouts, :root}
    plug :fetch_current_user
    plug Web.Plugs.Locale
    plug Inertia.Plug
    plug Web.Plugs.InertiaShared
  end

  pipeline :api do
    plug :accepts, ["json"]
  end

  pipeline :api_v1 do
    plug :accepts, ["json"]
    plug Web.Plugs.Locale
    plug OpenApiSpex.Plug.PutApiSpec, module: Web.ApiSpec
  end

  pipeline :api_key do
    plug Web.Plugs.ApiKeyAuth
  end

  scope "/", Web do
    pipe_through [:browser, :redirect_if_authenticated]

    get "/login", SessionController, :new
    post "/login", SessionController, :create

    # Recuperação de senha
    get "/forgot-password", PasswordResetController, :new
    post "/forgot-password", PasswordResetController, :create
    get "/reset-password/:token", PasswordResetController, :edit
    post "/reset-password", PasswordResetController, :update
  end

  scope "/", Web do
    pipe_through :browser

    get "/", HomeController, :index
    put "/locale", LocaleController, :update
  end

  scope "/", Web do
    pipe_through [:browser, :require_authenticated]

    delete "/logout", SessionController, :delete
    get "/dashboard", DashboardController, :index
    get "/docs", DocsController, :index

    # Operações
    resources "/charges", ChargeController, only: [:index, :show]
    resources "/payouts", PayoutController, only: [:index, :show]

    # Clientes e rotas de provedor
    resources "/merchants", MerchantController, only: [:index, :show, :create, :update]
    post "/merchants/:id/suspend", MerchantController, :suspend
    post "/merchants/:id/activate", MerchantController, :activate
    post "/merchants/:merchant_id/routes", MerchantRouteController, :create
    patch "/routes/:id", MerchantRouteController, :update
    delete "/routes/:id", MerchantRouteController, :delete

    # Integração
    resources "/api-keys", ApiKeyController, only: [:index, :create]
    post "/api-keys/:id/revoke", ApiKeyController, :revoke
    resources "/webhooks", WebhookController, only: [:index, :create, :update, :delete]
    post "/webhooks/:id/rotate", WebhookController, :rotate
    post "/webhook-deliveries/:id/redeliver", WebhookController, :redeliver

    # Provedores
    resources "/providers", ProviderController, only: [:index, :show, :create, :update]
    post "/providers/:id/check", ProviderController, :check

    # Acesso
    resources "/users", UserController, only: [:index, :create, :update]
    post "/users/:id/password", UserController, :password
    resources "/roles", RoleController, only: [:index, :create, :update, :delete]
  end

  # Documentação da API v1 (página HTML do Swagger fora do pipeline JSON)
  scope "/api/v1" do
    pipe_through :api_v1
    get "/openapi.json", OpenApiSpex.Plug.RenderSpec, []
  end

  scope "/api/v1" do
    get "/docs", OpenApiSpex.Plug.SwaggerUI, path: "/api/v1/openapi.json"
  end

  scope "/api/v1", Web.Api.V1 do
    pipe_through [:api_v1, :api_key]

    resources "/charges", ChargeController, only: [:index, :show, :create]
    resources "/payouts", PayoutController, only: [:index, :show, :create]
  end

  scope "/webhooks", Web do
    pipe_through :api

    post "/providers/:provider_id", ProviderWebhookController, :create
  end

  scope "/api", Web do
    pipe_through :api

    get "/health", HealthController, :show
  end

  # Enable LiveDashboard in development
  if Application.compile_env(:gateway, :dev_routes) do
    # If you want to use the LiveDashboard in production, you should put
    # it behind authentication and allow only admins to access it.
    # If your application does not have an admins-only section yet,
    # you can use Plug.BasicAuth to set up some basic authentication
    # as long as you are also using SSL (which you should anyway).
    import Phoenix.LiveDashboard.Router

    scope "/dev" do
      pipe_through [:fetch_session, :protect_from_forgery]

      live_dashboard "/dashboard", metrics: Web.Telemetry
      # caixa de saída local dos emails (adaptador Swoosh.Adapters.Local)
      forward "/mailbox", Plug.Swoosh.MailboxPreview
    end
  end
end
