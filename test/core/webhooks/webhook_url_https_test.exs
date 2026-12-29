defmodule Core.Webhooks.WebhookUrlHttpsTest do
  # Altera configuração global: não pode rodar em paralelo.
  use Core.DataCase, async: false

  setup do
    Application.put_env(:gateway, :allow_http_webhooks, false)
    on_exit(fn -> Application.put_env(:gateway, :allow_http_webhooks, true) end)
  end

  test "sem a flag de desenvolvimento, http é recusado" do
    developer = user_fixture("merchant_developer")

    assert {:error, error} =
             Core.Webhooks.create_webhook_endpoint(
               %{url: "http://loja.example.com/hooks", events: ["charge.paid"]},
               actor: developer
             )

    assert %{"url" => "deve usar https"} = Web.ErrorTranslator.to_map(error)
  end
end
