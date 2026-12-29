defmodule Core.Webhooks.WebhookEndpointTest do
  use Core.DataCase, async: true

  alias Core.Webhooks

  setup do
    developer = user_fixture("merchant_developer")
    %{developer: developer}
  end

  test "cria com secret whsec_ mostrado uma vez e guardado cifrado", %{developer: developer} do
    endpoint =
      Webhooks.create_webhook_endpoint!(
        %{url: "https://loja.example.com/hooks", events: ["charge.paid", "payout.failed"]},
        actor: developer
      )

    secret = endpoint.__metadata__.secret
    assert "whsec_" <> _ = secret
    assert endpoint.merchant_id == developer.merchant_id

    [[encrypted]] =
      Repo.query!("select encrypted_secret from webhook_endpoints where id = $1", [
        Ecto.UUID.dump!(endpoint.id)
      ]).rows

    refute encrypted =~ secret
    assert Ash.load!(endpoint, :secret, authorize?: false).secret == secret
  end

  test "ignora secret enviado pelo cliente", %{developer: developer} do
    endpoint =
      Webhooks.create_webhook_endpoint!(
        %{url: "https://loja.example.com/h", events: ["charge.paid"], secret: "whsec_meu"},
        actor: developer
      )

    refute Ash.load!(endpoint, :secret, authorize?: false).secret == "whsec_meu"
  end

  test "rotação troca o secret", %{developer: developer} do
    endpoint = webhook_endpoint_fixture(developer.merchant)
    rotated = Webhooks.rotate_webhook_secret!(endpoint, actor: developer)

    assert rotated.__metadata__.secret != endpoint.__metadata__.secret
    assert Ash.load!(rotated, :secret, authorize?: false).secret == rotated.__metadata__.secret
  end

  test "valida URL e eventos", %{developer: developer} do
    for {attrs, field} <- [
          {%{url: "ftp://loja.example.com", events: ["charge.paid"]}, "url"},
          {%{url: "nada", events: ["charge.paid"]}, "url"},
          {%{url: "https://loja.example.com", events: []}, "events"},
          {%{url: "https://loja.example.com", events: ["charge.inventado"]}, "events"}
        ] do
      assert {:error, error} = Webhooks.create_webhook_endpoint(attrs, actor: developer)
      assert Map.has_key?(Web.ErrorTranslator.to_map(error), field)
    end
  end

  test "cliente não vê nem altera endpoint de outro", %{developer: developer} do
    foreign = webhook_endpoint_fixture(merchant_fixture())
    mine = webhook_endpoint_fixture(developer.merchant)

    assert [%{id: id}] = Webhooks.list_webhook_endpoints!(actor: developer)
    assert id == mine.id

    assert {:error, %Ash.Error.Forbidden{}} =
             Webhooks.update_webhook_endpoint(foreign, %{active: false}, actor: developer)

    assert {:error, %Ash.Error.Forbidden{}} =
             Webhooks.destroy_webhook_endpoint(foreign, actor: developer)
  end

  test "quem só lê não cria endpoint" do
    viewer = user_fixture("merchant_viewer")

    assert {:error, %Ash.Error.Forbidden{}} =
             Webhooks.create_webhook_endpoint(
               %{url: "https://a.example.com", events: ["charge.paid"]},
               actor: viewer
             )
  end
end
