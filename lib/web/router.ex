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

  scope "/", Web do
    pipe_through [:browser, :redirect_if_authenticated]

    get "/login", SessionController, :new
    post "/login", SessionController, :create
  end

  scope "/", Web do
    pipe_through :browser

    put "/locale", LocaleController, :update
  end

  scope "/", Web do
    pipe_through [:browser, :require_authenticated]

    delete "/logout", SessionController, :delete
    get "/", DashboardController, :index
  end

  scope "/api/json" do
    pipe_through [:api]

    forward "/swaggerui", OpenApiSpex.Plug.SwaggerUI,
      path: "/api/json/open_api",
      default_model_expand_depth: 4

    forward "/", Web.AshJsonApiRouter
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
    end
  end
end
