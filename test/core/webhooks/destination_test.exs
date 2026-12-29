defmodule Core.Webhooks.DestinationTest do
  # Altera configuração global: não pode rodar em paralelo.
  use ExUnit.Case, async: false

  alias Core.Webhooks.Delivery

  setup do
    Application.put_env(:gateway, :allow_private_webhook_targets, false)
    on_exit(fn -> Application.put_env(:gateway, :allow_private_webhook_targets, true) end)
  end

  test "destinos internos são bloqueados" do
    for url <- [
          "http://127.0.0.1/hook",
          "https://localhost/hook",
          "http://10.1.2.3/hook",
          "http://172.20.0.5/hook",
          "http://192.168.0.10/hook",
          "http://169.254.169.254/latest/meta-data",
          "http://100.64.0.1/hook",
          "http://0.0.0.0/hook",
          "http://[::1]/hook",
          "http://[fd00::1]/hook",
          "http://[fe80::1]/hook",
          "http://[::ffff:127.0.0.1]/hook"
        ] do
      assert {:error, _} = Delivery.check_destination(url), url
    end
  end

  test "endereços públicos passam" do
    assert :ok = Delivery.check_destination("https://8.8.8.8/hook")
    assert :ok = Delivery.check_destination("https://[2001:4860:4860::8888]/hook")
  end

  test "envio para destino interno nem chega a sair" do
    assert {:error, nil, "destination resolves to an internal address"} =
             Delivery.send("http://127.0.0.1:9/hook", "whsec_x", "{}", %{})
  end
end
